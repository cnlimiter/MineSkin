from django.urls import path

from .views import (
    AuthenticateView,
    HasJoinedView,
    InvalidateView,
    JoinView,
    PublicKeyView,
    RefreshView,
    SignoutView,
    ValidateView,
)


urlpatterns = [
    path("authenticate", AuthenticateView.as_view(), name="yggdrasil-authenticate"),
    path("hasJoined", HasJoinedView.as_view(), name="yggdrasil-has-joined"),
    path("refresh", RefreshView.as_view(), name="yggdrasil-refresh"),
    path("validate", ValidateView.as_view(), name="yggdrasil-validate"),
    path("invalidate", InvalidateView.as_view(), name="yggdrasil-invalidate"),
    path("join", JoinView.as_view(), name="yggdrasil-join"),
    path("signout", SignoutView.as_view(), name="yggdrasil-signout"),
    path("publickey", PublicKeyView.as_view(), name="yggdrasil-publickey"),
]
