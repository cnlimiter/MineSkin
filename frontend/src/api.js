function trimEndSlash(value) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

export function apiBase() {
  const raw = import.meta.env.VITE_API_BASE || "";
  return raw ? trimEndSlash(raw) : "";
}

export function apiUrl(path) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${apiBase()}${normalized}`;
}

export function readCookie(name) {
  const needle = `${name}=`;
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const rawCookie of cookies) {
    const cookie = rawCookie.trim();
    if (cookie.startsWith(needle)) {
      return decodeURIComponent(cookie.slice(needle.length));
    }
  }
  return "";
}

export async function apiFetch(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    credentials: "include",
    ...options
  });
  return response;
}

export async function fetchSession() {
  const response = await apiFetch("/api/oidc/session");
  if (!response.ok) {
    return { authenticated: false };
  }
  return response.json();
}

export function startOidcLogin() {
  const next = `${window.location.origin}/auth/callback`;
  const query = new URLSearchParams({ next });
  window.location.assign(apiUrl(`/api/oidc/login?${query.toString()}`));
}

export async function fetchProfiles() {
  const response = await apiFetch("/api/profiles/me");
  if (!response.ok) {
    throw new Error("加载角色列表失败");
  }
  return response.json();
}

export async function updateProfileTextures(profileId, payload) {
  const csrfToken = readCookie("csrftoken");
  const response = await apiFetch(`/api/profiles/${profileId}/textures`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrfToken
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = body.error || body.non_field_errors?.[0] || "更新失败";
    throw new Error(detail);
  }
  return response.json();
}

export async function logoutOidc() {
  const csrfToken = readCookie("csrftoken");
  const response = await apiFetch("/api/oidc/logout", {
    method: "POST",
    headers: {
      "X-CSRFToken": csrfToken
    }
  });
  if (!response.ok) {
    throw new Error("退出失败");
  }
  return response.json();
}
