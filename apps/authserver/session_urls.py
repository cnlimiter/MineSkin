from django.urls import path

from .views import HasJoinedView, JoinView, SessionProfileView


urlpatterns = [
    path("join", JoinView.as_view(), name="session-minecraft-join"),
    path("hasJoined", HasJoinedView.as_view(), name="session-minecraft-has-joined"),
    path("profile/<str:profile_id>", SessionProfileView.as_view(), name="session-minecraft-profile"),
]
