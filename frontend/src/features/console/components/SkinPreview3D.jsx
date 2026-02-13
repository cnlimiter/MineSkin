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

  if (mode === "walk") {
    viewer.autoRotate = false;
    viewer.animation = new WalkingAnimation();
    return;
  }

  if (mode === "jump") {
    viewer.autoRotate = false;
    viewer.animation = new FlyingAnimation();
    return;
  }

  if (mode === "spin") {
    viewer.animation = new IdleAnimation();
    viewer.autoRotate = true;
    return;
  }

  viewer.autoRotate = false;
  viewer.animation = new IdleAnimation();
}

function getElementSize(el) {
  if (!el) {
    return { width: 0, height: 0 };
  }

  // Prefer clientWidth/clientHeight: stable and excludes borders.
  return {
    width: Math.max(0, Math.floor(el.clientWidth || 0)),
    height: Math.max(0, Math.floor(el.clientHeight || 0))
  };
}

export default function SkinPreview3D({
  imageUrl,
  width = 300,
  height = 300,
  title = "3D 预览",
  interactive = true
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);

  const [mode, setMode] = useState("walk");

  const normalizedUrl = useMemo(() => (imageUrl || "").trim(), [imageUrl]);
  const effectiveMode = interactive ? mode : "idle";

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) {
      return;
    }

    const fallbackWidth = typeof width === "number" ? width : 300;
    const fallbackHeight = typeof height === "number" ? height : 300;

    const viewer = new SkinViewer({
      canvas,
      width: fallbackWidth,
      height: fallbackHeight
    });

    viewer.fov = DEFAULT_POSE.fov;
    viewer.zoom = DEFAULT_POSE.zoom;
    viewer.autoRotateSpeed = DEFAULT_POSE.autoRotateSpeed;
    viewer.autoRotate = DEFAULT_POSE.autoRotate;

    viewer.controls.enablePan = false;
    viewer.controls.enableRotate = interactive;
    viewer.controls.enableZoom = interactive;
    viewer.controls.enabled = interactive;

    viewerRef.current = viewer;

    const updateSize = () => {
      const { width: w, height: h } = getElementSize(container);
      if (!w || !h) {
        return;
      }
      viewer.width = w;
      viewer.height = h;
      viewer.render();
    };

    // First size sync after layout.
    const raf = window.requestAnimationFrame(updateSize);

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateSize());
      ro.observe(container);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      if (ro) {
        ro.disconnect();
      }

      viewerRef.current = null;
      viewer.dispose();
    };
  }, [interactive, width, height]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }

    applyMode(viewer, effectiveMode);
    viewer.render();

    if (!interactive) {
      viewer.renderPaused = true;
    } else {
      viewer.renderPaused = false;
    }
  }, [effectiveMode, interactive]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }

    viewer.renderPaused = false;

    if (normalizedUrl) {
      void viewer
        .loadSkin(normalizedUrl)
        .then(() => {
          viewer.render();
          if (!interactive) {
            viewer.renderPaused = true;
          }
        })
        .catch(() => {
          viewer.render();
        });
      return;
    }

    viewer.loadSkin(null);
    viewer.render();
    if (!interactive) {
      viewer.renderPaused = true;
    }
  }, [normalizedUrl, interactive]);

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
    viewer.render();
  };

  return (
    <Stack spacing={1.5}>
      {title ? <Typography variant="subtitle2">{title}</Typography> : null}
      <Box
        ref={containerRef}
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

      {interactive ? (
        <ButtonGroup size="small" variant="outlined">
          <Button onClick={() => setMode("walk")}>行走</Button>
          <Button onClick={() => setMode("jump")}>跳跃</Button>
          <Button onClick={() => setMode("spin")}>旋转</Button>
          <Button onClick={() => setMode("idle")}>站立</Button>
          <Button onClick={reset}>重置</Button>
        </ButtonGroup>
      ) : null}
    </Stack>
  );
}
