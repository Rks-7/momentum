import { useEffect, useState, useRef } from "react";
import { CheckSquare, Clock, Dumbbell, Flame, Target, Trophy, Zap, Quote, Activity as ActivityIcon, ArrowUpRight, ArrowDownRight, FileText } from "lucide-react";
import { api, tokenStore } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Skeleton } from "../components/Skeleton";

type Trend = { current: number; previous: number };
type Activity = { type: string; title: string; timestamp: string };
type HeatmapEntry = { date: string; count: number };

type Summary = {
  display_name: string;
  habits_total: number;
  longest_habit_streak: number;
  habits_done: Trend;
  workouts: Trend;
  minutes: Trend;
  goals_on_track: number;
  goals_completed: Trend;
  tasks_due: number;
  tasks_done: Trend;
  level: number;
  xp: number;
  xp_to_next: number;
  badges_unlocked: Trend;
  activities: Activity[];
  heatmap: HeatmapEntry[];
  quote: string;
  range: "today" | "week" | "month";
};

const DEFAULT_WIDGET_ORDER = ["stats", "this_week", "heatmap", "timeline", "quote"];

function TrendArrow({ trend }: { trend: Trend }) {
  if (trend.current === trend.previous) {
    return <span style={{ fontSize: 11, color: "var(--text-dim)", marginLeft: 6 }}>No change</span>;
  }
  const isUp = trend.current > trend.previous;
  const diff = Math.abs(trend.current - trend.previous);
  
  return (
    <span style={{ display: "inline-flex", alignItems: "center", fontSize: 11, fontWeight: 600, color: isUp ? "#22B573" : "#EF4444", marginLeft: 6 }}>
      {isUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {diff}
    </span>
  );
}

function StatCard({ icon: Icon, label, value, color, trend }: { icon: any; label: string; value: string | number; color: string; trend?: Trend }) {
  return (
    <div className="glass-card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 38, height: 38, borderRadius: 11, background: `${color}22`, color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon size={17} />
      </div>
      <div>
        <div style={{ fontSize: 19, fontWeight: 800, display: "flex", alignItems: "baseline" }}>
          {value}
          {trend && <TrendArrow trend={trend} />}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>{label}</div>
      </div>
    </div>
  );
}

function HeatmapWidget({ data }: { data: HeatmapEntry[] }) {
  // Generate last 180 days dynamically for the grid
  const days = [];
  const today = new Date();
  for (let i = 180; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const entry = data?.find(e => e.date === dateStr);
    days.push({ date: dateStr, count: entry?.count || 0 });
  }

  return (
    <div className="glass-card" style={{ padding: 20 }}>
      <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>Contribution Activity</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, height: 110, alignContent: "flex-start", flexDirection: "column", overflowX: "auto", paddingBottom: 8 }}>
        {days.map((d, i) => {
          let opacity = 0.1;
          if (d.count === 1) opacity = 0.4;
          if (d.count === 2) opacity = 0.6;
          if (d.count >= 3) opacity = 1;
          
          return (
            <div 
              key={d.date} 
              title={`${d.count} contributions on ${d.date}`}
              style={{
                width: 12, height: 12, borderRadius: 2,
                background: d.count > 0 ? "var(--accent)" : "var(--border)",
                opacity: d.count > 0 ? opacity : 0.4
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function TimelineWidget({ activities }: { activities: Activity[] }) {
  if (!activities || activities.length === 0) {
    return (
      <div className="glass-card" style={{ padding: 20 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>Recent Activity</div>
        <div style={{ fontSize: 13, color: "var(--text-dim)" }}>No recent activity.</div>
      </div>
    );
  }

  return (
    <div className="glass-card" style={{ padding: 20 }}>
      <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
        <ActivityIcon size={16} color="var(--accent)" /> Recent Activity
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {activities.map((act, i) => (
          <div key={i} style={{ display: "flex", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: act.type === "workout" ? "#22B573" : act.type === "habit" ? "#E9642C" : "#3B82F6", marginTop: 4 }} />
              {i !== activities.length - 1 && <div style={{ width: 2, flex: 1, background: "var(--border)", marginTop: 4, minHeight: 16 }} />}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{act.title}</div>
              <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                {act.type.charAt(0).toUpperCase() + act.type.slice(1)} • {new Date(act.timestamp).toLocaleDateString()}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, setUser } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"today" | "week" | "month">("week");
  const [widgetOrder, setWidgetOrder] = useState<string[]>(user?.dashboard_order || DEFAULT_WIDGET_ORDER);
  const [reportBanner, setReportBanner] = useState(false);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        setSummary(await api.getDashboard(range));
      } finally {
        setLoading(false);
      }
    })();
  }, [range]);

  // Show report-ready banner on Monday (weekly) or 1st of month (monthly)
  useEffect(() => {
    const now = new Date();
    const isMonday = now.getDay() === 1;
    const isFirstOfMonth = now.getDate() === 1;
    if (isMonday || isFirstOfMonth) {
      const key = isMonday
        ? `report_weekly_${now.getFullYear()}_${Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 604800000)}`
        : `report_monthly_${now.getFullYear()}_${now.getMonth()}`;
      if (!localStorage.getItem(key)) {
        setReportBanner(true);
      }
    }
  }, []);

  const handleSort = async () => {
    let _widgetOrder = [...widgetOrder];
    if (dragItem.current !== null && dragOverItem.current !== null) {
      const draggedItemContent = _widgetOrder.splice(dragItem.current, 1)[0];
      _widgetOrder.splice(dragOverItem.current, 0, draggedItemContent);
      setWidgetOrder(_widgetOrder);
      if (user) {
        setUser({ ...user, dashboard_order: _widgetOrder });
      }
      try {
        await api.updateDashboardOrder(_widgetOrder);
      } catch (err) {
        console.error("Failed to update widget order", err);
      }
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

  if (loading && !summary) {
    return (
      <div className="page-fade">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <Skeleton width={250} height={28} />
          <Skeleton width={180} height={32} borderRadius={8} />
        </div>
        <div className="r-grid-4" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
          <Skeleton height={70} borderRadius={14} />
          <Skeleton height={70} borderRadius={14} />
          <Skeleton height={70} borderRadius={14} />
          <Skeleton height={70} borderRadius={14} />
        </div>
        <div className="r-grid-aside" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16, marginBottom: 20 }}>
          <Skeleton height={180} borderRadius={14} />
          <Skeleton height={180} borderRadius={14} />
        </div>
        <Skeleton height={150} borderRadius={14} style={{ marginBottom: 20 }} />
      </div>
    );
  }
  if (!summary) return null;

  const xpPct = Math.min(100, Math.round((summary.xp / summary.xp_to_next) * 100));
  const name = summary.display_name || user?.display_name || user?.email?.split("@")[0] || "there";

  const widgets: Record<string, JSX.Element> = {
    "stats": (
      <div className="r-grid-4" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
        <StatCard icon={CheckSquare} label="Habits done" value={`${summary.habits_done.current}/${summary.habits_total}`} color="#E9642C" trend={summary.habits_done} />
        <StatCard icon={Dumbbell} label="Workouts" value={summary.workouts.current} color="#22B573" trend={summary.workouts} />
        <StatCard icon={Target} label="Goals Completed" value={summary.goals_completed.current} color="#3B82F6" trend={summary.goals_completed} />
        <StatCard icon={Trophy} label="Badges unlocked" value={summary.badges_unlocked.current} color="#A855F7" trend={summary.badges_unlocked} />
      </div>
    ),
    "this_week": (
      <div className="r-grid-aside" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16, marginBottom: 20 }}>
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>Overview</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Flame size={16} color="var(--accent)" />
              <span style={{ fontSize: 13, color: "var(--text-dim)" }}>Longest habit streak</span>
              <strong style={{ marginLeft: "auto" }}>{summary.longest_habit_streak} days</strong>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Clock size={16} color="#3B82F6" />
              <span style={{ fontSize: 13, color: "var(--text-dim)" }}>Minutes trained</span>
              <strong style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
                {summary.minutes.current} min <TrendArrow trend={summary.minutes} />
              </strong>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Target size={16} color="#22B573" />
              <span style={{ fontSize: 13, color: "var(--text-dim)" }}>Goals on track</span>
              <strong style={{ marginLeft: "auto" }}>{summary.goals_on_track}</strong>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <CheckSquare size={16} color="#F59E0B" />
              <span style={{ fontSize: 13, color: "var(--text-dim)" }}>Tasks done</span>
              <strong style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
                {summary.tasks_done.current}/{summary.tasks_due} <TrendArrow trend={summary.tasks_done} />
              </strong>
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Zap size={16} color="var(--accent)" />
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>Level {summary.level}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--text-dim)", marginBottom: 6 }}>
            <span>{summary.xp} XP</span>
            <span>{summary.xp_to_next} XP to next level</span>
          </div>
          <div style={{ height: 10, borderRadius: 999, background: "var(--border)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${xpPct}%`, background: "linear-gradient(90deg, var(--accent), var(--accent-2))", transition: "width 0.8s var(--ease-smooth)" }} />
          </div>
        </div>
      </div>
    ),
    "heatmap": <div style={{ marginBottom: 20 }}><HeatmapWidget data={summary.heatmap} /></div>,
    "timeline": <div style={{ marginBottom: 20 }}><TimelineWidget activities={summary.activities} /></div>,
    "quote": (
      <div className="glass-card" style={{ padding: 20, marginBottom: 20, display: "flex", gap: 16, alignItems: "center" }}>
        <Quote size={24} color="var(--accent)" style={{ opacity: 0.5, flexShrink: 0 }} />
        <div style={{ fontSize: 14, fontStyle: "italic", fontWeight: 500 }}>"{summary.quote}"</div>
      </div>
    )
  };

  return (
    <div className="page-fade">
      {/* Report-ready banner */}
      {/* Report-ready modal */}
      {reportBanner && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0, 
          background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999
        }}>
          <div className="glass-card" style={{ 
            width: 400, maxWidth: "90%", padding: 32, textAlign: "center",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 16,
            background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 24,
            boxShadow: "0 20px 40px rgba(0,0,0,0.3)"
          }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
              <FileText size={32} color="white" />
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>Your {new Date().getDate() === 1 ? "monthly" : "weekly"} report is ready!</div>
              <div style={{ fontSize: 14, color: "var(--text-dim)", lineHeight: 1.5 }}>
                We've generated a comprehensive breakdown of your fitness volume, habits, and goal milestones for this past period.
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, width: "100%", marginTop: 12 }}>
              <button 
                className="btn-outline" 
                style={{ flex: 1 }}
                onClick={() => {
                  const now = new Date();
                  const isMonday = now.getDay() === 1;
                  const key = isMonday
                    ? `report_weekly_${now.getFullYear()}_${Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 604800000)}`
                    : `report_monthly_${now.getFullYear()}_${now.getMonth()}`;
                  localStorage.setItem(key, "1");
                  setReportBanner(false);
                }}
              >
                Dismiss
              </button>
              <button 
                className="btn-solid"
                style={{ flex: 1 }}
                onClick={() => {
                  const now = new Date();
                  const isMonday = now.getDay() === 1;
                  const key = isMonday
                    ? `report_weekly_${now.getFullYear()}_${Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 604800000)}`
                    : `report_monthly_${now.getFullYear()}_${now.getMonth()}`;
                  localStorage.setItem(key, "1");
                  setReportBanner(false);
                  const el = document.querySelector('[data-nav="reports"]') as HTMLElement;
                  if (el) el.click();
                }}
              >
                View Report
              </button>
            </div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div className="display-font" style={{ fontSize: 24, fontWeight: 700 }}>Welcome back, {name} 👋</div>
        
        {/* Date Range Selector */}
        <div style={{ display: "flex", background: "var(--surface)", borderRadius: 8, padding: 4, border: "1px solid var(--border)" }}>
          {(["today", "week", "month"] as const).map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              style={{
                padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
                background: range === r ? "var(--accent)" : "transparent",
                color: range === r ? "white" : "var(--text-dim)",
                transition: "all 0.2s"
              }}
            >
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        {widgetOrder.map((widgetKey, index) => {
          if (!widgets[widgetKey]) return null;
          return (
            <div
              key={widgetKey}
              draggable
              onDragStart={() => (dragItem.current = index)}
              onDragEnter={() => (dragOverItem.current = index)}
              onDragEnd={handleSort}
              onDragOver={(e) => e.preventDefault()}
              style={{ cursor: "grab" }}
            >
              {widgets[widgetKey]}
            </div>
          );
        })}
      </div>
    </div>
  );
}
