import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/session": "http://127.0.0.1:8000",
      "/sessionserver": "http://127.0.0.1:8000",
      "/.well-known": "http://127.0.0.1:8000"
    }
  }
});
