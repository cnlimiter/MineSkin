import { Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";
import PreviewRoundedIcon from "@mui/icons-material/PreviewRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";

import SkinPreview3D from "../components/SkinPreview3D.jsx";
import SectionHeader from "../components/SectionHeader";
import { LIBRARY_SORT_OPTIONS } from "../constants";

export default function LibrarySection({
  librarySearch,
  librarySort,
  displayedLibrary,
  sessionPayload,
  onSetLibrarySearch,
  onSetLibrarySort,
  onSetPreviewSkin,
  onOpenAddDialog
}) {
  return (
    <Stack spacing={2}>
      <SectionHeader title="皮肤库" subtitle="浏览公共材质并添加到我的衣柜。" />
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
        <TextField
          size="small"
          label="搜索名称或上传者"
          value={librarySearch}
          onChange={(event) => onSetLibrarySearch(event.target.value)}
          sx={{ width: { xs: "100%", md: 320 } }}
        />
        <TextField
          select
          size="small"
          label="排序"
          value={librarySort}
          onChange={(event) => onSetLibrarySort(event.target.value)}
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
                      <Button size="small" variant="outlined" startIcon={<PreviewRoundedIcon />} onClick={() => onSetPreviewSkin(skin)}>
                        3D预览
                      </Button>
                      <Button size="small" variant="contained" disabled={isMine} onClick={() => onOpenAddDialog(skin)}>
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
