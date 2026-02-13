import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  AppBar,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import { useTheme } from "@mui/material/styles";

import MenuIcon from "@mui/icons-material/Menu";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PersonIcon from "@mui/icons-material/Person";
import StyleIcon from "@mui/icons-material/Style";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import LogoutIcon from "@mui/icons-material/Logout";
import SaveIcon from "@mui/icons-material/Save";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DeleteIcon from "@mui/icons-material/Delete";
import PreviewIcon from "@mui/icons-material/Preview";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import SkinPreview3D from "../components/SkinPreview3D";
import {
  bindSkin,
  createProfile,
  deleteProfile,
  deleteSkin,
  fetchMySkins,
  fetchProfiles,
  fetchProgress,
  fetchSession,
  fetchSkinLibrary,
  logoutOidc,
  renameProfile,
  resetProfilePassword,
  setDefaultProfile,
  setProfileEnabled,
  unbindSkin,
  updateProfileTextures,
  updateSkin,
  uploadSkin
} from "../api";

const drawerWidth = 260;

const NAV_ITEMS = [
  { id: "dashboard", label: "概览", icon: <DashboardIcon fontSize="small" /> },
  { id: "profiles", label: "角色与纹理", icon: <PersonIcon fontSize="small" /> },
  { id: "skins", label: "皮肤库", icon: <StyleIcon fontSize="small" /> },
  { id: "points", label: "积分等级", icon: <EmojiEventsIcon fontSize="small" /> }
];

function buildDraft(profiles) {
  const next = {};
  const bindMap = {};
  for (const profile of profiles) {
    next[profile.id] = {
      skinUrl: profile.skinUrl || "",
      capeUrl: profile.capeUrl || ""
    };
    bindMap[profile.id] = profile.boundSkinId || "";
  }
  return { draftMap: next, bindMap };
}

export default function ConsolePage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const [nav, setNav] = useState("profiles");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState("");

  const [progress, setProgress] = useState(null);
  const [mySkins, setMySkins] = useState([]);
  const [librarySkins, setLibrarySkins] = useState([]);

  const [draftMap, setDraftMap] = useState({});
  const [bindMap, setBindMap] = useState({});
  const [librarySearch, setLibrarySearch] = useState("");

  const [previewSkin, setPreviewSkin] = useState(null);
  const [createProfileOpen, setCreateProfileOpen] = useState(false);
  const [createProfileName, setCreateProfileName] = useState("");
  const [renameProfileState, setRenameProfileState] = useState({
    open: false,
    profile: null,
    name: ""
  });
  const [passwordDialog, setPasswordDialog] = useState({
    open: false,
    title: "",
    password: ""
  });
  const [uploadState, setUploadState] = useState({
    name: "",
    description: "",
    isPublic: false,
    file: null,
    localPreviewUrl: ""
  });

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

      const [profilePayload, progressPayload, myPayload, libraryPayload] = await Promise.all([
        fetchProfiles(),
        fetchProgress(),
        fetchMySkins("created"),
        fetchSkinLibrary({ scope: "all", sort: "popular" })
      ]);

      const profileList = profilePayload.profiles || [];
      setProfiles(profileList);
      setProgress(progressPayload);
      setMySkins(myPayload.skins || []);
      setLibrarySkins(libraryPayload.skins || []);

      const built = buildDraft(profileList);
      setDraftMap(built.draftMap);
      setBindMap(built.bindMap);
    } catch (err) {
      setError(err.message || "加载数据失败");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (uploadState.localPreviewUrl) {
        URL.revokeObjectURL(uploadState.localPreviewUrl);
      }
    };
  }, [uploadState.localPreviewUrl]);

  useEffect(() => {
    if (!profiles.length) {
      setActiveProfileId("");
      return;
    }
    if (activeProfileId && profiles.some((p) => p.id === activeProfileId)) {
      return;
    }
    const preferred = profiles.find((p) => p.isDefault) || profiles[0];
    setActiveProfileId(preferred?.id || "");
  }, [profiles, activeProfileId]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || null,
    [profiles, activeProfileId]
  );

  const allSkins = useMemo(() => {
    const merged = [...mySkins, ...librarySkins];
    const dedup = new Map();
    for (const skin of merged) {
      dedup.set(skin.id, skin);
    }
    return Array.from(dedup.values());
  }, [mySkins, librarySkins]);

  const activeDraft = useMemo(() => {
    if (!activeProfileId) {
      return { skinUrl: "", capeUrl: "" };
    }
    return draftMap[activeProfileId] || { skinUrl: "", capeUrl: "" };
  }, [draftMap, activeProfileId]);

  const displayedLibrary = useMemo(() => {
    const keyword = librarySearch.trim().toLowerCase();
    if (!keyword) {
      return librarySkins;
    }
    return librarySkins.filter((item) => item.name.toLowerCase().includes(keyword));
  }, [librarySearch, librarySkins]);

  const closeDrawerIfMobile = () => {
    if (!isDesktop) {
      setMobileDrawerOpen(false);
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

  const handleSaveTextures = async () => {
    if (!activeProfileId) {
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await updateProfileTextures(activeProfileId, activeDraft);
      setSuccess("角色纹理 URL 已更新。重启客户端后可见。");
      await loadData();
    } catch (err) {
      setError(err.message || "保存失败");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGameProfile = async () => {
    const name = createProfileName.trim();
    if (!name) {
      setError("请填写游戏名称。");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = await createProfile(name);
      setCreateProfileOpen(false);
      setCreateProfileName("");
      setPasswordDialog({
        open: true,
        title: `已创建游戏账号：${payload.profile?.name || name}`,
        password: payload.gamePassword || ""
      });
      setSuccess("游戏账号已创建。请保存一次性展示的游戏口令。");
      await loadData();
    } catch (err) {
      setError(err.message || "创建游戏账号失败");
    } finally {
      setBusy(false);
    }
  };

  const handleRenameGameProfile = async () => {
    const profile = renameProfileState.profile;
    const name = renameProfileState.name.trim();
    if (!profile) {
      return;
    }
    if (!name) {
      setError("请填写新的游戏名称。");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await renameProfile(profile.id, name);
      setRenameProfileState({ open: false, profile: null, name: "" });
      setSuccess("游戏名称已更新。");
      await loadData();
    } catch (err) {
      setError(err.message || "修改游戏名称失败");
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefault = async (profile) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await setDefaultProfile(profile.id);
      setSuccess(`已设置默认账号：${profile.name}`);
      await loadData();
    } catch (err) {
      setError(err.message || "设置默认账号失败");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProfileEnabled = async (profile, nextEnabled) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await setProfileEnabled(profile.id, Boolean(nextEnabled));
      setSuccess(`账号状态已更新：${profile.name}`);
      await loadData();
    } catch (err) {
      setError(err.message || "更新账号状态失败");
    } finally {
      setBusy(false);
    }
  };

  const handleResetGamePassword = async (profile) => {
    const ok = window.confirm(`确认重置游戏口令吗？重置后旧口令将失效：${profile.name}`);
    if (!ok) {
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = await resetProfilePassword(profile.id);
      setPasswordDialog({
        open: true,
        title: `已重置口令：${profile.name}`,
        password: payload.gamePassword || ""
      });
      setSuccess("游戏口令已重置。请保存一次性展示的游戏口令。");
      await loadData();
    } catch (err) {
      setError(err.message || "重置游戏口令失败");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGameProfile = async (profile) => {
    const ok = window.confirm(`确认删除游戏账号吗？此操作不可恢复：${profile.name}`);
    if (!ok) {
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await deleteProfile(profile.id);
      setSuccess(`已删除游戏账号：${profile.name}`);
      await loadData();
    } catch (err) {
      setError(err.message || "删除游戏账号失败");
    } finally {
      setBusy(false);
    }
  };

  const handleBindSkin = async () => {
    if (!activeProfileId) {
      return;
    }
    const skinId = bindMap[activeProfileId];
    if (!skinId) {
      setError("请选择要绑定的皮肤。");
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await bindSkin(activeProfileId, skinId);
      setSuccess("皮肤已绑定到角色，重启客户端后可见。");
      await loadData();
    } catch (err) {
      setError(err.message || "绑定失败");
    } finally {
      setBusy(false);
    }
  };

  const handleUnbindSkin = async () => {
    if (!activeProfileId) {
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await unbindSkin(activeProfileId);
      setSuccess("皮肤已解绑。");
      await loadData();
    } catch (err) {
      setError(err.message || "解绑失败");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = (event) => {
    const file = event.target.files?.[0] || null;
    setUploadState((prev) => {
      if (prev.localPreviewUrl) {
        URL.revokeObjectURL(prev.localPreviewUrl);
      }
      return {
        ...prev,
        file,
        localPreviewUrl: file ? URL.createObjectURL(file) : ""
      };
    });
  };

  const handleUploadSkin = async () => {
    if (!uploadState.file) {
      setError("请先选择 PNG 皮肤文件。");
      return;
    }
    if (!uploadState.name.trim()) {
      setError("请填写皮肤名称。");
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await uploadSkin({
        name: uploadState.name.trim(),
        description: uploadState.description.trim(),
        isPublic: uploadState.isPublic,
        file: uploadState.file
      });
      setSuccess("皮肤上传成功。");
      setUploadState((prev) => {
        if (prev.localPreviewUrl) {
          URL.revokeObjectURL(prev.localPreviewUrl);
        }
        return {
          name: "",
          description: "",
          isPublic: false,
          file: null,
          localPreviewUrl: ""
        };
      });
      await loadData();
    } catch (err) {
      setError(err.message || "上传失败");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublic = async (skin) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await updateSkin(skin.id, { isPublic: !skin.isPublic });
      setSuccess(`皮肤 ${skin.name} 已更新可见性。`);
      await loadData();
    } catch (err) {
      setError(err.message || "更新失败");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSkin = async (skin) => {
    const ok = window.confirm(`确认删除皮肤「${skin.name}」吗？删除后会自动解绑关联角色。`);
    if (!ok) {
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await deleteSkin(skin.id);
      setSuccess(`皮肤 ${skin.name} 已删除。`);
      await loadData();
    } catch (err) {
      setError(err.message || "删除失败");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPassword = async () => {
    const text = (passwordDialog.password || "").trim();
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setSuccess("已复制到剪贴板。请妥善保存。");
    } catch {
      setSuccess("复制失败，请手动复制。");
    }
  };

  const sidebar = (
    <Box sx={{ height: "100%", bgcolor: "#222d32", color: "#b8c7ce" }}>
      <Box sx={{ px: 2, py: 2, borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <Typography sx={{ fontWeight: 800, letterSpacing: 0.4, color: "#ffffff" }}>MineSkin</Typography>
        <Typography variant="caption" sx={{ opacity: 0.8 }}>
          Console
        </Typography>
      </Box>

      <Box sx={{ px: 2, py: 2 }}>
        <Stack direction="row" spacing={1.2} alignItems="center">
          <Avatar sx={{ bgcolor: "#605ca8", width: 34, height: 34 }}>
            {(user?.username || "U").slice(0, 1).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ color: "#ffffff", fontWeight: 700 }} noWrap>
              {user?.username || "未登录"}
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.85 }} noWrap>
              {user?.email || ""}
            </Typography>
          </Box>
        </Stack>
      </Box>

      <Divider sx={{ borderColor: "rgba(255,255,255,0.06)" }} />

      <List sx={{ py: 1 }}>
        {NAV_ITEMS.map((item) => {
          const selected = nav === item.id;
          return (
            <ListItem key={item.id} disablePadding>
              <ListItemButton
                selected={selected}
                onClick={() => {
                  setNav(item.id);
                  closeDrawerIfMobile();
                }}
                sx={{
                  mx: 1,
                  my: 0.5,
                  borderRadius: 1,
                  color: selected ? "#ffffff" : "#b8c7ce",
                  bgcolor: selected ? "#1e282c" : "transparent",
                  "&:hover": { bgcolor: "#1e282c" }
                }}
              >
                <Box sx={{ width: 28, display: "grid", placeItems: "center", opacity: 0.95 }}>{item.icon}</Box>
                <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: 700 }} />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      <Box sx={{ px: 2, py: 2, mt: "auto" }}>
        <Button fullWidth variant="contained" color="primary" startIcon={<LogoutIcon />} onClick={handleLogout}>
          退出登录
        </Button>
      </Box>
    </Box>
  );

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Stack alignItems="center" spacing={2}>
          <CircularProgress />
          <Typography>正在加载账号数据...</Typography>
        </Stack>
      </Container>
    );
  }

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar position="fixed" color="primary" sx={{ zIndex: theme.zIndex.drawer + 1 }}>
        <Toolbar sx={{ gap: 1 }}>
          {!isDesktop ? (
            <IconButton color="inherit" edge="start" onClick={() => setMobileDrawerOpen(true)}>
              <MenuIcon />
            </IconButton>
          ) : null}
          <Typography sx={{ fontWeight: 800 }}>MineSkin 控制台</Typography>
          <Box sx={{ flex: 1 }} />
          <Chip
            size="small"
            variant="outlined"
            sx={{ color: "rgba(255,255,255,0.92)", borderColor: "rgba(255,255,255,0.35)" }}
            label={nav === "profiles" && activeProfile ? `当前角色：${activeProfile.name}` : user?.username || ""}
          />
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isDesktop ? "permanent" : "temporary"}
          open={isDesktop ? true : mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            "& .MuiDrawer-paper": {
              width: drawerWidth,
              boxSizing: "border-box",
              borderRight: isDesktop ? "none" : undefined
            }
          }}
        >
          <Toolbar />
          {sidebar}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, width: { md: `calc(100% - ${drawerWidth}px)` } }}>
        <Toolbar />
        <Box sx={{ px: { xs: 2, sm: 3 }, py: 3 }}>
          {busy ? <LinearProgress sx={{ mb: 2, borderRadius: 99 }} /> : null}
          {error ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          ) : null}
          {success ? (
            <Alert severity="success" sx={{ mb: 2 }}>
              {success}
            </Alert>
          ) : null}

          {nav === "dashboard" ? (
            <Container maxWidth="xl" disableGutters>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 3 }}>
                  <Card>
                    <CardHeader title="角色" />
                    <CardContent>
                      <Typography variant="h4">{profiles.length}</Typography>
                      <Typography color="text.secondary">已创建游戏账号数量</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, md: 3 }}>
                  <Card>
                    <CardHeader title="皮肤" />
                    <CardContent>
                      <Typography variant="h4">{mySkins.length}</Typography>
                      <Typography color="text.secondary">我上传的皮肤</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, md: 3 }}>
                  <Card>
                    <CardHeader title="积分" />
                    <CardContent>
                      <Typography variant="h4">{progress?.points ?? 0}</Typography>
                      <Typography color="text.secondary">当前积分</Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, md: 3 }}>
                  <Card>
                    <CardHeader title="等级" />
                    <CardContent>
                      <Typography variant="h4">Lv.{progress?.level ?? 1}</Typography>
                      <Typography color="text.secondary">{progress?.levelName || ""}</Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Container>
          ) : null}

          {nav === "profiles" ? (
            <Container maxWidth="xl" disableGutters>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 4, lg: 3 }}>
                  <Paper sx={{ p: 2 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                      <Typography variant="h6">游戏账号</Typography>
                      <Button size="small" variant="contained" onClick={() => setCreateProfileOpen(true)}>
                        创建
                      </Button>
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      选择一个角色，在右侧编辑纹理、绑定皮肤与账号状态。
                    </Typography>

                    <Divider sx={{ my: 1.5 }} />

                    <List dense sx={{ py: 0 }}>
                      {profiles.map((p) => {
                        const selected = p.id === activeProfileId;
                        const isEnabled = p.isEnabled !== false;
                        return (
                          <ListItem key={p.id} disablePadding>
                            <ListItemButton
                              selected={selected}
                              onClick={() => setActiveProfileId(p.id)}
                              sx={{ borderRadius: 1, my: 0.5 }}
                            >
                              <ListItemText
                                primary={
                                  <Stack direction="row" spacing={1} alignItems="center">
                                    <Typography sx={{ fontWeight: 800 }} noWrap>
                                      {p.name}
                                    </Typography>
                                    {p.isDefault ? <Chip size="small" color="primary" label="默认" /> : null}
                                    {!isEnabled ? <Chip size="small" color="warning" label="禁用" /> : null}
                                  </Stack>
                                }
                                secondary={
                                  <Typography variant="caption" color="text.secondary" noWrap>
                                    {p.id}
                                  </Typography>
                                }
                              />
                            </ListItemButton>
                          </ListItem>
                        );
                      })}
                      {!profiles.length ? (
                        <ListItem>
                          <ListItemText primary="暂无游戏账号" secondary="点击右上角创建" />
                        </ListItem>
                      ) : null}
                    </List>
                  </Paper>

                  <Paper sx={{ p: 2, mt: 2 }}>
                    <Typography variant="h6">账号管理</Typography>
                    <Typography variant="caption" color="text.secondary">
                      批量操作建议在后台 Admin；这里提供常用操作。
                    </Typography>

                    <Divider sx={{ my: 1.5 }} />

                    <Stack spacing={1}>
                      {profiles.map((p) => {
                        const isEnabled = p.isEnabled !== false;
                        return (
                          <Paper key={`manage-${p.id}`} variant="outlined" sx={{ p: 1.25, borderRadius: 2 }}>
                            <Stack spacing={1}>
                              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography sx={{ fontWeight: 800 }} noWrap>
                                    {p.name}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary" noWrap>
                                    最近使用：{p.lastUsedAt ? formatDate(p.lastUsedAt) : "-"}
                                  </Typography>
                                </Box>
                                <Stack direction="row" spacing={1} alignItems="center">
                                  {p.isDefault ? <Chip size="small" color="primary" label="默认" /> : null}
                                  <Chip size="small" variant="outlined" label={p.role || "player"} />
                                </Stack>
                              </Stack>

                              <Stack
                                direction={{ xs: "column", sm: "row" }}
                                spacing={1}
                                alignItems={{ sm: "center" }}
                              >
                                <Button
                                  size="small"
                                  variant="outlined"
                                  disabled={Boolean(p.isDefault)}
                                  onClick={() => handleSetDefault(p)}
                                >
                                  设为默认
                                </Button>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() =>
                                    setRenameProfileState({
                                      open: true,
                                      profile: p,
                                      name: p.name
                                    })
                                  }
                                >
                                  改名
                                </Button>
                                <Button size="small" variant="outlined" onClick={() => handleResetGamePassword(p)}>
                                  重置口令
                                </Button>
                                <FormControlLabel
                                  sx={{ m: 0 }}
                                  control={
                                    <Switch
                                      checked={isEnabled}
                                      onChange={(event) => handleToggleProfileEnabled(p, event.target.checked)}
                                    />
                                  }
                                  label={isEnabled ? "启用" : "禁用"}
                                />
                                <Tooltip title="删除">
                                  <IconButton color="error" onClick={() => handleDeleteGameProfile(p)}>
                                    <DeleteIcon />
                                  </IconButton>
                                </Tooltip>
                              </Stack>
                            </Stack>
                          </Paper>
                        );
                      })}
                    </Stack>
                  </Paper>
                </Grid>

                <Grid size={{ xs: 12, md: 8, lg: 9 }}>
                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12 }}>
                      <Card>
                        <CardHeader
                          title={activeProfile ? activeProfile.name : "未选择角色"}
                          subheader={activeProfile ? `UUID: ${activeProfile.id}` : ""}
                          action={
                            activeProfile ? (
                              <Stack direction="row" spacing={1} alignItems="center">
                                {activeProfile.isDefault ? <Chip size="small" color="primary" label="默认" /> : null}
                                {activeProfile.isEnabled === false ? (
                                  <Chip size="small" color="warning" label="禁用" />
                                ) : null}
                              </Stack>
                            ) : null
                          }
                        />
                        <CardContent>
                          <Typography color="text.secondary">
                            登录器多账号模式：Yggdrasil authenticate 传入该角色 UUID 作为 profileId，并使用该角色的游戏口令。
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>

                    <Grid size={{ xs: 12, lg: 6 }}>
                      <Card>
                        <CardHeader title="绑定皮肤" />
                        <CardContent>
                          <Stack spacing={1.5}>
                            <TextField
                              select
                              label="选择皮肤"
                              value={activeProfileId ? bindMap[activeProfileId] || "" : ""}
                              onChange={(event) =>
                                setBindMap((prev) => ({ ...prev, [activeProfileId]: event.target.value }))
                              }
                              helperText="可绑定公开皮肤或你上传的私有皮肤。"
                              disabled={!activeProfile || activeProfile.isEnabled === false}
                              fullWidth
                            >
                              <MenuItem value="">请选择皮肤</MenuItem>
                              {allSkins.map((skin) => (
                                <MenuItem key={skin.id} value={skin.id}>
                                  {skin.name} {skin.isPublic ? "(公开)" : "(私有)"}
                                </MenuItem>
                              ))}
                            </TextField>

                            <Stack direction="row" spacing={1}>
                              <Button
                                variant="contained"
                                onClick={handleBindSkin}
                                disabled={!activeProfile || activeProfile.isEnabled === false}
                              >
                                绑定
                              </Button>
                              <Button
                                variant="outlined"
                                color="secondary"
                                onClick={handleUnbindSkin}
                                disabled={!activeProfile || activeProfile.isEnabled === false}
                              >
                                解绑
                              </Button>
                            </Stack>

                            <Typography variant="caption" color="text.secondary">
                              绑定后，纹理 URL 会自动指向皮肤文件地址。
                            </Typography>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grid>

                    <Grid size={{ xs: 12, lg: 6 }}>
                      <Card>
                        <CardHeader title="纹理 URL" />
                        <CardContent>
                          <Stack spacing={1.5}>
                            <TextField
                              label="Skin URL"
                              value={activeDraft.skinUrl}
                              onChange={(event) =>
                                setDraftMap((prev) => ({
                                  ...prev,
                                  [activeProfileId]: { ...prev[activeProfileId], skinUrl: event.target.value }
                                }))
                              }
                              disabled={!activeProfile || activeProfile.isEnabled === false}
                              fullWidth
                            />
                            <TextField
                              label="Cape URL"
                              value={activeDraft.capeUrl}
                              onChange={(event) =>
                                setDraftMap((prev) => ({
                                  ...prev,
                                  [activeProfileId]: { ...prev[activeProfileId], capeUrl: event.target.value }
                                }))
                              }
                              disabled={!activeProfile || activeProfile.isEnabled === false}
                              fullWidth
                            />
                            <Button
                              variant="outlined"
                              startIcon={<SaveIcon />}
                              onClick={handleSaveTextures}
                              disabled={!activeProfile || activeProfile.isEnabled === false}
                            >
                              保存
                            </Button>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grid>
                  </Grid>
                </Grid>
              </Grid>
            </Container>
          ) : null}

          {nav === "skins" ? (
            <Container maxWidth="xl" disableGutters>
              <Stack spacing={2}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, lg: 5 }}>
                    <Card>
                      <CardHeader title="上传皮肤" />
                      <CardContent>
                        <Stack spacing={2}>
                          <TextField
                            label="皮肤名称"
                            value={uploadState.name}
                            onChange={(event) =>
                              setUploadState((prev) => ({ ...prev, name: event.target.value }))
                            }
                            fullWidth
                          />
                          <TextField
                            label="描述"
                            value={uploadState.description}
                            onChange={(event) =>
                              setUploadState((prev) => ({ ...prev, description: event.target.value }))
                            }
                            fullWidth
                            multiline
                            minRows={2}
                          />
                          <FormControlLabel
                            control={
                              <Switch
                                checked={uploadState.isPublic}
                                onChange={(event) =>
                                  setUploadState((prev) => ({
                                    ...prev,
                                    isPublic: event.target.checked
                                  }))
                                }
                              />
                            }
                            label="公开到皮肤库"
                          />
                          <Button component="label" variant="outlined" startIcon={<CloudUploadIcon />}>
                            选择 PNG 文件
                            <input hidden type="file" accept="image/png" onChange={handleUploadFile} />
                          </Button>
                          <Typography variant="caption" color="text.secondary">
                            仅支持 PNG，大小 ≤ 2MB，尺寸 64x64 或 128x128。
                          </Typography>
                          <Button variant="contained" onClick={handleUploadSkin}>
                            上传并入库
                          </Button>
                        </Stack>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid size={{ xs: 12, lg: 7 }}>
                    <Card>
                      <CardHeader title="上传前预览" />
                      <CardContent>
                        <SkinPreview3D
                          imageUrl={uploadState.localPreviewUrl}
                          width={isDesktop ? 520 : 360}
                          height={isDesktop ? 420 : 320}
                          title=""
                        />
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>

                <Card>
                  <CardHeader title="我的皮肤" />
                  <CardContent>
                    <Grid container spacing={2}>
                      {mySkins.map((skin) => (
                        <Grid size={{ xs: 12, md: 6, lg: 4 }} key={skin.id}>
                          <Card variant="outlined">
                            <CardContent>
                              <Stack spacing={1.2}>
                                <Box
                                  sx={{
                                    width: "100%",
                                    height: 180,
                                    borderRadius: 1.5,
                                    overflow: "hidden"
                                  }}
                                >
                                  <SkinPreview3D imageUrl={skin.imageUrl} width="100%" height="100%" title="" interactive={false} />
                                </Box>
                                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                                  {skin.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  使用次数：{skin.usageCount} | 尺寸：{skin.width}x{skin.height}
                                </Typography>
                                <Stack direction="row" spacing={1} alignItems="center">
                                  <Chip
                                    label={skin.isPublic ? "公开" : "私有"}
                                    color={skin.isPublic ? "primary" : "default"}
                                    size="small"
                                  />
                                  <Button size="small" onClick={() => setPreviewSkin(skin)} startIcon={<PreviewIcon />}>
                                    3D预览
                                  </Button>
                                </Stack>
                                <Stack direction="row" spacing={1}>
                                  <Button size="small" variant="outlined" onClick={() => handleTogglePublic(skin)}>
                                    切换公开
                                  </Button>
                                  <Tooltip title="删除">
                                    <IconButton color="error" onClick={() => handleDeleteSkin(skin)}>
                                      <DeleteIcon />
                                    </IconButton>
                                  </Tooltip>
                                </Stack>
                              </Stack>
                            </CardContent>
                          </Card>
                        </Grid>
                      ))}
                      {!mySkins.length ? (
                        <Grid size={{ xs: 12 }}>
                          <Typography color="text.secondary">暂无皮肤，先上传一个吧。</Typography>
                        </Grid>
                      ) : null}
                    </Grid>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader
                    title="皮肤库浏览"
                    action={
                      <TextField
                        size="small"
                        placeholder="搜索皮肤名称"
                        value={librarySearch}
                        onChange={(event) => setLibrarySearch(event.target.value)}
                        sx={{ minWidth: 220 }}
                      />
                    }
                  />
                  <CardContent>
                    <Grid container spacing={2}>
                      {displayedLibrary.map((skin) => (
                        <Grid key={skin.id} size={{ xs: 12, md: 6, lg: 4 }}>
                          <Card variant="outlined">
                            <CardContent>
                              <Stack spacing={1}>
                                <Box
                                  sx={{
                                    width: "100%",
                                    height: 160,
                                    borderRadius: 1.5,
                                    overflow: "hidden"
                                  }}
                                >
                                  <SkinPreview3D imageUrl={skin.imageUrl} width="100%" height="100%" title="" interactive={false} />
                                </Box>
                                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                                  {skin.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  上传者：{skin.ownerName} | 使用次数：{skin.usageCount}
                                </Typography>
                                <Button size="small" onClick={() => setPreviewSkin(skin)} startIcon={<PreviewIcon />}>
                                  3D预览
                                </Button>
                              </Stack>
                            </CardContent>
                          </Card>
                        </Grid>
                      ))}
                    </Grid>
                  </CardContent>
                </Card>
              </Stack>
            </Container>
          ) : null}

          {nav === "points" ? (
            <Container maxWidth="xl" disableGutters>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, lg: 5 }}>
                  <Card>
                    <CardHeader title="当前等级" />
                    <CardContent>
                      <Stack spacing={1}>
                        <Typography variant="h5">
                          {progress?.levelName} Lv.{progress?.level}
                        </Typography>
                        <Typography variant="h3">{progress?.points ?? 0} 积分</Typography>
                        <Typography color="text.secondary">
                          {progress?.nextLevelPoints
                            ? `距离下一级还需 ${Math.max(progress.nextLevelPoints - progress.points, 0)} 分`
                            : "已达到最高等级"}
                        </Typography>
                        <LinearProgress
                          variant="determinate"
                          value={progress?.progressPercent ?? 0}
                          sx={{ height: 10, borderRadius: 99 }}
                        />
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, lg: 7 }}>
                  <Card>
                    <CardHeader title="积分明细（最近100条）" />
                    <CardContent>
                      <List dense>
                        {(progress?.history || []).map((item, idx) => (
                          <ListItem key={`${item.createdAt}-${idx}`} divider>
                            <ListItemText
                              primary={`${item.action} ${item.pointsDelta > 0 ? "+" : ""}${item.pointsDelta}`}
                              secondary={new Date(item.createdAt).toLocaleString()}
                            />
                          </ListItem>
                        ))}
                        {!progress?.history?.length ? (
                          <ListItem>
                            <ListItemText primary="暂无记录" secondary="完成登录/上传/绑定等操作后会产生积分记录" />
                          </ListItem>
                        ) : null}
                      </List>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Container>
          ) : null}
        </Box>
      </Box>

      <Dialog open={Boolean(previewSkin)} onClose={() => setPreviewSkin(null)} maxWidth="md">
        <DialogTitle>{previewSkin?.name || "预览"}</DialogTitle>
        <DialogContent>
          <SkinPreview3D
            imageUrl={previewSkin?.imageUrl || ""}
            width={isDesktop ? 520 : 360}
            height={isDesktop ? 420 : 320}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={createProfileOpen} onClose={() => setCreateProfileOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>创建游戏账号</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="游戏名称"
              value={createProfileName}
              onChange={(event) => setCreateProfileName(event.target.value)}
              helperText="3-16 位，字母/数字/下划线。创建后会生成一次性展示的游戏口令。"
              fullWidth
            />
            <Button variant="contained" onClick={handleCreateGameProfile} disabled={busy}>
              创建并生成口令
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameProfileState.open}
        onClose={() => setRenameProfileState({ open: false, profile: null, name: "" })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>修改游戏名称</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="新名称"
              value={renameProfileState.name}
              onChange={(event) => setRenameProfileState((prev) => ({ ...prev, name: event.target.value }))}
              fullWidth
            />
            <Button variant="contained" onClick={handleRenameGameProfile} disabled={busy}>
              保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog
        open={passwordDialog.open}
        onClose={() => setPasswordDialog({ open: false, title: "", password: "" })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{passwordDialog.title || "游戏口令"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="warning">该口令只会展示一次，请立即保存。</Alert>
            <TextField label="游戏口令" value={passwordDialog.password || ""} fullWidth InputProps={{ readOnly: true }} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <Button variant="outlined" startIcon={<ContentCopyIcon />} onClick={handleCopyPassword}>
                复制
              </Button>
              <Button variant="contained" onClick={() => setPasswordDialog({ open: false, title: "", password: "" })}>
                我已保存
              </Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
