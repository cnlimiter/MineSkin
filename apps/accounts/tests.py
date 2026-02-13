import struct
import zlib
import uuid

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework.test import APIClient

from .models import GameProfile, PointTransaction, SkinLibraryItem, UserProgress
from .services import award_points


class ProfileApiTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="owner_user",
            email="owner@example.com",
            password="owner_password_123",
        )
        self.other_user = user_model.objects.create_user(
            username="other_user",
            email="other@example.com",
            password="other_password_123",
        )
        self.profile = GameProfile.objects.create(
            user=self.user,
            name="OwnerProfile",
            is_default=True,
            skin_url="https://example.com/old-skin.png",
            cape_url="https://example.com/old-cape.png",
        )
        self.other_profile = GameProfile.objects.create(
            user=self.other_user,
            name="OtherProfile",
            is_default=True,
        )

    @staticmethod
    def _png_bytes(width: int = 64, height: int = 64) -> bytes:
        signature = b"\x89PNG\r\n\x1a\n"
        ihdr_data = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
        ihdr = struct.pack(">I", len(ihdr_data)) + b"IHDR" + ihdr_data
        ihdr += struct.pack(">I", zlib.crc32(b"IHDR" + ihdr_data) & 0xFFFFFFFF)

        raw_scanline = b"\x00" + b"\x00\x00\x00\x00" * width
        idat_data = zlib.compress(raw_scanline * height)
        idat = struct.pack(">I", len(idat_data)) + b"IDAT" + idat_data
        idat += struct.pack(">I", zlib.crc32(b"IDAT" + idat_data) & 0xFFFFFFFF)

        iend = struct.pack(">I", 0) + b"IEND" + struct.pack(">I", zlib.crc32(b"IEND") & 0xFFFFFFFF)
        return signature + ihdr + idat + iend

    def test_me_requires_authentication(self):
        response = self.client.get(reverse("profiles-me"))
        self.assertEqual(response.status_code, 403)

    def test_me_returns_only_current_user_profiles(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("profiles-me"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["profiles"]), 1)
        self.assertEqual(response.data["profiles"][0]["name"], "OwnerProfile")

    def test_create_profile_returns_game_password(self):
        self.client.force_login(self.user)
        response = self.client.post(
            reverse("profiles-me"),
            {"name": "NewProfile1"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertIn("profile", response.data)
        self.assertIn("gamePassword", response.data)
        self.assertTrue(response.data["gamePassword"])

        created = GameProfile.objects.get(uuid=uuid.UUID(hex=response.data["profile"]["id"]))
        self.assertTrue(created.game_password_hash)
        self.assertTrue(created.game_password_fingerprint)

    def test_create_profile_with_csrf_and_origin_succeeds(self):
        # 浏览器跨源（5173 -> 8000）会带 Origin，Django 会进行 CSRF origin 校验。
        origin = "http://127.0.0.1:5173"
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)

        session_resp = client.get("/api/oidc/session", HTTP_ORIGIN=origin)
        self.assertEqual(session_resp.status_code, 200)
        csrf_token = session_resp.cookies.get("csrftoken").value

        base = "OriginProfile"
        name = base
        suffix = 1
        while GameProfile.objects.filter(name=name).exists():
            name = f"{base}{suffix}"
            suffix += 1

        response = client.post(
            reverse("profiles-me"),
            {"name": name},
            format="json",
            HTTP_ORIGIN=origin,
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(response.status_code, 201)

    def test_create_profile_respects_level_quota(self):
        self.client.force_login(self.user)

        first = self.client.post(
            reverse("profiles-me"),
            {"name": "QuotaUserA"},
            format="json",
        )
        self.assertEqual(first.status_code, 201)

        blocked = self.client.post(
            reverse("profiles-me"),
            {"name": "QuotaUserB"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 400)
        self.assertIn("error", blocked.data)
        self.assertIn("最多可创建 2 个游戏账号", blocked.data["error"])

    def test_set_default_switches_default_profile(self):
        self.client.force_login(self.user)
        create_resp = self.client.post(
            reverse("profiles-me"),
            {"name": "AltProfile1"},
            format="json",
        )
        self.assertEqual(create_resp.status_code, 201)
        alt_id = create_resp.data["profile"]["id"]

        set_default = self.client.post(
            reverse("profiles-default", kwargs={"profile_id": alt_id}),
            {},
            format="json",
        )
        self.assertEqual(set_default.status_code, 200)
        self.assertTrue(set_default.data["isDefault"])

        self.profile.refresh_from_db()
        self.assertFalse(self.profile.is_default)

    def test_toggle_enabled_revokes_tokens(self):
        self.client.force_login(self.user)
        auth = self.client.post(
            reverse("yggdrasil-authenticate"),
            {"username": self.user.username, "password": "owner_password_123"},
            format="json",
        )
        self.assertEqual(auth.status_code, 200)
        access_token = auth.data["accessToken"]
        client_token = auth.data["clientToken"]
        profile_id = auth.data["selectedProfile"]["id"]

        disable = self.client.post(
            reverse("profiles-enabled", kwargs={"profile_id": profile_id}),
            {"isEnabled": False},
            format="json",
        )
        self.assertEqual(disable.status_code, 200)
        self.assertFalse(disable.data["isEnabled"])

        validate = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(validate.status_code, 403)

    def test_reset_password_revokes_tokens(self):
        self.client.force_login(self.user)
        auth = self.client.post(
            reverse("yggdrasil-authenticate"),
            {"username": self.user.username, "password": "owner_password_123"},
            format="json",
        )
        self.assertEqual(auth.status_code, 200)
        access_token = auth.data["accessToken"]
        client_token = auth.data["clientToken"]
        profile_id = auth.data["selectedProfile"]["id"]

        reset = self.client.post(
            reverse("profiles-reset-password", kwargs={"profile_id": profile_id}),
            {},
            format="json",
        )
        self.assertEqual(reset.status_code, 200)
        self.assertIn("gamePassword", reset.data)
        self.assertTrue(reset.data["gamePassword"])

        validate = self.client.post(
            reverse("yggdrasil-validate"),
            {"accessToken": access_token, "clientToken": client_token},
            format="json",
        )
        self.assertEqual(validate.status_code, 403)

    def test_delete_profile_requires_confirm(self):
        self.client.force_login(self.user)
        create_resp = self.client.post(
            reverse("profiles-me"),
            {"name": "DeleteMe1"},
            format="json",
        )
        profile_id = create_resp.data["profile"]["id"]

        denied = self.client.post(
            reverse("profiles-delete", kwargs={"profile_id": profile_id}),
            {"confirm": False},
            format="json",
        )
        self.assertEqual(denied.status_code, 400)

        ok = self.client.post(
            reverse("profiles-delete", kwargs={"profile_id": profile_id}),
            {"confirm": True},
            format="json",
        )
        self.assertEqual(ok.status_code, 204)
        self.assertFalse(GameProfile.objects.filter(uuid=uuid.UUID(hex=profile_id)).exists())

    def test_patch_textures_updates_owned_profile(self):
        self.client.force_login(self.user)
        response = self.client.patch(
            reverse("profiles-textures-update", kwargs={"profile_id": self.profile.uuid.hex}),
            {"skinUrl": "https://cdn.example.com/new-skin.png"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.skin_url, "https://cdn.example.com/new-skin.png")

    def test_patch_textures_forbidden_for_other_user(self):
        self.client.force_login(self.user)
        response = self.client.patch(
            reverse("profiles-textures-update", kwargs={"profile_id": self.other_profile.uuid.hex}),
            {"capeUrl": "https://cdn.example.com/new-cape.png"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_progress_requires_authentication(self):
        response = self.client.get(reverse("profiles-progress"))
        self.assertEqual(response.status_code, 403)

    def test_progress_returns_default_state(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("profiles-progress"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["points"], 0)
        self.assertEqual(response.data["level"], 1)
        self.assertEqual(response.data["progressPercent"], 0)
        self.assertEqual(response.data["history"], [])

    def test_progress_reflects_awarded_points(self):
        self.client.force_login(self.user)
        first = award_points(self.user, PointTransaction.ACTION_DAILY_LOGIN, metadata={"source": "test"})
        second = award_points(self.user, PointTransaction.ACTION_DAILY_LOGIN, metadata={"source": "test"})

        self.assertTrue(first.granted)
        self.assertFalse(second.granted)
        self.assertEqual(UserProgress.objects.get(user=self.user).points, 5)

        response = self.client.get(reverse("profiles-progress"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["points"], 5)
        self.assertEqual(response.data["level"], 1)
        self.assertEqual(len(response.data["history"]), 1)
        self.assertEqual(response.data["history"][0]["action"], PointTransaction.ACTION_DAILY_LOGIN)

    def test_checkin_status_defaults_to_unsigned(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("profiles-checkin"))
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["signedToday"])
        self.assertEqual(response.data["streakDays"], 0)

    def test_checkin_awards_only_once_per_day(self):
        self.client.force_login(self.user)

        first = self.client.post(reverse("profiles-checkin"), {}, format="json")
        self.assertEqual(first.status_code, 200)
        self.assertTrue(first.data["awarded"])
        self.assertTrue(first.data["signedToday"])

        second = self.client.post(reverse("profiles-checkin"), {}, format="json")
        self.assertEqual(second.status_code, 200)
        self.assertFalse(second.data["awarded"])
        self.assertEqual(second.data["reason"], "daily_limit_reached")

        progress = UserProgress.objects.get(user=self.user)
        self.assertEqual(progress.points, 5)

    def test_skin_upload_success_and_award_points(self):
        self.client.force_login(self.user)
        file = SimpleUploadedFile("skin.png", self._png_bytes(64, 64), content_type="image/png")
        response = self.client.post(
            reverse("skins-upload"),
            {
                "name": "My Skin",
                "description": "test skin",
                "isPublic": True,
                "file": file,
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "My Skin")
        self.assertTrue(response.data["isPublic"])
        self.assertEqual(response.data["width"], 64)
        self.assertEqual(response.data["height"], 64)
        self.assertEqual(UserProgress.objects.get(user=self.user).points, 10)
        self.assertEqual(
            PointTransaction.objects.filter(
                user=self.user,
                action=PointTransaction.ACTION_SKIN_UPLOAD,
            ).count(),
            1,
        )

    def test_skin_upload_rejects_invalid_dimension(self):
        self.client.force_login(self.user)
        file = SimpleUploadedFile("invalid.png", self._png_bytes(32, 32), content_type="image/png")
        response = self.client.post(
            reverse("skins-upload"),
            {
                "name": "Invalid",
                "file": file,
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)

    def test_skin_library_default_scope_shows_public(self):
        SkinLibraryItem.objects.create(
            owner=self.user,
            name="PrivateSkin",
            is_public=False,
            file=SimpleUploadedFile("private.png", self._png_bytes(), content_type="image/png"),
        )
        public_skin = SkinLibraryItem.objects.create(
            owner=self.other_user,
            name="PublicSkin",
            is_public=True,
            file=SimpleUploadedFile("public.png", self._png_bytes(), content_type="image/png"),
        )
        self.client.force_login(self.user)
        response = self.client.get(reverse("skins-library"))
        self.assertEqual(response.status_code, 200)
        skin_ids = [item["id"] for item in response.data["skins"]]
        self.assertIn(public_skin.uuid.hex, skin_ids)

    def test_bind_private_skin_denied_for_non_owner(self):
        private_skin = SkinLibraryItem.objects.create(
            owner=self.other_user,
            name="PrivateSkin",
            is_public=False,
            file=SimpleUploadedFile("private-bind.png", self._png_bytes(), content_type="image/png"),
        )
        self.client.force_login(self.user)
        response = self.client.post(
            reverse("profiles-bind-skin", kwargs={"profile_id": self.profile.uuid.hex}),
            {"skinId": private_skin.uuid.hex},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_bind_public_skin_awards_points_to_binder_and_owner(self):
        public_skin = SkinLibraryItem.objects.create(
            owner=self.other_user,
            name="PublicBindSkin",
            is_public=True,
            file=SimpleUploadedFile("public-bind.png", self._png_bytes(), content_type="image/png"),
        )
        self.client.force_login(self.user)
        response = self.client.post(
            reverse("profiles-bind-skin", kwargs={"profile_id": self.profile.uuid.hex}),
            {"skinId": public_skin.uuid.hex},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

        self.profile.refresh_from_db()
        public_skin.refresh_from_db()
        self.assertEqual(self.profile.bound_skin_id, public_skin.id)
        self.assertEqual(public_skin.usage_count, 1)

        self.assertEqual(UserProgress.objects.get(user=self.user).points, 3)
        self.assertEqual(UserProgress.objects.get(user=self.other_user).points, 2)

    def test_unbind_skin_clears_profile_binding(self):
        public_skin = SkinLibraryItem.objects.create(
            owner=self.user,
            name="OwnedSkin",
            is_public=True,
            file=SimpleUploadedFile("owned.png", self._png_bytes(), content_type="image/png"),
        )
        self.profile.bound_skin = public_skin
        self.profile.skin_url = "https://example.com/skin.png"
        self.profile.save(update_fields=["bound_skin", "skin_url", "updated_at"])

        self.client.force_login(self.user)
        response = self.client.post(
            reverse("profiles-unbind-skin", kwargs={"profile_id": self.profile.uuid.hex}),
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertIsNone(self.profile.bound_skin)
        self.assertEqual(self.profile.skin_url, "")

    def test_profile_bind_points_daily_limit(self):
        self.client.force_login(self.user)
        for _ in range(3):
            result = award_points(
                self.user,
                PointTransaction.ACTION_PROFILE_BIND,
                metadata={"profileId": self.profile.uuid.hex},
            )
            self.assertTrue(result.granted)

        blocked = award_points(
            self.user,
            PointTransaction.ACTION_PROFILE_BIND,
            metadata={"profileId": self.profile.uuid.hex},
        )
        self.assertFalse(blocked.granted)
        self.assertEqual(blocked.reason, "daily_limit_reached")

    def test_skin_used_points_limit_per_skin_and_consumer(self):
        self.client.force_login(self.user)
        metadata = {"skinId": "abc123", "consumerUserId": "2001"}
        for _ in range(5):
            result = award_points(
                self.other_user,
                PointTransaction.ACTION_SKIN_USED,
                metadata=metadata,
            )
            self.assertTrue(result.granted)

        blocked = award_points(
            self.other_user,
            PointTransaction.ACTION_SKIN_USED,
            metadata=metadata,
        )
        self.assertFalse(blocked.granted)
        self.assertEqual(blocked.reason, "daily_limit_reached")

    def test_level_up_reward_triggered_after_points_threshold(self):
        UserProgress.objects.create(user=self.user, points=98, level=1)
        result = award_points(
            self.user,
            PointTransaction.ACTION_DAILY_LOGIN,
            metadata={"source": "test"},
        )
        self.assertTrue(result.granted)

        progress = UserProgress.objects.get(user=self.user)
        self.assertEqual(progress.level, 2)
        self.assertEqual(progress.points, 123)
        self.assertEqual(
            PointTransaction.objects.filter(
                user=self.user,
                action=PointTransaction.ACTION_LEVEL_UP,
            ).count(),
            1,
        )
