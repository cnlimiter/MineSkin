import os
import tomllib
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent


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

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:3000")

REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
        "rest_framework.authentication.BasicAuthentication",
    ],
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
