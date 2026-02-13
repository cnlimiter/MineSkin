from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.http import HttpResponseRedirect
from django.urls import reverse
from django.test import override_settings
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from apps.accounts.models import GameProfile, PointTransaction, UserProgress, YggdrasilToken
from datetime import timedelta
from .models import OIDCIdentity, UserProfile


@override_settings(
    OIDC_CLIENT_ID="",
    OIDC_CLIENT_SECRET="",
    OIDC_SERVER_METADATA_URL="",
    OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
    OIDC_FRONTEND_SUCCESS_URL="",
    OIDC_ALLOWED_REDIRECT_ORIGINS=["http://localhost:5173", "http://127.0.0.1:5173"],
)
class OIDCTests(APITestCase):
    def test_login_returns_503_when_oidc_not_configured(self):
        response = self.client.get(reverse("oidc-login"))
        self.assertEqual(response.status_code, 503)

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
    )
    @patch("apps.users.views._build_oidc_client")
    def test_login_stores_next_url_for_callback(self, build_client):
        mock_client = MagicMock()
        mock_client.authorize_redirect.return_value = HttpResponseRedirect("https://issuer.example.com/auth")
        build_client.return_value = mock_client

        self.client.get(reverse("oidc-login"), {"next": "http://localhost:5173/auth/callback"})
        self.assertEqual(self.client.session.get("oidc_login_next"), "http://localhost:5173/auth/callback")

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
        OIDC_ALLOWED_REDIRECT_ORIGINS=["http://localhost:5173"],
    )
    @patch("apps.users.views._build_oidc_client")
    def test_login_rejects_unsafe_next_url(self, build_client):
        mock_client = MagicMock()
        mock_client.authorize_redirect.return_value = HttpResponseRedirect("https://issuer.example.com/auth")
        build_client.return_value = mock_client

        self.client.get(reverse("oidc-login"), {"next": "https://evil.example.com/callback"})
        self.assertIsNone(self.client.session.get("oidc_login_next"))

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
    )
    def test_callback_handles_provider_error(self):
        response = self.client.get(
            reverse("oidc-callback"),
            {"error": "access_denied", "error_description": "user denied"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["errorCode"], "access_denied")

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
    )
    @patch("apps.users.views._build_oidc_client")
    def test_callback_creates_new_user_and_identity(self, build_client):
        mock_client = MagicMock()
        mock_client.authorize_access_token.return_value = {
            "userinfo": {
                "iss": "https://issuer.example.com",
                "sub": "oidc-sub-1",
                "email": "new-user@example.com",
                "email_verified": True,
                "preferred_username": "new_oidc_user",
                "authSources": ["github", "microsoft"],
            }
        }
        build_client.return_value = mock_client

        response = self.client.get(reverse("oidc-callback"))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["binding"]["createdUser"])
        self.assertFalse(response.data["binding"]["linkedByEmail"])
        self.assertEqual(response.data["authSources"], ["github", "microsoft"])
        self.assertEqual(get_user_model().objects.count(), 1)
        user = get_user_model().objects.get(username="new_oidc_user")
        progress = UserProgress.objects.get(user=user)
        self.assertEqual(progress.points, 5)
        self.assertEqual(progress.level, 1)
        self.assertEqual(
            PointTransaction.objects.filter(
                user=user,
                action=PointTransaction.ACTION_DAILY_LOGIN,
            ).count(),
            1,
        )

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
    )
    @patch("apps.users.views._build_oidc_client")
    def test_callback_daily_login_points_only_once_per_day(self, build_client):
        mock_client = MagicMock()
        mock_client.authorize_access_token.return_value = {
            "userinfo": {
                "iss": "https://issuer.example.com",
                "sub": "oidc-sub-once",
                "email": "once@example.com",
                "email_verified": True,
                "preferred_username": "daily_once_user",
            }
        }
        build_client.return_value = mock_client

        first = self.client.get(reverse("oidc-callback"))
        second = self.client.get(reverse("oidc-callback"))

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)

        user = get_user_model().objects.get(username="daily_once_user")
        progress = UserProgress.objects.get(user=user)
        self.assertEqual(progress.points, 5)
        self.assertEqual(
            PointTransaction.objects.filter(
                user=user,
                action=PointTransaction.ACTION_DAILY_LOGIN,
            ).count(),
            1,
        )

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
        OIDC_AUTO_LINK_BY_EMAIL=True,
        OIDC_REQUIRE_VERIFIED_EMAIL=True,
    )
    @patch("apps.users.views._build_oidc_client")
    def test_callback_links_existing_user_by_verified_email(self, build_client):
        existing_user = get_user_model().objects.create_user(
            username="local_user",
            email="link-me@example.com",
            password="pwd12345678",
        )

        mock_client = MagicMock()
        mock_client.authorize_access_token.return_value = {
            "userinfo": {
                "iss": "https://issuer.example.com",
                "sub": "oidc-sub-2",
                "email": "link-me@example.com",
                "email_verified": True,
                "preferred_username": "oidc_should_not_create",
            }
        }
        build_client.return_value = mock_client

        response = self.client.get(reverse("oidc-callback"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["id"], existing_user.id)
        self.assertFalse(response.data["binding"]["createdUser"])
        self.assertTrue(response.data["binding"]["linkedByEmail"])
        self.assertEqual(get_user_model().objects.count(), 1)

    @override_settings(
        OIDC_CLIENT_ID="client-id",
        OIDC_CLIENT_SECRET="secret",
        OIDC_SERVER_METADATA_URL="https://issuer.example.com/.well-known/openid-configuration",
        OIDC_REDIRECT_URI="http://testserver/api/oidc/callback",
        OIDC_AUTO_LINK_BY_EMAIL=False,
        OIDC_AUTO_CREATE_USER=False,
    )
    @patch("apps.users.views._build_oidc_client")
    def test_callback_returns_403_when_auto_create_disabled(self, build_client):
        mock_client = MagicMock()
        mock_client.authorize_access_token.return_value = {
            "userinfo": {
                "iss": "https://issuer.example.com",
                "sub": "oidc-sub-3",
                "email": "new-user@example.com",
                "email_verified": True,
            }
        }
        build_client.return_value = mock_client

        response = self.client.get(reverse("oidc-callback"))
        self.assertEqual(response.status_code, 403)

    def test_session_endpoint_requires_authentication(self):
        response = self.client.get(reverse("oidc-session"))
        self.assertEqual(response.status_code, 401)
        self.assertFalse(response.data["authenticated"])

    def test_session_endpoint_sets_csrf_cookie(self):
        self.client.force_login(
            get_user_model().objects.create_user(
                username="csrf_user",
                email="csrf@example.com",
                password="pwd12345678",
            )
        )
        response = self.client.get(reverse("oidc-session"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("csrftoken", response.cookies)
        self.assertIn("profile", response.data)
        self.assertIn("authSources", response.data)

    def test_session_endpoint_returns_auth_sources_from_session(self):
        user = get_user_model().objects.create_user(
            username="source_user",
            email="source@example.com",
            password="pwd12345678",
        )
        self.client.force_login(user)
        session = self.client.session
        session["oidc_auth_sources"] = ["GitHub", "microsoft"]
        session.save()

        response = self.client.get(reverse("oidc-session"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["authSources"], ["github", "microsoft"])

    def test_session_endpoint_fallbacks_auth_source_from_issuer(self):
        user = get_user_model().objects.create_user(
            username="issuer_user",
            email="issuer@example.com",
            password="pwd12345678",
        )
        OIDCIdentity.objects.create(
            user=user,
            issuer="https://login.microsoftonline.com/common/v2.0",
            subject="issuer-sub-1",
            email=user.email,
        )
        self.client.force_login(user)

        response = self.client.get(reverse("oidc-session"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["authSources"], ["microsoft"])

    def test_profile_endpoint_supports_nickname_and_avatar(self):
        user = get_user_model().objects.create_user(
            username="profile_user",
            email="profile@example.com",
            password="pwd12345678",
        )
        self.client.force_login(user)

        avatar = SimpleUploadedFile(
            "avatar.png",
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR",
            content_type="image/png",
        )
        patch_resp = self.client.patch(
            reverse("oidc-profile"),
            {"nickname": "新昵称", "avatar": avatar},
            format="multipart",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.data["nickname"], "新昵称")
        self.assertTrue(patch_resp.data["avatarUrl"])

        get_resp = self.client.get(reverse("oidc-profile"))
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.data["nickname"], "新昵称")
        self.assertTrue(get_resp.data["avatarUrl"])
        self.assertTrue(UserProfile.objects.filter(user=user).exists())

    def test_logout_cleans_session_and_tokens(self):
        user = get_user_model().objects.create_user(
            username="logout_user",
            email="logout@example.com",
            password="pwd12345678",
        )
        profile = GameProfile.objects.create(user=user, name="LogoutUser")
        YggdrasilToken.objects.create(
            profile=profile,
            access_token_hash="hash",
            client_token_encrypted="enc",
            expires_at=timezone.now() + timedelta(days=1),
            is_active=True,
        )

        self.client.force_login(user)
        response = self.client.post(reverse("oidc-logout"))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["loggedOut"])
        self.assertEqual(YggdrasilToken.objects.filter(profile=profile, is_active=True).count(), 0)
