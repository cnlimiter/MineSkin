from rest_framework import serializers

from .models import GameProfile


class GameProfileSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="uuid.hex", read_only=True)
    skinUrl = serializers.CharField(source="skin_url", read_only=True)
    capeUrl = serializers.CharField(source="cape_url", read_only=True)
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = GameProfile
        fields = ["id", "name", "skinUrl", "capeUrl", "updatedAt"]


class ProfileTexturesUpdateSerializer(serializers.Serializer):
    skinUrl = serializers.URLField(required=False, allow_blank=True, max_length=1024)
    capeUrl = serializers.URLField(required=False, allow_blank=True, max_length=1024)

    def validate(self, attrs):
        if "skinUrl" not in attrs and "capeUrl" not in attrs:
            raise serializers.ValidationError("At least one of skinUrl or capeUrl is required.")
        return attrs
