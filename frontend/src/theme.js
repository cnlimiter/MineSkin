import { createTheme } from "@mui/material/styles";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0f766e"
    },
    secondary: {
      main: "#d97706"
    },
    background: {
      default: "#f3f4f6",
      paper: "#ffffff"
    }
  },
  shape: {
    borderRadius: 12
  },
  typography: {
    fontFamily: "\"Outfit\", \"Noto Sans SC\", sans-serif",
    h3: {
      fontWeight: 700
    },
    h4: {
      fontWeight: 700
    },
    button: {
      textTransform: "none",
      fontWeight: 600
    }
  }
});
