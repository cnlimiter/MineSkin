import { Navigate, Route, Routes } from "react-router-dom";

import AuthCallbackPage from "./pages/AuthCallbackPage";
import LoginPage from "./pages/LoginPage";
import ProfileTexturesPage from "./pages/ProfileTexturesPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/profiles" element={<ProfileTexturesPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
