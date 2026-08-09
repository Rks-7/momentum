import { useState } from "react";
import { Download, Trash2, KeyRound } from "lucide-react";
import { api, tokenStore } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  
  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdError, setPwdError] = useState("");

  // Delete account state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Export state
  const [exportLoading, setExportLoading] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setPwdError("New password must be at least 8 characters");
      return;
    }
    setPwdLoading(true);
    setPwdError("");
    setPwdMsg("");
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      setPwdMsg("Password successfully updated.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err: any) {
      setPwdError(err.message || "Failed to change password");
    } finally {
      setPwdLoading(false);
    }
  };

  const handleExport = async () => {
    setExportLoading(true);
    try {
      await api.exportData();
    } catch (err) {
      alert("Failed to export data");
    } finally {
      setExportLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await api.deleteAccount();
      tokenStore.clear();
      setUser(null);
    } catch (err: any) {
      alert(err.message || "Failed to delete account");
      setDeleteLoading(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="page-fade" style={{ maxWidth: 600, margin: "0 auto", paddingBottom: 40 }}>
      <div style={{ padding: "0 20px" }}>
        <h1 className="display-font" style={{ fontSize: 24, fontWeight: 700, margin: "24px 0" }}>Settings</h1>
        
        {/* Profile Info */}
        <div className="glass-card" style={{ padding: 24, marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-dim)", marginBottom: 16 }}>Profile Information</div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{user?.display_name || "User"}</div>
          <div style={{ fontSize: 14, color: "var(--text-dim)", marginTop: 4 }}>{user?.email}</div>
        </div>

        {/* Change Password */}
        <div className="glass-card" style={{ padding: 24, marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "var(--text-dim)", marginBottom: 16 }}>
            <KeyRound size={16} /> Change Password
          </div>
          <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>Current Password</label>
              <input 
                type="password" 
                className="text-input" 
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                required 
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>New Password</label>
              <input 
                type="password" 
                className="text-input" 
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required 
                minLength={8}
              />
            </div>
            {pwdError && <div style={{ color: "#EF4444", fontSize: 12, fontWeight: 600 }}>{pwdError}</div>}
            {pwdMsg && <div style={{ color: "#22B573", fontSize: 12, fontWeight: 600 }}>{pwdMsg}</div>}
            <button type="submit" className="btn-solid" style={{ width: "auto", alignSelf: "flex-start", marginTop: 8 }} disabled={pwdLoading}>
              {pwdLoading ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>

        {/* Danger Zone */}
        <div className="glass-card" style={{ padding: 24, border: "1px solid rgba(239, 68, 68, 0.3)" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#EF4444", marginBottom: 16 }}>Danger Zone</div>
          
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 16, borderBottom: "1px solid var(--border)", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Export Data</div>
              <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 4 }}>Download all your habits, fitness data, and history as JSON.</div>
            </div>
            <button className="btn-ghost" style={{ width: "auto", color: "var(--text)" }} onClick={handleExport} disabled={exportLoading}>
              {exportLoading ? "Exporting..." : <><Download size={16} style={{ marginRight: 6 }} /> Export</>}
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Delete Account</div>
              <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 4 }}>Permanently remove your account and all associated data.</div>
            </div>
            {showDeleteConfirm ? (
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-ghost" style={{ width: "auto" }} onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
                <button className="btn-solid" style={{ width: "auto", background: "#EF4444", color: "white" }} onClick={handleDelete} disabled={deleteLoading}>
                  {deleteLoading ? "Deleting..." : "Confirm"}
                </button>
              </div>
            ) : (
              <button className="btn-ghost" style={{ width: "auto", color: "#EF4444", border: "1px solid rgba(239, 68, 68, 0.3)" }} onClick={() => setShowDeleteConfirm(true)}>
                <Trash2 size={16} style={{ marginRight: 6 }} /> Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
