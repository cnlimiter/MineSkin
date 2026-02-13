import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, ButtonGroup, Stack, Typography } from "@mui/material";
import { FlyingAnimation, IdleAnimation, SkinViewer, WalkingAnimation } from "skinview3d";

const DEFAULT_POSE = Object.freeze({
  autoRotate: false,
  autoRotateSpeed: 1,
  fov: 70,
  zoom: 0.9
});

function applyMode(viewer, mode) {
  if (!viewer) {
    return;
  }

  viewer.autoRotate = false;
  viewer.animation = new IdleAnimation();

  if (mode === "walk") {
    viewer.animation = new WalkingAnimation();
    return;
  }

  if (mode === "jump") {
    viewer.animation = new FlyingAnimation();
    return;
  }

  if (mode === "spin") {
    viewer.animation = new IdleAnimation();
    viewer.autoRotate = true;
  }
}

export default function SkinPreview3D({ imageUrl, width = 300, height = 300, title = "3D 预览" }) {
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const [mode, setMode] = useState("walk");

  const normalizedUrl = useMemo(() => (imageUrl || "").trim(), [imageUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const viewer = new SkinViewer({
      canvas,
      width,
      height
    });

    viewer.controls.enablePan = false;
    viewer.controls.enableZoom = true;
    viewer.controls.enableRotate = true;

    viewer.fov = DEFAULT_POSE.fov;
    viewer.zoom = DEFAULT_POSE.zoom;
    viewer.autoRotateSpeed = DEFAULT_POSE.autoRotateSpeed;
    viewer.autoRotate = DEFAULT_POSE.autoRotate;

    viewerRef.current = viewer;

    return () => {
      viewerRef.current = null;
      viewer.dispose();
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }

    viewer.width = width;
    viewer.height = height;
  }, [width, height]);

  useEffect(() => {
    const viewer = viewerRef.current;
    applyMode(viewer, mode);
  }, [mode]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }

    if (normalizedUrl) {
      void viewer.loadSkin(normalizedUrl).catch(() => {});
      return;
    }

    viewer.loadSkin(null);
  }, [normalizedUrl]);

  const reset = () => {
    const viewer = viewerRef.current;
    setMode("walk");
    if (!viewer) {
      return;
    }

    viewer.autoRotateSpeed = DEFAULT_POSE.autoRotateSpeed;
    viewer.autoRotate = DEFAULT_POSE.autoRotate;
    viewer.fov = DEFAULT_POSE.fov;
    viewer.zoom = DEFAULT_POSE.zoom;
    viewer.resetCameraPose();
    applyMode(viewer, "walk");
  };

  return (
    <Stack spacing={1.5}>
      {title ? <Typography variant="subtitle2">{title}</Typography> : null}
      <Box
        sx={{
          width,
          height,
          borderRadius: 2,
          border: "1px solid rgba(0,0,0,0.12)",
          background:
            "radial-gradient(circle at 30% 20%, rgba(1, 135, 134, 0.12), rgba(34, 45, 50, 0.04) 45%, rgba(255,255,255,1) 100%)",
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
          userSelect: "none",
          position: "relative"
        }}
      >
        <Box
          component="canvas"
          ref={canvasRef}
          sx={{
            width: "100%",
            height: "100%",
            display: "block"
          }}
        />
        {!normalizedUrl ? (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              bgcolor: "rgba(255,255,255,0.65)",
              backdropFilter: "blur(2px)"
            }}
          >
            <Typography variant="body2" color="text.secondary">
              请选择皮肤后预览
            </Typography>
          </Box>
        ) : null}
      </Box>
      <ButtonGroup size="small" variant="outlined">
        <Button onClick={() => setMode("walk")}>行走</Button>
        <Button onClick={() => setMode("jump")}>跳跃</Button>
        <Button onClick={() => setMode("spin")}>旋转</Button>
        <Button onClick={() => setMode("idle")}>站立</Button>
        <Button onClick={reset}>重置</Button>
      </ButtonGroup>
    </Stack>
  );
}
