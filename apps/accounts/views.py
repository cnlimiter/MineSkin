import uuid
from django.db import transaction
from django.db.models import F

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authserver.services import revoke_profile_tokens

from .models import GameProfile, PointTransaction, SkinLibraryItem
from .serializers import (
    ConfirmSerializer,
    GameProfileSerializer,
    GameProfileCreateSerializer,
    GameProfileUpdateSerializer,
    ProfileTexturesUpdateSerializer,
    SkinBindSerializer,
    SkinLibrarySerializer,
    SkinUpdateSerializer,
    SkinUploadSerializer,
    UserProgressSerializer,
)
from .services import award_points, create_game_profile, progress_payload, reset_game_profile_password
from .services import checkin_status_payload, perform_daily_checkin


def _parse_profile_uuid(profile_id: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(profile_id)
    except (ValueError, TypeError, AttributeError):
        return None


def _parse_skin_uuid(skin_id: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(skin_id)
    except (ValueError, TypeError, AttributeError):
        return None


def _serialize_skin_list(request, queryset):
    serializer = SkinLibrarySerializer(queryset, many=True, context={"request": request})
    return serializer.data


class MyProfilesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profiles = GameProfile.objects.filter(user=request.user).order_by("name")
        serializer = GameProfileSerializer(profiles, many=True)
        return Response({"profiles": serializer.data}, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = GameProfileCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            profile, raw_password = create_game_profile(
                user=request.user,
                name=serializer.validated_data["name"],
            )
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                "profile": GameProfileSerializer(profile).data,
                "gamePassword": raw_password,
            },
            status=status.HTTP_201_CREATED,
        )


class ProfileDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = GameProfileUpdateSerializer(data=request.data, context={"profile": profile})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        if "name" in serializer.validated_data:
            profile.name = serializer.validated_data["name"]
        profile.save(update_fields=["name", "updated_at"])
        return Response(GameProfileSerializer(profile).data, status=status.HTTP_200_OK)


class ProfileSetDefaultView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            GameProfile.objects.filter(user=profile.user, is_default=True).update(is_default=False)
            if not profile.is_default:
                profile.is_default = True
                profile.save(update_fields=["is_default", "updated_at"])

        return Response(GameProfileSerializer(profile).data, status=status.HTTP_200_OK)


class ProfileToggleEnabledView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        is_enabled = request.data.get("isEnabled")
        if not isinstance(is_enabled, bool):
            return Response({"error": "isEnabled must be a boolean."}, status=status.HTTP_400_BAD_REQUEST)

        profile.is_enabled = is_enabled
        profile.save(update_fields=["is_enabled", "updated_at"])
        if not is_enabled:
            revoke_profile_tokens(profile)
        return Response(GameProfileSerializer(profile).data, status=status.HTTP_200_OK)


class ProfileResetPasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        raw_password = reset_game_profile_password(profile=profile)
        revoke_profile_tokens(profile)
        return Response(
            {
                "profile": GameProfileSerializer(profile).data,
                "gamePassword": raw_password,
            },
            status=status.HTTP_200_OK,
        )


class ProfileDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = ConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        if not serializer.validated_data["confirm"]:
            return Response({"error": "Confirmation required."}, status=status.HTTP_400_BAD_REQUEST)

        owner = profile.user
        was_default = profile.is_default
        profile.delete()

        if was_default:
            replacement = GameProfile.objects.filter(user=owner).order_by("created_at").first()
            if replacement is not None:
                replacement.is_default = True
                replacement.save(update_fields=["is_default", "updated_at"])

        return Response({}, status=status.HTTP_204_NO_CONTENT)


class ProfileTexturesUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response(
                {"error": "Invalid profile id."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = GameProfile.objects.select_related("user").filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)

        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = ProfileTexturesUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        if "skinUrl" in serializer.validated_data:
            profile.skin_url = serializer.validated_data["skinUrl"]
        if "capeUrl" in serializer.validated_data:
            profile.cape_url = serializer.validated_data["capeUrl"]
        profile.save(update_fields=["skin_url", "cape_url", "updated_at"])

        output = GameProfileSerializer(profile)
        return Response(output.data, status=status.HTTP_200_OK)


class MyProgressView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payload = progress_payload(request.user)
        serializer = UserProgressSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class MyCheckinView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payload = checkin_status_payload(request.user)
        return Response(payload, status=status.HTTP_200_OK)

    def post(self, request):
        payload = perform_daily_checkin(request.user)
        return Response(payload, status=status.HTTP_200_OK)


class SkinUploadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = SkinUploadSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        skin_file = serializer.validated_data["file"]
        skin_item = SkinLibraryItem.objects.create(
            owner=request.user,
            name=serializer.validated_data["name"],
            description=serializer.validated_data.get("description", ""),
            is_public=serializer.validated_data.get("isPublic", False),
            file=skin_file,
            file_size=skin_file.size,
            width=getattr(skin_file, "_parsed_width", 64),
            height=getattr(skin_file, "_parsed_height", 64),
        )
        award_points(
            user=request.user,
            action=PointTransaction.ACTION_SKIN_UPLOAD,
            metadata={"skinId": skin_item.uuid.hex},
        )
        output = SkinLibrarySerializer(skin_item, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)


class MySkinListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sort_by = (request.query_params.get("sort") or "created").strip().lower()
        queryset = SkinLibraryItem.objects.filter(owner=request.user)
        if sort_by == "usage":
            queryset = queryset.order_by("-usage_count", "-created_at")
        else:
            queryset = queryset.order_by("-created_at")
        return Response(
            {"skins": _serialize_skin_list(request, queryset)},
            status=status.HTTP_200_OK,
        )


class SkinLibraryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        scope = (request.query_params.get("scope") or "public").strip().lower()
        search = (request.query_params.get("search") or "").strip()
        sort_by = (request.query_params.get("sort") or "created").strip().lower()

        if scope == "mine":
            queryset = SkinLibraryItem.objects.filter(owner=request.user)
        elif scope == "all":
            queryset = SkinLibraryItem.objects.filter(is_public=True) | SkinLibraryItem.objects.filter(owner=request.user)
        else:
            queryset = SkinLibraryItem.objects.filter(is_public=True)

        if search:
            queryset = queryset.filter(name__icontains=search)

        queryset = queryset.distinct()
        if sort_by in {"popular", "hot", "usage"}:
            queryset = queryset.order_by("-usage_count", "-created_at")
        else:
            queryset = queryset.order_by("-created_at")

        return Response(
            {"skins": _serialize_skin_list(request, queryset)},
            status=status.HTTP_200_OK,
        )


class SkinDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, skin_id: str):
        skin_uuid = _parse_skin_uuid(skin_id)
        if skin_uuid is None:
            return Response({"error": "Invalid skin id."}, status=status.HTTP_400_BAD_REQUEST)

        skin = SkinLibraryItem.objects.select_related("owner").filter(uuid=skin_uuid).first()
        if skin is None:
            return Response({"error": "Skin not found."}, status=status.HTTP_404_NOT_FOUND)
        if skin.owner_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = SkinUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        changed_fields = []
        if "name" in serializer.validated_data:
            skin.name = serializer.validated_data["name"]
            changed_fields.append("name")
        if "description" in serializer.validated_data:
            skin.description = serializer.validated_data["description"]
            changed_fields.append("description")
        if "isPublic" in serializer.validated_data:
            skin.is_public = serializer.validated_data["isPublic"]
            changed_fields.append("is_public")
        changed_fields.append("updated_at")
        skin.save(update_fields=changed_fields)
        output = SkinLibrarySerializer(skin, context={"request": request})
        return Response(output.data, status=status.HTTP_200_OK)

    def delete(self, request, skin_id: str):
        skin_uuid = _parse_skin_uuid(skin_id)
        if skin_uuid is None:
            return Response({"error": "Invalid skin id."}, status=status.HTTP_400_BAD_REQUEST)

        skin = SkinLibraryItem.objects.select_related("owner").filter(uuid=skin_uuid).first()
        if skin is None:
            return Response({"error": "Skin not found."}, status=status.HTTP_404_NOT_FOUND)
        if skin.owner_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        GameProfile.objects.filter(bound_skin=skin).update(
            bound_skin=None,
            skin_url="",
            cape_url="",
        )
        skin.delete()
        return Response({}, status=status.HTTP_204_NO_CONTENT)


class ProfileBindSkinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = SkinBindSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        skin_uuid = _parse_skin_uuid(serializer.validated_data["skinId"])
        if skin_uuid is None:
            return Response({"error": "Invalid skin id."}, status=status.HTTP_400_BAD_REQUEST)
        skin = SkinLibraryItem.objects.select_related("owner").filter(uuid=skin_uuid).first()
        if skin is None:
            return Response({"error": "Skin not found."}, status=status.HTTP_404_NOT_FOUND)
        if not skin.is_public and skin.owner_id != request.user.id:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        profile.bound_skin = skin
        profile.skin_url = request.build_absolute_uri(skin.file.url)
        profile.save(update_fields=["bound_skin", "skin_url", "updated_at"])

        SkinLibraryItem.objects.filter(pk=skin.pk).update(usage_count=F("usage_count") + 1)
        skin.refresh_from_db(fields=["usage_count"])

        award_points(
            user=request.user,
            action=PointTransaction.ACTION_PROFILE_BIND,
            metadata={"skinId": skin.uuid.hex, "profileId": profile.uuid.hex},
        )
        if skin.owner_id != request.user.id:
            award_points(
                user=skin.owner,
                action=PointTransaction.ACTION_SKIN_USED,
                metadata={"skinId": skin.uuid.hex, "consumerUserId": str(request.user.id)},
            )

        return Response(
            {
                "profile": GameProfileSerializer(profile).data,
                "skin": SkinLibrarySerializer(skin, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class ProfileUnbindSkinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id: str):
        profile_uuid = _parse_profile_uuid(profile_id)
        if profile_uuid is None:
            return Response({"error": "Invalid profile id."}, status=status.HTTP_400_BAD_REQUEST)

        profile = GameProfile.objects.filter(uuid=profile_uuid).first()
        if profile is None:
            return Response({"error": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if profile.user_id != request.user.id and not request.user.is_staff:
            return Response({"error": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        profile.bound_skin = None
        profile.skin_url = ""
        profile.cape_url = ""
        profile.save(update_fields=["bound_skin", "skin_url", "cape_url", "updated_at"])
        return Response({"profile": GameProfileSerializer(profile).data}, status=status.HTTP_200_OK)
