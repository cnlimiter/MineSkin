from django.urls import path

from .views import OIDCCallbackView, OIDCLoginView


urlpatterns = [
    path("login", OIDCLoginView.as_view(), name="oidc-login"),
    path("callback", OIDCCallbackView.as_view(), name="oidc-callback"),
]
