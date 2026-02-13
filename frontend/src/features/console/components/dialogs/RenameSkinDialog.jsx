import { Button, Dialog, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";

export default function RenameSkinDialog({ renameDialog, onClose, onChangeName, onSubmit }) {
  return (
    <Dialog open={renameDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>重命名材质</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="新名称" value={renameDialog.name} onChange={(event) => onChangeName(event.target.value)} fullWidth />
          <Button variant="contained" onClick={onSubmit}>
            保存
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
