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
  Divider,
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

import {
  fetchMySkins,
  fetchProfiles,
  fetchProgress,
  fetchSession,
  fetchSkinLibrary,
  logoutOidc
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

export default function ConsolePage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [sessionPayload, setSessionPayload] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [progress, setProgress] = useState(null);
  const [mySkins, setMySkins] = useState([]);
  const [librarySkins, setLibrarySkins] = useState([]);

  const activeSection = useMemo(() => parseSection(location.pathname), [location.pathname]);
  const selectedNav = activeSection === "upload-material" ? "wardrobe" : activeSection;

  const usageItems = useMemo(
    () => [
      { title: "角色数量", value: profiles.length, helper: "账号下角色总数" },
      { title: "衣柜材质", value: mySkins.length, helper: "仅统计我的材质" },
      { title: "皮肤库可用", value: librarySkins.length, helper: "公开 + 我的材质" },
      { title: "当前积分", value: progress?.points ?? 0, helper: `Lv.${progress?.level ?? 1}` }
    ],
    [librarySkins.length, mySkins.length, profiles.length, progress?.level, progress?.points]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const session = await fetchSession();
      if (!session.authenticated) {
        navigate("/", { replace: true });
        return;
      }

      const [profilePayload, progressPayload, myPayload, libraryPayload] = await Promise.all([
        fetchProfiles(),
        fetchProgress(),
        fetchMySkins("created"),
        fetchSkinLibrary({ scope: "all", sort: "popular" })
      ]);

      setSessionPayload(session);
      setProfiles(profilePayload.profiles || []);
      setProgress(progressPayload || null);
      setMySkins(myPayload.skins || []);
      setLibrarySkins(libraryPayload.skins || []);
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

  const goSection = (sectionId) => {
    navigate(sectionPath(sectionId));
    if (!isDesktop) {
      setMobileOpen(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setError("");
    try {
      await logoutOidc();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "退出失败。");
    } finally {
      setBusy(false);
    }
  };

  const renderMainContent = () => {
    if (activeSection === "dashboard") {
      return (
        <Stack spacing={2}>
          <SectionHeader
            title="仪表盘"
            subtitle="聚合展示使用情况、积分等级、签到状态与公告。"
          />
          <Grid container spacing={2}>
            {usageItems.map((item) => (
              <Grid key={item.title} size={{ xs: 12, sm: 6, lg: 3 }}>
                <CompactCard title={item.title} value={item.value} helper={item.helper} />
              </Grid>
            ))}
          </Grid>
          <Card>
            <CardContent>
              <Typography variant="h6">公告</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                1. 前端正在按 Project4.MD 重构，页面结构已切换为模块化导航。
              </Typography>
              <Typography color="text.secondary">2. 下一步会补齐衣柜上传页、角色列表联动与皮肤库添加能力。</Typography>
            </CardContent>
          </Card>
        </Stack>
      );
    }

    if (activeSection === "wardrobe") {
      return (
        <Stack spacing={2}>
          <SectionHeader
            title="我的衣柜"
            subtitle="查看我的所有 3D 皮肤和披风，支持上传材质。"
            action={
              <Button variant="contained" startIcon={<UploadRoundedIcon />} onClick={() => navigate("/profiles/upload-material")}>
                上传材质
              </Button>
            }
          />
          <Card>
            <CardContent>
              <Typography variant="h6">衣柜列表（骨架阶段）</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                当前材质数：{mySkins.length}
              </Typography>
            </CardContent>
          </Card>
        </Stack>
      );
    }

    if (activeSection === "roles") {
      return (
        <Stack spacing={2}>
          <SectionHeader
            title="角色管理"
            subtitle="左侧角色列表，右侧材质 3D 预览，支持设置默认与材质绑定。"
          />
          <Card>
            <CardContent>
              <Typography variant="h6">角色管理（骨架阶段）</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                当前角色数：{profiles.length}
              </Typography>
            </CardContent>
          </Card>
        </Stack>
      );
    }

    if (activeSection === "profile") {
      return (
        <Stack spacing={2}>
          <SectionHeader title="个人资料" subtitle="头像、Microsoft 绑定状态、基础资料。"/>
          <Card>
            <CardContent>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar sx={{ width: 56, height: 56, bgcolor: "primary.main" }}>
                  {(sessionPayload?.user?.username || "U").slice(0, 1).toUpperCase()}
                </Avatar>
                <Box>
                  <Typography variant="h6">{sessionPayload?.user?.username || "未登录用户"}</Typography>
                  <Typography color="text.secondary">{sessionPayload?.user?.email || "无邮箱"}</Typography>
                </Box>
              </Stack>
              <Box sx={{ mt: 2 }}>
                <Chip
                  color={sessionPayload?.oidc ? "success" : "default"}
                  label={sessionPayload?.oidc ? "Microsoft / OIDC 已绑定" : "尚未绑定 OIDC 账号"}
                />
              </Box>
            </CardContent>
          </Card>
        </Stack>
      );
    }

    if (activeSection === "library") {
      return (
        <Stack spacing={2}>
          <SectionHeader title="皮肤库" subtitle="浏览社区材质并添加到我的衣柜。"/>
          <Card>
            <CardContent>
              <Typography variant="h6">皮肤库（骨架阶段）</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                当前可浏览材质：{librarySkins.length}
              </Typography>
            </CardContent>
          </Card>
        </Stack>
      );
    }

    return (
      <Stack spacing={2}>
        <SectionHeader title="上传材质" subtitle="独立上传页面，采用分步表单。"/>
        <Card>
          <CardContent>
            <Typography color="text.secondary">
              上传流程将在下一步完善（文件校验、预览、提交）。
            </Typography>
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
          {busy ? <Alert severity="info">处理中，请稍候...</Alert> : null}
          {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
          {renderMainContent()}
        </Box>
      </Box>
    </Box>
  );
}
