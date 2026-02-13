import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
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
  Divider,
  FormControlLabel,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import SaveIcon from "@mui/icons-material/Save";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DeleteIcon from "@mui/icons-material/Delete";
import PreviewIcon from "@mui/icons-material/Preview";
import Grid from "@mui/material/Grid2";

import SkinPreview3D from "../features/console/components/SkinPreview3D.jsx";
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

export default function ProfileTexturesPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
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
        fetchSkinLibrary({ scope: "public", sort: "popular" })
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

  const allSkins = useMemo(() => {
    const merged = [...mySkins, ...librarySkins];
    const dedup = new Map();
    for (const skin of merged) {
      dedup.set(skin.id, skin);
    }
    return Array.from(dedup.values());
  }, [mySkins, librarySkins]);

  const displayedLibrary = useMemo(() => {
    const keyword = librarySearch.trim().toLowerCase();
    if (!keyword) {
      return librarySkins;
    }
    return librarySkins.filter((item) => item.name.toLowerCase().includes(keyword));
  }, [librarySearch, librarySkins]);

  const handleLogout = async () => {
    setError("");
    try {
      await logoutOidc();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "退出失败");
    }
  };

  const handleSaveTextures = async (profileId) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const payload = draftMap[profileId] || {};
      await updateProfileTextures(profileId, payload);
      setSuccess("角色纹理 URL 已更新。");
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

  const handleBindSkin = async (profileId) => {
    const skinId = bindMap[profileId];
    if (!skinId) {
      setError("请选择要绑定的皮肤。");
      return;
    }
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await bindSkin(profileId, skinId);
      setSuccess("皮肤已绑定到角色，重启客户端后可见。");
      await loadData();
    } catch (err) {
      setError(err.message || "绑定失败");
    } finally {
      setBusy(false);
    }
  };

  const handleUnbindSkin = async (profileId) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await unbindSkin(profileId);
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
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack spacing={2.5}>
        <Box
          sx={{
            p: 3,
            borderRadius: 3,
            background: "linear-gradient(120deg, rgba(98,0,238,0.12), rgba(3,218,198,0.16))",
            border: "1px solid rgba(98,0,238,0.2)"
          }}
        >
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Chip label="MineSkin Console" color="primary" variant="outlined" />
              <Typography variant="h4" sx={{ mt: 1.5 }}>
                账号管理中心
              </Typography>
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
        {busy ? <LinearProgress /> : null}

        <Card elevation={0} sx={{ border: "1px solid rgba(98,0,238,0.18)" }}>
          <Tabs value={tab} onChange={(_event, next) => setTab(next)} variant="scrollable">
            <Tab label="账号纹理管理" />
            <Tab label="皮肤库" />
            <Tab label="积分等级" />
          </Tabs>
          <Divider />
          <CardContent sx={{ p: 3 }}>
            {tab === 0 ? (
              <Stack spacing={2}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                  <Typography variant="h6">游戏账号管理</Typography>
                  <Button variant="contained" onClick={() => setCreateProfileOpen(true)}>
                    创建游戏账号
                  </Button>
                </Stack>
                <Grid container spacing={2}>
                {profiles.map((profile) => {
                  const draft = draftMap[profile.id] || { skinUrl: "", capeUrl: "" };
                  const isEnabled = profile.isEnabled !== false;
                  return (
                    <Grid size={{ xs: 12, lg: 6 }} key={profile.id}>
                      <Card elevation={0} sx={{ border: "1px solid rgba(3,218,198,0.26)" }}>
                        <CardContent>
                          <Stack spacing={1.5}>
                            <Box>
                              <Typography variant="h6">{profile.name}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                UUID: {profile.id}
                              </Typography>
                              <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
                                {profile.isDefault ? <Chip size="small" color="primary" label="默认" /> : null}
                                {isEnabled ? null : <Chip size="small" color="warning" label="已禁用" />}
                                {profile.role ? <Chip size="small" variant="outlined" label={profile.role} /> : null}
                                {profile.lastUsedAt ? (
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    label={`最近使用：${new Date(profile.lastUsedAt).toLocaleString()}`}
                                  />
                                ) : null}
                              </Stack>
                            </Box>

                            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                              <Button
                                size="small"
                                variant="outlined"
                                disabled={Boolean(profile.isDefault)}
                                onClick={() => handleSetDefault(profile)}
                              >
                                设为默认
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() =>
                                  setRenameProfileState({
                                    open: true,
                                    profile,
                                    name: profile.name
                                  })
                                }
                              >
                                改名
                              </Button>
                              <Button size="small" variant="outlined" onClick={() => handleResetGamePassword(profile)}>
                                重置口令
                              </Button>
                              <FormControlLabel
                                control={
                                  <Switch
                                    checked={isEnabled}
                                    onChange={(event) => handleToggleProfileEnabled(profile, event.target.checked)}
                                  />
                                }
                                label={isEnabled ? "启用" : "禁用"}
                              />
                              <IconButton color="error" onClick={() => handleDeleteGameProfile(profile)}>
                                <DeleteIcon />
                              </IconButton>
                            </Stack>

                            <TextField
                              select
                              label="绑定皮肤"
                              value={bindMap[profile.id] || ""}
                              onChange={(event) =>
                                setBindMap((prev) => ({ ...prev, [profile.id]: event.target.value }))
                              }
                              helperText="仅可绑定公开皮肤或你自己上传的私有皮肤。"
                              disabled={!isEnabled}
                            >
                              <MenuItem value="">请选择皮肤</MenuItem>
                              {allSkins.map((skin) => (
                                <MenuItem key={skin.id} value={skin.id}>
                                  {skin.name} {skin.isPublic ? "(公开)" : "(私有)"}
                                </MenuItem>
                              ))}
                            </TextField>
                            <Stack direction="row" spacing={1}>
                              <Button variant="contained" onClick={() => handleBindSkin(profile.id)} disabled={!isEnabled}>
                                绑定皮肤
                              </Button>
                              <Button
                                variant="outlined"
                                color="secondary"
                                onClick={() => handleUnbindSkin(profile.id)}
                                disabled={!isEnabled}
                              >
                                解绑皮肤
                              </Button>
                            </Stack>
                            <Divider />
                            <TextField
                              label="Skin URL"
                              fullWidth
                              value={draft.skinUrl}
                              onChange={(event) =>
                                setDraftMap((prev) => ({
                                  ...prev,
                                  [profile.id]: { ...prev[profile.id], skinUrl: event.target.value }
                                }))
                              }
                              disabled={!isEnabled}
                            />
                            <TextField
                              label="Cape URL"
                              fullWidth
                              value={draft.capeUrl}
                              onChange={(event) =>
                                setDraftMap((prev) => ({
                                  ...prev,
                                  [profile.id]: { ...prev[profile.id], capeUrl: event.target.value }
                                }))
                              }
                              disabled={!isEnabled}
                            />
                            <Button
                              variant="outlined"
                              startIcon={<SaveIcon />}
                              onClick={() => handleSaveTextures(profile.id)}
                              disabled={!isEnabled}
                            >
                              保存 URL
                            </Button>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grid>
                  );
                })}
                </Grid>
              </Stack>
            ) : null}

            {tab === 1 ? (
              <Stack spacing={3}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, lg: 5 }}>
                    <Card elevation={0} sx={{ border: "1px solid rgba(98,0,238,0.2)" }}>
                      <CardContent>
                        <Stack spacing={2}>
                          <Typography variant="h6">上传皮肤</Typography>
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
                    <SkinPreview3D
                      imageUrl={uploadState.localPreviewUrl}
                      width={420}
                      height={360}
                      title="上传前预览"
                    />
                  </Grid>
                </Grid>

                <Divider />
                <Typography variant="h6">我的皮肤</Typography>
                <Grid container spacing={2}>
                  {mySkins.map((skin) => (
                    <Grid size={{ xs: 12, md: 6, lg: 4 }} key={skin.id}>
                      <Card elevation={0} sx={{ border: "1px solid rgba(98,0,238,0.18)" }}>
                        <CardContent>
                          <Stack spacing={1.2}>
                            <Box sx={{ width: "100%", height: 180, borderRadius: 1.5, overflow: "hidden" }}>
                              <SkinPreview3D
                                imageUrl={skin.imageUrl}
                                width="100%"
                                height="100%"
                                title=""
                                interactive={false}
                              />
                            </Box>
                            <Typography variant="subtitle1">{skin.name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              使用次数：{skin.usageCount} | 尺寸：{skin.width}x{skin.height}
                            </Typography>
                            <Stack direction="row" spacing={1} alignItems="center">
                              <Chip label={skin.isPublic ? "公开" : "私有"} color={skin.isPublic ? "primary" : "default"} />
                              <Button size="small" onClick={() => setPreviewSkin(skin)} startIcon={<PreviewIcon />}>
                                3D预览
                              </Button>
                            </Stack>
                            <Stack direction="row" spacing={1}>
                              <Button size="small" variant="outlined" onClick={() => handleTogglePublic(skin)}>
                                切换公开
                              </Button>
                              <IconButton color="error" onClick={() => handleDeleteSkin(skin)}>
                                <DeleteIcon />
                              </IconButton>
                            </Stack>
                          </Stack>
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>

                <Divider />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                  <Typography variant="h6">皮肤库浏览</Typography>
                  <TextField
                    size="small"
                    placeholder="搜索皮肤名称"
                    value={librarySearch}
                    onChange={(event) => setLibrarySearch(event.target.value)}
                    sx={{ maxWidth: 260 }}
                  />
                </Stack>
                <Grid container spacing={2}>
                  {displayedLibrary.map((skin) => (
                    <Grid size={{ xs: 12, md: 6, lg: 4 }} key={skin.id}>
                      <Card elevation={0} sx={{ border: "1px solid rgba(3,218,198,0.22)" }}>
                        <CardContent>
                          <Stack spacing={1}>
                            <Box sx={{ width: "100%", height: 160, borderRadius: 1.5, overflow: "hidden" }}>
                              <SkinPreview3D
                                imageUrl={skin.imageUrl}
                                width="100%"
                                height="100%"
                                title=""
                                interactive={false}
                              />
                            </Box>
                            <Typography variant="subtitle1">{skin.name}</Typography>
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
              </Stack>
            ) : null}

            {tab === 2 ? (
              <Stack spacing={2}>
                <Card elevation={0} sx={{ border: "1px solid rgba(98,0,238,0.18)" }}>
                  <CardContent>
                    <Stack spacing={1}>
                      <Typography variant="h5">
                        {progress?.levelName} Lv.{progress?.level}
                      </Typography>
                      <Typography variant="h4">{progress?.points ?? 0} 积分</Typography>
                      <Typography color="text.secondary">
                        {progress?.nextLevelPoints
                          ? `距离下一级还需 ${Math.max(progress.nextLevelPoints - progress.points, 0)} 分`
                          : "已达到最高等级"}
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        value={progress?.progressPercent ?? 0}
                        sx={{ height: 10, borderRadius: 999 }}
                      />
                    </Stack>
                  </CardContent>
                </Card>

                <Card elevation={0} sx={{ border: "1px solid rgba(3,218,198,0.24)" }}>
                  <CardContent>
                    <Typography variant="h6">积分明细（最近100条）</Typography>
                    <List dense>
                      {(progress?.history || []).map((item, idx) => (
                        <ListItem key={`${item.createdAt}-${idx}`} divider>
                          <ListItemText
                            primary={`${item.action} ${item.pointsDelta > 0 ? "+" : ""}${item.pointsDelta}`}
                            secondary={new Date(item.createdAt).toLocaleString()}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </CardContent>
                </Card>
              </Stack>
            ) : null}
          </CardContent>
        </Card>
      </Stack>

      <Dialog open={Boolean(previewSkin)} onClose={() => setPreviewSkin(null)} maxWidth="md">
        <DialogTitle>{previewSkin?.name || "3D 预览"}</DialogTitle>
        <DialogContent>
          <SkinPreview3D imageUrl={previewSkin?.imageUrl || ""} width={520} height={420} />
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

      <Dialog open={passwordDialog.open} onClose={() => setPasswordDialog({ open: false, title: "", password: "" })} maxWidth="sm" fullWidth>
        <DialogTitle>{passwordDialog.title || "游戏口令"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="warning">该口令只会展示一次，请立即保存。</Alert>
            <TextField label="游戏口令" value={passwordDialog.password || ""} fullWidth InputProps={{ readOnly: true }} />
            <Button variant="contained" onClick={() => setPasswordDialog({ open: false, title: "", password: "" })}>
              我已保存
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
