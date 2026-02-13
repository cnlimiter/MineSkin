import {
  Button,
  Card,
  CardContent,
  FormControlLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Switch,
  TextField,
  Typography
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PasswordRoundedIcon from "@mui/icons-material/PasswordRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

import SkinPreview3D from "../components/SkinPreview3D.jsx";
import SectionHeader from "../components/SectionHeader";

export default function RolesSection({
  roleSearch,
  filteredProfiles,
  selectedProfile,
  selectedProfileSkinUrl,
  onSetCreateProfileDialog,
  onSetRoleSearch,
  onSetSelectedProfileId,
  onSetDefaultProfile,
  onSetRenameProfileDialog,
  onResetProfilePassword,
  onSetBindDialog,
  onDeleteProfile,
  onToggleProfileEnabled,
  formatDateTime
}) {
  return (
    <Stack spacing={2}>
      <SectionHeader
        title="角色管理"
        action={
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => onSetCreateProfileDialog({ open: true, name: "" })}>
            新增角色
          </Button>
        }
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card>
            <CardContent>
              <Stack spacing={1.2}>
                <TextField size="small" label="搜索角色" value={roleSearch} onChange={(event) => onSetRoleSearch(event.target.value)} />
                <List sx={{ maxHeight: 520, overflowY: "auto" }}>
                  {filteredProfiles.map((profile) => (
                    <ListItem key={profile.id} disablePadding sx={{ mb: 0.8 }}>
                      <ListItemButton
                        selected={selectedProfile?.id === profile.id}
                        onClick={() => onSetSelectedProfileId(profile.id)}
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
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<StarRoundedIcon />}
                      disabled={selectedProfile.isDefault}
                      onClick={() => onSetDefaultProfile(selectedProfile)}
                    >
                      设为默认
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditRoundedIcon />}
                      onClick={() =>
                        onSetRenameProfileDialog({
                          open: true,
                          profile: selectedProfile,
                          name: selectedProfile.name || ""
                        })
                      }
                    >
                      改名
                    </Button>
                    <Button size="small" variant="outlined" startIcon={<PasswordRoundedIcon />} onClick={() => onResetProfilePassword(selectedProfile)}>
                      重置口令
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() =>
                        onSetBindDialog({
                          open: true,
                          profile: selectedProfile,
                          skinId: selectedProfile.boundSkinId || ""
                        })
                      }
                    >
                      设置材质
                    </Button>
                    <Button size="small" color="error" variant="outlined" startIcon={<DeleteRoundedIcon />} onClick={() => onDeleteProfile(selectedProfile)}>
                      删除
                    </Button>
                  </Stack>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={selectedProfile.isEnabled !== false}
                        onChange={(event) => onToggleProfileEnabled(selectedProfile, event.target.checked)}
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
