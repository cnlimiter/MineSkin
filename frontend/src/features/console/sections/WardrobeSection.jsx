import {
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import PreviewRoundedIcon from "@mui/icons-material/PreviewRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

import SkinPreview3D from "../components/SkinPreview3D.jsx";
import SectionHeader from "../components/SectionHeader";
import { WARDROBE_SORT_OPTIONS, WARDROBE_VISIBILITY_OPTIONS } from "../constants";

export default function WardrobeSection({
  wardrobeSort,
  wardrobeVisibility,
  displayedWardrobe,
  onChangeWardrobeSort,
  onChangeWardrobeVisibility,
  onUploadNavigate,
  onSetPreviewSkin,
  onSetRenameDialog,
  onToggleSkinPublic,
  onDeleteSkin,
  formatDateTime
}) {
  return (
    <Stack spacing={2}>
      <SectionHeader
        title="我的衣柜"
        action={
          <Button variant="contained" startIcon={<UploadRoundedIcon />} onClick={onUploadNavigate}>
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
          onChange={(event) => onChangeWardrobeSort(event.target.value)}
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
          onChange={(event) => onChangeWardrobeVisibility(event.target.value)}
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
                    <Button size="small" variant="outlined" startIcon={<PreviewRoundedIcon />} onClick={() => onSetPreviewSkin(skin)}>
                      3D预览
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditRoundedIcon />}
                      onClick={() => onSetRenameDialog({ open: true, skin, name: skin.name || "" })}
                    >
                      重命名
                    </Button>
                    <Button size="small" variant="outlined" onClick={() => onToggleSkinPublic(skin)}>
                      {skin.isPublic ? "设为私有" : "设为公开"}
                    </Button>
                    <IconButton color="error" size="small" onClick={() => onDeleteSkin(skin)}>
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
