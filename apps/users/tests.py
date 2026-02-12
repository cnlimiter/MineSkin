from django.urls import reverse
from rest_framework.test import APITestCase


class OIDCTests(APITestCase):
    def test_login_returns_503_when_oidc_not_configured(self):
        response = self.client.get(reverse("oidc-login"))
        self.assertEqual(response.status_code, 503)
