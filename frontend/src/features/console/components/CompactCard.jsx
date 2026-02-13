import { Card, CardContent, Stack, Typography } from "@mui/material";

export default function CompactCard({ title, value, helper }) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={0.6}>
          <Typography variant="body2" color="text.secondary">
            {title}
          </Typography>
          <Typography variant="h5">{value}</Typography>
          <Typography variant="caption" color="text.secondary">
            {helper}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
