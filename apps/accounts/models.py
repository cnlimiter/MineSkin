import uuid
import hashlib
import hmac

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.db.models import Q
from django.utils import timezone


class GameProfile(models.Model):
    ROLE_PLAYER = "player"
    ROLE_SKIN_CREATOR = "skin_creator"
    ROLE_ADMIN = "admin"
    ROLE_RESTRICTED = "restricted"

    ROLE_CHOICES = [
        (ROLE_PLAYER, "Player"),
        (ROLE_SKIN_CREATOR, "Skin creator"),
        (ROLE_ADMIN, "Admin"),
        (ROLE_RESTRICTED, "Restricted"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="game_profiles",
    )
    name = models.CharField(max_length=16, unique=True, db_index=True)
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True, db_index=True)
    role = models.CharField(max_length=32, choices=ROLE_CHOICES, default=ROLE_PLAYER, db_index=True)
    is_enabled = models.BooleanField(default=True, db_index=True)
    is_default = models.BooleanField(default=False, db_index=True)
    game_password_hash = models.CharField(max_length=255, blank=True)
    # 全平台唯一性约束：指纹是确定性的（带 pepper 的 HMAC），用于唯一索引；真正校验仍使用哈希。
    game_password_fingerprint = models.CharField(max_length=64, blank=True, null=True, unique=True, db_index=True)
    last_used_at = models.DateTimeField(blank=True, null=True, db_index=True)
    skin_url = models.URLField(max_length=1024, blank=True)
    cape_url = models.URLField(max_length=1024, blank=True)
    bound_skin = models.ForeignKey(
        "SkinLibraryItem",
        on_delete=models.SET_NULL,
        related_name="bound_profiles",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(is_default=True),
                name="uniq_default_game_profile_per_user",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name}({self.user})"

    @staticmethod
    def _password_fingerprint(raw_password: str) -> str:
        pepper = (getattr(settings, "GAME_PASSWORD_FINGERPRINT_PEPPER", "") or settings.SECRET_KEY).encode("utf-8")
        msg = (raw_password or "").encode("utf-8")
        return hmac.new(pepper, msg, hashlib.sha256).hexdigest()

    @property
    def can_login(self) -> bool:
        return bool(self.is_enabled and self.role != self.ROLE_RESTRICTED)

    def set_game_password(self, raw_password: str) -> None:
        self.game_password_hash = make_password(raw_password)
        self.game_password_fingerprint = self._password_fingerprint(raw_password)

    def check_game_password(self, raw_password: str) -> bool:
        if not self.game_password_hash:
            return False
        return check_password(raw_password, self.game_password_hash)

    def as_yggdrasil_profile(self) -> dict[str, str]:
        return {"id": self.uuid.hex, "name": self.name}


class YggdrasilToken(models.Model):
    profile = models.ForeignKey(
        GameProfile,
        on_delete=models.CASCADE,
        related_name="tokens",
    )
    access_token_hash = models.CharField(max_length=64, db_index=True)
    client_token_encrypted = models.TextField()
    expires_at = models.DateTimeField(db_index=True)
    joined_server_id = models.CharField(max_length=255, blank=True, null=True, db_index=True)
    join_expires_at = models.DateTimeField(blank=True, null=True, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["profile", "is_active"], name="idx_profile_active_token"),
            models.Index(fields=["joined_server_id", "join_expires_at"], name="idx_join_server_exp"),
        ]

    def __str__(self) -> str:
        return f"token:{self.profile_id}:{self.is_active}"


class UserProgress(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="progress",
    )
    points = models.PositiveIntegerField(default=0)
    level = models.PositiveSmallIntegerField(default=1)
    daily_login_awarded_on = models.DateField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["level"], name="idx_progress_level"),
            models.Index(fields=["points"], name="idx_progress_points"),
        ]

    def __str__(self) -> str:
        return f"progress:{self.user_id}:L{self.level}:{self.points}"


class PointTransaction(models.Model):
    ACTION_DAILY_LOGIN = "daily_login"
    ACTION_SKIN_UPLOAD = "skin_upload"
    ACTION_PROFILE_BIND = "profile_bind"
    ACTION_SKIN_USED = "skin_used"
    ACTION_LEVEL_UP = "level_up"

    ACTION_CHOICES = [
        (ACTION_DAILY_LOGIN, "Daily login"),
        (ACTION_SKIN_UPLOAD, "Skin upload"),
        (ACTION_PROFILE_BIND, "Profile bind"),
        (ACTION_SKIN_USED, "Skin used"),
        (ACTION_LEVEL_UP, "Level up"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="point_transactions",
    )
    action = models.CharField(max_length=32, choices=ACTION_CHOICES, db_index=True)
    points_delta = models.IntegerField()
    day_bucket = models.DateField(default=timezone.localdate, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "action", "day_bucket"], name="idx_points_daily_action"),
        ]

    def __str__(self) -> str:
        return f"points:{self.user_id}:{self.action}:{self.points_delta}"


class SkinLibraryItem(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="skin_items",
    )
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True, db_index=True)
    name = models.CharField(max_length=64, db_index=True)
    description = models.CharField(max_length=255, blank=True)
    file = models.FileField(upload_to="skins/%Y/%m")
    file_size = models.PositiveIntegerField(default=0)
    width = models.PositiveIntegerField(default=64)
    height = models.PositiveIntegerField(default=64)
    is_public = models.BooleanField(default=False, db_index=True)
    usage_count = models.PositiveIntegerField(default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["owner", "is_public"], name="idx_skin_owner_public"),
            models.Index(fields=["-usage_count"], name="idx_skin_usage_desc"),
        ]

    def __str__(self) -> str:
        return f"skin:{self.uuid.hex}:{self.owner_id}:{self.name}"
