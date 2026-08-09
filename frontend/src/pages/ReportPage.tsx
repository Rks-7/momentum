import { useEffect, useState } from "react";
import { Download, FileText, TrendingUp, TrendingDown, Minus, Calendar, Dumbbell, CheckSquare, Target, Trophy, Zap, BarChart3, Activity } from "lucide-react";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

type Trend = { current: number; previous: number };
type HabitDetail = { name: string; category: string; completions: number; streak: number };
type WorkoutDetail = { type: string; count: number; total_mins: number };
type GoalMilestone = { label: string; done: boolean };
type GoalHabit = { name: string; streak: number; done_today: boolean; consistency_rate: string };

type GoalDetail = { 
  id: string;
  title: string; 
  category: string; 
  total_milestones: number; 
  done_milestones: number;
  milestones: GoalMilestone[];
  linked_habits: GoalHabit[];
};
type BadgeDetail = { name: string; sigil: string; tier: string };
type HeatmapEntry = { date: string; count: number };
type DailyStat = { date: string; habits: number; volume: number };

type ReportData = {
  display_name: string;
  range_type: string;
  period_start: string;
  period_end: string;
  generated_at: string;
  habits_total: number;
  longest_habit_streak: number;
  habits_done: Trend;
  workouts: Trend;
  minutes: Trend;
  volume: Trend;
  goals_completed: Trend;
  goals_on_track: number;
  tasks_due: number;
  tasks_done: Trend;
  badges_unlocked: Trend;
  level: number;
  xp: number;
  xp_to_next: number;
  consistency_score: number;
  active_days: number;
  total_days: number;
  habits: HabitDetail[];
  workout_breakdown: WorkoutDetail[];
  goals: GoalDetail[];
  new_badges: BadgeDetail[];
  heatmap: HeatmapEntry[];
  daily_stats: DailyStat[];
  insights: string[];
};

const SIGIL_EMOJI: Record<string, string> = {
  spark: "✨", flame: "🔥", feather: "🪶", laurel: "🏆",
  shield: "🛡️", lotus: "🧘", sun: "☀️", moon: "🌑",
  sword: "🗡️", crown: "👑", skull: "💀", ant: "🐜", dragon: "🐉",
};

const TIER_COLORS: Record<string, string> = {
  bronze: "#CD7F32", silver: "#9CA3AF", gold: "#FFC94C", legendary: "#A855F7",
};

const CAT_COLORS: Record<string, string> = {
  fitness: "#22B573", reading: "#3B82F6", mindfulness: "#A855F7", wellness: "#06B6D4",
  strength: "#E9642C", cardio: "#3B82F6", flexibility: "#22B573", sports: "#F59E0B",
};

function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function TrendBadge({ trend }: { trend: Trend }) {
  if (trend.previous === 0 && trend.current === 0) return <span className="report-trend neutral">—</span>;
  if (trend.current > trend.previous) {
    const pct = trend.previous > 0 ? Math.round(((trend.current - trend.previous) / trend.previous) * 100) : 100;
    return <span className="report-trend up"><TrendingUp size={12} /> +{pct}%</span>;
  }
  if (trend.current < trend.previous) {
    const pct = trend.previous > 0 ? Math.round(((trend.previous - trend.current) / trend.previous) * 100) : 100;
    return <span className="report-trend down"><TrendingDown size={12} /> -{pct}%</span>;
  }
  return <span className="report-trend neutral"><Minus size={12} /> Same</span>;
}

export default function ReportPage() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"week" | "month">("week");

  const load = async (r: "week" | "month") => {
    setLoading(true);
    try {
      setData(await api.getReport(r));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(range); }, [range]);

  const handlePrint = () => window.print();

  if (loading) {
    return (
      <div className="page-fade">
        <Skeleton height={60} borderRadius={14} style={{ marginBottom: 16 }} />
        <Skeleton height={200} borderRadius={14} style={{ marginBottom: 16 }} />
        <Skeleton height={300} borderRadius={14} />
      </div>
    );
  }

  if (!data) return <div className="page-fade">Could not load report.</div>;

  const xpPct = Math.min(100, Math.round((data.xp / data.xp_to_next) * 100));

  return (
    <div className="page-fade report-container">
      {/* ---- Controls (hidden in print) ---- */}
      <div className="report-controls no-print">
        <div style={{ display: "flex", gap: 8 }}>
          <button className={`report-range-btn ${range === "week" ? "active" : ""}`} onClick={() => setRange("week")}>Weekly</button>
          <button className={`report-range-btn ${range === "month" ? "active" : ""}`} onClick={() => setRange("month")}>Monthly</button>
        </div>
        <button className="btn-solid" onClick={handlePrint} style={{ gap: 8 }}>
          <Download size={15} /> Download PDF
        </button>
      </div>

      {/* ================= REPORT BODY ================= */}
      <div className="report-body">

        {/* ---- Header ---- */}
        <div className="report-header">
          <div className="report-logo">
            <div className="report-logo-icon">M</div>
            <span className="report-logo-text display-font">Momentum</span>
          </div>
          <div className="report-title-block">
            <h1 className="report-title display-font">
              {range === "week" ? "Weekly" : "Monthly"} Performance Report
            </h1>
            <p className="report-period">
              <Calendar size={14} />
              {formatDate(data.period_start)} — {formatDate(data.period_end)}
            </p>
            <p className="report-user">{data.display_name || "Hunter"}</p>
          </div>
        </div>

        {/* ---- Consistency Score ---- */}
        <div className="report-score-card">
          <div className="report-score-ring">
            <svg viewBox="0 0 100 100" className="report-ring-svg">
              <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
              <circle cx="50" cy="50" r="42" fill="none" stroke="url(#scoreGrad)" strokeWidth="8"
                strokeDasharray={`${data.consistency_score * 2.64} 264`}
                strokeLinecap="round" transform="rotate(-90 50 50)" />
              <defs>
                <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E9642C" />
                  <stop offset="100%" stopColor="#FFC94C" />
                </linearGradient>
              </defs>
            </svg>
            <div className="report-score-value">{data.consistency_score}%</div>
          </div>
          <div className="report-score-info">
            <div className="report-score-label">Consistency Score</div>
            <div className="report-score-sub">{data.active_days} active days out of {data.total_days}</div>
            <div className="report-level-bar">
              <Zap size={14} /> Level {data.level} · {data.xp}/{data.xp_to_next} XP
              <div className="report-xp-track">
                <div className="report-xp-fill" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* ---- Summary Stats Grid ---- */}
        <div className="report-section-title"><BarChart3 size={16} /> Summary</div>
        <div className="report-stats-grid">
          {[
            { label: "Habits Done", value: data.habits_done.current, trend: data.habits_done, icon: <CheckSquare size={18} />, color: "#22B573" },
            { label: "Workouts", value: data.workouts.current, trend: data.workouts, icon: <Dumbbell size={18} />, color: "#E9642C" },
            { label: "Volume (lbs)", value: data.volume.current, trend: data.volume, icon: <Activity size={18} />, color: "#3B82F6" },
            { label: "Goals Completed", value: data.goals_completed.current, trend: data.goals_completed, icon: <Target size={18} />, color: "#A855F7" },
            { label: "Tasks Done", value: data.tasks_done.current, trend: data.tasks_done, icon: <CheckSquare size={18} />, color: "#06B6D4" },
            { label: "Badges Earned", value: data.badges_unlocked.current, trend: data.badges_unlocked, icon: <Trophy size={18} />, color: "#FFC94C" },
          ].map((s) => (
            <div key={s.label} className="report-stat-card">
              <div className="report-stat-icon" style={{ background: `${s.color}18`, color: s.color }}>{s.icon}</div>
              <div className="report-stat-value">{s.value}</div>
              <div className="report-stat-label">{s.label}</div>
              <TrendBadge trend={s.trend} />
            </div>
          ))}
        </div>

        {/* ---- Growth & Trends Charts ---- */}
        {data.daily_stats && data.daily_stats.length > 0 && (
          <>
            <div className="report-section-title"><Activity size={16} /> Growth & Trends</div>
            <div className="report-charts-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 32 }}>
              
              <div className="report-chart-card glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Habit Completions</div>
                <div style={{ height: 180, width: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.daily_stats} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="habitsGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22B573" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#22B573" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--text-dim)" }} tickFormatter={(val) => val.slice(5)} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--text-dim)" }} allowDecimals={false} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                      <Area isAnimationActive={false} type="monotone" dataKey="habits" name="Habits" stroke="#22B573" strokeWidth={2} fillOpacity={1} fill="url(#habitsGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="report-chart-card glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Workout Volume</div>
                <div style={{ height: 180, width: "100%" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.daily_stats} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--text-dim)" }} tickFormatter={(val) => val.slice(5)} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--text-dim)" }} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                      <Bar isAnimationActive={false} dataKey="volume" name="Volume (lbs)" fill="#E9642C" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          </>
        )}

        {/* ---- Habits Breakdown ---- */}
        {data.habits.length > 0 && (
          <>
            <div className="report-section-title"><CheckSquare size={16} /> Habit Breakdown</div>
            <div className="report-table-card">
              <table className="report-table">
                <thead>
                  <tr><th>Habit</th><th>Category</th><th>Completions</th><th>Streak</th></tr>
                </thead>
                <tbody>
                  {data.habits.map((h) => (
                    <tr key={h.name}>
                      <td style={{ fontWeight: 600 }}>{h.name}</td>
                      <td><span className="report-cat-badge" style={{ background: `${CAT_COLORS[h.category] || "#888"}18`, color: CAT_COLORS[h.category] || "#888" }}>{h.category}</span></td>
                      <td>{h.completions}</td>
                      <td>{h.streak > 0 ? `🔥 ${h.streak}d` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ---- Workout Breakdown ---- */}
        {data.workout_breakdown.length > 0 && (
          <>
            <div className="report-section-title"><Dumbbell size={16} /> Workout Breakdown</div>
            <div className="report-workout-grid">
              {data.workout_breakdown.map((w) => (
                <div key={w.type} className="report-workout-card">
                  <div className="report-workout-type" style={{ color: CAT_COLORS[w.type] || "#E9642C" }}>{w.type}</div>
                  <div className="report-workout-count">{w.count} sessions</div>
                  <div className="report-workout-mins">{w.total_mins} min total</div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ---- Goals Progress ---- */}
        {data.goals.length > 0 && (
          <>
            <div className="report-section-title"><Target size={16} /> Goals Progress</div>
            <div className="report-goals-list">
              {data.goals.map((g) => {
                const pct = g.total_milestones > 0 ? Math.round((g.done_milestones / g.total_milestones) * 100) : 0;
                const isComplete = g.total_milestones > 0 && g.done_milestones === g.total_milestones;
                return (
                  <div key={g.title} className="report-goal-row" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16, background: "rgba(0,0,0,0.02)", borderRadius: 12, marginBottom: 16 }}>
                    <div>
                      <div className="report-goal-info">
                        <span className="report-goal-name" style={{ fontSize: 16, fontWeight: 700 }}>{isComplete ? "✅ " : ""}{g.title}</span>
                        <span className="report-goal-pct">{g.done_milestones}/{g.total_milestones} milestones ({pct}%)</span>
                      </div>
                      <div className="report-goal-bar-track">
                        <div className="report-goal-bar-fill" style={{ width: `${pct}%`, background: isComplete ? "#22B573" : "var(--accent)" }} />
                      </div>
                    </div>

                    {/* Milestones & Habits Split */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 8 }}>
                      {g.milestones && g.milestones.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-dim)", marginBottom: 6 }}>Milestones Timeline</div>
                          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                            {g.milestones.map((m, i) => (
                              <li key={i} style={{ color: m.done ? "var(--text)" : "var(--text-dim)", textDecoration: m.done ? "line-through" : "none" }}>
                                {m.done ? "✓" : "○"} {m.label}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {g.linked_habits && g.linked_habits.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-dim)", marginBottom: 6 }}>Linked Habits</div>
                          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                            {g.linked_habits.map((h, i) => (
                              <li key={i} style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>{h.name} {h.streak > 2 ? `🔥 ${h.streak}` : ""}</span>
                                <span style={{ color: "var(--text-dim)" }}>{h.consistency_rate}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ---- Badges Earned ---- */}
        {data.new_badges.length > 0 && (
          <>
            <div className="report-section-title"><Trophy size={16} /> Badges Earned This Period</div>
            <div className="report-badges-row">
              {data.new_badges.map((b, i) => (
                <div key={i} className="report-badge-item" style={{ borderColor: `${TIER_COLORS[b.tier]}44` }}>
                  <span className="report-badge-emoji">{SIGIL_EMOJI[b.sigil] || "🏅"}</span>
                  <span className="report-badge-name">{b.name}</span>
                  <span className="report-badge-tier" style={{ color: TIER_COLORS[b.tier] }}>{b.tier}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ---- Heatmap ---- */}
        {data.heatmap.length > 0 && (
          <>
            <div className="report-section-title">📅 Activity Heatmap</div>
            <div className="report-heatmap">
              {data.heatmap.map((h) => {
                const intensity = Math.min(4, h.count);
                return (
                  <div key={h.date} className={`report-heatmap-cell level-${intensity}`} title={`${h.date}: ${h.count} completions`} />
                );
              })}
            </div>
          </>
        )}

        {/* ---- Insights ---- */}
        <div className="report-section-title">💡 Insights & Recommendations</div>
        <div className="report-insights-card">
          {data.insights.map((insight, i) => (
            <div key={i} className="report-insight-row">{insight}</div>
          ))}
        </div>

        {/* ---- Footer ---- */}
        <div className="report-footer">
          <div className="report-footer-line" />
          <p>Generated by <strong>Momentum</strong> · {new Date(data.generated_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
        </div>
      </div>
    </div>
  );
}
