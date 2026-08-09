import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Register from "./pages/Register";
import VerifyOtp from "./pages/VerifyOtp";
import SetPassword from "./pages/SetPassword";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import Onboarding from "./pages/Onboarding";
import AppShell from "./pages/AppShell";
import { BadgeProvider } from "./components/BadgeUnlockModal";

function Gate() {
  const { user, loading, refreshMe } = useAuth();

  if (loading) {
    return <div style={{ minHeight: "100vh" }} />;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/verify-otp" element={<VerifyOtp />} />
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Logged in but hasn't finished the one-time onboarding flow yet —
  // this is the ONLY place onboarding is shown. Once
  // onboarding_completed flips to true server-side, refreshMe() picks
  // that up and this branch never renders again for this user.
  if (!user.onboarding_completed) {
    return <Onboarding onDone={refreshMe} />;
  }

  return (
    <Routes>
      <Route path="*" element={<AppShell />} />
    </Routes>
  );
}

export default function App() {
  return (
    <div className="app-root light">
      <BrowserRouter>
        <AuthProvider>
          <BadgeProvider>
            <Gate />
          </BadgeProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
