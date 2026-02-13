import { Button, Dialog, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";

export default function RenameProfileDialog({ renameProfileDialog, onClose, onChangeName, onSubmit }) {
  return (
    <Dialog open={renameProfileDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>角色改名</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="新名称" value={renameProfileDialog.name} onChange={(event) => onChangeName(event.target.value)} fullWidth />
          <Button variant="contained" onClick={onSubmit}>
            保存
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
