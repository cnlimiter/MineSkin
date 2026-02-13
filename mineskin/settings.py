import os
import tomllib
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent


def load_env_file(file_path: Path) -> None:
    if not file_path.exists():
        return
    try:
        lines = file_path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return

    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if not key:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        os.environ.setdefault(key, value)


load_env_file(BASE_DIR / ".env")


def read_project_version(default: str = "0.0.0") -> str:
    pyproject_path = BASE_DIR / "pyproject.toml"
    if not pyproject_path.exists():
        return default
    try:
        data = tomllib.loads(pyproject_path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError):
        return default
    return str(data.get("project", {}).get("version", default))


def env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    value = os.getenv(name, default)
    return [item.strip() for item in value.split(",") if item.strip()]


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "replace-this-in-production")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost")

# 用于“游戏口令全平台唯一”指纹的 pepper（不要泄露）。
# 默认回退到 SECRET_KEY，避免必须配置。
GAME_PASSWORD_FINGERPRINT_PEPPER = os.getenv("GAME_PASSWORD_FINGERPRINT_PEPPER", "")


INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    "apps.users",
    "apps.accounts",
    "apps.authserver",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "mineskin.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "mineskin.wsgi.application"
ASGI_APPLICATION = "mineskin.asgi.application"


if os.getenv("DB_ENGINE", "sqlite").strip().lower() == "postgres":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("POSTGRES_DB", "mineskin"),
            "USER": os.getenv("POSTGRES_USER", "mineskin"),
            "PASSWORD": os.getenv("POSTGRES_PASSWORD", "mineskin"),
            "HOST": os.getenv("POSTGRES_HOST", "db"),
            "PORT": os.getenv("POSTGRES_PORT", "5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }


AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "zh-hans"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
CORS_ALLOW_CREDENTIALS = env_bool("CORS_ALLOW_CREDENTIALS", True)

# 解决前端（5173）直连后端（8000）时浏览器携带 Origin 导致的 CSRF 403。
# 说明：若你使用 Vite proxy（同源），通常不需要该项；但配置它不会影响同源场景。
CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS",
    "http://127.0.0.1:5173,http://localhost:5173",
)

REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
        "rest_framework.authentication.BasicAuthentication",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "ygg_auth": os.getenv("RATE_YGG_AUTH", "20/min"),
        "ygg_join": os.getenv("RATE_YGG_JOIN", "120/min"),
        "ygg_has_joined": os.getenv("RATE_YGG_HAS_JOINED", "300/min"),
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "MineSkin Yggdrasil API",
    "DESCRIPTION": "Quick-start implementation for Yggdrasil-compatible auth endpoints.",
    "VERSION": "0.1.0",
}

YGGDRASIL_ACCESS_TOKEN_TTL_HOURS = int(os.getenv("YGGDRASIL_ACCESS_TOKEN_TTL_HOURS", "24"))
YGGDRASIL_JOIN_TTL_SECONDS = int(os.getenv("YGGDRASIL_JOIN_TTL_SECONDS", "300"))
YGGDRASIL_TEXTURES_SIGN = env_bool("YGGDRASIL_TEXTURES_SIGN", False)
YGGDRASIL_TEXTURES_PRIVATE_KEY = os.getenv("YGGDRASIL_TEXTURES_PRIVATE_KEY", "")
YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH = os.getenv("YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH", "")
YGGDRASIL_TEXTURES_KEYS_DIR = os.getenv("YGGDRASIL_TEXTURES_KEYS_DIR", "")
YGGDRASIL_TEXTURES_ACTIVE_KEY_ID = os.getenv("YGGDRASIL_TEXTURES_ACTIVE_KEY_ID", "default")
YGGDRASIL_TEXTURES_PREVIOUS_KEY_IDS = env_list("YGGDRASIL_TEXTURES_PREVIOUS_KEY_IDS", "")

OIDC_CLIENT_ID = os.getenv("OIDC_CLIENT_ID", "")
OIDC_CLIENT_SECRET = os.getenv("OIDC_CLIENT_SECRET", "")
OIDC_SERVER_METADATA_URL = os.getenv("OIDC_SERVER_METADATA_URL", "")
OIDC_SCOPE = os.getenv("OIDC_SCOPE", "openid profile email")
OIDC_REDIRECT_URI = os.getenv("OIDC_REDIRECT_URI", "http://localhost:8000/api/oidc/callback")
OIDC_AUTO_LINK_BY_EMAIL = env_bool("OIDC_AUTO_LINK_BY_EMAIL", True)
OIDC_REQUIRE_VERIFIED_EMAIL = env_bool("OIDC_REQUIRE_VERIFIED_EMAIL", True)
OIDC_AUTO_CREATE_USER = env_bool("OIDC_AUTO_CREATE_USER", True)
OIDC_LOGOUT_REDIRECT_URL = os.getenv("OIDC_LOGOUT_REDIRECT_URL", "")
OIDC_FRONTEND_SUCCESS_URL = os.getenv("OIDC_FRONTEND_SUCCESS_URL", "")
OIDC_ALLOWED_REDIRECT_ORIGINS = env_list(
    "OIDC_ALLOWED_REDIRECT_ORIGINS",
    "http://127.0.0.1:5173,http://localhost:5173",
)
PROJECT_VERSION = read_project_version("0.1.0")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": "%(asctime)s %(levelname)s %(name)s %(message)s",
        }
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard",
        },
    },
    "loggers": {
        "security.audit": {
            "handlers": ["console"],
            "level": os.getenv("SECURITY_AUDIT_LOG_LEVEL", "INFO"),
            "propagate": False,
        },
    },
}
