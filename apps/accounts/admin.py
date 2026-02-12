from django.contrib import admin, messages
from django.contrib.admin.helpers import ActionForm
from django import forms

from .models import GameProfile, YggdrasilToken


class GameProfileActionForm(ActionForm):
    bulk_skin_url = forms.URLField(required=False, label="Bulk Skin URL")
    bulk_cape_url = forms.URLField(required=False, label="Bulk Cape URL")


@admin.register(GameProfile)
class GameProfileAdmin(admin.ModelAdmin):
    list_display = ("name", "uuid", "user", "skin_url", "cape_url", "created_at")
    search_fields = ("name", "user__username")
    list_select_related = ("user",)
    action_form = GameProfileActionForm
    actions = ["bulk_set_textures"]

    @admin.action(description="批量设置选中角色的皮肤/披风 URL")
    def bulk_set_textures(self, request, queryset):
        skin_url = (request.POST.get("bulk_skin_url") or "").strip()
        cape_url = (request.POST.get("bulk_cape_url") or "").strip()
        if not skin_url and not cape_url:
            self.message_user(
                request,
                "请在 Action 区域提供至少一个 URL（Bulk Skin URL 或 Bulk Cape URL）。",
                level=messages.WARNING,
            )
            return

        updates = {}
        if skin_url:
            updates["skin_url"] = skin_url
        if cape_url:
            updates["cape_url"] = cape_url

        updated_count = queryset.update(**updates)
        self.message_user(request, f"已更新 {updated_count} 个 GameProfile 的纹理字段。")


@admin.register(YggdrasilToken)
class YggdrasilTokenAdmin(admin.ModelAdmin):
    list_display = ("id", "profile", "is_active", "expires_at", "created_at")
    search_fields = ("profile__name", "profile__user__username", "access_token_hash")
    list_filter = ("is_active",)
