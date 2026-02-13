import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  AppBar,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Drawer,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import { useTheme } from "@mui/material/styles";
import MenuIcon from "@mui/icons-material/Menu";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import CheckroomRoundedIcon from "@mui/icons-material/CheckroomRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import StyleRoundedIcon from "@mui/icons-material/StyleRounded";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PreviewRoundedIcon from "@mui/icons-material/PreviewRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import PasswordRoundedIcon from "@mui/icons-material/PasswordRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";

import SkinPreview3D from "../components/SkinPreview3D";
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

const DRAWER_WIDTH = 248;
const SECTION_IDS = ["dashboard", "wardrobe", "roles", "profile", "library", "upload-material"];
const NAV_ITEMS = [
  { id: "dashboard", label: "仪表盘", icon: <DashboardRoundedIcon fontSize="small" /> },
  { id: "wardrobe", label: "我的衣柜", icon: <CheckroomRoundedIcon fontSize="small" /> },
  { id: "roles", label: "角色管理", icon: <GroupsRoundedIcon fontSize="small" /> },
  { id: "profile", label: "个人资料", icon: <BadgeRoundedIcon fontSize="small" /> },
  { id: "library", label: "皮肤库", icon: <StyleRoundedIcon fontSize="small" /> }
];
const WARDROBE_SORT_OPTIONS = [
  { value: "created", label: "按上传时间" },
  { value: "usage", label: "按使用次数" },
  { value: "name", label: "按名称" }
];
const WARDROBE_VISIBILITY_OPTIONS = [
  { value: "all", label: "全部" },
  { value: "public", label: "公开" },
  { value: "private", label: "私有" }
];
const LIBRARY_SORT_OPTIONS = [
  { value: "popular", label: "热门优先" },
  { value: "newest", label: "最新优先" },
  { value: "name", label: "名称升序" }
];
const UPLOAD_STEPS = ["文件选择", "信息填写", "确认提交"];

function parseSection(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[1] || "";
  return SECTION_IDS.includes(section) ? section : "dashboard";
}

function sectionPath(sectionId) {
  return `/profiles/${sectionId}`;
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} justifyContent="space-between" alignItems={{ md: "center" }}>
      <Box>
        <Typography variant="h4">{title}</Typography>
        <Typography color="text.secondary">{subtitle}</Typography>
      </Box>
      {action || null}
    </Stack>
  );
}

function CompactCard({ title, value, helper }) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={0.6}>
          <Typography variant="body2" color="text.secondary">
            {title}
          </Typography>
          <Typography variant="h5">{value}</Typography>
          <Typography variant="caption" color="text.secondary">
            {helper}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString();
}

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

  const usageItems = useMemo(
    () => [
      { title: "角色数量", value: profiles.length, helper: "账号下角色总数" },
      { title: "衣柜材质", value: mySkins.length, helper: "仅统计我的材质" },
      { title: "皮肤库可用", value: librarySkins.length, helper: "公开 + 我的材质" },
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
      source.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN")
      );
      return source;
    }
    source.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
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
      source.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      return source;
    }
    if (librarySort === "name") {
      source.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN")
      );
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
      const bound = mySkins.find((item) => item.id === selectedProfile.boundSkinId) ||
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
        fetchSkinLibrary({ scope: "all", sort: "popular" }),
        fetchCheckinStatus(),
        fetchUserProfile()
      ]);

      setSessionPayload(session);
      setProfiles(profilePayload.profiles || []);
      setProgress(progressPayload || null);
      setMySkins(myPayload.skins || []);
      setLibrarySkins(libraryPayload.skins || []);
      setCheckinStatus(checkinPayload || { signedToday: false, streakDays: 0, lastSignedOn: null });
      setAvatarUrl(userProfilePayload?.avatarUrl || "");
      setNickname(userProfilePayload?.nickname || session.user?.username || "");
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

  const renderMainContent = () => {
    if (activeSection === "dashboard") {
      return (
        <Stack spacing={2}>
          <SectionHeader title="仪表盘" subtitle="聚合展示使用情况、积分等级、签到状态与公告。" />
          <Grid container spacing={2}>
            {usageItems.map((item) => (
              <Grid key={item.title} size={{ xs: 12, sm: 6, lg: 3 }}>
                <CompactCard title={item.title} value={item.value} helper={item.helper} />
              </Grid>
            ))}
          </Grid>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, lg: 7 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6">公告</Typography>
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    1. 新版控制台已按 Project4.MD 切换为仪表盘/衣柜/角色/资料/皮肤库五模块。
                  </Typography>
                  <Typography color="text.secondary">
                    2. 当前阶段已完成衣柜上传与皮肤库添加到衣柜（可重命名）。
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, lg: 5 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6">签到</Typography>
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    {isTodaySigned
                      ? `今日已签到，连续 ${checkinStatus.streakDays || 0} 天`
                      : "今日未签到，点击下方按钮完成签到。"}
                  </Typography>
                  <Button
                    variant={isTodaySigned ? "outlined" : "contained"}
                    sx={{ mt: 2 }}
                    disabled={isTodaySigned}
                    onClick={handleCheckin}
                  >
                    {isTodaySigned ? "今日已签" : "去签到"}
                  </Button>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Stack>
      );
    }

    if (activeSection === "wardrobe") {
      return (
        <Stack spacing={2}>
          <SectionHeader
            title="我的衣柜"
            subtitle="查看我的 3D 皮肤/披风并管理材质。"
            action={
              <Button variant="contained" startIcon={<UploadRoundedIcon />} onClick={() => navigate("/profiles/upload-material")}>
                上传材质
              </Button>
            }
          />
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
            <TextField
              select
              size="small"
              label="排序"
              value={wardrobeSort}
              onChange={(event) => setWardrobeSort(event.target.value)}
              sx={{ minWidth: 180 }}
            >
              {WARDROBE_SORT_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="可见性"
              value={wardrobeVisibility}
              onChange={(event) => setWardrobeVisibility(event.target.value)}
              sx={{ minWidth: 160 }}
            >
              {WARDROBE_VISIBILITY_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Grid container spacing={2}>
            {displayedWardrobe.map((skin) => (
              <Grid key={skin.id} size={{ xs: 12, md: 6, xl: 4 }}>
                <Card>
                  <CardContent>
                    <Stack spacing={1.2}>
                      <SkinPreview3D imageUrl={skin.imageUrl} width="100%" height={220} title="" interactive={false} />
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography variant="h6" sx={{ fontSize: 18 }}>
                          {skin.name}
                        </Typography>
                        <Chip size="small" color={skin.isPublic ? "primary" : "default"} label={skin.isPublic ? "公开" : "私有"} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        使用次数：{skin.usageCount || 0} · 上传时间：{formatDateTime(skin.createdAt)}
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap">
                        <Button size="small" variant="outlined" startIcon={<PreviewRoundedIcon />} onClick={() => setPreviewSkin(skin)}>
                          3D预览
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<EditRoundedIcon />}
                          onClick={() => setRenameDialog({ open: true, skin, name: skin.name || "" })}
                        >
                          重命名
                        </Button>
                        <Button size="small" variant="outlined" onClick={() => handleToggleSkinPublic(skin)}>
                          {skin.isPublic ? "设为私有" : "设为公开"}
                        </Button>
                        <IconButton color="error" size="small" onClick={() => handleDeleteSkin(skin)}>
                          <DeleteRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            ))}
            {!displayedWardrobe.length ? (
              <Grid size={{ xs: 12 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary">衣柜暂无材质，点击“上传材质”开始添加。</Typography>
                  </CardContent>
                </Card>
              </Grid>
            ) : null}
          </Grid>
        </Stack>
      );
    }

    if (activeSection === "roles") {
      return (
        <Stack spacing={2}>
          <SectionHeader
            title="角色管理"
            subtitle="左侧角色列表，右侧材质 3D 预览。支持新增、删除、默认、改名、重置口令、设置材质。"
            action={
              <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateProfileDialog({ open: true, name: "" })}>
                新增角色
              </Button>
            }
          />
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, lg: 4 }}>
              <Card>
                <CardContent>
                  <Stack spacing={1.2}>
                    <TextField
                      size="small"
                      label="搜索角色"
                      value={roleSearch}
                      onChange={(event) => setRoleSearch(event.target.value)}
                    />
                    <List sx={{ maxHeight: 520, overflowY: "auto" }}>
                      {filteredProfiles.map((profile) => (
                        <ListItem key={profile.id} disablePadding sx={{ mb: 0.8 }}>
                          <ListItemButton
                            selected={selectedProfile?.id === profile.id}
                            onClick={() => setSelectedProfileId(profile.id)}
                            sx={{ borderRadius: 1.2, border: "1px solid rgba(15,23,42,0.08)" }}
                          >
                            <ListItemText
                              primary={profile.name}
                              secondary={profile.isDefault ? "默认角色" : formatDateTime(profile.updatedAt)}
                            />
                          </ListItemButton>
                        </ListItem>
                      ))}
                    </List>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, lg: 8 }}>
              {selectedProfile ? (
                <Card>
                  <CardContent>
                    <Stack spacing={1.2}>
                      <Typography variant="h6">{selectedProfile.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        UUID：{selectedProfile.id}
                      </Typography>
                      <SkinPreview3D imageUrl={selectedProfileSkinUrl} width="100%" height={320} title="" />
                      <Stack direction="row" spacing={1} flexWrap="wrap">
                        <Button size="small" variant="outlined" startIcon={<StarRoundedIcon />} disabled={selectedProfile.isDefault} onClick={() => handleSetDefaultProfile(selectedProfile)}>
                          设为默认
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<EditRoundedIcon />}
                          onClick={() => setRenameProfileDialog({ open: true, profile: selectedProfile, name: selectedProfile.name || "" })}
                        >
                          改名
                        </Button>
                        <Button size="small" variant="outlined" startIcon={<PasswordRoundedIcon />} onClick={() => handleResetProfilePassword(selectedProfile)}>
                          重置口令
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => setBindDialog({ open: true, profile: selectedProfile, skinId: selectedProfile.boundSkinId || "" })}
                        >
                          设置材质
                        </Button>
                        <Button size="small" color="error" variant="outlined" startIcon={<DeleteRoundedIcon />} onClick={() => handleDeleteProfile(selectedProfile)}>
                          删除
                        </Button>
                      </Stack>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={selectedProfile.isEnabled !== false}
                            onChange={(event) => handleToggleProfileEnabled(selectedProfile, event.target.checked)}
                          />
                        }
                        label={selectedProfile.isEnabled !== false ? "已启用" : "已禁用"}
                      />
                    </Stack>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent>
                    <Typography color="text.secondary">暂无角色，请先创建。</Typography>
                  </CardContent>
                </Card>
              )}
            </Grid>
          </Grid>
        </Stack>
      );
    }

    if (activeSection === "profile") {
      return (
        <Stack spacing={2}>
          <SectionHeader title="个人资料" subtitle="头像、Microsoft 绑定状态、基础资料。"/>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Card>
                <CardContent>
                  <Stack spacing={1.2} alignItems="center">
                    <Avatar src={avatarUrl || undefined} sx={{ width: 108, height: 108, bgcolor: "primary.main" }}>
                      {(sessionPayload?.user?.username || "U").slice(0, 1).toUpperCase()}
                    </Avatar>
                    <Button component="label" size="small" variant="outlined">
                      更换头像
                      <input hidden type="file" accept="image/*" onChange={handleChangeAvatar} />
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <Stack spacing={2}>
                <Card>
                  <CardContent>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.2} alignItems={{ sm: "center" }}>
                      <Chip
                        color={sessionPayload?.oidc ? "success" : "default"}
                        label={sessionPayload?.oidc ? "Microsoft / OIDC 已绑定" : "尚未绑定 Microsoft"}
                      />
                      <Button size="small" variant="contained" startIcon={<LinkRoundedIcon />} onClick={startOidcLogin}>
                        {sessionPayload?.oidc ? "重新绑定" : "去绑定"}
                      </Button>
                      <Button size="small" variant="outlined" startIcon={<LinkOffRoundedIcon />} onClick={handleLogout}>
                        退出并解绑会话
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent>
                    <Stack spacing={1.2}>
                      <Typography variant="body2">账号 ID：{sessionPayload?.user?.id || "-"}</Typography>
                      <TextField
                        size="small"
                        label="昵称"
                        value={nickname}
                        onChange={(event) => {
                          setNickname(event.target.value);
                          setNicknameDirty(true);
                        }}
                        placeholder={sessionPayload?.user?.username || ""}
                      />
                      <Button size="small" variant="contained" disabled={!nicknameDirty} onClick={handleSaveNickname}>
                        保存昵称
                      </Button>
                      <Typography variant="body2" color="text.secondary">
                        邮箱：{sessionPayload?.user?.email || "-"}
                      </Typography>
                    </Stack>
                  </CardContent>
                </Card>
              </Stack>
            </Grid>
          </Grid>
        </Stack>
      );
    }

    if (activeSection === "library") {
      return (
        <Stack spacing={2}>
          <SectionHeader title="皮肤库" subtitle="浏览公共材质并添加到我的衣柜。"/>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
            <TextField
              size="small"
              label="搜索名称或上传者"
              value={librarySearch}
              onChange={(event) => setLibrarySearch(event.target.value)}
              sx={{ width: { xs: "100%", md: 320 } }}
            />
            <TextField
              select
              size="small"
              label="排序"
              value={librarySort}
              onChange={(event) => setLibrarySort(event.target.value)}
              sx={{ minWidth: 160 }}
            >
              {LIBRARY_SORT_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Grid container spacing={2}>
            {displayedLibrary.map((skin) => {
              const isMine = skin.ownerName && skin.ownerName === sessionPayload?.user?.username;
              return (
                <Grid key={skin.id} size={{ xs: 12, md: 6, xl: 4 }}>
                  <Card>
                    <CardContent>
                      <Stack spacing={1.2}>
                        <SkinPreview3D imageUrl={skin.imageUrl} width="100%" height={220} title="" interactive={false} />
                        <Typography variant="h6" sx={{ fontSize: 18 }}>
                          {skin.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          上传者：{skin.ownerName || "未知"} · 使用次数：{skin.usageCount || 0}
                        </Typography>
                        <Stack direction="row" spacing={1} flexWrap="wrap">
                          <Button size="small" variant="outlined" startIcon={<PreviewRoundedIcon />} onClick={() => setPreviewSkin(skin)}>
                            3D预览
                          </Button>
                          <Button size="small" variant="contained" disabled={isMine} onClick={() => handleOpenAddDialog(skin)}>
                            {isMine ? "已在我的衣柜" : "添加到衣柜"}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<DownloadRoundedIcon />}
                            component="a"
                            href={skin.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            下载
                          </Button>
                        </Stack>
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
              );
            })}
            {!displayedLibrary.length ? (
              <Grid size={{ xs: 12 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary">没有匹配结果。</Typography>
                  </CardContent>
                </Card>
              </Grid>
            ) : null}
          </Grid>
        </Stack>
      );
    }

    return (
      <Stack spacing={2}>
        <SectionHeader
          title="上传材质"
          subtitle="独立上传页面，按三步完成文件上传。"
          action={
            <Button variant="outlined" onClick={() => navigate("/profiles/wardrobe")}>
              返回衣柜
            </Button>
          }
        />
        <Card>
          <CardContent>
            <Stack spacing={2.2}>
              <Stepper activeStep={uploadStep}>
                {UPLOAD_STEPS.map((label) => (
                  <Step key={label}>
                    <StepLabel>{label}</StepLabel>
                  </Step>
                ))}
              </Stepper>

              {uploadStep === 0 ? (
                <Stack spacing={1.2}>
                  <Button component="label" variant="contained" startIcon={<UploadRoundedIcon />} sx={{ width: "fit-content" }}>
                    选择 PNG 文件
                    <input hidden type="file" accept="image/png" onChange={handleUploadFile} />
                  </Button>
                  <Typography color="text.secondary">仅支持 PNG，大小 ≤ 2MB，推荐尺寸 64x64 或 128x128。</Typography>
                  {uploadState.file ? <Typography variant="body2">已选文件：{uploadState.file.name}</Typography> : null}
                </Stack>
              ) : null}

              {uploadStep === 1 ? (
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, lg: 6 }}>
                    <Stack spacing={1.5}>
                      <TextField
                        label="材质名称"
                        value={uploadState.name}
                        onChange={(event) => setUploadState((prev) => ({ ...prev, name: event.target.value }))}
                        fullWidth
                      />
                      <TextField
                        label="材质描述"
                        value={uploadState.description}
                        onChange={(event) => setUploadState((prev) => ({ ...prev, description: event.target.value }))}
                        multiline
                        minRows={3}
                        fullWidth
                      />
                      <FormControlLabel
                        control={
                          <Switch
                            checked={uploadState.isPublic}
                            onChange={(event) => setUploadState((prev) => ({ ...prev, isPublic: event.target.checked }))}
                          />
                        }
                        label="公开到皮肤库"
                      />
                    </Stack>
                  </Grid>
                  <Grid size={{ xs: 12, lg: 6 }}>
                    <SkinPreview3D imageUrl={uploadState.localPreviewUrl} width="100%" height={320} title="上传预览" />
                  </Grid>
                </Grid>
              ) : null}

              {uploadStep === 2 ? (
                <Stack spacing={1.2}>
                  <Typography>名称：{uploadState.name || "-"}</Typography>
                  <Typography>描述：{uploadState.description || "-"}</Typography>
                  <Typography>可见性：{uploadState.isPublic ? "公开" : "私有"}</Typography>
                  <Typography>文件：{uploadState.file?.name || "-"}</Typography>
                  <Button variant="contained" onClick={handleSubmitUpload}>
                    确认上传
                  </Button>
                </Stack>
              ) : null}

              <Stack direction="row" spacing={1}>
                <Button variant="outlined" disabled={uploadStep === 0} onClick={() => setUploadStep((prev) => Math.max(0, prev - 1))}>
                  上一步
                </Button>
                {uploadStep < 2 ? (
                  <Button variant="contained" disabled={!canGoNextUploadStep} onClick={() => setUploadStep((prev) => prev + 1)}>
                    下一步
                  </Button>
                ) : null}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    );
  };

  const sidebar = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: "#102a2a", color: "#dbe9e8" }}>
      <Box sx={{ px: 2.2, py: 2.3, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
        <Typography variant="h6" sx={{ color: "#f8fafc", letterSpacing: 0.4 }}>
          MineSkin
        </Typography>
        <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.72)" }}>
          Project4 Frontend Refactor
        </Typography>
      </Box>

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
              <ListItemIcon sx={{ minWidth: 34, color: "inherit" }}>{item.icon}</ListItemIcon>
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
          <Chip
            size="small"
            label={selectedNav === "roles" ? `角色 ${profiles.length}` : sessionPayload?.user?.username || "未登录"}
            sx={{
              ml: "auto",
              color: "#e2e8f0",
              border: "1px solid rgba(255,255,255,0.4)",
              bgcolor: "rgba(2,6,23,0.18)"
            }}
          />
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
          {busy ? <Alert severity="info" sx={{ mb: 2 }}>处理中，请稍候...</Alert> : null}
          {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
          {success ? <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert> : null}
          {renderMainContent()}
        </Box>
      </Box>

      <Dialog open={Boolean(previewSkin)} onClose={() => setPreviewSkin(null)} maxWidth="md" fullWidth>
        <DialogTitle>{previewSkin?.name || "3D预览"}</DialogTitle>
        <DialogContent>
          <SkinPreview3D imageUrl={previewSkin?.imageUrl || ""} width="100%" height={420} title="" />
        </DialogContent>
      </Dialog>

      <Dialog open={renameDialog.open} onClose={() => setRenameDialog({ open: false, skin: null, name: "" })} maxWidth="sm" fullWidth>
        <DialogTitle>重命名材质</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="新名称"
              value={renameDialog.name}
              onChange={(event) => setRenameDialog((prev) => ({ ...prev, name: event.target.value }))}
              fullWidth
            />
            <Button variant="contained" onClick={handleRenameSkin}>
              保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog
        open={libraryAddDialog.open}
        onClose={() => setLibraryAddDialog({ open: false, skin: null, name: "" })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>添加到我的衣柜</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography color="text.secondary">来源：{libraryAddDialog.skin?.name || "-"}</Typography>
            <TextField
              label="衣柜材质名称"
              value={libraryAddDialog.name}
              onChange={(event) => setLibraryAddDialog((prev) => ({ ...prev, name: event.target.value }))}
              fullWidth
            />
            <Button variant="contained" onClick={handleCloneLibrarySkin}>
              添加并保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={createProfileDialog.open} onClose={() => setCreateProfileDialog({ open: false, name: "" })} maxWidth="sm" fullWidth>
        <DialogTitle>新增角色</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="角色名称"
              value={createProfileDialog.name}
              onChange={(event) => setCreateProfileDialog((prev) => ({ ...prev, name: event.target.value }))}
              fullWidth
            />
            <Button variant="contained" onClick={handleCreateProfile}>
              创建并生成口令
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameProfileDialog.open}
        onClose={() => setRenameProfileDialog({ open: false, profile: null, name: "" })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>角色改名</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="新名称"
              value={renameProfileDialog.name}
              onChange={(event) => setRenameProfileDialog((prev) => ({ ...prev, name: event.target.value }))}
              fullWidth
            />
            <Button variant="contained" onClick={handleRenameProfile}>
              保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordDialog.open} onClose={() => setPasswordDialog({ open: false, title: "", password: "" })} maxWidth="sm" fullWidth>
        <DialogTitle>{passwordDialog.title || "角色口令"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="warning">该口令仅展示一次，请立即保存。</Alert>
            <TextField value={passwordDialog.password || ""} fullWidth InputProps={{ readOnly: true }} />
            <Button variant="contained" onClick={() => setPasswordDialog({ open: false, title: "", password: "" })}>
              我已保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={bindDialog.open} onClose={() => setBindDialog({ open: false, profile: null, skinId: "" })} maxWidth="sm" fullWidth>
        <DialogTitle>设置角色材质</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              select
              label="选择我的衣柜材质"
              value={bindDialog.skinId}
              onChange={(event) => setBindDialog((prev) => ({ ...prev, skinId: event.target.value }))}
              fullWidth
            >
              <MenuItem value="">不绑定材质</MenuItem>
              {mySkins.map((skin) => (
                <MenuItem key={skin.id} value={skin.id}>
                  {skin.name}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="contained" onClick={handleBindProfileSkin}>
              保存材质设置
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

