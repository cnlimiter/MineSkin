from django.contrib import admin

from .models import OIDCIdentity, UserProfile


@admin.register(OIDCIdentity)
class OIDCIdentityAdmin(admin.ModelAdmin):
    list_display = ("user", "issuer", "subject", "created_at")
    search_fields = ("user__username", "issuer", "subject")


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "nickname", "updated_at")
    search_fields = ("user__username", "nickname")
