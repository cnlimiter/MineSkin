import uuid

from django.conf import settings
from django.db import models


class GameProfile(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="game_profiles",
    )
    name = models.CharField(max_length=16, unique=True, db_index=True)
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True, db_index=True)
    skin_url = models.URLField(max_length=1024, blank=True)
    cape_url = models.URLField(max_length=1024, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name}({self.user})"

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
