import { useState } from "react";
import { Sparkles, Sun, Moon, CheckSquare, Dumbbell, BookOpen, Brain, Target } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

const FOCUS_AREAS = [
  { id: "habits", label: "Habits", icon: CheckSquare },
  { id: "fitness", label: "Fitness", icon: Dumbbell },
  { id: "reading", label: "Reading", icon: BookOpen },
  { id: "mindfulness", label: "Mindfulness", icon: Brain },
  { id: "goals", label: "Goals", icon: Target },
];

const HABIT_TEMPLATES = [
  { id: "tpl1", name: "Morning run", category: "fitness" },
  { id: "tpl2", name: "Read 10 pages", category: "reading" },
  { id: "tpl3", name: "Meditate 5 minutes", category: "mindfulness" },
  { id: "tpl4", name: "Drink 2L water", category: "wellness" },
];

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { user, refreshMe } = useAuth();
  const [step, setStep] = useState(0);
  const [focusAreas, setFocusAreas] = useState<string[]>(["habits", "fitness"]);
  const [theme, setThemeLocal] = useState<"light" | "dark">(user?.theme_preference || "light");
  const [template, setTemplate] = useState(HABIT_TEMPLATES[0].id);
  const [saving, setSaving] = useState(false);

  const toggleFocus = (id: string) =>
    setFocusAreas((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]));

  const applyTheme = async (t: "light" | "dark") => {
    setThemeLocal(t);
    try {
      await api.setTheme(t);
    } catch {
      // non-fatal — theme still applies locally for this session
    }
  };

  const finish = async () => {
    setSaving(true);
    try {
      const chosen = HABIT_TEMPLATES.find((t) => t.id === template);
      if (chosen) {
        await api.createHabit({ name: chosen.name, category: chosen.category });
      }
      await api.completeOnboarding();
      await refreshMe();
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const chosenTemplate = HABIT_TEMPLATES.find((t) => t.id === template);

  return (
    <div className="auth-wrap">
      <div className="glass-card auth-card" style={{ maxWidth: 460 }}>
        <div className="onboarding-progress">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`onboarding-dot ${i <= step ? "active" : ""}`} />
          ))}
        </div>

        <div key={step} className="page-fade">
          {step === 0 && (
            <>
              <div className="auth-title display-font">Welcome to Momentum</div>
              <div className="auth-sub">What do you want to focus on? Pick as many as you like.</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {FOCUS_AREAS.map((f) => {
                  const active = focusAreas.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      onClick={() => toggleFocus(f.id)}
                      className="btn-ghost"
                      style={{
                        justifyContent: "flex-start", gap: 10,
                        border: `1.5px solid ${active ? "var(--accent)" : "var(--border)"}`,
                        color: active ? "var(--accent)" : "var(--text-dim)",
                        background: active ? "var(--accent-soft)" : "var(--surface)",
                      }}
                    >
                      <f.icon size={18} /> {f.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="auth-title display-font">Make it yours</div>
              <div className="auth-sub">Choose a theme and your first habit to track.</div>

              <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                <button
                  className="btn-ghost" style={{ flex: 1, border: `1.5px solid ${theme === "light" ? "var(--accent)" : "var(--border)"}`, color: theme === "light" ? "var(--accent)" : "var(--text-dim)" }}
                  onClick={() => applyTheme("light")}
                >
                  <Sun size={16} /> Light
                </button>
                <button
                  className="btn-ghost" style={{ flex: 1, border: `1.5px solid ${theme === "dark" ? "var(--accent)" : "var(--border)"}`, color: theme === "dark" ? "var(--accent)" : "var(--text-dim)" }}
                  onClick={() => applyTheme("dark")}
                >
                  <Moon size={16} /> Dark
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {HABIT_TEMPLATES.map((t) => (
                  <button
                    key={t.id} onClick={() => setTemplate(t.id)} className="btn-ghost"
                    style={{
                      justifyContent: "flex-start", textAlign: "left", fontSize: 12.5,
                      border: `1.5px solid ${template === t.id ? "var(--accent)" : "var(--border)"}`,
                      color: template === t.id ? "var(--accent)" : "var(--text-dim)",
                      background: template === t.id ? "var(--accent-soft)" : "var(--surface)",
                    }}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="auth-title display-font">Everything you need</div>
              <div className="auth-sub">Momentum has been updated with powerful new tools to help you succeed.</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="glass-card" style={{ padding: 14, display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <div style={{ background: "var(--accent-soft)", color: "var(--accent)", padding: 8, borderRadius: 10 }}><Sparkles size={18} /></div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>Mobile Ready</div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>Beautiful bottom navigation and smart layouts for tracking on the go.</div>
                  </div>
                </div>
                <div className="glass-card" style={{ padding: 14, display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <div style={{ background: "rgba(59, 130, 246, 0.15)", color: "#3B82F6", padding: 8, borderRadius: 10 }}><Target size={18} /></div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>Custom Goal Categories</div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>Organize your goals with custom colors and names.</div>
                  </div>
                </div>
                <div className="glass-card" style={{ padding: 14, display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <div style={{ background: "rgba(34, 181, 115, 0.15)", color: "#22B573", padding: 8, borderRadius: 10 }}><BookOpen size={18} /></div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>Advanced PDF Reports</div>
                    <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>Print perfect A4 summaries of your growth and insights.</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div style={{ width: 56, height: 56, borderRadius: 18, margin: "0 auto 16px", background: "linear-gradient(135deg, var(--accent), var(--accent-2))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Sparkles size={26} color="white" />
              </div>
              <div className="auth-title display-font" style={{ textAlign: "center" }}>You're all set</div>
              <div className="auth-sub" style={{ textAlign: "center" }}>
                We'll start you off tracking <strong>{chosenTemplate?.name}</strong> in {theme} mode. You can change everything later.
              </div>
            </>
          )}
        </div>

        <div className="onboarding-actions">
          {step > 0 ? (
            <button className="btn-ghost" onClick={() => setStep((s) => s - 1)}>Back</button>
          ) : (
            <button className="btn-ghost" onClick={async () => {
              setSaving(true);
              try {
                await api.completeOnboarding();
                await refreshMe();
                onDone();
              } finally {
                setSaving(false);
              }
            }}>Skip for now</button>
          )}
          {step < 3 ? (
            <button className="btn-solid" style={{ width: "auto" }} onClick={() => setStep((s) => s + 1)}>Continue</button>
          ) : (
            <button className="btn-solid" style={{ width: "auto" }} onClick={finish} disabled={saving}>
              {saving ? <span className="spinner" /> : "Get started"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
