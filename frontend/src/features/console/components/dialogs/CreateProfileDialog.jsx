import { Button, Dialog, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";

export default function CreateProfileDialog({ createProfileDialog, onClose, onChangeName, onSubmit }) {
  return (
    <Dialog open={createProfileDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>新增角色</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="角色名称" value={createProfileDialog.name} onChange={(event) => onChangeName(event.target.value)} fullWidth />
          <Button variant="contained" onClick={onSubmit}>
            创建并生成口令
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
