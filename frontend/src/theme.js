import { createTheme } from "@mui/material/styles";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0f766e",
      contrastText: "#ffffff"
    },
    secondary: {
      main: "#f97316",
      contrastText: "#ffffff"
    },
    background: {
      default: "#f5f3ef",
      paper: "#fffdf9"
    },
    text: {
      primary: "#1e293b",
      secondary: "#475569"
    }
  },
  shape: {
    borderRadius: 14
  },
  typography: {
    fontFamily: "\"Noto Sans SC\", \"Source Sans 3\", sans-serif",
    h1: { fontFamily: "\"Alegreya Sans SC\", \"Noto Sans SC\", sans-serif", fontWeight: 700 },
    h2: { fontFamily: "\"Alegreya Sans SC\", \"Noto Sans SC\", sans-serif", fontWeight: 700 },
    h3: {
      fontFamily: "\"Alegreya Sans SC\", \"Noto Sans SC\", sans-serif",
      fontWeight: 700
    },
    h4: {
      fontFamily: "\"Alegreya Sans SC\", \"Noto Sans SC\", sans-serif",
      fontWeight: 700
    },
    h5: {
      fontFamily: "\"Alegreya Sans SC\", \"Noto Sans SC\", sans-serif",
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
          border: "1px solid rgba(15, 23, 42, 0.1)",
          boxShadow: "0 10px 24px rgba(2, 8, 23, 0.04)"
        }
      }
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true
      }
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 999
        }
      }
    }
  }
});
