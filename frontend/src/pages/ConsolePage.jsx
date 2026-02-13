import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  AppBar,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import MenuIcon from "@mui/icons-material/Menu";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";

import SkinPreview3D from "../features/console/components/SkinPreview3D.jsx";
import {
  bindSkin,
  cloneLibrarySkinToWardrobe,
  createProfile,
  deleteProfile,
  deleteSkin,
  fetchCheckinStatus,
  fetchMySkins,
  fetchProfiles,
  fetchProgress,
  fetchSession,
  fetchSkinLibrary,
  fetchUserProfile,
  logoutOidc,
  performCheckin,
  renameProfile,
  resetProfilePassword,
  setDefaultProfile,
  setProfileEnabled,
  startOidcLogin,
  unbindSkin,
  updateUserProfile,
  updateSkin,
  uploadSkin
} from "../api";
import { AUTH_SOURCE_PROVIDERS, DRAWER_WIDTH, NAV_ITEMS } from "../features/console/constants";
import { formatDateTime, parseSection, sectionPath } from "../features/console/utils";
import ConsoleMainContent from "../features/console/components/ConsoleMainContent";
import RenameSkinDialog from "../features/console/components/dialogs/RenameSkinDialog";
import LibraryAddDialogModal from "../features/console/components/dialogs/LibraryAddDialog";
import CreateProfileDialogModal from "../features/console/components/dialogs/CreateProfileDialog";
import RenameProfileDialogModal from "../features/console/components/dialogs/RenameProfileDialog";
import PasswordDialogModal from "../features/console/components/dialogs/PasswordDialog";
import BindSkinDialog from "../features/console/components/dialogs/BindSkinDialog";

export default function ConsolePage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [sessionPayload, setSessionPayload] = useState(null);
  const [checkinStatus, setCheckinStatus] = useState({ signedToday: false, streakDays: 0, lastSignedOn: null });
  const [profiles, setProfiles] = useState([]);
  const [progress, setProgress] = useState(null);
  const [mySkins, setMySkins] = useState([]);
  const [librarySkins, setLibrarySkins] = useState([]);

  const [wardrobeSort, setWardrobeSort] = useState("created");
  const [wardrobeVisibility, setWardrobeVisibility] = useState("all");
  const [librarySearch, setLibrarySearch] = useState("");
  const [librarySort, setLibrarySort] = useState("popular");

  const [previewSkin, setPreviewSkin] = useState(null);
  const [renameDialog, setRenameDialog] = useState({ open: false, skin: null, name: "" });
  const [libraryAddDialog, setLibraryAddDialog] = useState({ open: false, skin: null, name: "" });
  const [createProfileDialog, setCreateProfileDialog] = useState({ open: false, name: "" });
  const [renameProfileDialog, setRenameProfileDialog] = useState({ open: false, profile: null, name: "" });
  const [passwordDialog, setPasswordDialog] = useState({ open: false, title: "", password: "" });
  const [bindDialog, setBindDialog] = useState({ open: false, profile: null, skinId: "" });
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [roleSearch, setRoleSearch] = useState("");

  const [uploadStep, setUploadStep] = useState(0);
  const [uploadState, setUploadState] = useState({
    file: null,
    localPreviewUrl: "",
    name: "",
    description: "",
    isPublic: false
  });
  const [avatarUrl, setAvatarUrl] = useState("");
  const [nickname, setNickname] = useState("");
  const [nicknameDirty, setNicknameDirty] = useState(false);

  const activeSection = useMemo(() => parseSection(location.pathname), [location.pathname]);
  const selectedNav = activeSection === "upload-material" ? "wardrobe" : activeSection;
  const isTodaySigned = Boolean(checkinStatus?.signedToday);
  const displayName = (nickname || sessionPayload?.user?.username || "未登录").trim() || "未登录";

  const authSources = useMemo(() => {
    const raw = Array.isArray(sessionPayload?.authSources) ? sessionPayload.authSources : [];
    const normalized = raw.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean);
    return Array.from(new Set(normalized));
  }, [sessionPayload]);

  const authSourceSet = useMemo(() => new Set(authSources), [authSources]);

  const thirdPartyBindings = useMemo(
    () =>
      AUTH_SOURCE_PROVIDERS.map((provider) => ({
        ...provider,
        bound: provider.aliases.some((alias) => authSourceSet.has(alias))
      })),
    [authSourceSet]
  );

  const extraAuthSources = useMemo(
    () =>
      authSources.filter(
        (sourceId) => !AUTH_SOURCE_PROVIDERS.some((provider) => provider.aliases.includes(sourceId))
      ),
    [authSources]
  );

  const usageItems = useMemo(
    () => [
      { title: "角色数量", value: profiles.length, helper: "账号下角色总数" },
      { title: "衣柜材质", value: mySkins.length, helper: "仅统计我的材质" },
      { title: "皮肤库可用", value: librarySkins.length, helper: "仅统计公开可见材质" },
      { title: "当前积分", value: progress?.points ?? 0, helper: `Lv.${progress?.level ?? 1}` }
    ],
    [librarySkins.length, mySkins.length, profiles.length, progress?.level, progress?.points]
  );

  const displayedWardrobe = useMemo(() => {
    const source = [...mySkins].filter((item) => {
      if (wardrobeVisibility === "public") {
        return item.isPublic;
      }
      if (wardrobeVisibility === "private") {
        return !item.isPublic;
      }
      return true;
    });

    if (wardrobeSort === "usage") {
      source.sort((a, b) => Number(b.usageCount || 0) - Number(a.usageCount || 0));
      return source;
    }
    if (wardrobeSort === "name") {
      source.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
      return source;
    }
    source.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    return source;
  }, [mySkins, wardrobeSort, wardrobeVisibility]);

  const displayedLibrary = useMemo(() => {
    const keyword = librarySearch.trim().toLowerCase();
    const source = librarySkins.filter((item) => {
      if (!keyword) {
        return true;
      }
      const inName = String(item.name || "").toLowerCase().includes(keyword);
      const inOwner = String(item.ownerName || "").toLowerCase().includes(keyword);
      return inName || inOwner;
    });

    if (librarySort === "newest") {
      source.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      return source;
    }
    if (librarySort === "name") {
      source.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
      return source;
    }
    source.sort((a, b) => Number(b.usageCount || 0) - Number(a.usageCount || 0));
    return source;
  }, [librarySearch, librarySkins, librarySort]);

  const canGoNextUploadStep = useMemo(() => {
    if (uploadStep === 0) {
      return Boolean(uploadState.file);
    }
    if (uploadStep === 1) {
      return Boolean(uploadState.name.trim());
    }
    return false;
  }, [uploadState.file, uploadState.name, uploadStep]);

  const filteredProfiles = useMemo(() => {
    const keyword = roleSearch.trim().toLowerCase();
    if (!keyword) {
      return profiles;
    }
    return profiles.filter((item) => String(item.name || "").toLowerCase().includes(keyword));
  }, [profiles, roleSearch]);

  const selectedProfile = useMemo(
    () => profiles.find((item) => item.id === selectedProfileId) || profiles[0] || null,
    [profiles, selectedProfileId]
  );

  const selectedProfileSkinUrl = useMemo(() => {
    if (!selectedProfile) {
      return "";
    }
    if (selectedProfile.boundSkinId) {
      const bound =
        mySkins.find((item) => item.id === selectedProfile.boundSkinId) ||
        librarySkins.find((item) => item.id === selectedProfile.boundSkinId);
      if (bound?.imageUrl) {
        return bound.imageUrl;
      }
    }
    return selectedProfile.skinUrl || "";
  }, [librarySkins, mySkins, selectedProfile]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const session = await fetchSession();
      if (!session.authenticated) {
        navigate("/", { replace: true });
        return;
      }

      const [profilePayload, progressPayload, myPayload, libraryPayload, checkinPayload, userProfilePayload] = await Promise.all([
        fetchProfiles(),
        fetchProgress(),
        fetchMySkins("created"),
        fetchSkinLibrary({ scope: "public", sort: "popular" }),
        fetchCheckinStatus(),
        fetchUserProfile()
      ]);

      setSessionPayload(session);
      setProfiles(profilePayload.profiles || []);
      setProgress(progressPayload || null);
      setMySkins(myPayload.skins || []);
      setLibrarySkins(libraryPayload.skins || []);
      setCheckinStatus(checkinPayload || { signedToday: false, streakDays: 0, lastSignedOn: null });
      setAvatarUrl(userProfilePayload?.avatarUrl || session.profile?.avatarUrl || "");
      setNickname(userProfilePayload?.nickname || session.profile?.nickname || session.user?.username || "");
      setNicknameDirty(false);
    } catch (err) {
      setError(err.message || "加载控制台数据失败。");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (location.pathname === "/profiles" || location.pathname === "/profiles/") {
      navigate("/profiles/dashboard", { replace: true });
    }
  }, [location.pathname, navigate]);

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
      setSelectedProfileId("");
      return;
    }
    const exists = profiles.some((item) => item.id === selectedProfileId);
    if (!exists) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId]);

  const resetFeedback = () => {
    setError("");
    setSuccess("");
  };

  const goSection = (sectionId) => {
    navigate(sectionPath(sectionId));
    if (!isDesktop) {
      setMobileOpen(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    resetFeedback();
    try {
      await logoutOidc();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "退出失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleRenameSkin = async () => {
    const skin = renameDialog.skin;
    const nextName = renameDialog.name.trim();
    if (!skin || !nextName) {
      setError("请输入新的材质名称。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await updateSkin(skin.id, { name: nextName });
      setRenameDialog({ open: false, skin: null, name: "" });
      setSuccess("材质名称已更新。");
      await loadData();
    } catch (err) {
      setError(err.message || "重命名失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSkinPublic = async (skin) => {
    setBusy(true);
    resetFeedback();
    try {
      await updateSkin(skin.id, { isPublic: !skin.isPublic });
      setSuccess(`已将 ${skin.name} 设置为${skin.isPublic ? "私有" : "公开"}。`);
      await loadData();
    } catch (err) {
      setError(err.message || "更新可见性失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSkin = async (skin) => {
    const ok = window.confirm(`确认删除材质「${skin.name}」吗？`);
    if (!ok) {
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await deleteSkin(skin.id);
      setSuccess("材质已删除。");
      await loadData();
    } catch (err) {
      setError(err.message || "删除失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      return;
    }
    if (file.type !== "image/png") {
      setError("仅支持 PNG 文件。");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("文件大小不能超过 2MB。");
      return;
    }
    resetFeedback();
    setUploadState((prev) => {
      if (prev.localPreviewUrl) {
        URL.revokeObjectURL(prev.localPreviewUrl);
      }
      return {
        ...prev,
        file,
        localPreviewUrl: URL.createObjectURL(file),
        name: prev.name || file.name.replace(/\.png$/i, "")
      };
    });
  };

  const handleSubmitUpload = async () => {
    if (!uploadState.file) {
      setError("请先选择文件。");
      return;
    }
    if (!uploadState.name.trim()) {
      setError("请填写材质名称。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await uploadSkin({
        file: uploadState.file,
        name: uploadState.name.trim(),
        description: uploadState.description.trim(),
        isPublic: uploadState.isPublic
      });
      setSuccess("材质上传成功，已加入我的衣柜。");
      setUploadStep(0);
      setUploadState((prev) => {
        if (prev.localPreviewUrl) {
          URL.revokeObjectURL(prev.localPreviewUrl);
        }
        return {
          file: null,
          localPreviewUrl: "",
          name: "",
          description: "",
          isPublic: false
        };
      });
      await loadData();
      navigate("/profiles/wardrobe");
    } catch (err) {
      setError(err.message || "上传失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenAddDialog = (skin) => {
    setLibraryAddDialog({
      open: true,
      skin,
      name: skin.name || ""
    });
  };

  const handleCloneLibrarySkin = async () => {
    const skin = libraryAddDialog.skin;
    const nextName = libraryAddDialog.name.trim();
    if (!skin || !nextName) {
      setError("请填写衣柜材质名称。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await cloneLibrarySkinToWardrobe(skin, nextName);
      setLibraryAddDialog({ open: false, skin: null, name: "" });
      setSuccess("已添加到我的衣柜。");
      await loadData();
      navigate("/profiles/wardrobe");
    } catch (err) {
      setError(err.message || "添加到衣柜失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProfile = async () => {
    const name = createProfileDialog.name.trim();
    if (!name) {
      setError("请填写角色名称。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      const payload = await createProfile(name);
      setCreateProfileDialog({ open: false, name: "" });
      setPasswordDialog({
        open: true,
        title: `已创建角色：${payload.profile?.name || name}`,
        password: payload.gamePassword || ""
      });
      setSuccess("角色创建成功。");
      await loadData();
    } catch (err) {
      setError(err.message || "创建角色失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleRenameProfile = async () => {
    const profile = renameProfileDialog.profile;
    const name = renameProfileDialog.name.trim();
    if (!profile || !name) {
      setError("请填写角色新名称。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await renameProfile(profile.id, name);
      setRenameProfileDialog({ open: false, profile: null, name: "" });
      setSuccess("角色名称已更新。");
      await loadData();
    } catch (err) {
      setError(err.message || "改名失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefaultProfile = async (profile) => {
    setBusy(true);
    resetFeedback();
    try {
      await setDefaultProfile(profile.id);
      setSuccess(`已设为默认角色：${profile.name}`);
      await loadData();
    } catch (err) {
      setError(err.message || "设置默认失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleResetProfilePassword = async (profile) => {
    setBusy(true);
    resetFeedback();
    try {
      const payload = await resetProfilePassword(profile.id);
      setPasswordDialog({
        open: true,
        title: `已重置口令：${profile.name}`,
        password: payload.gamePassword || ""
      });
      setSuccess("口令已重置。");
    } catch (err) {
      setError(err.message || "重置口令失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProfile = async (profile) => {
    const ok = window.confirm(`确认删除角色「${profile.name}」吗？`);
    if (!ok) {
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      await deleteProfile(profile.id);
      setSuccess("角色已删除。");
      await loadData();
    } catch (err) {
      setError(err.message || "删除角色失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProfileEnabled = async (profile, nextEnabled) => {
    setBusy(true);
    resetFeedback();
    try {
      await setProfileEnabled(profile.id, Boolean(nextEnabled));
      setSuccess(`角色状态已切换为${nextEnabled ? "启用" : "禁用"}。`);
      await loadData();
    } catch (err) {
      setError(err.message || "更新角色状态失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleBindProfileSkin = async () => {
    const profile = bindDialog.profile;
    if (!profile) {
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      if (bindDialog.skinId) {
        await bindSkin(profile.id, bindDialog.skinId);
      } else {
        await unbindSkin(profile.id);
      }
      setBindDialog({ open: false, profile: null, skinId: "" });
      setSuccess("角色材质已更新。");
      await loadData();
    } catch (err) {
      setError(err.message || "设置材质失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleChangeAvatar = async (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError("头像文件必须是图片。");
      return;
    }
    setBusy(true);
    resetFeedback();
    try {
      const payload = await updateUserProfile({ avatar: file });
      setAvatarUrl(payload.avatarUrl || "");
      setSuccess("头像已更新。");
    } catch (err) {
      setError(err.message || "头像更新失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNickname = async () => {
    setBusy(true);
    resetFeedback();
    try {
      const payload = await updateUserProfile({ nickname: nickname.trim() });
      setNickname(payload.nickname || "");
      setNicknameDirty(false);
      setSuccess("昵称已保存。");
    } catch (err) {
      setError(err.message || "昵称保存失败。");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckin = async () => {
    setBusy(true);
    resetFeedback();
    try {
      const payload = await performCheckin();
      setCheckinStatus(payload);
      if (payload.awarded) {
        setSuccess(`签到成功，获得 ${payload.pointsDelta || 0} 积分。`);
      } else {
        setSuccess("今天已经签到过了。");
      }
      await loadData();
    } catch (err) {
      setError(err.message || "签到失败。");
    } finally {
      setBusy(false);
    }
  };

  const sidebar = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: "#102a2a", color: "#dbe9e8" }}>
      <List sx={{ pt: 1 }}>
        {NAV_ITEMS.map((item) => (
          <ListItem key={item.id} disablePadding>
            <ListItemButton
              selected={selectedNav === item.id}
              onClick={() => goSection(item.id)}
              sx={{
                mx: 1,
                my: 0.35,
                borderRadius: 1.5,
                "&.Mui-selected": {
                  bgcolor: "rgba(15,118,110,0.35)",
                  color: "#ffffff"
                },
                "&:hover": {
                  bgcolor: "rgba(255,255,255,0.08)"
                }
              }}
            >
              <ListItemIcon sx={{ minWidth: 34, color: "inherit" }}>
                <item.iconComponent fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>

      <Box sx={{ px: 2, py: 2, mt: "auto" }}>
        <Button fullWidth variant="contained" color="secondary" startIcon={<LogoutRoundedIcon />} onClick={handleLogout}>
          退出登录
        </Button>
      </Box>
    </Box>
  );

  const dashboardProps = {
    usageItems,
    isTodaySigned,
    checkinStatus,
    onCheckin: handleCheckin
  };

  const wardrobeProps = {
    wardrobeSort,
    wardrobeVisibility,
    displayedWardrobe,
    onChangeWardrobeSort: setWardrobeSort,
    onChangeWardrobeVisibility: setWardrobeVisibility,
    onUploadNavigate: () => navigate("/profiles/upload-material"),
    onSetPreviewSkin: setPreviewSkin,
    onSetRenameDialog: setRenameDialog,
    onToggleSkinPublic: handleToggleSkinPublic,
    onDeleteSkin: handleDeleteSkin,
    formatDateTime
  };

  const rolesProps = {
    roleSearch,
    filteredProfiles,
    selectedProfile,
    selectedProfileSkinUrl,
    onSetCreateProfileDialog: setCreateProfileDialog,
    onSetRoleSearch: setRoleSearch,
    onSetSelectedProfileId: setSelectedProfileId,
    onSetDefaultProfile: handleSetDefaultProfile,
    onSetRenameProfileDialog: setRenameProfileDialog,
    onResetProfilePassword: handleResetProfilePassword,
    onSetBindDialog: setBindDialog,
    onDeleteProfile: handleDeleteProfile,
    onToggleProfileEnabled: handleToggleProfileEnabled,
    formatDateTime
  };

  const profileProps = {
    avatarUrl,
    sessionPayload,
    nickname,
    nicknameDirty,
    thirdPartyBindings,
    extraAuthSources,
    authSources,
    onChangeAvatar: handleChangeAvatar,
    onStartOidcLogin: startOidcLogin,
    onLogout: handleLogout,
    onChangeNickname: (value) => {
      setNickname(value);
      setNicknameDirty(true);
    },
    onSaveNickname: handleSaveNickname
  };

  const libraryProps = {
    librarySearch,
    librarySort,
    displayedLibrary,
    sessionPayload,
    onSetLibrarySearch: setLibrarySearch,
    onSetLibrarySort: setLibrarySort,
    onSetPreviewSkin: setPreviewSkin,
    onOpenAddDialog: handleOpenAddDialog
  };

  const uploadProps = {
    uploadStep,
    uploadState,
    canGoNextUploadStep,
    onBackWardrobe: () => navigate("/profiles/wardrobe"),
    onHandleUploadFile: handleUploadFile,
    onSetUploadState: setUploadState,
    onSubmitUpload: handleSubmitUpload,
    onSetUploadStep: setUploadStep
  };

  if (loading) {
    return (
      <Container maxWidth="sm" sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Stack alignItems="center" spacing={1.2}>
          <CircularProgress />
          <Typography>正在加载控制台...</Typography>
        </Stack>
      </Container>
    );
  }

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        sx={{
          zIndex: theme.zIndex.drawer + 1,
          background: "linear-gradient(90deg, #0b3b39 0%, #0f766e 45%, #17847b 100%)"
        }}
      >
        <Toolbar sx={{ gap: 1.5 }}>
          {!isDesktop ? (
            <IconButton color="inherit" onClick={() => setMobileOpen(true)}>
              <MenuIcon />
            </IconButton>
          ) : null}
          <Typography variant="h6">MineSkin 用户中心</Typography>
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{
              ml: "auto",
              px: 1.1,
              py: 0.5,
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.35)",
              bgcolor: "rgba(2,6,23,0.22)",
              minWidth: 0
            }}
          >
            <Avatar src={avatarUrl || undefined} sx={{ width: 28, height: 28, bgcolor: "rgba(15,118,110,0.8)", fontSize: 13 }}>
              {displayName.slice(0, 1).toUpperCase()}
            </Avatar>
            <Typography
              variant="body2"
              sx={{
                color: "#e2e8f0",
                maxWidth: { xs: 120, sm: 220 },
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis"
              }}
            >
              {displayName}
            </Typography>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isDesktop ? "permanent" : "temporary"}
          open={isDesktop ? true : mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              border: "none"
            }
          }}
        >
          <Toolbar />
          {sidebar}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, width: { md: `calc(100% - ${DRAWER_WIDTH}px)` } }}>
        <Toolbar />
        <Box sx={{ px: { xs: 2, md: 3 }, py: 3 }}>
          {busy ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              处理中，请稍候...
            </Alert>
          ) : null}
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
          <ConsoleMainContent
            activeSection={activeSection}
            dashboardProps={dashboardProps}
            wardrobeProps={wardrobeProps}
            rolesProps={rolesProps}
            profileProps={profileProps}
            libraryProps={libraryProps}
            uploadProps={uploadProps}
          />
        </Box>
      </Box>

      <Dialog open={Boolean(previewSkin)} onClose={() => setPreviewSkin(null)} maxWidth="md" fullWidth>
        <DialogTitle>{previewSkin?.name || "3D预览"}</DialogTitle>
        <DialogContent>
          <SkinPreview3D imageUrl={previewSkin?.imageUrl || ""} width="100%" height={420} title="" />
        </DialogContent>
      </Dialog>

      <RenameSkinDialog
        renameDialog={renameDialog}
        onClose={() => setRenameDialog({ open: false, skin: null, name: "" })}
        onChangeName={(value) => setRenameDialog((prev) => ({ ...prev, name: value }))}
        onSubmit={handleRenameSkin}
      />

      <LibraryAddDialogModal
        libraryAddDialog={libraryAddDialog}
        onClose={() => setLibraryAddDialog({ open: false, skin: null, name: "" })}
        onChangeName={(value) => setLibraryAddDialog((prev) => ({ ...prev, name: value }))}
        onSubmit={handleCloneLibrarySkin}
      />

      <CreateProfileDialogModal
        createProfileDialog={createProfileDialog}
        onClose={() => setCreateProfileDialog({ open: false, name: "" })}
        onChangeName={(value) => setCreateProfileDialog((prev) => ({ ...prev, name: value }))}
        onSubmit={handleCreateProfile}
      />

      <RenameProfileDialogModal
        renameProfileDialog={renameProfileDialog}
        onClose={() => setRenameProfileDialog({ open: false, profile: null, name: "" })}
        onChangeName={(value) => setRenameProfileDialog((prev) => ({ ...prev, name: value }))}
        onSubmit={handleRenameProfile}
      />

      <PasswordDialogModal
        passwordDialog={passwordDialog}
        onClose={() => setPasswordDialog({ open: false, title: "", password: "" })}
      />

      <BindSkinDialog
        bindDialog={bindDialog}
        mySkins={mySkins}
        onClose={() => setBindDialog({ open: false, profile: null, skinId: "" })}
        onChangeSkinId={(value) => setBindDialog((prev) => ({ ...prev, skinId: value }))}
        onSubmit={handleBindProfileSkin}
      />
    </Box>
  );
}
