import { Alert, Button, Dialog, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";

export default function PasswordDialog({ passwordDialog, onClose }) {
  return (
    <Dialog open={passwordDialog.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{passwordDialog.title || "角色口令"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="warning">该口令仅展示一次，请立即保存。</Alert>
          <TextField value={passwordDialog.password || ""} fullWidth InputProps={{ readOnly: true }} />
          <Button variant="contained" onClick={onClose}>
            我已保存
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
