import { Button, Dialog, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";

export default function LibraryAddDialog({ libraryAddDialog, onClose, onChangeName, onSubmit }) {
  return (
    <Dialog open={libraryAddDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>添加到我的衣柜</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography color="text.secondary">来源：{libraryAddDialog.skin?.name || "-"}</Typography>
          <TextField label="衣柜材质名称" value={libraryAddDialog.name} onChange={(event) => onChangeName(event.target.value)} fullWidth />
          <Button variant="contained" onClick={onSubmit}>
            添加并保存
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
