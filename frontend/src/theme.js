import { createTheme } from "@mui/material/styles";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      // AdminLTE-ish purple, closer to Blessing Skin v3 的视觉记忆
      main: "#605ca8",
      contrastText: "#ffffff"
    },
    secondary: {
      // 作为强调色，用于“成功/操作”按钮与高亮
      main: "#00a7d0",
      contrastText: "#ffffff"
    },
    background: {
      // AdminLTE 默认背景
      default: "#ecf0f5",
      paper: "#ffffff"
    },
    text: {
      primary: "#111827",
      secondary: "#4b5563"
    }
  },
  shape: {
    borderRadius: 10
  },
  typography: {
    fontFamily: "\"Roboto\", \"Noto Sans SC\", sans-serif",
    h3: {
      fontWeight: 700
    },
    h4: {
      fontWeight: 700
    },
    h5: {
      fontWeight: 700
    },
    button: {
      textTransform: "none",
      fontWeight: 600
    }
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          border: "1px solid rgba(17,24,39,0.08)"
        }
      }
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true
      }
    }
  }
});
