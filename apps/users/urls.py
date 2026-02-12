from django.urls import path

from .views import OIDCCallbackView, OIDCLoginView, OIDCLogoutView, OIDCSessionView


urlpatterns = [
    path("login", OIDCLoginView.as_view(), name="oidc-login"),
    path("callback", OIDCCallbackView.as_view(), name="oidc-callback"),
    path("logout", OIDCLogoutView.as_view(), name="oidc-logout"),
    path("session", OIDCSessionView.as_view(), name="oidc-session"),
]
