import hashlib
import secrets
import uuid
import base64
import json
import logging
import re
from datetime import timedelta
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core import signing
from django.utils import timezone

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from apps.accounts.models import GameProfile, YggdrasilToken

security_audit_logger = logging.getLogger("security.audit")
KEY_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]+$")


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
        .filter(
            access_token_hash=token_hash,
            is_active=True,
            expires_at__gt=timezone.now(),
            profile__is_enabled=True,
        )
        .exclude(profile__role=GameProfile.ROLE_RESTRICTED)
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
            profile__is_enabled=True,
            is_active=True,
            expires_at__gt=timezone.now(),
            joined_server_id=server_id,
            join_expires_at__gt=timezone.now(),
        )
        .exclude(profile__role=GameProfile.ROLE_RESTRICTED)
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


def _load_private_key_from_pem(pem: str):
    if not pem:
        return None
    try:
        return serialization.load_pem_private_key(pem.encode("utf-8"), password=None)
    except (ValueError, TypeError):
        return None


def _read_key_file(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return ""


def _valid_key_id(key_id: str) -> bool:
    return bool(KEY_ID_PATTERN.fullmatch(key_id))


def _load_inline_or_path_signing_key():
    pem = (settings.YGGDRASIL_TEXTURES_PRIVATE_KEY or "").strip()
    path = (settings.YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH or "").strip()
    if not pem and path:
        pem = _read_key_file(Path(path))
    return _load_private_key_from_pem(pem)


def _load_signing_key_by_id(key_id: str):
    keys_dir = (settings.YGGDRASIL_TEXTURES_KEYS_DIR or "").strip()
    if not keys_dir or not key_id or not _valid_key_id(key_id):
        return None
    key_path = Path(keys_dir) / f"{key_id}.pem"
    if not key_path.exists():
        return None
    return _load_private_key_from_pem(_read_key_file(key_path))


def _active_signing_key_id() -> str:
    return (settings.YGGDRASIL_TEXTURES_ACTIVE_KEY_ID or "").strip() or "default"


def _load_active_signing_key() -> tuple[str | None, Any | None]:
    active_key_id = _active_signing_key_id()

    signing_key = _load_inline_or_path_signing_key()
    if signing_key is not None:
        return active_key_id, signing_key

    signing_key = _load_signing_key_by_id(active_key_id)
    if signing_key is not None:
        return active_key_id, signing_key

    return None, None


def _load_previous_signing_keys(active_key_id: str | None) -> list[tuple[str, Any]]:
    previous_keys: list[tuple[str, Any]] = []
    seen: set[str] = set()
    for raw_key_id in settings.YGGDRASIL_TEXTURES_PREVIOUS_KEY_IDS:
        key_id = (raw_key_id or "").strip()
        if not key_id or key_id == active_key_id or key_id in seen:
            continue
        seen.add(key_id)
        signing_key = _load_signing_key_by_id(key_id)
        if signing_key is not None:
            previous_keys.append((key_id, signing_key))
    return previous_keys


def _public_key_pem(signing_key) -> str:
    public_key = signing_key.public_key()
    pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return pem.decode("utf-8")


def _sign_textures_value(value: str) -> str | None:
    active_key_id, signing_key = _load_active_signing_key()
    if signing_key is None:
        security_audit_logger.warning(
            "event=ygg_textures_sign_skipped reason=missing_signing_key"
        )
        return None
    try:
        signature = signing_key.sign(
            value.encode("utf-8"),
            padding.PKCS1v15(),
            hashes.SHA1(),
        )
    except Exception:
        security_audit_logger.warning(
            "event=ygg_textures_sign_failed key_id=%s reason=sign_error",
            active_key_id or "",
        )
        return None
    return base64.b64encode(signature).decode("ascii")


def get_textures_public_key_pem() -> str | None:
    _, signing_key = _load_active_signing_key()
    if signing_key is None:
        return None
    return _public_key_pem(signing_key)


def get_textures_public_key_bundle() -> dict[str, Any]:
    active_key_id, active_signing_key = _load_active_signing_key()
    if active_signing_key is None:
        return {
            "available": False,
            "algorithm": "SHA1withRSA",
            "publicKey": "",
            "keyId": "",
            "previousPublicKeys": [],
        }

    previous_public_keys = [
        {
            "keyId": key_id,
            "publicKey": _public_key_pem(signing_key),
        }
        for key_id, signing_key in _load_previous_signing_keys(active_key_id)
    ]
    return {
        "available": True,
        "algorithm": "SHA1withRSA",
        "publicKey": _public_key_pem(active_signing_key),
        "keyId": active_key_id or "",
        "previousPublicKeys": previous_public_keys,
    }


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
