import { useEffect, useState } from "react";
import { Check, Plus, Trophy, X } from "lucide-react";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";
import { useBadgeUnlock } from "../components/BadgeUnlockModal";

type LinkedHabit = { id: string; name: string; streak: number; done_today: boolean; consistency_rate: string };
type Milestone = { id: string; label: string; done: boolean };
type Goal = { id: string; title: string; category: string; deadline: string; milestones: Milestone[]; linked_habits?: LinkedHabit[] };

const CATEGORY_COLORS: Record<string, string> = {
  fitness: "#22B573", reading: "#3B82F6", mindfulness: "#A855F7", wellness: "#06B6D4",
};

const CUSTOM_COLORS = ["#E9642C", "#F59E0B", "#EC4899", "#8B5CF6", "#14B8A6", "#6366F1", "#EF4444"];

// Load any user-defined category colors from localStorage
function getCategoryColors(): Record<string, string> {
  const base: Record<string, string> = {
    fitness: "#22B573", reading: "#3B82F6", mindfulness: "#A855F7", wellness: "#06B6D4",
  };
  try {
    const custom = JSON.parse(localStorage.getItem("custom_category_colors") || "{}");
    return { ...base, ...custom };
  } catch { return base; }
}
function saveCategoryColor(name: string, color: string) {
  try {
    const existing = JSON.parse(localStorage.getItem("custom_category_colors") || "{}");
    existing[name] = color;
    localStorage.setItem("custom_category_colors", JSON.stringify(existing));
  } catch {}
}

function GrandConfetti() {
  const colors = ["#E9642C", "#FF8A4C", "#22B573", "#3B82F6", "#A855F7", "#F59E0B", "#EC4899"];
  const pieces = Array.from({ length: 150 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    color: colors[Math.floor(Math.random() * colors.length)],
    delay: Math.random() * 2,
    size: 6 + Math.random() * 8,
    duration: 1.5 + Math.random() * 2
  }));

  return (
    <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 9999, overflow: "hidden" }}>
      {pieces.map((p) => (
        <div
          key={p.id}
          style={{
            position: "absolute",
            top: -20,
            left: `${p.left}%`,
            background: p.color,
            width: p.size,
            height: p.size,
            borderRadius: Math.random() > 0.5 ? "50%" : "2px",
            animation: `confetti-fall ${p.duration}s linear ${p.delay}s forwards`,
          }}
        />
      ))}
      <style>
        {`
          @keyframes confetti-fall {
            0% { transform: translateY(0) rotate(0deg); opacity: 1; }
            100% { transform: translateY(100vh) rotate(720deg); opacity: 0; }
          }
        `}
      </style>
    </div>
  );
}

function NodeConfetti() {
  const pieces = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    angle: Math.random() * Math.PI * 2,
    velocity: 20 + Math.random() * 40,
    size: 4 + Math.random() * 4,
    color: ["#22B573", "#F59E0B", "#3B82F6"][Math.floor(Math.random() * 3)]
  }));

  return (
    <div style={{ position: "absolute", top: "50%", left: "50%", pointerEvents: "none", zIndex: 10 }}>
      {pieces.map((p) => {
        const tx = Math.cos(p.angle) * p.velocity;
        const ty = Math.sin(p.angle) * p.velocity;
        return (
          <div
            key={p.id}
            style={{
              position: "absolute", width: p.size, height: p.size, background: p.color, borderRadius: "50%",
              animation: `node-burst 0.6s ease-out forwards`,
              // Passing custom properties via style is tricky in React without casting, let's just use a simple translation
              transform: `translate(${tx}px, ${ty}px)`,
              opacity: 0,
            }}
          />
        );
      })}
      <style>
        {`
          @keyframes node-burst {
            0% { transform: translate(0, 0) scale(1); opacity: 1; }
            100% { transform: inherit; opacity: 0; }
          }
        `}
      </style>
    </div>
  );
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("fitness");
  const [customCategory, setCustomCategory] = useState("");
  const [customColor, setCustomColor] = useState(CUSTOM_COLORS[0]);
  const [showCustom, setShowCustom] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [milestoneDraft, setMilestoneDraft] = useState("");
  const [milestones, setMilestones] = useState<string[]>([]);
  const [leveledUp, setLeveledUp] = useState(false);
  const [grandConfetti, setGrandConfetti] = useState(false);
  const [nodeConfettiId, setNodeConfettiId] = useState<string | null>(null);
  const { showBadges } = useBadgeUnlock();

  const load = async () => {
    setLoading(true);
    try {
      setGoals(await api.listGoals());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggle = async (goalId: string, milestoneId: string) => {
    // Find before state to see if we're completing it
    const goal = goals.find(g => g.id === goalId);
    const m = goal?.milestones.find(m => m.id === milestoneId);
    const wasDone = m?.done;
    const willBeDone = !wasDone;

    // Trigger local confetti
    if (willBeDone) {
      // Check if it's the last one
      const total = goal?.milestones.length || 0;
      const doneBefore = goal?.milestones.filter(x => x.done).length || 0;
      const isGoalCompletion = (doneBefore === total - 1);

      if ((window as any).confetti) {
        if (isGoalCompletion) {
          // Firecrackers on goal completion
          const duration = 3000;
          const animationEnd = Date.now() + duration;
          const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 10000 };
          const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

          const interval = setInterval(function() {
            const timeLeft = animationEnd - Date.now();
            if (timeLeft <= 0) {
              return clearInterval(interval);
            }
            const particleCount = 50 * (timeLeft / duration);
            (window as any).confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
            (window as any).confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
          }, 250);
        } else {
          // Normal confetti on milestone completion
          (window as any).confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.8 },
            zIndex: 10000
          });
        }
      }
    }

    setGoals((prev) =>
      prev.map((g) =>
        g.id === goalId ? { ...g, milestones: g.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m)) } : g
      )
    );
    try {
      const res = await api.toggleMilestone(goalId, milestoneId);
      if (res.leveled_up) {
        setLeveledUp(true);
        setTimeout(() => setLeveledUp(false), 3000);
      }
      if (res.unlocked_badges?.length) {
        showBadges(res.unlocked_badges);
      }
    } catch {
      load();
    }
  };

  const addMilestoneDraft = () => {
    if (!milestoneDraft.trim()) return;
    setMilestones((prev) => [...prev, milestoneDraft.trim()]);
    setMilestoneDraft("");
  };

  const submitGoal = async () => {
    if (!title.trim() || milestones.length === 0) return;
    const finalCategory = showCustom ? customCategory.toLowerCase().trim() : category;
    if (!finalCategory) return;
    if (showCustom && customCategory.trim()) {
      saveCategoryColor(finalCategory, customColor);
    }
    await api.createGoal({
      title: title.trim(),
      category: finalCategory,
      deadline,
      milestones: milestones.map((label) => ({ label })),
    });
    setTitle(""); setDeadline(""); setMilestones([]); setAdding(false);
    setCustomCategory(""); setShowCustom(false); setCategory("fitness");
    load();
  };

  const removeGoal = async (id: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
    await api.deleteGoal(id);
  };

  if (loading) {
    return (
      <div className="page-fade">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Skeleton height={80} borderRadius={14} />
          <Skeleton height={80} borderRadius={14} />
          <Skeleton height={80} borderRadius={14} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-fade">
      {leveledUp && (
        <div className="glass-card" style={{ padding: "10px 14px", marginBottom: 14, fontSize: 12.5, fontWeight: 700, color: "var(--accent)", textAlign: "center" }}>
          🎉 Level up!
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {goals.map((g) => {
          const done = g.milestones.filter((m) => m.done).length;
          const pct = g.milestones.length ? Math.round((done / g.milestones.length) * 100) : 0;
          const color = getCategoryColors()[g.category] || "var(--accent)";
          const completed = pct === 100;
          return (
            <div key={g.id} className="glass-card" style={{ padding: 16, boxShadow: completed ? "0 0 0 1.5px rgba(34,181,115,0.35)" : undefined, position: "relative" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{g.title}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>{g.deadline || "No deadline"} &middot; {done}/{g.milestones.length} milestones</div>
                </div>
                {completed && (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: "#22B573", background: "rgba(34,181,115,0.14)", padding: "5px 10px", borderRadius: 999 }}>
                    <Trophy size={12} /> Done
                  </div>
                )}
                <button className="auth-link" onClick={() => removeGoal(g.id)}><X size={16} /></button>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: "var(--border)", overflow: "hidden", marginTop: 12 }}>
                <div style={{ height: "100%", width: `${pct}%`, background: completed ? "linear-gradient(90deg,#22B573,#4ADE80)" : `linear-gradient(90deg, ${color}, ${color}CC)`, transition: "width 0.8s var(--ease-smooth)" }} />
              </div>

              {/* Linked Habits Panel */}
              {g.linked_habits && g.linked_habits.length > 0 && (
                <div style={{ marginTop: 16, background: "rgba(0,0,0,0.02)", padding: 12, borderRadius: 12, border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, color: "var(--text-dim)", marginBottom: 8 }}>Linked Habits</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {g.linked_habits.map(h => (
                      <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <div style={{ width: 8, height: 8, borderRadius: "50%", background: h.done_today ? color : "var(--border)" }} />
                          <span style={{ fontWeight: 600 }}>{h.name}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ color: "var(--text-dim)", fontSize: 11 }}>{h.consistency_rate}</span>
                          <span style={{ fontWeight: 700, color: h.streak > 2 ? "#E9642C" : "var(--text)" }}>🔥 {h.streak}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vertical Winding Milestone Map */}
              <div style={{ position: "relative", marginTop: 24, marginBottom: 12 }}>
                {/* Center dashed line */}
                <div style={{ position: "absolute", top: 16, bottom: 16, left: "50%", transform: "translateX(-50%)", width: 2, borderLeft: "2px dashed var(--border)", zIndex: 0 }} />
                
                <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                  {g.milestones.map((m, i) => {
                    const isLeft = i % 2 === 0;
                    return (
                      <div key={m.id} style={{ display: "flex", justifyContent: isLeft ? "flex-start" : "flex-end", position: "relative", height: 50, zIndex: 1 }}>
                        
                        {/* Connecting line to center */}
                        <div style={{ 
                          position: "absolute", top: "50%", 
                          left: isLeft ? "calc(50% - 20px)" : "50%",
                          width: 20, height: 2, 
                          borderTop: "2px dashed var(--border)", 
                          zIndex: 0 
                        }} />

                        {/* Node */}
                        <div style={{ 
                          position: "absolute", top: "50%", transform: "translateY(-50%)", 
                          left: isLeft ? "calc(50% - 40px)" : "calc(50% + 16px)",
                          width: 24, height: 24, borderRadius: "50%", 
                          border: `2px solid ${m.done ? color : "var(--border)"}`, 
                          background: m.done ? color : "var(--surface)", 
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: "pointer", zIndex: 2,
                          boxShadow: "0 2px 4px rgba(0,0,0,0.1)"
                        }} onClick={() => toggle(g.id, m.id)}>
                          {m.done && <Check size={13} color="white" strokeWidth={3.5} />}
                        </div>
                        
                        {/* Label */}
                        <div style={{ 
                          position: "absolute", top: "50%", transform: "translateY(-50%)",
                          left: isLeft ? "auto" : "calc(50% + 50px)",
                          right: isLeft ? "calc(50% + 50px)" : "auto",
                          width: "calc(50% - 60px)",
                          textAlign: isLeft ? "right" : "left",
                          fontSize: 12.5, fontWeight: 600, 
                          color: m.done ? "var(--text)" : "var(--text-dim)",
                          textDecoration: m.done ? "line-through" : "none"
                        }}>
                          {m.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!adding ? (
        <button onClick={() => setAdding(true)} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", marginTop: 12, padding: "13px 16px", border: "1.5px dashed var(--border)", borderRadius: "var(--radius-md)", background: "transparent", color: "var(--text-dim)", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
          <Plus size={16} /> Add a new goal
        </button>
      ) : (
        <div className="glass-card" style={{ marginTop: 12, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <input className="text-input" placeholder="e.g. Learn to play guitar" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="text-input" placeholder="Deadline (e.g. Dec 2026) — optional" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {Object.entries(getCategoryColors()).map(([key, color]) => (
              <button key={key} onClick={() => { setCategory(key); setShowCustom(false); }} style={{ border: `1px solid ${category === key && !showCustom ? color : "var(--border)"}`, background: category === key && !showCustom ? color : "transparent", color: category === key && !showCustom ? "white" : "var(--text-dim)", padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer", textTransform: "capitalize" }}>
                {key}
              </button>
            ))}
            <button onClick={() => setShowCustom(true)} style={{ border: `1px solid ${showCustom ? customColor : "var(--border)"}`, background: showCustom ? customColor : "transparent", color: showCustom ? "white" : "var(--text-dim)", padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              + Custom
            </button>
          </div>
          {showCustom && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input className="text-input" placeholder="Category name (e.g. Career)" value={customCategory} onChange={(e) => { setCustomCategory(e.target.value); setCategory(e.target.value.toLowerCase().trim()); }} style={{ flex: 1 }} />
              <div style={{ display: "flex", gap: 4 }}>
                {CUSTOM_COLORS.map((c) => (
                  <div key={c} onClick={() => setCustomColor(c)} style={{ width: 22, height: 22, borderRadius: 6, background: c, cursor: "pointer", border: customColor === c ? "2px solid var(--text)" : "2px solid transparent", transition: "border 0.15s ease" }} />
                ))}
              </div>
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <input className="text-input" placeholder="Add a milestone" value={milestoneDraft} onChange={(e) => setMilestoneDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addMilestoneDraft()} />
            <button className="btn-ghost" onClick={addMilestoneDraft}>Add</button>
          </div>
          {milestones.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {milestones.map((m, i) => (
                <span key={i} style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-dim)", background: "var(--surface)", border: "1px solid var(--border)", padding: "4px 10px", borderRadius: 999 }}>{m}</span>
              ))}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn-solid" style={{ width: "auto" }} onClick={submitGoal}>Add goal</button>
          </div>
        </div>
      )}
    </div>
  );
}
