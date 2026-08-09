import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";

type UnlockedBadge = {
  id: string;
  name: string;
  sigil: string;
  tier: string;
};

type BadgeContextValue = {
  showBadges: (badges: UnlockedBadge[]) => void;
};

const BadgeContext = createContext<BadgeContextValue | null>(null);

export function useBadgeUnlock() {
  const ctx = useContext(BadgeContext);
  if (!ctx) throw new Error("useBadgeUnlock must be used within BadgeProvider");
  return ctx;
}

const TIER_COLORS: Record<string, string> = {
  bronze: "#CD7F32",
  silver: "#9CA3AF",
  gold: "#FFC94C",
  legendary: "#A855F7",
};

const TIER_GLOW: Record<string, string> = {
  bronze: "rgba(205, 127, 50, 0.4)",
  silver: "rgba(156, 163, 175, 0.4)",
  gold: "rgba(255, 201, 76, 0.5)",
  legendary: "rgba(168, 85, 247, 0.6)",
};

const SIGIL_EMOJI: Record<string, string> = {
  spark: "✨",
  flame: "🔥",
  feather: "🪶",
  laurel: "🏆",
  shield: "🛡️",
  lotus: "🧘",
  sun: "☀️",
  moon: "🌑",
  sword: "🗡️",
  crown: "👑",
  skull: "💀",
  ant: "🐜",
  dragon: "🐉",
};

export function BadgeProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<UnlockedBadge[]>([]);
  const [current, setCurrent] = useState<UnlockedBadge | null>(null);
  const [visible, setVisible] = useState(false);

  const showBadges = useCallback((badges: UnlockedBadge[]) => {
    if (!badges || badges.length === 0) return;
    setQueue((prev) => [...prev, ...badges]);
  }, []);

  // Process the queue: show one badge at a time
  useEffect(() => {
    if (current || queue.length === 0) return;
    const [next, ...rest] = queue;
    setCurrent(next);
    setQueue(rest);
    // Trigger enter animation
    requestAnimationFrame(() => setVisible(true));
  }, [queue, current]);

  // Auto-dismiss after 4 seconds
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(() => setCurrent(null), 500); // wait for exit animation
    }, 4000);
    return () => clearTimeout(timer);
  }, [current]);

  const dismiss = () => {
    setVisible(false);
    setTimeout(() => setCurrent(null), 500);
  };

  const tier = current?.tier || "bronze";
  const color = TIER_COLORS[tier] || TIER_COLORS.bronze;
  const glow = TIER_GLOW[tier] || TIER_GLOW.bronze;
  const emoji = SIGIL_EMOJI[current?.sigil || "spark"] || "🏅";

  return (
    <BadgeContext.Provider value={{ showBadges }}>
      {children}
      {current && (
        <div
          className={`badge-unlock-overlay ${visible ? "badge-visible" : ""}`}
          onClick={dismiss}
        >
          {/* Particle ring */}
          <div className="badge-particles">
            {Array.from({ length: 20 }).map((_, i) => (
              <div
                key={i}
                className="badge-particle"
                style={{
                  background: color,
                  animationDelay: `${i * 0.1}s`,
                  left: `${50 + 40 * Math.cos((i * Math.PI * 2) / 20)}%`,
                  top: `${50 + 40 * Math.sin((i * Math.PI * 2) / 20)}%`,
                }}
              />
            ))}
          </div>

          <div className="badge-unlock-card" style={{ borderColor: color }}>
            <div className="badge-unlock-glow" style={{ background: glow }} />
            <div className="badge-rank-label" style={{ color }}>{tier.toUpperCase()}</div>
            <div className="badge-sigil-container">
              <div className="badge-sigil-ring" style={{ borderColor: color, boxShadow: `0 0 30px ${glow}, 0 0 60px ${glow}` }}>
                <span className="badge-sigil-emoji">{emoji}</span>
              </div>
            </div>
            <div className="badge-unlock-title">BADGE UNLOCKED</div>
            <div className="badge-unlock-name" style={{ color }}>{current.name}</div>
            <div className="badge-unlock-hint">Tap to dismiss</div>
          </div>
        </div>
      )}
    </BadgeContext.Provider>
  );
}
