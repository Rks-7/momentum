import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { api } from "../api/client";

export default function VerifyOtp() {
  const location = useLocation() as { state?: { email?: string } };
  const navigate = useNavigate();
  const email = location.state?.email;

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);

  if (!email) {
    // Direct navigation without registering first — send them back.
    navigate("/register");
    return null;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.verifyOtp(email, code);
      navigate("/set-password", { state: { pendingToken: res.pending_token } });
    } catch (err: any) {
      setError(err.message || "invalid code");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      await api.resendOtp(email);
      setResent(true);
      setTimeout(() => setResent(false), 4000);
    } catch (err: any) {
      setError(err.message || "could not resend code");
    }
  };

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card">
        <div className="auth-brand"><ShieldCheck size={20} color="white" /></div>
        <div className="auth-title display-font">Check your email</div>
        <div className="auth-sub">Enter the 6-digit code we sent to <strong>{email}</strong>.</div>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={submit}>
          <div className="auth-field">
            <label htmlFor="code">Verification code</label>
            <input
              id="code" required autoFocus inputMode="numeric" maxLength={6}
              className="text-input otp-input" placeholder="000000" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <button className="btn-solid" type="submit" disabled={loading || code.length !== 6}>
            {loading ? <span className="spinner" /> : "Verify code"}
          </button>
        </form>

        <div className="auth-footer">
          {resent ? "A new code is on its way." : (
            <>Didn't get it? <button className="auth-link" onClick={resend}>Resend code</button></>
          )}
        </div>
      </div>
    </div>
  );
}
