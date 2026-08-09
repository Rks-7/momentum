import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api } from "../api/client";

export default function Register() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.register(email);
      navigate("/verify-otp", { state: { email } });
    } catch (err: any) {
      setError(err.message || "could not start registration");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card">
        <div className="auth-brand"><Sparkles size={20} color="white" /></div>
        <div className="auth-title display-font">Create your account</div>
        <div className="auth-sub">We'll email you a 6-digit code to verify it's really you.</div>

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
          <button className="btn-solid" type="submit" disabled={loading}>
            {loading ? <span className="spinner" /> : "Send verification code"}
          </button>
        </form>

        <div className="auth-footer">
          Already have an account? <a onClick={() => navigate("/login")}>Log in</a>
        </div>
      </div>
    </div>
  );
}
