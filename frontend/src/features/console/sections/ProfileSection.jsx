import { Avatar, Button, Card, CardContent, Chip, Stack, TextField, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";

import SectionHeader from "../components/SectionHeader";

export default function ProfileSection({
  avatarUrl,
  sessionPayload,
  nickname,
  nicknameDirty,
  thirdPartyBindings,
  extraAuthSources,
  authSources,
  onChangeAvatar,
  onStartOidcLogin,
  onLogout,
  onChangeNickname,
  onSaveNickname
}) {
  return (
    <Stack spacing={2}>
      <SectionHeader title="个人资料" />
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
                  <input hidden type="file" accept="image/*" onChange={onChangeAvatar} />
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <Stack spacing={2}>
            <Card>
              <CardContent>
                <Stack spacing={1.2}>
                  <Typography variant="subtitle2">第三方账号绑定状态</Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} flexWrap="wrap">
                    {thirdPartyBindings.map((provider) => (
                      <Chip
                        key={provider.id}
                        color={provider.bound ? "success" : "default"}
                        variant={provider.bound ? "filled" : "outlined"}
                        label={`${provider.label} ${provider.bound ? "已绑定" : "未绑定"}`}
                      />
                    ))}
                  </Stack>
                  {extraAuthSources.length ? (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} flexWrap="wrap">
                      {extraAuthSources.map((sourceId) => (
                        <Chip key={sourceId} size="small" variant="outlined" label={`其他来源：${sourceId}`} />
                      ))}
                    </Stack>
                  ) : null}
                  <Typography variant="caption" color="text.secondary">
                    认证源标识：{authSources.length ? authSources.join("、") : "无"}
                  </Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.2} alignItems={{ sm: "center" }}>
                    <Button size="small" variant="contained" startIcon={<LinkRoundedIcon />} onClick={onStartOidcLogin}>
                      管理第三方绑定
                    </Button>
                    <Button size="small" variant="outlined" startIcon={<LinkOffRoundedIcon />} onClick={onLogout}>
                      退出并解绑会话
                    </Button>
                  </Stack>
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
                    onChange={(event) => onChangeNickname(event.target.value)}
                    placeholder={sessionPayload?.user?.username || ""}
                  />
                  <Button size="small" variant="contained" disabled={!nicknameDirty} onClick={onSaveNickname}>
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
