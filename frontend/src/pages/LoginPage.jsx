import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Paper,
  Stack,
  Typography
} from "@mui/material";
import LoginIcon from "@mui/icons-material/Login";

import { fetchSession, startOidcLogin } from "../api";

export default function LoginPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const session = await fetchSession();
        if (mounted && session.authenticated) {
          navigate("/profiles", { replace: true });
          return;
        }
      } catch {
        if (mounted) {
          setError("会话检查失败，请稍后重试。");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [navigate]);

  if (loading) {
    return (
      <Container maxWidth="sm" sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Stack alignItems="center" spacing={2}>
          <CircularProgress />
          <Typography>正在检查登录状态...</Typography>
        </Stack>
      </Container>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ minHeight: "100vh", display: "grid", placeItems: "center", py: 4 }}>
      <Paper
        elevation={0}
        sx={{
          width: "100%",
          p: { xs: 3, sm: 4 },
          border: "1px solid rgba(15,118,110,0.2)",
          backdropFilter: "blur(2px)"
        }}
      >
        <Stack spacing={3}>
          <Box>
            <Chip label="MineSkin 控制台" color="primary" variant="outlined" />
            <Typography variant="h4" sx={{ mt: 2 }}>
              登录并管理角色纹理
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mt: 1 }}>
              使用 OIDC 登录后，可直接修改你账号下 Minecraft 角色的皮肤与披风 URL。
            </Typography>
          </Box>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Button
            variant="contained"
            size="large"
            startIcon={<LoginIcon />}
            onClick={startOidcLogin}
          >
            使用 OIDC 登录
          </Button>
        </Stack>
      </Paper>
    </Container>
  );
}
