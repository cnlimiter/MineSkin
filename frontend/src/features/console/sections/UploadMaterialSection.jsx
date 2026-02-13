import { Button, Card, CardContent, FormControlLabel, Stack, Step, StepLabel, Stepper, Switch, TextField, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";

import SkinPreview3D from "../components/SkinPreview3D.jsx";
import SectionHeader from "../components/SectionHeader";
import { UPLOAD_STEPS } from "../constants";

export default function UploadMaterialSection({
  uploadStep,
  uploadState,
  canGoNextUploadStep,
  onBackWardrobe,
  onHandleUploadFile,
  onSetUploadState,
  onSubmitUpload,
  onSetUploadStep
}) {
  return (
    <Stack spacing={2}>
      <SectionHeader
        title="上传材质"
        action={
          <Button variant="outlined" onClick={onBackWardrobe}>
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
                  <input hidden type="file" accept="image/png" onChange={onHandleUploadFile} />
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
                      onChange={(event) => onSetUploadState((prev) => ({ ...prev, name: event.target.value }))}
                      fullWidth
                    />
                    <TextField
                      label="材质描述"
                      value={uploadState.description}
                      onChange={(event) => onSetUploadState((prev) => ({ ...prev, description: event.target.value }))}
                      multiline
                      minRows={3}
                      fullWidth
                    />
                    <FormControlLabel
                      control={
                        <Switch
                          checked={uploadState.isPublic}
                          onChange={(event) => onSetUploadState((prev) => ({ ...prev, isPublic: event.target.checked }))}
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
                <Button variant="contained" onClick={onSubmitUpload}>
                  确认上传
                </Button>
              </Stack>
            ) : null}

            <Stack direction="row" spacing={1}>
              <Button variant="outlined" disabled={uploadStep === 0} onClick={() => onSetUploadStep((prev) => Math.max(0, prev - 1))}>
                上一步
              </Button>
              {uploadStep < 2 ? (
                <Button variant="contained" disabled={!canGoNextUploadStep} onClick={() => onSetUploadStep((prev) => prev + 1)}>
                  下一步
                </Button>
              ) : null}
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
