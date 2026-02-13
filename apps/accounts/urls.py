from django.urls import path

from .views import (
    MyCheckinView,
    MyProfilesView,
    MyProgressView,
    MySkinListView,
    ProfileDeleteView,
    ProfileBindSkinView,
    ProfileDetailView,
    ProfileResetPasswordView,
    ProfileSetDefaultView,
    ProfileToggleEnabledView,
    ProfileTexturesUpdateView,
    ProfileUnbindSkinView,
    SkinDetailView,
    SkinLibraryView,
    SkinUploadView,
)


urlpatterns = [
    path("me", MyProfilesView.as_view(), name="profiles-me"),
    path("me/progress", MyProgressView.as_view(), name="profiles-progress"),
    path("me/checkin", MyCheckinView.as_view(), name="profiles-checkin"),
    path("me/skins", MySkinListView.as_view(), name="profiles-my-skins"),
    path("<str:profile_id>", ProfileDetailView.as_view(), name="profiles-detail"),
    path("<str:profile_id>/default", ProfileSetDefaultView.as_view(), name="profiles-default"),
    path("<str:profile_id>/enabled", ProfileToggleEnabledView.as_view(), name="profiles-enabled"),
    path("<str:profile_id>/reset-password", ProfileResetPasswordView.as_view(), name="profiles-reset-password"),
    path("<str:profile_id>/delete", ProfileDeleteView.as_view(), name="profiles-delete"),
    path("<str:profile_id>/textures", ProfileTexturesUpdateView.as_view(), name="profiles-textures-update"),
    path("<str:profile_id>/bind-skin", ProfileBindSkinView.as_view(), name="profiles-bind-skin"),
    path("<str:profile_id>/unbind-skin", ProfileUnbindSkinView.as_view(), name="profiles-unbind-skin"),
    path("skins/upload", SkinUploadView.as_view(), name="skins-upload"),
    path("skins/library", SkinLibraryView.as_view(), name="skins-library"),
    path("skins/<str:skin_id>", SkinDetailView.as_view(), name="skins-detail"),
]
