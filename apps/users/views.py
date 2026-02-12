from django.conf import settings
from django.contrib.auth import get_user_model, login
from django.db import transaction
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from authlib.integrations.django_client import OAuth

from .models import OIDCIdentity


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


class OIDCLoginView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not _oidc_ready():
            return Response(
                {"error": "OIDC provider config missing."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        client = _build_oidc_client()
        return client.authorize_redirect(request, settings.OIDC_REDIRECT_URI)


class OIDCCallbackView(APIView):
    authentication_classes = []
    permission_classes = []

    @transaction.atomic
    def get(self, request):
        if not _oidc_ready():
            return Response(
                {"error": "OIDC provider config missing."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        client = _build_oidc_client()
        try:
            token = client.authorize_access_token(request)
        except Exception:
            return Response(
                {"error": "OIDC token exchange failed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        userinfo = token.get("userinfo") or {}
        issuer = userinfo.get("iss") or settings.OIDC_SERVER_METADATA_URL
        subject = userinfo.get("sub")
        if not subject:
            return Response(
                {"error": "OIDC userinfo missing 'sub'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        identity = OIDCIdentity.objects.select_related("user").filter(issuer=issuer, subject=subject).first()
        if identity:
            user = identity.user
        else:
            user_model = get_user_model()
            email = userinfo.get("email", "")
            username = _build_unique_username(_pick_username_from_userinfo(userinfo))
            user = user_model.objects.create_user(username=username, email=email)
            OIDCIdentity.objects.create(
                user=user,
                issuer=issuer,
                subject=subject,
                email=email,
            )

        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response(
            {
                "user": {
                    "id": user.pk,
                    "username": user.username,
                    "email": user.email,
                }
            },
            status=status.HTTP_200_OK,
        )
