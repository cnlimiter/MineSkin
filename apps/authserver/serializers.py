from rest_framework import serializers


class AuthenticateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    profileId = serializers.CharField(required=False, allow_blank=False, max_length=64)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)
    requestUser = serializers.BooleanField(required=False, default=False)


class HasJoinedSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=16)
    serverId = serializers.CharField(required=False, allow_blank=False, max_length=255)
    ip = serializers.CharField(required=False, allow_blank=False, max_length=64)
    accessToken = serializers.CharField(required=False, allow_blank=False, max_length=256)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)

    def validate(self, attrs):
        if not attrs.get("accessToken") and not attrs.get("serverId"):
            raise serializers.ValidationError("Either accessToken or serverId must be provided.")
        return attrs


class RefreshSerializer(serializers.Serializer):
    accessToken = serializers.CharField(max_length=256)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)
    requestUser = serializers.BooleanField(required=False, default=False)


class ValidateSerializer(serializers.Serializer):
    accessToken = serializers.CharField(max_length=256)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)


class InvalidateSerializer(serializers.Serializer):
    accessToken = serializers.CharField(max_length=256)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)


class JoinSerializer(serializers.Serializer):
    accessToken = serializers.CharField(max_length=256)
    selectedProfile = serializers.CharField(max_length=64)
    serverId = serializers.CharField(max_length=255)
    clientToken = serializers.CharField(required=False, allow_blank=False, max_length=128)


class SignoutSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    profileId = serializers.CharField(required=False, allow_blank=False, max_length=64)
