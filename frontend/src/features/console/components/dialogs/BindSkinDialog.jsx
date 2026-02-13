import { Button, Dialog, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";

export default function BindSkinDialog({ bindDialog, mySkins, onClose, onChangeSkinId, onSubmit }) {
  return (
    <Dialog open={bindDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>设置角色材质</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select label="选择我的衣柜材质" value={bindDialog.skinId} onChange={(event) => onChangeSkinId(event.target.value)} fullWidth>
            <MenuItem value="">不绑定材质</MenuItem>
            {mySkins.map((skin) => (
              <MenuItem key={skin.id} value={skin.id}>
                {skin.name}
              </MenuItem>
            ))}
          </TextField>
          <Button variant="contained" onClick={onSubmit}>
            保存材质设置
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
