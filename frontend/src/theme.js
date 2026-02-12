import { createTheme } from "@mui/material/styles";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#6200ee"
    },
    secondary: {
      main: "#03dac6"
    },
    background: {
      default: "#f5f5f5",
      paper: "#ffffff"
    }
  },
  shape: {
    borderRadius: 12
  },
  typography: {
    fontFamily: "\"Roboto\", \"Noto Sans SC\", sans-serif",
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
