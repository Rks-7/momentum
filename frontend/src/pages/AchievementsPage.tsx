import { useEffect, useState } from "react";
import { Lock, Sparkles, Zap } from "lucide-react";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";

type Badge = { id: string; name: string; sigil: string; tier: string; unlocked: boolean };
type Stats = { level: number; xp: number; xp_to_next: number; badges: Badge[] };

const TIER_COLORS: Record<string, string> = {
  bronze: "#CD7F32", silver: "#9CA3AF", gold: "#FFC94C", legendary: "#A855F7",
};

const SIGIL_EMOJI: Record<string, string> = {
  spark: "✨", flame: "🔥", feather: "🪶", laurel: "🏆",
  shield: "🛡️", lotus: "🧘", sun: "☀️", moon: "🌑",
  sword: "🗡️", crown: "👑", skull: "💀", ant: "🐜", dragon: "🐉",
};

export default function AchievementsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [celebrating, setCelebrating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setStats(await api.getAchievements());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const levelUp = async () => {
    const updated = await api.levelUp();
    setStats(updated);
    setCelebrating(true);
    setTimeout(() => setCelebrating(false), 1500);
  };

  if (loading || !stats) {
    return (
      <div className="page-fade">
        <Skeleton height={120} borderRadius={14} style={{ marginBottom: 20 }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 14 }}>
          <Skeleton height={140} borderRadius={14} />
          <Skeleton height={140} borderRadius={14} />
          <Skeleton height={140} borderRadius={14} />
          <Skeleton height={140} borderRadius={14} />
        </div>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((stats.xp / stats.xp_to_next) * 100));

  return (
    <div className="page-fade">
      <div className="glass-card" style={{ padding: 22, display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap", marginBottom: 20 }}>
        <div style={{ width: 76, height: 76, borderRadius: 22, background: "linear-gradient(135deg, var(--accent), var(--accent-2))", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", flexShrink: 0 }}>
          <Sparkles size={32} color="white" />
          <span style={{ position: "absolute", bottom: -6, right: -6, width: 26, height: 26, borderRadius: "50%", background: "var(--accent)", color: "white", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid var(--surface-solid)" }}>
            {stats.level}
          </span>
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-dim)", marginBottom: 6, fontWeight: 600 }}>
            <span>Level {stats.level}</span>
            <span>{stats.xp} / {stats.xp_to_next} XP</span>
          </div>
          <div style={{ height: 12, borderRadius: 999, background: "var(--border)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: "linear-gradient(90deg, var(--accent), var(--accent-2))", transition: "width 1s var(--ease-smooth)" }} />
          </div>
        </div>
      </div>

      {celebrating && (
        <div className="glass-card" style={{ padding: 16, textAlign: "center", marginBottom: 16, color: "var(--accent)", fontWeight: 700 }}>
          Level up! You're now level {stats.level}.
        </div>
      )}

      <div className="glass-card" style={{ padding: 22 }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>Trophy cabinet</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))", gap: 14 }}>
          {stats.badges.map((b) => {
            const color = TIER_COLORS[b.tier];
            const emoji = SIGIL_EMOJI[b.sigil] || "🏅";
            return (
              <div key={b.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
                <div style={{
                  width: 52, height: 52, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center",
                  background: b.unlocked ? `${color}22` : "var(--surface)", color: b.unlocked ? color : "var(--text-dim)",
                  opacity: b.unlocked ? 1 : 0.55, fontSize: 24,
                  border: b.unlocked ? `2px solid ${color}44` : "2px solid var(--border)",
                  boxShadow: b.unlocked ? `0 0 12px ${color}33` : "none",
                  transition: "all 0.3s ease",
                }}>
                  {b.unlocked ? emoji : <Lock size={16} />}
                </div>
                <div style={{ fontSize: 11, fontWeight: 600, color: b.unlocked ? "var(--text)" : "var(--text-dim)", lineHeight: 1.3 }}>{b.name}</div>
                {b.unlocked && <div style={{ fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", color, letterSpacing: 1 }}>{b.tier}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
