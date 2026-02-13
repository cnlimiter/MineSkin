import uuid
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import override_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.test import APITestCase

from apps.accounts.models import GameProfile, YggdrasilToken


class YggdrasilAuthTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="demo_user",
            password="demo_password_123",
        )

    @staticmethod
    def _generate_private_key_pem() -> str:
        private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        return private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        ).decode("utf-8")

    def test_authenticate_success(self):
        response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
                "requestUser": True,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("accessToken", response.data)
        self.assertIn("selectedProfile", response.data)

    def test_healthz_endpoint(self):
        response = self.client.get("/api/healthz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")

    def test_authenticate_invalid_credentials_error_shape(self):
        response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "wrong-password",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"], "ForbiddenOperationException")
        self.assertIn("errorMessage", response.data)
        self.assertEqual(response.data["cause"], "UserMigratedException")

    def test_refresh_validate_invalidate_flow(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]

        validate_response = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(validate_response.status_code, 204)

        refresh_response = self.client.post(
            reverse("yggdrasil-refresh"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(refresh_response.status_code, 200)
        refreshed_access_token = refresh_response.data["accessToken"]

        invalidate_response = self.client.post(
            reverse("yggdrasil-invalidate"),
            {"accessToken": refreshed_access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(invalidate_response.status_code, 204)

        invalid_after_invalidate = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": refreshed_access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(invalid_after_invalidate.status_code, 403)

    def test_refresh_invalid_token_error_shape(self):
        response = self.client.post(
            reverse("yggdrasil-refresh"),
            {"accessToken": "invalid-token", "clientToken": "invalid-client"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"], "ForbiddenOperationException")
        self.assertEqual(response.data["cause"], "TokenExpiredException")

    def test_join_and_has_joined_by_server_id(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]
        profile_id = auth_response.data["selectedProfile"]["id"]
        profile_name = auth_response.data["selectedProfile"]["name"]

        join_response = self.client.post(
            reverse("yggdrasil-join"),
            {
                "accessToken": access_token,
                "clientToken": client_token,
                "selectedProfile": profile_id,
                "serverId": "server-hash-123",
            },
            format="json",
        )
        self.assertEqual(join_response.status_code, 204)

        has_joined_response = self.client.get(
            reverse("yggdrasil-has-joined"),
            {
                "username": profile_name,
                "serverId": "server-hash-123",
            },
        )
        self.assertEqual(has_joined_response.status_code, 200)
        self.assertEqual(has_joined_response.data["id"], profile_id)

    def test_join_with_wrong_profile_error_shape(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]

        wrong_profile = "0" * 32
        join_response = self.client.post(
            reverse("yggdrasil-join"),
            {
                "accessToken": access_token,
                "clientToken": client_token,
                "selectedProfile": wrong_profile,
                "serverId": "server-hash-123",
            },
            format="json",
        )
        self.assertEqual(join_response.status_code, 403)
        self.assertEqual(join_response.data["error"], "ForbiddenOperationException")
        self.assertEqual(join_response.data["cause"], "InvalidProfileException")

    def test_has_joined_returns_204_when_join_expired(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]
        profile_id = auth_response.data["selectedProfile"]["id"]
        profile_name = auth_response.data["selectedProfile"]["name"]

        join_response = self.client.post(
            reverse("yggdrasil-join"),
            {
                "accessToken": access_token,
                "clientToken": client_token,
                "selectedProfile": profile_id,
                "serverId": "server-expired-test",
            },
            format="json",
        )
        self.assertEqual(join_response.status_code, 204)

        token_obj = YggdrasilToken.objects.filter(profile__name=profile_name, is_active=True).first()
        token_obj.join_expires_at = timezone.now() - timedelta(seconds=1)
        token_obj.save(update_fields=["join_expires_at", "updated_at"])

        has_joined_response = self.client.get(
            reverse("yggdrasil-has-joined"),
            {
                "username": profile_name,
                "serverId": "server-expired-test",
            },
        )
        self.assertEqual(has_joined_response.status_code, 204)

    def test_signout_revokes_all_user_tokens(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]

        signout_response = self.client.post(
            reverse("yggdrasil-signout"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(signout_response.status_code, 204)

        validate_response = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(validate_response.status_code, 403)

    def test_session_minecraft_alias_paths(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]
        profile_id = auth_response.data["selectedProfile"]["id"]
        profile_name = auth_response.data["selectedProfile"]["name"]

        join_response = self.client.post(
            "/session/minecraft/join",
            {
                "accessToken": access_token,
                "clientToken": client_token,
                "selectedProfile": profile_id,
                "serverId": "session-server-1",
            },
            format="json",
        )
        self.assertEqual(join_response.status_code, 204)

        has_joined_response = self.client.get(
            "/session/minecraft/hasJoined",
            {
                "username": profile_name,
                "serverId": "session-server-1",
                "ip": "127.0.0.1",
            },
        )
        self.assertEqual(has_joined_response.status_code, 200)
        self.assertEqual(has_joined_response.data["id"], profile_id)

    def test_sessionserver_legacy_alias_path(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]
        profile_id = auth_response.data["selectedProfile"]["id"]
        profile_name = auth_response.data["selectedProfile"]["name"]

        join_response = self.client.post(
            "/sessionserver/session/minecraft/join",
            {
                "accessToken": access_token,
                "clientToken": client_token,
                "selectedProfile": profile_id,
                "serverId": "legacy-session-server",
            },
            format="json",
        )
        self.assertEqual(join_response.status_code, 204)

        has_joined_response = self.client.get(
            "/sessionserver/session/minecraft/hasJoined",
            {
                "username": profile_name,
                "serverId": "legacy-session-server",
            },
        )
        self.assertEqual(has_joined_response.status_code, 200)

    def test_session_profile_alias_paths(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        profile_id = auth_response.data["selectedProfile"]["id"]
        profile_name = auth_response.data["selectedProfile"]["name"]

        profile_response = self.client.get(
            f"/session/minecraft/profile/{profile_id}",
            {"unsigned": "false"},
        )
        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(profile_response.data["id"], profile_id)
        self.assertEqual(profile_response.data["name"], profile_name)

        legacy_profile_response = self.client.get(
            f"/sessionserver/session/minecraft/profile/{profile_id}"
        )
        self.assertEqual(legacy_profile_response.status_code, 200)

    def test_session_profile_contains_textures_property(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        profile_id = auth_response.data["selectedProfile"]["id"]

        profile = GameProfile.objects.get(uuid=uuid.UUID(hex=profile_id))
        profile.skin_url = "https://example.com/skin.png"
        profile.cape_url = "https://example.com/cape.png"
        profile.save(update_fields=["skin_url", "cape_url", "updated_at"])

        profile_response = self.client.get(f"/session/minecraft/profile/{profile_id}")
        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(len(profile_response.data["properties"]), 1)
        self.assertEqual(profile_response.data["properties"][0]["name"], "textures")
        self.assertIn("value", profile_response.data["properties"][0])
        self.assertNotIn("signature", profile_response.data["properties"][0])

    @override_settings(YGGDRASIL_TEXTURES_SIGN=True)
    def test_session_profile_signed_textures_when_unsigned_false(self):
        private_key_pem = self._generate_private_key_pem()

        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        profile_id = auth_response.data["selectedProfile"]["id"]

        profile = GameProfile.objects.get(uuid=uuid.UUID(hex=profile_id))
        profile.skin_url = "https://example.com/skin-signed.png"
        profile.save(update_fields=["skin_url", "updated_at"])

        with override_settings(YGGDRASIL_TEXTURES_PRIVATE_KEY=private_key_pem):
            profile_response = self.client.get(
                f"/session/minecraft/profile/{profile_id}",
                {"unsigned": "false"},
            )

        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(profile_response.data["properties"][0]["name"], "textures")
        self.assertIn("signature", profile_response.data["properties"][0])

    @override_settings(YGGDRASIL_TEXTURES_SIGN=True)
    def test_session_profile_signed_textures_with_key_dir_active_key(self):
        active_key_pem = self._generate_private_key_pem()
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            (temp_path / "active.pem").write_text(active_key_pem, encoding="utf-8")

            auth_response = self.client.post(
                reverse("yggdrasil-authenticate"),
                {
                    "username": self.user.username,
                    "password": "demo_password_123",
                },
                format="json",
            )
            self.assertEqual(auth_response.status_code, 200)
            profile_id = auth_response.data["selectedProfile"]["id"]

            with override_settings(
                YGGDRASIL_TEXTURES_PRIVATE_KEY="",
                YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH="",
                YGGDRASIL_TEXTURES_KEYS_DIR=str(temp_path),
                YGGDRASIL_TEXTURES_ACTIVE_KEY_ID="active",
            ):
                profile_response = self.client.get(
                    f"/session/minecraft/profile/{profile_id}",
                    {"unsigned": "false"},
                )

        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(profile_response.data["properties"][0]["name"], "textures")
        self.assertIn("signature", profile_response.data["properties"][0])

    def test_public_key_endpoint_without_config(self):
        response = self.client.get(reverse("yggdrasil-publickey"))
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["available"])
        self.assertEqual(response.data["algorithm"], "SHA1withRSA")
        self.assertEqual(response.data["publicKey"], "")

    def test_public_key_endpoint_with_private_key(self):
        private_key_pem = self._generate_private_key_pem()

        with override_settings(YGGDRASIL_TEXTURES_PRIVATE_KEY=private_key_pem):
            response = self.client.get(reverse("yggdrasil-publickey"))

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["available"])
        self.assertEqual(response.data["algorithm"], "SHA1withRSA")
        self.assertIn("BEGIN PUBLIC KEY", response.data["publicKey"])
        self.assertEqual(response.data["keyId"], "default")

    def test_public_key_endpoint_returns_previous_public_keys_for_rotation(self):
        active_key_pem = self._generate_private_key_pem()
        previous_key_pem = self._generate_private_key_pem()
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_path = Path(temp_dir)
            (temp_path / "k2026.pem").write_text(active_key_pem, encoding="utf-8")
            (temp_path / "k2025.pem").write_text(previous_key_pem, encoding="utf-8")

            with override_settings(
                YGGDRASIL_TEXTURES_PRIVATE_KEY="",
                YGGDRASIL_TEXTURES_PRIVATE_KEY_PATH="",
                YGGDRASIL_TEXTURES_KEYS_DIR=str(temp_path),
                YGGDRASIL_TEXTURES_ACTIVE_KEY_ID="k2026",
                YGGDRASIL_TEXTURES_PREVIOUS_KEY_IDS=["k2025"],
            ):
                response = self.client.get(reverse("yggdrasil-publickey"))

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["available"])
        self.assertEqual(response.data["keyId"], "k2026")
        self.assertEqual(len(response.data["previousPublicKeys"]), 1)
        self.assertEqual(response.data["previousPublicKeys"][0]["keyId"], "k2025")
        self.assertIn("BEGIN PUBLIC KEY", response.data["previousPublicKeys"][0]["publicKey"])

    def test_well_known_yggdrasil_metadata(self):
        response = self.client.get("/.well-known/yggdrasil.json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["meta"]["implementation"], "MineSkin")
        self.assertEqual(response.data["meta"]["version"], settings.PROJECT_VERSION)
        self.assertIn("/api/yggdrasil/authenticate", response.data["authserver"]["authenticate"])
        self.assertIn("/session/minecraft/join", response.data["sessionserver"]["join"])
        self.assertIn("/session/minecraft/profile/{uuid}", response.data["sessionserver"]["profile"])
        self.assertIn("/api/yggdrasil/publickey", response.data["publickey"])

    def test_authenticate_rate_limit_exceeded_returns_429(self):
        cache.clear()
        throttled_rates = {
            **ScopedRateThrottle.THROTTLE_RATES,
            "ygg_auth": "2/min",
        }
        with patch.object(ScopedRateThrottle, "THROTTLE_RATES", throttled_rates):
            for _ in range(2):
                response = self.client.post(
                    reverse("yggdrasil-authenticate"),
                    {
                        "username": self.user.username,
                        "password": "demo_password_123",
                    },
                    format="json",
                )
                self.assertEqual(response.status_code, 200)

            throttled = self.client.post(
                reverse("yggdrasil-authenticate"),
                {
                    "username": self.user.username,
                    "password": "demo_password_123",
                },
                format="json",
            )

        self.assertEqual(throttled.status_code, 429)

    def test_authenticate_failed_writes_security_audit_log(self):
        with self.assertLogs("security.audit", level="WARNING") as captured_logs:
            response = self.client.post(
                reverse("yggdrasil-authenticate"),
                {
                    "username": self.user.username,
                    "password": "wrong-password",
                },
                format="json",
            )

        self.assertEqual(response.status_code, 403)
        joined_logs = "\n".join(captured_logs.output)
        self.assertIn("event=ygg_authenticate_failed", joined_logs)
        self.assertIn("reason=invalid_credentials", joined_logs)

    def test_authenticate_with_profile_id_uses_game_password(self):
        profile = GameProfile.objects.create(user=self.user, name="DemoProfile")
        profile.set_game_password("game_password_456")
        profile.save(update_fields=["game_password_hash", "game_password_fingerprint", "updated_at"])

        response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "game_password_456",
                "profileId": profile.uuid.hex,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["selectedProfile"]["id"], profile.uuid.hex)
        self.assertEqual(response.data["selectedProfile"]["name"], profile.name)

    def test_authenticate_with_profile_id_rejects_disabled_profile(self):
        profile = GameProfile.objects.create(user=self.user, name="DisabledProfile", is_enabled=False)
        profile.set_game_password("game_password_disabled")
        profile.save(update_fields=["game_password_hash", "game_password_fingerprint", "updated_at"])

        response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "game_password_disabled",
                "profileId": profile.uuid.hex,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"], "ForbiddenOperationException")

    def test_validate_fails_when_profile_disabled_after_issue(self):
        auth_response = self.client.post(
            reverse("yggdrasil-authenticate"),
            {
                "username": self.user.username,
                "password": "demo_password_123",
            },
            format="json",
        )
        self.assertEqual(auth_response.status_code, 200)
        access_token = auth_response.data["accessToken"]
        client_token = auth_response.data["clientToken"]
        profile_id = auth_response.data["selectedProfile"]["id"]

        profile = GameProfile.objects.get(uuid=uuid.UUID(hex=profile_id))
        profile.is_enabled = False
        profile.save(update_fields=["is_enabled", "updated_at"])

        validate_response = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(validate_response.status_code, 403)
