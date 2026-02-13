import logging
import secrets

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import GameProfile

from .serializers import (
    AuthenticateSerializer,
    HasJoinedSerializer,
    InvalidateSerializer,
    JoinSerializer,
    RefreshSerializer,
    SignoutSerializer,
    ValidateSerializer,
)
from .services import (
    build_textures_properties,
    find_joined_profile,
    get_profile_by_uuid,
    get_textures_public_key_bundle,
    invalidate_token,
    issue_tokens,
    join_server,
    refresh_token,
    revoke_profile_tokens,
    signout_user_tokens,
    validate_token,
)


security_audit_logger = logging.getLogger("security.audit")


def _client_ip(request) -> str:
    forwarded_for = (request.META.get("HTTP_X_FORWARDED_FOR") or "").strip()
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return (request.META.get("REMOTE_ADDR") or "").strip()


def _audit_event(request, level: str, event: str, **fields) -> None:
    extra_parts = [
        f"{key}={value}"
        for key, value in fields.items()
        if value not in (None, "", [])
    ]
    message = (
        f"event={event} ip={_client_ip(request)} method={request.method} "
        f"path={request.path}"
    )
    if extra_parts:
        message = f"{message} {' '.join(extra_parts)}"

    if level == "warning":
        security_audit_logger.warning(message)
    else:
        security_audit_logger.info(message)


def _get_or_create_profile(user) -> GameProfile:
    profile = GameProfile.objects.filter(user=user).order_by("created_at").first()
    if profile:
        return profile

    base_name = (user.username or "player")[:16]
    candidate = base_name
    suffix = 1
    while GameProfile.objects.filter(name=candidate).exists():
        suffix_str = str(suffix)
        candidate = f"{base_name[: 16 - len(suffix_str)]}{suffix_str}"
        suffix += 1
    profile = GameProfile.objects.create(user=user, name=candidate, is_default=True)
    # 兼容旧逻辑：首次自动创建 profile 时生成随机游戏口令（不对外暴露，后续可在用户中心重置）。
    profile.set_game_password(secrets.token_urlsafe(18))
    profile.save(update_fields=["game_password_hash", "game_password_fingerprint", "updated_at"])
    return profile


def _ygg_error(
    error: str,
    message: str,
    http_status: int,
    cause: str = "",
):
    payload = {
        "error": error,
        "errorMessage": message,
    }
    if cause:
        payload["cause"] = cause
    return Response(payload, status=http_status)


class AuthenticateView(APIView):
    authentication_classes = []
    permission_classes = []
    throttle_scope = "ygg_auth"

    def post(self, request):
        serializer = AuthenticateSerializer(data=request.data)
        if not serializer.is_valid():
            _audit_event(
                request,
                level="warning",
                event="ygg_authenticate_failed",
                reason="invalid_payload",
            )
            return _ygg_error(
                error="IllegalArgumentException",
                message="Invalid request payload.",
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        username = serializer.validated_data["username"]
        raw_password = serializer.validated_data["password"]
        profile_id = serializer.validated_data.get("profileId")

        user = None
        profile = None
        auth_mode = "legacy"

        if profile_id:
            auth_mode = "profile"
            User = get_user_model()
            user = User.objects.filter(username=username).first()
            if user is not None:
                candidate = get_profile_by_uuid(profile_id)
                if candidate is not None and candidate.user_id == user.pk:
                    profile = candidate

            if profile is None or (not profile.can_login) or (not profile.check_game_password(raw_password)):
                _audit_event(
                    request,
                    level="warning",
                    event="ygg_authenticate_failed",
                    username=username,
                    profile_id=(profile_id or ""),
                    reason="invalid_credentials",
                    mode=auth_mode,
                )
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Invalid credentials. Invalid username or password.",
                    cause="UserMigratedException",
                    http_status=status.HTTP_403_FORBIDDEN,
                )
        else:
            user = authenticate(
                request=request,
                username=username,
                password=raw_password,
            )
            if user is None:
                _audit_event(
                    request,
                    level="warning",
                    event="ygg_authenticate_failed",
                    username=username,
                    reason="invalid_credentials",
                    mode=auth_mode,
                )
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Invalid credentials. Invalid username or password.",
                    cause="UserMigratedException",
                    http_status=status.HTTP_403_FORBIDDEN,
                )

            profile = _get_or_create_profile(user)
            if not profile.can_login:
                _audit_event(
                    request,
                    level="warning",
                    event="ygg_authenticate_failed",
                    username=username,
                    profile_id=profile.uuid.hex,
                    reason="profile_disabled",
                    mode=auth_mode,
                )
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Account disabled or restricted.",
                    http_status=status.HTTP_403_FORBIDDEN,
                )

        if user is None or profile is None:
            _audit_event(
                request,
                level="warning",
                event="ygg_authenticate_failed",
                username=username,
                reason="unexpected_state",
                mode=auth_mode,
            )
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid credentials. Invalid username or password.",
                cause="UserMigratedException",
                http_status=status.HTTP_403_FORBIDDEN,
            )

        revoke_profile_tokens(profile)
        _, access_token, client_token = issue_tokens(
            profile=profile,
            client_token=serializer.validated_data.get("clientToken"),
        )

        profile.last_used_at = timezone.now()
        profile.save(update_fields=["last_used_at", "updated_at"])

        available_profiles = list(
            GameProfile.objects.filter(user=user, is_enabled=True).exclude(role=GameProfile.ROLE_RESTRICTED)
        )
        payload = {
            "accessToken": access_token,
            "clientToken": client_token,
            "selectedProfile": profile.as_yggdrasil_profile(),
            "availableProfiles": [p.as_yggdrasil_profile() for p in available_profiles] or [profile.as_yggdrasil_profile()],
        }
        if serializer.validated_data.get("requestUser"):
            payload["user"] = {"id": str(user.pk), "properties": []}
        _audit_event(
            request,
            level="info",
            event="ygg_authenticate_succeeded",
            username=user.username,
            profile_id=profile.uuid.hex,
            mode=auth_mode,
        )
        return Response(payload, status=status.HTTP_200_OK)


class HasJoinedView(APIView):
    authentication_classes = []
    permission_classes = []
    throttle_scope = "ygg_has_joined"

    def get(self, request):
        serializer = HasJoinedSerializer(data=request.query_params)
        if not serializer.is_valid():
            _audit_event(
                request,
                level="warning",
                event="ygg_has_joined_failed",
                reason="invalid_query",
            )
            return Response({}, status=status.HTTP_204_NO_CONTENT)

        username = serializer.validated_data["username"]
        if serializer.validated_data.get("accessToken"):
            token_record = validate_token(
                access_token=serializer.validated_data["accessToken"],
                client_token=serializer.validated_data.get("clientToken"),
            )
            if token_record is None or token_record.profile.name != username:
                _audit_event(
                    request,
                    level="warning",
                    event="ygg_has_joined_miss",
                    username=username,
                    mode="access_token",
                    reason="token_or_profile_mismatch",
                )
                return Response({}, status=status.HTTP_204_NO_CONTENT)
            profile = token_record.profile
            query_mode = "access_token"
        else:
            profile = find_joined_profile(
                username=username,
                server_id=serializer.validated_data["serverId"],
            )
            if profile is None:
                _audit_event(
                    request,
                    level="warning",
                    event="ygg_has_joined_miss",
                    username=username,
                    mode="server_id",
                    reason="join_not_found_or_expired",
                )
                return Response({}, status=status.HTTP_204_NO_CONTENT)
            query_mode = "server_id"

        _audit_event(
            request,
            level="info",
            event="ygg_has_joined_hit",
            username=username,
            profile_id=profile.uuid.hex,
            mode=query_mode,
        )
        return Response(
            {
                "id": profile.uuid.hex,
                "name": profile.name,
                "properties": build_textures_properties(
                    profile, require_signature=settings.YGGDRASIL_TEXTURES_SIGN
                ),
            },
            status=status.HTTP_200_OK,
        )


class RefreshView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = RefreshSerializer(data=request.data)
        if not serializer.is_valid():
            return _ygg_error(
                error="IllegalArgumentException",
                message="Invalid request payload.",
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        refreshed = refresh_token(
            access_token=serializer.validated_data["accessToken"],
            client_token=serializer.validated_data.get("clientToken"),
        )
        if refreshed is None:
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid token.",
                cause="TokenExpiredException",
                http_status=status.HTTP_403_FORBIDDEN,
            )

        token_record, access_token, client_token = refreshed
        payload = {
            "accessToken": access_token,
            "clientToken": client_token,
            "selectedProfile": token_record.profile.as_yggdrasil_profile(),
            "availableProfiles": [token_record.profile.as_yggdrasil_profile()],
        }
        if serializer.validated_data.get("requestUser"):
            payload["user"] = {"id": str(token_record.profile.user_id), "properties": []}
        return Response(payload, status=status.HTTP_200_OK)


class ValidateView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = ValidateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({}, status=status.HTTP_403_FORBIDDEN)

        token_record = validate_token(
            access_token=serializer.validated_data["accessToken"],
            client_token=serializer.validated_data.get("clientToken"),
        )
        if token_record is None:
            return Response({}, status=status.HTTP_403_FORBIDDEN)
        return Response({}, status=status.HTTP_204_NO_CONTENT)


class InvalidateView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = InvalidateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({}, status=status.HTTP_403_FORBIDDEN)

        success = invalidate_token(
            access_token=serializer.validated_data["accessToken"],
            client_token=serializer.validated_data.get("clientToken"),
        )
        if not success:
            return Response({}, status=status.HTTP_403_FORBIDDEN)
        return Response({}, status=status.HTTP_204_NO_CONTENT)


class JoinView(APIView):
    authentication_classes = []
    permission_classes = []
    throttle_scope = "ygg_join"

    def post(self, request):
        serializer = JoinSerializer(data=request.data)
        if not serializer.is_valid():
            _audit_event(
                request,
                level="warning",
                event="ygg_join_failed",
                reason="invalid_payload",
            )
            return _ygg_error(
                error="IllegalArgumentException",
                message="Invalid request payload.",
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        success = join_server(
            access_token=serializer.validated_data["accessToken"],
            selected_profile=serializer.validated_data["selectedProfile"],
            server_id=serializer.validated_data["serverId"],
            client_token=serializer.validated_data.get("clientToken"),
        )
        if not success:
            _audit_event(
                request,
                level="warning",
                event="ygg_join_failed",
                selected_profile=serializer.validated_data["selectedProfile"],
                server_id=serializer.validated_data["serverId"],
                reason="invalid_token_or_profile",
            )
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid token or profile.",
                cause="InvalidProfileException",
                http_status=status.HTTP_403_FORBIDDEN,
            )
        _audit_event(
            request,
            level="info",
            event="ygg_join_succeeded",
            selected_profile=serializer.validated_data["selectedProfile"],
            server_id=serializer.validated_data["serverId"],
        )
        return Response({}, status=status.HTTP_204_NO_CONTENT)


class SignoutView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = SignoutSerializer(data=request.data)
        if not serializer.is_valid():
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid credentials payload.",
                http_status=status.HTTP_403_FORBIDDEN,
            )

        username = serializer.validated_data["username"]
        raw_password = serializer.validated_data["password"]
        profile_id = serializer.validated_data.get("profileId")

        if profile_id:
            User = get_user_model()
            user = User.objects.filter(username=username).first()
            if user is None:
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Invalid credentials. Invalid username or password.",
                    cause="UserMigratedException",
                    http_status=status.HTTP_403_FORBIDDEN,
                )
            profile = get_profile_by_uuid(profile_id)
            if profile is None or profile.user_id != user.pk or (not profile.check_game_password(raw_password)):
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Invalid credentials. Invalid username or password.",
                    cause="UserMigratedException",
                    http_status=status.HTTP_403_FORBIDDEN,
                )
        else:
            user = authenticate(
                request=request,
                username=username,
                password=raw_password,
            )
            if user is None:
                return _ygg_error(
                    error="ForbiddenOperationException",
                    message="Invalid credentials. Invalid username or password.",
                    cause="UserMigratedException",
                    http_status=status.HTTP_403_FORBIDDEN,
                )

        signout_user_tokens(user)
        return Response({}, status=status.HTTP_204_NO_CONTENT)


class SessionProfileView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request, profile_id: str):
        unsigned_param = str(request.query_params.get("unsigned", "true")).strip().lower()
        require_signature = unsigned_param == "false"

        profile = get_profile_by_uuid(profile_id)
        if profile is None or not profile.can_login:
            return Response({}, status=status.HTTP_204_NO_CONTENT)

        return Response(
            {
                "id": profile.uuid.hex,
                "name": profile.name,
                "properties": build_textures_properties(
                    profile,
                    require_signature=require_signature and settings.YGGDRASIL_TEXTURES_SIGN,
                ),
            },
            status=status.HTTP_200_OK,
        )


class PublicKeyView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, _request):
        bundle = get_textures_public_key_bundle()
        if not bundle["available"]:
            return Response(
                {
                    "available": False,
                    "algorithm": "SHA1withRSA",
                    "publicKey": "",
                },
                status=status.HTTP_200_OK,
            )

        payload = {
            "available": True,
            "algorithm": bundle["algorithm"],
            "publicKey": bundle["publicKey"],
            "keyId": bundle["keyId"],
        }
        if bundle["previousPublicKeys"]:
            payload["previousPublicKeys"] = bundle["previousPublicKeys"]
        return Response(payload, status=status.HTTP_200_OK)


class WellKnownYggdrasilView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        def abs_url(name: str, **kwargs) -> str:
            return request.build_absolute_uri(reverse(name, kwargs=kwargs or None))

        data = {
            "meta": {
                "implementation": "MineSkin",
                "version": settings.PROJECT_VERSION,
            },
            "authserver": {
                "authenticate": abs_url("yggdrasil-authenticate"),
                "refresh": abs_url("yggdrasil-refresh"),
                "validate": abs_url("yggdrasil-validate"),
                "invalidate": abs_url("yggdrasil-invalidate"),
                "signout": abs_url("yggdrasil-signout"),
            },
            "sessionserver": {
                "join": abs_url("session-minecraft-join"),
                "hasJoined": abs_url("session-minecraft-has-joined"),
                "profile": request.build_absolute_uri("/session/minecraft/profile/") + "{uuid}",
            },
            "publickey": abs_url("yggdrasil-publickey"),
        }
        return Response(data, status=status.HTTP_200_OK)
