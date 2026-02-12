from django.urls import path

from .views import MyProfilesView, MyProgressView, ProfileTexturesUpdateView


urlpatterns = [
    path("me", MyProfilesView.as_view(), name="profiles-me"),
    path("me/progress", MyProgressView.as_view(), name="profiles-progress"),
    path("<str:profile_id>/textures", ProfileTexturesUpdateView.as_view(), name="profiles-textures-update"),
]
