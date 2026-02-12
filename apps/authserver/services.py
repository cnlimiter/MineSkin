import hashlib
import secrets
import uuid
import base64
import json
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.core import signing
from django.utils import timezone

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from apps.accounts.models import GameProfile, YggdrasilToken


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _encrypt_client_token(client_token: str) -> str:
    return signing.dumps({"client_token": client_token}, salt="yggdrasil-client-token")


def _decrypt_client_token(client_token_encrypted: str) -> str | None:
    try:
        payload = signing.loads(client_token_encrypted, salt="yggdrasil-client-token")
    except signing.BadSignature:
        return None
    return payload.get("client_token")


def _resolve_client_token(token_record: YggdrasilToken) -> str | None:
    return _decrypt_client_token(token_record.client_token_encrypted)


def issue_tokens(profile: GameProfile, client_token: str | None = None) -> tuple[YggdrasilToken, str, str]:
    token_ttl_hours = settings.YGGDRASIL_ACCESS_TOKEN_TTL_HOURS
    actual_client_token = client_token or secrets.token_hex(16)
    access_token = secrets.token_urlsafe(32)

    token_record = YggdrasilToken.objects.create(
        profile=profile,
        access_token_hash=_hash_token(access_token),
        client_token_encrypted=_encrypt_client_token(actual_client_token),
        expires_at=timezone.now() + timedelta(hours=token_ttl_hours),
        joined_server_id=None,
        join_expires_at=None,
    )
    return token_record, access_token, actual_client_token


def validate_token(access_token: str, client_token: str | None = None) -> YggdrasilToken | None:
    token_hash = _hash_token(access_token)
    token_record = (
        YggdrasilToken.objects.select_related("profile", "profile__user")
        .filter(access_token_hash=token_hash, is_active=True, expires_at__gt=timezone.now())
        .first()
    )
    if token_record is None:
        return None

    actual_client_token = _resolve_client_token(token_record)
    if actual_client_token is None:
        return None
    if client_token and client_token != actual_client_token:
        return None
    return token_record


def revoke_profile_tokens(profile: GameProfile) -> None:
    YggdrasilToken.objects.filter(profile=profile, is_active=True).update(
        is_active=False,
        joined_server_id=None,
        join_expires_at=None,
    )


def refresh_token(access_token: str, client_token: str | None = None) -> tuple[YggdrasilToken, str, str] | None:
    token_record = validate_token(access_token=access_token, client_token=client_token)
    if token_record is None:
        return None

    actual_client_token = _resolve_client_token(token_record)
    if actual_client_token is None:
        return None

    token_record.is_active = False
    token_record.joined_server_id = None
    token_record.join_expires_at = None
    token_record.save(update_fields=["is_active", "joined_server_id", "join_expires_at", "updated_at"])
    return issue_tokens(profile=token_record.profile, client_token=actual_client_token)


def invalidate_token(access_token: str, client_token: str | None = None) -> bool:
    token_record = validate_token(access_token=access_token, client_token=client_token)
    if token_record is None:
        return False

    token_record.is_active = False
    token_record.joined_server_id = None
    token_record.join_expires_at = None
    token_record.save(update_fields=["is_active", "joined_server_id", "join_expires_at", "updated_at"])
    return True


def join_server(
    access_token: str,
    selected_profile: str,
    server_id: str,
    client_token: str | None = None,
) -> bool:
    token_record = validate_token(access_token=access_token, client_token=client_token)
    if token_record is None:
        return False

    normalized_profile = selected_profile.replace("-", "").lower()
    if token_record.profile.uuid.hex.lower() != normalized_profile:
        return False

    token_record.joined_server_id = server_id
    token_record.join_expires_at = timezone.now() + timedelta(
        seconds=settings.YGGDRASIL_JOIN_TTL_SECONDS
    )
    token_record.save(update_fields=["joined_server_id", "join_expires_at", "updated_at"])
    return True


def find_joined_profile(username: str, server_id: str) -> GameProfile | None:
    token_record = (
        YggdrasilToken.objects.select_related("profile")
        .filter(
            profile__name=username,
            is_active=True,
            expires_at__gt=timezone.now(),
            joined_server_id=server_id,
            join_expires_at__gt=timezone.now(),
        )
        .order_by("-updated_at")
        .first()
    )
    if token_record is None:
        return None
    return token_record.profile


def signout_user_tokens(user) -> None:
    YggdrasilToken.objects.filter(profile__user=user, is_active=True).update(
        is_active=False,
        joined_server_id=None,
        join_expires_at=None,
    )


def _build_textures_payload(profile: GameProfile) -> dict:
    textures = {}
    if profile.skin_url:
        textures["SKIN"] = {"url": profile.skin_url}
    if profile.cape_url:
        textures["CAPE"] = {"url": profile.cape_url}
    return {
        "timestamp": int(timezone.now().timestamp() * 1000),
        "profileId": profile.uuid.hex,
        "profileName": profile.name,
        "textures": textures,
    }


def _encode_textures_value(payload: dict) -> str:
    encoded = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return base64.b64encode(encoded).decode("ascii")


def _load_signing_key():
    pem = (settings.YGGDRASIL_TEXTURES_PRIVATE_KEY or "").strip()
    path = (settings.YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH or "").strip()
    if not pem and path:
        key_file = Path(path)
        if key_file.exists():
            pem = key_file.read_text(encoding="utf-8")
    if not pem:
        return None
    try:
        return serialization.load_pem_private_key(pem.encode("utf-8"), password=None)
    except ValueError:
        return None


def _sign_textures_value(value: str) -> str | None:
    signing_key = _load_signing_key()
    if signing_key is None:
        return None
    signature = signing_key.sign(
        value.encode("utf-8"),
        padding.PKCS1v15(),
        hashes.SHA1(),
    )
    return base64.b64encode(signature).decode("ascii")


def get_textures_public_key_pem() -> str | None:
    signing_key = _load_signing_key()
    if signing_key is None:
        return None
    public_key = signing_key.public_key()
    pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return pem.decode("utf-8")


def build_textures_properties(profile: GameProfile, require_signature: bool = False) -> list[dict[str, str]]:
    value = _encode_textures_value(_build_textures_payload(profile))
    prop = {"name": "textures", "value": value}
    if require_signature:
        signature = _sign_textures_value(value)
        if signature:
            prop["signature"] = signature
    return [prop]


def get_profile_by_uuid(profile_id: str) -> GameProfile | None:
    try:
        parsed_uuid = uuid.UUID(profile_id)
    except (ValueError, TypeError, AttributeError):
        return None
    return GameProfile.objects.filter(uuid=parsed_uuid).first()
