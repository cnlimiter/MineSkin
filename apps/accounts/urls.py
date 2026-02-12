from django.urls import path

from .views import (
    MyProfilesView,
    MyProgressView,
    MySkinListView,
    ProfileBindSkinView,
    ProfileTexturesUpdateView,
    ProfileUnbindSkinView,
    SkinDetailView,
    SkinLibraryView,
    SkinUploadView,
)


urlpatterns = [
    path("me", MyProfilesView.as_view(), name="profiles-me"),
    path("me/progress", MyProgressView.as_view(), name="profiles-progress"),
    path("me/skins", MySkinListView.as_view(), name="profiles-my-skins"),
    path("<str:profile_id>/textures", ProfileTexturesUpdateView.as_view(), name="profiles-textures-update"),
    path("<str:profile_id>/bind-skin", ProfileBindSkinView.as_view(), name="profiles-bind-skin"),
    path("<str:profile_id>/unbind-skin", ProfileUnbindSkinView.as_view(), name="profiles-unbind-skin"),
    path("skins/upload", SkinUploadView.as_view(), name="skins-upload"),
    path("skins/library", SkinLibraryView.as_view(), name="skins-library"),
    path("skins/<str:skin_id>", SkinDetailView.as_view(), name="skins-detail"),
]
