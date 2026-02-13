import { Button, Card, CardContent, Stack, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";

import CompactCard from "../components/CompactCard";
import SectionHeader from "../components/SectionHeader";

export default function DashboardSection({ usageItems, isTodaySigned, checkinStatus, onCheckin }) {
  return (
    <Stack spacing={2}>
      <SectionHeader title="仪表盘" />
      <Grid container spacing={2}>
        {usageItems.map((item) => (
          <Grid key={item.title} size={{ xs: 12, sm: 6, lg: 3 }}>
            <CompactCard title={item.title} value={item.value} helper={item.helper} />
          </Grid>
        ))}
      </Grid>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card>
            <CardContent>
              <Typography variant="h6">公告</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                欢迎来到进化之地。
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card>
            <CardContent>
              <Typography variant="h6">签到</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                {isTodaySigned
                  ? `今日已签到，连续 ${checkinStatus.streakDays || 0} 天`
                  : "今日未签到，点击下方按钮完成签到。"}
              </Typography>
              <Button variant={isTodaySigned ? "outlined" : "contained"} sx={{ mt: 2 }} disabled={isTodaySigned} onClick={onCheckin}>
                {isTodaySigned ? "今日已签" : "去签到"}
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}
