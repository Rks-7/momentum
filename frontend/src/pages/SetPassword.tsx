import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { api, tokenStore } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function SetPassword() {
  const location = useLocation() as { state?: { pendingToken?: string } };
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const pendingToken = location.state?.pendingToken;

  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!pendingToken) {
    navigate("/register");
    return null;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.setPassword(pendingToken, password, displayName);
      tokenStore.set(res.access_token, res.refresh_token);
      setUser(res.user);
      // Brand-new account -> onboarding_completed is always false here,
      // so this lands on the onboarding flow, exactly once.
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err.message || "could not set password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card">
        <div className="auth-brand"><Lock size={20} color="white" /></div>
        <div className="auth-title display-font">Set your password</div>
        <div className="auth-sub">Last step — this is what you'll use to log in from now on.</div>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={submit}>
          <div className="auth-field">
            <label htmlFor="displayName">Name (optional)</label>
            <input
              id="displayName" className="text-input" placeholder="What should we call you?"
              value={displayName} onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="password">Password</label>
            <input
              id="password" type="password" required autoFocus className="text-input"
              placeholder="At least 8 characters" value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="confirm">Confirm password</label>
            <input
              id="confirm" type="password" required className="text-input"
              placeholder="Re-enter your password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <button className="btn-solid" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : "Finish setting up"}
          </button>
        </form>
      </div>
    </div>
  );
}
