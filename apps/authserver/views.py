from django.contrib.auth import authenticate
from django.conf import settings
from django.urls import reverse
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
    get_textures_public_key_pem,
    invalidate_token,
    issue_tokens,
    join_server,
    refresh_token,
    revoke_profile_tokens,
    signout_user_tokens,
    validate_token,
)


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
    return GameProfile.objects.create(user=user, name=candidate)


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

    def post(self, request):
        serializer = AuthenticateSerializer(data=request.data)
        if not serializer.is_valid():
            return _ygg_error(
                error="IllegalArgumentException",
                message="Invalid request payload.",
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(
            request=request,
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
        )
        if user is None:
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid credentials. Invalid username or password.",
                cause="UserMigratedException",
                http_status=status.HTTP_403_FORBIDDEN,
            )

        profile = _get_or_create_profile(user)
        revoke_profile_tokens(profile)
        _, access_token, client_token = issue_tokens(
            profile=profile,
            client_token=serializer.validated_data.get("clientToken"),
        )

        payload = {
            "accessToken": access_token,
            "clientToken": client_token,
            "selectedProfile": profile.as_yggdrasil_profile(),
            "availableProfiles": [profile.as_yggdrasil_profile()],
        }
        if serializer.validated_data.get("requestUser"):
            payload["user"] = {"id": str(user.pk), "properties": []}
        return Response(payload, status=status.HTTP_200_OK)


class HasJoinedView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        serializer = HasJoinedSerializer(data=request.query_params)
        if not serializer.is_valid():
            return Response({}, status=status.HTTP_204_NO_CONTENT)

        username = serializer.validated_data["username"]
        if serializer.validated_data.get("accessToken"):
            token_record = validate_token(
                access_token=serializer.validated_data["accessToken"],
                client_token=serializer.validated_data.get("clientToken"),
            )
            if token_record is None or token_record.profile.name != username:
                return Response({}, status=status.HTTP_204_NO_CONTENT)
            profile = token_record.profile
        else:
            profile = find_joined_profile(
                username=username,
                server_id=serializer.validated_data["serverId"],
            )
            if profile is None:
                return Response({}, status=status.HTTP_204_NO_CONTENT)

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

    def post(self, request):
        serializer = JoinSerializer(data=request.data)
        if not serializer.is_valid():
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
            return _ygg_error(
                error="ForbiddenOperationException",
                message="Invalid token or profile.",
                cause="InvalidProfileException",
                http_status=status.HTTP_403_FORBIDDEN,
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

        user = authenticate(
            request=request,
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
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
        if profile is None:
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
        public_key = get_textures_public_key_pem()
        if not public_key:
            return Response(
                {
                    "available": False,
                    "algorithm": "SHA1withRSA",
                    "publicKey": "",
                },
                status=status.HTTP_200_OK,
            )
        return Response(
            {
                "available": True,
                "algorithm": "SHA1withRSA",
                "publicKey": public_key,
            },
            status=status.HTTP_200_OK,
        )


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
