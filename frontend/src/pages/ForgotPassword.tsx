import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MoveLeft } from "lucide-react";
import { api, tokenStore } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "reset">("email");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  const { refreshMe } = useAuth();
  const navigate = useNavigate();

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError("");
    try {
      await api.forgotPassword(email);
      setStep("reset");
    } catch (err: any) {
      setError(err.message || "Failed to send reset code");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || password.length < 8) {
      setError("Please enter the code and a new password (min 8 characters)");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.resetPassword({ email, code, password });
      if (res.access_token) {
        tokenStore.set(res.access_token, res.refresh_token);
        await refreshMe();
        navigate("/");
      }
    } catch (err: any) {
      setError(err.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card page-fade">
        <Link to="/login" className="auth-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 24, fontSize: 13 }}>
          <MoveLeft size={14} /> Back to login
        </Link>
        
        <div className="auth-title display-font">Reset Password</div>
        
        {step === "email" ? (
          <>
            <div className="auth-sub">Enter your email and we'll send you a 6-digit code to reset your password.</div>
            <form onSubmit={handleSendCode}>
              <div className="input-group">
                <input
                  className="text-input"
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  autoFocus
                  required
                />
              </div>
              {error && <div className="auth-error">{error}</div>}
              <button className="btn-solid" type="submit" disabled={loading || !email}>
                {loading ? <span className="spinner" /> : "Send Reset Code"}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="auth-sub">Enter the 6-digit code sent to <strong>{email}</strong> and pick a new password.</div>
            <form onSubmit={handleReset}>
              <div className="input-group">
                <input
                  className="text-input"
                  type="text"
                  placeholder="6-digit code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={loading}
                  maxLength={6}
                  autoFocus
                  required
                />
              </div>
              <div className="input-group" style={{ marginTop: 12 }}>
                <input
                  className="text-input"
                  type="password"
                  placeholder="New password (min 8 chars)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  minLength={8}
                  required
                />
              </div>
              {error && <div className="auth-error">{error}</div>}
              <button className="btn-solid" type="submit" disabled={loading || !code || password.length < 8}>
                {loading ? <span className="spinner" /> : "Reset & Login"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
