import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Stack,
  TextField,
  Typography
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import SaveIcon from "@mui/icons-material/Save";
import Grid from "@mui/material/Grid2";

import { fetchProfiles, fetchSession, logoutOidc, updateProfileTextures } from "../api";

function buildDraft(profiles) {
  const next = {};
  for (const profile of profiles) {
    next[profile.id] = {
      skinUrl: profile.skinUrl || "",
      capeUrl: profile.capeUrl || ""
    };
  }
  return next;
}

export default function ProfileTexturesPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [savingMap, setSavingMap] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [draftMap, setDraftMap] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const session = await fetchSession();
      if (!session.authenticated) {
        navigate("/", { replace: true });
        return;
      }
      setUser(session.user);
      const profilePayload = await fetchProfiles();
      const profileList = profilePayload.profiles || [];
      setProfiles(profileList);
      setDraftMap(buildDraft(profileList));
    } catch (err) {
      setError(err.message || "加载数据失败");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const hasProfiles = useMemo(() => profiles.length > 0, [profiles]);

  const updateDraftField = (profileId, field, value) => {
    setDraftMap((prev) => ({
      ...prev,
      [profileId]: {
        ...(prev[profileId] || { skinUrl: "", capeUrl: "" }),
        [field]: value
      }
    }));
  };

  const handleSave = async (profile) => {
    setError("");
    setSuccess("");
    setSavingMap((prev) => ({ ...prev, [profile.id]: true }));
    try {
      const draft = draftMap[profile.id] || { skinUrl: "", capeUrl: "" };
      const updated = await updateProfileTextures(profile.id, draft);
      setProfiles((prev) =>
        prev.map((item) => (item.id === profile.id ? updated : item))
      );
      setDraftMap((prev) => ({
        ...prev,
        [profile.id]: {
          skinUrl: updated.skinUrl || "",
          capeUrl: updated.capeUrl || ""
        }
      }));
      setSuccess(`角色 ${updated.name} 已更新。`);
    } catch (err) {
      setError(err.message || "保存失败");
    } finally {
      setSavingMap((prev) => ({ ...prev, [profile.id]: false }));
    }
  };

  const handleLogout = async () => {
    setError("");
    try {
      await logoutOidc();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "退出失败");
    }
  };

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Stack alignItems="center" spacing={2}>
          <CircularProgress />
          <Typography>正在加载角色纹理数据...</Typography>
        </Stack>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Stack spacing={3}>
        <Box
          sx={{
            p: 3,
            borderRadius: 3,
            background: "linear-gradient(120deg, rgba(15,118,110,0.1), rgba(217,119,6,0.12))",
            border: "1px solid rgba(15,118,110,0.15)"
          }}
        >
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Typography variant="h4">角色纹理管理</Typography>
              <Typography color="text.secondary">
                当前用户：{user?.username}（{user?.email || "无邮箱"}）
              </Typography>
            </Box>
            <Button color="secondary" variant="outlined" startIcon={<LogoutIcon />} onClick={handleLogout}>
              退出登录
            </Button>
          </Stack>
        </Box>

        {error ? <Alert severity="error">{error}</Alert> : null}
        {success ? <Alert severity="success">{success}</Alert> : null}

        {!hasProfiles ? (
          <Alert severity="info">当前账号下还没有游戏角色，请先通过认证流程创建角色。</Alert>
        ) : (
          <Grid container spacing={2}>
            {profiles.map((profile) => {
              const draft = draftMap[profile.id] || { skinUrl: "", capeUrl: "" };
              const saving = Boolean(savingMap[profile.id]);
              return (
                <Grid size={{ xs: 12, md: 6 }} key={profile.id}>
                  <Card elevation={0} sx={{ border: "1px solid rgba(15,118,110,0.18)" }}>
                    <CardContent>
                      <Stack spacing={2}>
                        <Box>
                          <Typography variant="h6">{profile.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            UUID: {profile.id}
                          </Typography>
                        </Box>
                        <TextField
                          label="Skin URL"
                          placeholder="https://example.com/skin.png"
                          fullWidth
                          value={draft.skinUrl}
                          onChange={(e) => updateDraftField(profile.id, "skinUrl", e.target.value)}
                        />
                        <TextField
                          label="Cape URL"
                          placeholder="https://example.com/cape.png"
                          fullWidth
                          value={draft.capeUrl}
                          onChange={(e) => updateDraftField(profile.id, "capeUrl", e.target.value)}
                        />
                        <Button
                          variant="contained"
                          startIcon={<SaveIcon />}
                          disabled={saving}
                          onClick={() => handleSave(profile)}
                        >
                          {saving ? "保存中..." : "保存纹理"}
                        </Button>
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        )}
      </Stack>
    </Container>
  );
}
