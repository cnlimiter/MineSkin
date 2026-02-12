import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, ButtonGroup, Stack, Typography } from "@mui/material";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export default function SkinPreview3D({ imageUrl, width = 300, height = 300, title = "3D 预览" }) {
  const [rotation, setRotation] = useState({ x: -12, y: 26 });
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState("walk");
  const dragState = useRef({ active: false, x: 0, y: 0 });

  useEffect(() => {
    if (mode === "idle") {
      return;
    }
    let frame = 0;
    const timer = setInterval(() => {
      frame += 1;
      if (mode === "walk") {
        setRotation((prev) => ({ ...prev, y: (prev.y + 2) % 360 }));
      } else if (mode === "spin") {
        setRotation((prev) => ({ ...prev, y: (prev.y + 6) % 360 }));
      } else if (mode === "jump") {
        setRotation((prev) => ({ x: -10 + Math.sin(frame / 2) * 12, y: (prev.y + 4) % 360 }));
      }
    }, 100);
    return () => clearInterval(timer);
  }, [mode]);

  const transform = useMemo(
    () => `scale(${zoom}) rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)`,
    [rotation, zoom]
  );

  const onPointerDown = (event) => {
    dragState.current = { active: true, x: event.clientX, y: event.clientY };
    setMode("idle");
  };

  const onPointerMove = (event) => {
    if (!dragState.current.active) {
      return;
    }
    const deltaX = event.clientX - dragState.current.x;
    const deltaY = event.clientY - dragState.current.y;
    dragState.current = { active: true, x: event.clientX, y: event.clientY };
    setRotation((prev) => ({
      x: clamp(prev.x - deltaY * 0.25, -70, 70),
      y: prev.y + deltaX * 0.35
    }));
  };

  const onPointerUp = () => {
    dragState.current.active = false;
  };

  const onWheel = (event) => {
    event.preventDefault();
    setZoom((prev) => clamp(prev + (event.deltaY > 0 ? -0.08 : 0.08), 0.5, 2));
  };

  const reset = () => {
    setRotation({ x: -12, y: 26 });
    setZoom(1);
    setMode("walk");
  };

  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2">{title}</Typography>
      <Box
        sx={{
          width,
          height,
          borderRadius: 2,
          border: "1px solid rgba(98,0,238,0.2)",
          background:
            "radial-gradient(circle at 30% 20%, rgba(3,218,198,0.24), rgba(98,0,238,0.12) 45%, rgba(245,245,245,1) 100%)",
          perspective: "860px",
          overflow: "hidden",
          cursor: "grab",
          display: "grid",
          placeItems: "center",
          userSelect: "none"
        }}
        onMouseDown={onPointerDown}
        onMouseMove={onPointerMove}
        onMouseUp={onPointerUp}
        onMouseLeave={onPointerUp}
        onWheel={onWheel}
      >
        {imageUrl ? (
          <Box
            sx={{
              width: "55%",
              height: "88%",
              transformStyle: "preserve-3d",
              transform,
              transition: dragState.current.active ? "none" : "transform 120ms linear"
            }}
          >
            <Box
              component="img"
              src={imageUrl}
              alt="skin preview"
              sx={{
                width: "100%",
                height: "100%",
                borderRadius: 1.5,
                objectFit: "cover",
                transform: "translateZ(24px)",
                boxShadow: "0 18px 30px rgba(0,0,0,0.2)"
              }}
            />
            <Box
              sx={{
                position: "absolute",
                inset: 0,
                borderRadius: 1.5,
                transform: "translateZ(-24px) rotateY(180deg)",
                bgcolor: "rgba(0,0,0,0.08)"
              }}
            />
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            请选择皮肤后预览
          </Typography>
        )}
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
