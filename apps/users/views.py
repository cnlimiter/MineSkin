from urllib.parse import urlencode, urlsplit, urlunsplit

from django.conf import settings
from django.contrib.auth import get_user_model, login, logout
from django.http import HttpResponseRedirect
from django.db import transaction
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import FormParser, MultiPartParser, JSONParser
from rest_framework.response import Response
from rest_framework import serializers
from rest_framework.views import APIView

from authlib.integrations.django_client import OAuth

from apps.authserver.services import signout_user_tokens
from apps.accounts.models import PointTransaction
from apps.accounts.services import award_points

from .models import OIDCIdentity, UserProfile


def _oidc_ready() -> bool:
    return bool(
        settings.OIDC_CLIENT_ID
        and settings.OIDC_CLIENT_SECRET
        and settings.OIDC_SERVER_METADATA_URL
        and settings.OIDC_REDIRECT_URI
    )


def _build_oidc_client():
    oauth = OAuth()
    oauth.register(
        name="oidc",
        client_id=settings.OIDC_CLIENT_ID,
        client_secret=settings.OIDC_CLIENT_SECRET,
        server_metadata_url=settings.OIDC_SERVER_METADATA_URL,
        client_kwargs={"scope": settings.OIDC_SCOPE},
    )
    return oauth.create_client("oidc")


def _to_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _build_unique_username(candidate: str) -> str:
    user_model = get_user_model()
    base = (candidate or "user")[:150]
    username = base
    suffix = 1
    while user_model.objects.filter(username=username).exists():
        suffix_text = str(suffix)
        username = f"{base[:150 - len(suffix_text)]}{suffix_text}"
        suffix += 1
    return username


def _pick_username_from_userinfo(userinfo: dict) -> str:
    return (
        userinfo.get("preferred_username")
        or userinfo.get("nickname")
        or (userinfo.get("email") or "").split("@")[0]
        or f"oidc_{userinfo.get('sub', 'user')}"
    )


def _extract_userinfo(client, token: dict) -> dict:
    userinfo = token.get("userinfo") if isinstance(token, dict) else None
    if isinstance(userinfo, dict) and userinfo:
        return userinfo

    if hasattr(client, "userinfo"):
        try:
            fetched = client.userinfo(token=token)
        except TypeError:
            fetched = client.userinfo()
        except Exception:
            return {}
        if isinstance(fetched, dict):
            return fetched
    return {}


def _normalize_auth_source(value: str) -> str:
    normalized = str(value or "").strip().lower()
    if not normalized:
        return ""
    normalized = normalized.replace("_", "-").replace(" ", "-")
    while "--" in normalized:
        normalized = normalized.replace("--", "-")
    return normalized


def _source_from_issuer(issuer: str) -> str | None:
    normalized = str(issuer or "").strip().lower()
    if not normalized:
        return None
    if "github" in normalized:
        return "github"
    if (
        "microsoft" in normalized
        or "login.microsoftonline.com" in normalized
        or "live.com" in normalized
        or "azure" in normalized
        or "entra" in normalized
    ):
        return "microsoft"
    return None


def _collect_auth_sources(value, output: set[str]) -> None:
    if isinstance(value, str):
        normalized = _normalize_auth_source(value)
        if normalized:
            output.add(normalized)
        return

    if isinstance(value, dict):
        for key in (
            "id",
            "identifier",
            "source",
            "sourceId",
            "source_id",
            "provider",
            "providerId",
            "provider_id",
            "name",
            "type",
        ):
            nested = value.get(key)
            if isinstance(nested, str):
                normalized = _normalize_auth_source(nested)
                if normalized:
                    output.add(normalized)
        return

    if isinstance(value, (list, tuple, set)):
        for item in value:
            _collect_auth_sources(item, output)


def _extract_auth_sources(userinfo: dict) -> list[str]:
    if not isinstance(userinfo, dict):
        return []

    parsed_sources: set[str] = set()
    source_keys = (
        "authSources",
        "auth_sources",
        "sources",
        "sourceIds",
        "source_ids",
        "providerIds",
        "provider_ids",
        "providers",
        "socialProviders",
        "social_providers",
        "linkedProviders",
        "linked_providers",
        "identities",
        "linkedAccounts",
        "linked_accounts",
    )
    for key in source_keys:
        if key in userinfo:
            _collect_auth_sources(userinfo.get(key), parsed_sources)

    if not parsed_sources:
        issuer_source = _source_from_issuer(userinfo.get("iss", ""))
        if issuer_source:
            parsed_sources.add(issuer_source)

    return sorted(parsed_sources)


def _resolve_or_create_user(issuer: str, subject: str, userinfo: dict):
    identity = OIDCIdentity.objects.select_related("user").filter(issuer=issuer, subject=subject).first()
    email = (userinfo.get("email") or "").strip()
    email_verified = _to_bool(userinfo.get("email_verified"))

    if identity:
        if email and identity.email != email:
            identity.email = email
            identity.save(update_fields=["email", "updated_at"])
        return identity.user, False, False

    user_model = get_user_model()
    linked_by_email = False
    created_user = False
    user = None
    if (
        settings.OIDC_AUTO_LINK_BY_EMAIL
        and email
        and (not settings.OIDC_REQUIRE_VERIFIED_EMAIL or email_verified)
    ):
        matched_users = user_model.objects.filter(email__iexact=email)
        if matched_users.count() == 1:
            user = matched_users.first()
            linked_by_email = True
        elif matched_users.count() > 1:
            raise ValueError("Ambiguous email mapping for OIDC user.")

    if user is None:
        if not settings.OIDC_AUTO_CREATE_USER:
            raise PermissionError("OIDC auto user creation disabled.")
        username = _build_unique_username(_pick_username_from_userinfo(userinfo))
        user = user_model.objects.create_user(username=username, email=email)
        created_user = True

    OIDCIdentity.objects.create(
        user=user,
        issuer=issuer,
        subject=subject,
        email=email,
    )
    return user, created_user, linked_by_email


def _build_redirect_with_error(base_url: str, code: str, description: str = "") -> str:
    query = {"error": code}
    if description:
        query["error_description"] = description
    parts = urlsplit(base_url)
    merged_query = parts.query
    new_query = urlencode(query)
    if merged_query:
        merged_query = f"{merged_query}&{new_query}"
    else:
        merged_query = new_query
    return urlunsplit((parts.scheme, parts.netloc, parts.path, merged_query, parts.fragment))


def _extract_next_url(request) -> str:
    next_url = (request.query_params.get("next") or "").strip()
    if not next_url:
        return ""
    parts = urlsplit(next_url)
    if not parts.scheme and next_url.startswith("/"):
        return next_url
    origin = f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else ""
    if origin and origin in settings.OIDC_ALLOWED_REDIRECT_ORIGINS:
        return next_url
    return ""


def _set_oidc_next_url(request, next_url: str) -> None:
    if next_url:
        request.session["oidc_login_next"] = next_url


def _pop_oidc_next_url(request) -> str:
    return request.session.pop("oidc_login_next", "")


def _get_or_create_user_profile(user):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return profile


def _user_profile_payload(request, user):
    profile = _get_or_create_user_profile(user)
    avatar_url = ""
    if profile.avatar:
        avatar_url = request.build_absolute_uri(profile.avatar.url)
    return {
        "nickname": profile.nickname or user.username,
        "avatarUrl": avatar_url,
    }


class UserProfileUpdateSerializer(serializers.Serializer):
    nickname = serializers.CharField(required=False, allow_blank=True, max_length=64)
    avatar = serializers.FileField(required=False)

    def validate_avatar(self, value):
        content_type = getattr(value, "content_type", "") or ""
        if content_type and not content_type.startswith("image/"):
            raise serializers.ValidationError("头像文件必须是图片。")
        if value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError("头像大小不能超过 2MB。")
        return value


class OIDCLoginView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not _oidc_ready():
            return Response(
                {"error": "OIDC provider config missing."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        next_url = _extract_next_url(request) or settings.OIDC_FRONTEND_SUCCESS_URL
        _set_oidc_next_url(request, next_url)
        client = _build_oidc_client()
        return client.authorize_redirect(request, settings.OIDC_REDIRECT_URI)


class OIDCCallbackView(APIView):
    authentication_classes = []
    permission_classes = []

    @transaction.atomic
    def get(self, request):
        next_url = _pop_oidc_next_url(request) or settings.OIDC_FRONTEND_SUCCESS_URL
        if not _oidc_ready():
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(next_url, "oidc_not_configured")
                )
            return Response(
                {"error": "OIDC provider config missing."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        provider_error = request.query_params.get("error")
        if provider_error:
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(
                        next_url,
                        provider_error,
                        request.query_params.get("error_description", ""),
                    )
                )
            return Response(
                {
                    "error": "OIDC provider returned an error.",
                    "errorCode": provider_error,
                    "errorDescription": request.query_params.get("error_description", ""),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        client = _build_oidc_client()
        try:
            token = client.authorize_access_token(request)
        except Exception as exc:
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(next_url, "oidc_token_exchange_failed", str(exc))
                )
            payload = {"error": "OIDC token exchange failed."}
            if settings.DEBUG:
                payload["detail"] = str(exc)
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)

        userinfo = _extract_userinfo(client, token)
        issuer = userinfo.get("iss") or settings.OIDC_SERVER_METADATA_URL
        subject = userinfo.get("sub")
        if not subject:
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(next_url, "oidc_userinfo_missing_sub")
                )
            return Response(
                {"error": "OIDC userinfo missing 'sub'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user, created_user, linked_by_email = _resolve_or_create_user(
                issuer=issuer,
                subject=subject,
                userinfo=userinfo,
            )
        except PermissionError as exc:
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(next_url, "oidc_user_creation_disabled", str(exc))
                )
            return Response({"error": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            if next_url:
                return HttpResponseRedirect(
                    _build_redirect_with_error(next_url, "oidc_email_ambiguous", str(exc))
                )
            return Response({"error": str(exc)}, status=status.HTTP_409_CONFLICT)

        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        award_points(user=user, action=PointTransaction.ACTION_DAILY_LOGIN, metadata={"source": "oidc"})
        request.session["oidc_subject"] = subject
        request.session["oidc_issuer"] = issuer
        auth_sources = _extract_auth_sources(userinfo)
        request.session["oidc_auth_sources"] = auth_sources
        if next_url:
            return HttpResponseRedirect(next_url)
        return Response(
            {
                "user": {
                    "id": user.pk,
                    "username": user.username,
                    "email": user.email,
                },
                "binding": {
                    "issuer": issuer,
                    "subject": subject,
                    "createdUser": created_user,
                    "linkedByEmail": linked_by_email,
                },
                "authSources": auth_sources,
                "profile": _user_profile_payload(request, user),
            },
            status=status.HTTP_200_OK,
        )


class OIDCLogoutView(APIView):
    permission_classes = []

    def get(self, request):
        return self._logout(request)

    def post(self, request):
        return self._logout(request)

    def _logout(self, request):
        if request.user.is_authenticated:
            signout_user_tokens(request.user)
            logout(request)
        return Response(
            {
                "loggedOut": True,
                "redirectUrl": settings.OIDC_LOGOUT_REDIRECT_URL,
            },
            status=status.HTTP_200_OK,
        )


class OIDCSessionView(APIView):
    permission_classes = []

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        if not request.user.is_authenticated:
            return Response({"authenticated": False}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            identity = request.user.oidc_identity
        except OIDCIdentity.DoesNotExist:
            identity = None

        auth_sources = request.session.get("oidc_auth_sources")
        parsed_sources: set[str] = set()
        if isinstance(auth_sources, (list, tuple, set)):
            for item in auth_sources:
                normalized = _normalize_auth_source(item)
                if normalized:
                    parsed_sources.add(normalized)
        elif isinstance(auth_sources, str):
            normalized = _normalize_auth_source(auth_sources)
            if normalized:
                parsed_sources.add(normalized)

        if not parsed_sources and identity:
            issuer_source = _source_from_issuer(identity.issuer)
            if issuer_source:
                parsed_sources.add(issuer_source)

        payload = {
            "authenticated": True,
            "user": {
                "id": request.user.pk,
                "username": request.user.username,
                "email": request.user.email,
            },
            "profile": _user_profile_payload(request, request.user),
            "authSources": sorted(parsed_sources),
        }
        if identity:
            payload["oidc"] = {
                "issuer": identity.issuer,
                "subject": identity.subject,
            }
        return Response(payload, status=status.HTTP_200_OK)


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        return Response(_user_profile_payload(request, request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = UserProfileUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        profile = _get_or_create_user_profile(request.user)
        changed_fields = []

        if "nickname" in serializer.validated_data:
            profile.nickname = serializer.validated_data["nickname"].strip()
            changed_fields.append("nickname")
        if "avatar" in serializer.validated_data:
            if profile.avatar:
                profile.avatar.delete(save=False)
            profile.avatar = serializer.validated_data["avatar"]
            changed_fields.append("avatar")

        if changed_fields:
            changed_fields.append("updated_at")
            profile.save(update_fields=changed_fields)

        return Response(_user_profile_payload(request, request.user), status=status.HTTP_200_OK)
