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


class PointHistorySerializer(serializers.Serializer):
    action = serializers.CharField()
    pointsDelta = serializers.IntegerField()
    metadata = serializers.JSONField()
    createdAt = serializers.DateTimeField()


class UserProgressSerializer(serializers.Serializer):
    points = serializers.IntegerField()
    level = serializers.IntegerField()
    levelName = serializers.CharField()
    nextLevelPoints = serializers.IntegerField(allow_null=True)
    progressPercent = serializers.IntegerField()
    history = PointHistorySerializer(many=True)
    rules = serializers.JSONField()
