import { Box, Stack, Typography } from "@mui/material";

export default function SectionHeader({ title, subtitle, action }) {
  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} justifyContent="space-between" alignItems={{ md: "center" }}>
      <Box>
        <Typography variant="h4">{title}</Typography>
        {subtitle ? <Typography color="text.secondary">{subtitle}</Typography> : null}
      </Box>
      {action || null}
    </Stack>
  );
}
