from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.authserver.views import WellKnownYggdrasilView


def healthz(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path(".well-known/yggdrasil.json", WellKnownYggdrasilView.as_view(), name="well-known-yggdrasil"),
    path("admin/", admin.site.urls),
    path("api/healthz", healthz, name="healthz"),
    path("api/schema", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
    path("api/profiles/", include("apps.accounts.urls")),
    path("api/yggdrasil/", include("apps.authserver.urls")),
    path("session/minecraft/", include("apps.authserver.session_urls")),
    path("sessionserver/session/minecraft/", include("apps.authserver.session_urls")),
    path("api/oidc/", include("apps.users.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
