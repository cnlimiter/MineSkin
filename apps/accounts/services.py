from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
import secrets

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.db import transaction
from django.utils import timezone

from .models import GameProfile, PointTransaction, UserProgress

User = get_user_model()
ACTION_DAILY_CHECKIN = "daily_checkin"


LEVEL_THRESHOLDS = {
    1: 0,
    2: 100,
    3: 300,
    4: 600,
    5: 1000,
}

LEVEL_NAMES = {
    1: "萌新",
    2: "冒险者",
    3: "建造者",
    4: "大师",
    5: "创世神",
}

POINT_RULES = {
    PointTransaction.ACTION_DAILY_LOGIN: {"points": 5, "daily_limit": 1},
    ACTION_DAILY_CHECKIN: {"points": 5, "daily_limit": 1},
    PointTransaction.ACTION_SKIN_UPLOAD: {"points": 10, "daily_limit": 3},
    PointTransaction.ACTION_PROFILE_BIND: {"points": 3, "daily_limit": 3},
    PointTransaction.ACTION_SKIN_USED: {"points": 2, "daily_limit": 5},
}

PROFILE_CREATE_LIMIT_BY_LEVEL = {
    1: 2,
    2: 3,
    3: 5,
    4: 8,
    5: 10,
}


@dataclass(frozen=True)
class AwardResult:
    granted: bool
    reason: str
    progress: UserProgress
    transaction: PointTransaction | None


def _resolve_level(points: int) -> int:
    level = 1
    for candidate, threshold in LEVEL_THRESHOLDS.items():
        if points >= threshold:
            level = candidate
    return level


def _next_level_threshold(level: int) -> int | None:
    for candidate in sorted(LEVEL_THRESHOLDS.keys()):
        if candidate > level:
            return LEVEL_THRESHOLDS[candidate]
    return None


def _profile_create_limit_for_level(level: int) -> int:
    if level in PROFILE_CREATE_LIMIT_BY_LEVEL:
        return PROFILE_CREATE_LIMIT_BY_LEVEL[level]
    if level < min(PROFILE_CREATE_LIMIT_BY_LEVEL):
        return PROFILE_CREATE_LIMIT_BY_LEVEL[min(PROFILE_CREATE_LIMIT_BY_LEVEL)]
    return PROFILE_CREATE_LIMIT_BY_LEVEL[max(PROFILE_CREATE_LIMIT_BY_LEVEL)]


def _profile_create_quota_for_user(user: User, *, level: int) -> tuple[int, int, int]:
    limit = _profile_create_limit_for_level(level)
    used = GameProfile.objects.filter(user=user).count()
    remaining = max(limit - used, 0)
    return limit, used, remaining


def get_or_create_progress(user: User) -> UserProgress:
    progress, _ = UserProgress.objects.get_or_create(user=user)
    return progress


def _skin_used_quota_count(user: User, day_bucket, metadata: dict) -> int:
    skin_id = str(metadata.get("skinId") or "").strip()
    consumer_user_id = str(metadata.get("consumerUserId") or "").strip()
    if not skin_id or not consumer_user_id:
        return 0
    return PointTransaction.objects.filter(
        user=user,
        action=PointTransaction.ACTION_SKIN_USED,
        day_bucket=day_bucket,
        metadata__skinId=skin_id,
        metadata__consumerUserId=consumer_user_id,
    ).count()


def _within_daily_limit(user: User, action: str, day_bucket, metadata: dict) -> bool:
    rule = POINT_RULES.get(action)
    if not rule:
        return True

    limit = int(rule["daily_limit"])
    if action == PointTransaction.ACTION_SKIN_USED:
        used = _skin_used_quota_count(user=user, day_bucket=day_bucket, metadata=metadata)
        return used < limit

    used = PointTransaction.objects.filter(
        user=user,
        action=action,
        day_bucket=day_bucket,
    ).count()
    return used < limit


def _apply_level_up_rewards(progress: UserProgress) -> None:
    next_level = _resolve_level(progress.points)
    if next_level <= progress.level:
        return

    for level in range(progress.level + 1, next_level + 1):
        reward = level * 10
        progress.points += reward
        PointTransaction.objects.create(
            user=progress.user,
            action=PointTransaction.ACTION_LEVEL_UP,
            points_delta=reward,
            day_bucket=timezone.localdate(),
            metadata={"level": level},
        )
    progress.level = _resolve_level(progress.points)


@transaction.atomic
def award_points(user: User, action: str, metadata: dict | None = None) -> AwardResult:
    metadata = metadata or {}
    progress = get_or_create_progress(user)
    day_bucket = timezone.localdate()

    if action == PointTransaction.ACTION_DAILY_LOGIN and progress.daily_login_awarded_on == day_bucket:
        return AwardResult(False, "daily_login_already_awarded", progress, None)

    if not _within_daily_limit(user=user, action=action, day_bucket=day_bucket, metadata=metadata):
        return AwardResult(False, "daily_limit_reached", progress, None)

    rule = POINT_RULES.get(action)
    if not rule:
        return AwardResult(False, "unsupported_action", progress, None)

    delta = int(rule["points"])
    tx = PointTransaction.objects.create(
        user=user,
        action=action,
        points_delta=delta,
        day_bucket=day_bucket,
        metadata=metadata,
    )
    progress.points += delta
    if action == PointTransaction.ACTION_DAILY_LOGIN:
        progress.daily_login_awarded_on = day_bucket

    _apply_level_up_rewards(progress)
    progress.level = _resolve_level(progress.points)
    progress.save(update_fields=["points", "level", "daily_login_awarded_on", "updated_at"])
    return AwardResult(True, "ok", progress, tx)


def progress_payload(user: User, history_limit: int = 100) -> dict:
    progress = get_or_create_progress(user)
    profile_limit, profile_used, profile_remaining = _profile_create_quota_for_user(
        user,
        level=progress.level,
    )
    next_threshold = _next_level_threshold(progress.level)
    current_threshold = LEVEL_THRESHOLDS.get(progress.level, 0)
    if next_threshold is None:
        progress_ratio = 1.0
    else:
        denominator = max(next_threshold - current_threshold, 1)
        progress_ratio = min(max((progress.points - current_threshold) / denominator, 0.0), 1.0)

    txs = (
        PointTransaction.objects.filter(user=user)
        .order_by("-created_at")[:history_limit]
    )
    return {
        "points": progress.points,
        "level": progress.level,
        "levelName": LEVEL_NAMES.get(progress.level, f"Lv.{progress.level}"),
        "nextLevelPoints": next_threshold,
        "progressPercent": int(progress_ratio * 100),
        "history": [
            {
                "action": tx.action,
                "pointsDelta": tx.points_delta,
                "metadata": tx.metadata,
                "createdAt": tx.created_at,
            }
            for tx in txs
        ],
        "rules": {
            "dailyLogin": POINT_RULES[PointTransaction.ACTION_DAILY_LOGIN],
            "dailyCheckin": POINT_RULES[ACTION_DAILY_CHECKIN],
            "skinUpload": POINT_RULES[PointTransaction.ACTION_SKIN_UPLOAD],
            "profileBind": POINT_RULES[PointTransaction.ACTION_PROFILE_BIND],
            "skinUsed": POINT_RULES[PointTransaction.ACTION_SKIN_USED],
            "profileCreationLimitByLevel": PROFILE_CREATE_LIMIT_BY_LEVEL,
            "profileCreationLimit": profile_limit,
            "profileCreationUsed": profile_used,
            "profileCreationRemaining": profile_remaining,
            "profileCreationLimitReached": profile_remaining <= 0,
        },
    }


def checkin_status_payload(user: User) -> dict:
    today = timezone.localdate()
    checked_days = list(
        PointTransaction.objects.filter(
            user=user,
            action=ACTION_DAILY_CHECKIN,
        )
        .order_by("-day_bucket")
        .values_list("day_bucket", flat=True)
    )
    checked_set = set(checked_days)
    signed_today = today in checked_set
    last_signed_on = checked_days[0] if checked_days else None

    streak_anchor = last_signed_on
    streak = 0
    cursor = streak_anchor
    while cursor and cursor in checked_set:
        streak += 1
        cursor = cursor - timedelta(days=1)

    return {
        "signedToday": signed_today,
        "streakDays": streak,
        "lastSignedOn": last_signed_on,
        "rule": POINT_RULES[ACTION_DAILY_CHECKIN],
    }


def perform_daily_checkin(user: User) -> dict:
    result = award_points(
        user=user,
        action=ACTION_DAILY_CHECKIN,
        metadata={"source": "manual_checkin"},
    )
    status = checkin_status_payload(user)
    return {
        "awarded": result.granted,
        "reason": result.reason,
        "pointsDelta": POINT_RULES[ACTION_DAILY_CHECKIN]["points"] if result.granted else 0,
        **status,
    }


def _generate_game_password() -> str:
    # 尽量避免用户手动自定义口令导致“全平台唯一”冲突；统一由系统生成并只展示一次。
    return secrets.token_urlsafe(18)


@transaction.atomic
def create_game_profile(
    *,
    user: User,
    name: str,
    role: str = GameProfile.ROLE_PLAYER,
    is_enabled: bool = True,
) -> tuple[GameProfile, str]:
    progress = get_or_create_progress(user)
    profile_limit, profile_used, _ = _profile_create_quota_for_user(user, level=progress.level)
    if profile_used >= profile_limit:
        raise ValueError(f"当前等级最多可创建 {profile_limit} 个游戏账号，请先提升等级。")

    # 默认账号：若该用户还没有任何 profile，则本次创建自动设为 default。
    is_default = profile_used == 0

    for _ in range(5):
        raw_password = _generate_game_password()
        profile = GameProfile(
            user=user,
            name=name,
            role=role,
            is_enabled=is_enabled,
            is_default=is_default,
        )
        profile.set_game_password(raw_password)
        try:
            profile.save()
        except IntegrityError:
            # 主要用于处理极低概率的口令指纹唯一性冲突。
            continue
        return profile, raw_password
    raise IntegrityError("Failed to create unique game password after retries.")


@transaction.atomic
def reset_game_profile_password(*, profile: GameProfile) -> str:
    for _ in range(5):
        raw_password = _generate_game_password()
        profile.set_game_password(raw_password)
        try:
            profile.save(update_fields=["game_password_hash", "game_password_fingerprint", "updated_at"])
        except IntegrityError:
            continue
        return raw_password
    raise IntegrityError("Failed to generate unique password after retries.")
