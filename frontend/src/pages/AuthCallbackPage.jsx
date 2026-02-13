import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Container, Paper, Stack, Typography } from "@mui/material";

import { fetchSession } from "../api";

export default function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState("正在确认登录状态...");

  const errorText = useMemo(() => {
    const code = searchParams.get("error");
    if (!code) {
      return "";
    }
    const desc = searchParams.get("error_description");
    return desc ? `${code}: ${desc}` : code;
  }, [searchParams]);

  useEffect(() => {
    if (errorText) {
      setMessage("OIDC 登录失败，请返回登录页后重试。");
      return;
    }

    let mounted = true;
    (async () => {
      const session = await fetchSession();
      if (!mounted) {
        return;
      }
      if (session.authenticated) {
        navigate("/profiles/dashboard", { replace: true });
      } else {
        setMessage("尚未建立登录会话，请返回登录页重试。");
      }
    })();

    return () => {
      mounted = false;
    };
  }, [errorText, navigate]);

  return (
    <Container maxWidth="sm" sx={{ minHeight: "100vh", display: "grid", placeItems: "center", py: 4 }}>
      <Paper sx={{ width: "100%", p: 4 }}>
        <Stack spacing={2}>
          <Typography variant="h5">认证回调</Typography>
          {errorText ? <Alert severity="error">{errorText}</Alert> : null}
          <Typography color="text.secondary">{message}</Typography>
        </Stack>
      </Paper>
    </Container>
  );
}
