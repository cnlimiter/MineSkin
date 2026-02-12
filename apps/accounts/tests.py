from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from .models import GameProfile, PointTransaction, UserProgress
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
            skin_url="https://example.com/old-skin.png",
            cape_url="https://example.com/old-cape.png",
        )
        self.other_profile = GameProfile.objects.create(
            user=self.other_user,
            name="OtherProfile",
        )

    def test_me_requires_authentication(self):
        response = self.client.get(reverse("profiles-me"))
        self.assertEqual(response.status_code, 403)

    def test_me_returns_only_current_user_profiles(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse("profiles-me"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["profiles"]), 1)
        self.assertEqual(response.data["profiles"][0]["name"], "OwnerProfile")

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
