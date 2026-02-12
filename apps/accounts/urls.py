from django.urls import path

from .views import MyProfilesView, ProfileTexturesUpdateView


urlpatterns = [
    path("me", MyProfilesView.as_view(), name="profiles-me"),
    path("<str:profile_id>/textures", ProfileTexturesUpdateView.as_view(), name="profiles-textures-update"),
]
