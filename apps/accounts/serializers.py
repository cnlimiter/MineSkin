import struct
import re

from rest_framework import serializers

from .models import GameProfile, SkinLibraryItem

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
MAX_SKIN_FILE_SIZE = 2 * 1024 * 1024
ALLOWED_DIMS = {(64, 64), (128, 128)}
MC_NAME_RE = re.compile(r"^[A-Za-z0-9_]{3,16}$")


class GameProfileSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="uuid.hex", read_only=True)
    role = serializers.CharField(read_only=True)
    isEnabled = serializers.BooleanField(source="is_enabled", read_only=True)
    isDefault = serializers.BooleanField(source="is_default", read_only=True)
    lastUsedAt = serializers.DateTimeField(source="last_used_at", read_only=True)
    skinUrl = serializers.CharField(source="skin_url", read_only=True)
    capeUrl = serializers.CharField(source="cape_url", read_only=True)
    boundSkinId = serializers.CharField(source="bound_skin.uuid.hex", read_only=True)
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = GameProfile
        fields = [
            "id",
            "name",
            "role",
            "isEnabled",
            "isDefault",
            "lastUsedAt",
            "skinUrl",
            "capeUrl",
            "boundSkinId",
            "updatedAt",
        ]


class GameProfileCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=16)

    def validate_name(self, value: str) -> str:
        value = (value or "").strip()
        if not MC_NAME_RE.fullmatch(value):
            raise serializers.ValidationError("游戏名称不符合 Minecraft 规范（3-16 位，字母/数字/下划线）。")
        if GameProfile.objects.filter(name=value).exists():
            raise serializers.ValidationError("该游戏名称已被占用。")
        return value


class GameProfileUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(required=False, max_length=16)

    def validate_name(self, value: str) -> str:
        value = (value or "").strip()
        if not MC_NAME_RE.fullmatch(value):
            raise serializers.ValidationError("游戏名称不符合 Minecraft 规范（3-16 位，字母/数字/下划线）。")
        current: GameProfile | None = self.context.get("profile")
        if current is not None and current.name == value:
            return value
        if GameProfile.objects.filter(name=value).exists():
            raise serializers.ValidationError("该游戏名称已被占用。")
        return value

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("至少需要提供一个可更新字段。")
        return attrs


class ConfirmSerializer(serializers.Serializer):
    confirm = serializers.BooleanField()


class ProfileTexturesUpdateSerializer(serializers.Serializer):
    skinUrl = serializers.URLField(required=False, allow_blank=True, max_length=1024)
    capeUrl = serializers.URLField(required=False, allow_blank=True, max_length=1024)

    def validate(self, attrs):
        if "skinUrl" not in attrs and "capeUrl" not in attrs:
            raise serializers.ValidationError("At least one of skinUrl or capeUrl is required.")
        return attrs


def _parse_png_dimensions(file_obj):
    original_position = file_obj.tell() if hasattr(file_obj, "tell") else None
    try:
        header = file_obj.read(24)
    finally:
        if original_position is not None:
            file_obj.seek(original_position)

    if len(header) < 24 or not header.startswith(PNG_SIGNATURE):
        raise serializers.ValidationError("仅支持 PNG 格式。")

    if header[12:16] != b"IHDR":
        raise serializers.ValidationError("PNG 文件头无效。")

    width = struct.unpack(">I", header[16:20])[0]
    height = struct.unpack(">I", header[20:24])[0]
    if (width, height) not in ALLOWED_DIMS:
        raise serializers.ValidationError("皮肤尺寸仅支持 64x64 或 128x128。")
    return width, height


class SkinLibrarySerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="uuid.hex", read_only=True)
    ownerName = serializers.CharField(source="owner.username", read_only=True)
    isPublic = serializers.BooleanField(source="is_public", read_only=True)
    usageCount = serializers.IntegerField(source="usage_count", read_only=True)
    imageUrl = serializers.SerializerMethodField()
    fileSize = serializers.IntegerField(source="file_size", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = SkinLibraryItem
        fields = [
            "id",
            "name",
            "description",
            "ownerName",
            "isPublic",
            "usageCount",
            "width",
            "height",
            "fileSize",
            "imageUrl",
            "createdAt",
            "updatedAt",
        ]

    def get_imageUrl(self, obj):
        request = self.context.get("request")
        if not obj.file:
            return ""
        url = obj.file.url
        if request:
            return request.build_absolute_uri(url)
        return url


class SkinUploadSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=64)
    description = serializers.CharField(required=False, allow_blank=True, max_length=255)
    isPublic = serializers.BooleanField(required=False, default=False)
    file = serializers.FileField()

    def validate_file(self, value):
        if value.size > MAX_SKIN_FILE_SIZE:
            raise serializers.ValidationError("文件大小不能超过 2MB。")
        width, height = _parse_png_dimensions(value)
        setattr(value, "_parsed_width", width)
        setattr(value, "_parsed_height", height)
        return value


class SkinUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(required=False, max_length=64)
    description = serializers.CharField(required=False, allow_blank=True, max_length=255)
    isPublic = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("至少需要一个可更新字段。")
        return attrs


class SkinBindSerializer(serializers.Serializer):
    skinId = serializers.CharField(max_length=32)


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
