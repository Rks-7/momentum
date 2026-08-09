import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api, tokenStore } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      tokenStore.set(res.access_token, res.refresh_token);
      setUser(res.user);
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err.message || "invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card">
        <div className="auth-brand"><Sparkles size={20} color="white" /></div>
        <div className="auth-title display-font">Welcome back</div>
        <div className="auth-sub">Log in with your email and password.</div>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={submit}>
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input
              id="email" type="email" required autoFocus className="text-input"
              placeholder="you@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <label htmlFor="password">Password</label>
              <Link to="/forgot-password" style={{ fontSize: 12, color: "var(--text-dim)", textDecoration: "none" }}>Forgot password?</Link>
            </div>
            <input
              id="password" type="password" required className="text-input"
              placeholder="Your password" value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button className="btn-solid" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : "Log in"}
          </button>
        </form>

        <div className="auth-footer">
          Don't have an account? <a onClick={() => navigate("/register")}>Sign up</a>
        </div>
      </div>
    </div>
  );
}
