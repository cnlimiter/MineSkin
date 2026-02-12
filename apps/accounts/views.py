import uuid

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import GameProfile
from .serializers import (
    GameProfileSerializer,
    ProfileTexturesUpdateSerializer,
    UserProgressSerializer,
)
from .services import progress_payload


class MyProfilesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profiles = GameProfile.objects.filter(user=request.user).order_by("name")
        serializer = GameProfileSerializer(profiles, many=True)
        return Response({"profiles": serializer.data}, status=status.HTTP_200_OK)


class ProfileTexturesUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, profile_id: str):
        try:
            profile_uuid = uuid.UUID(profile_id)
        except (ValueError, TypeError, AttributeError):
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
