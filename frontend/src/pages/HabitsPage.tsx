import { useEffect, useState, useCallback, useRef } from "react";
import { Check, ChevronLeft, ChevronRight, Flame, Plus, X, GripVertical, Edit2, Clock } from "lucide-react";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";
import { useBadgeUnlock } from "../components/BadgeUnlockModal";

type Habit = {
  id: string;
  name: string;
  category: string;
  streak: number;
  week: boolean[];
  done: boolean;
  frequency_type?: string;
  frequency_days?: number[];
  frequency_count?: number;
  reminder_time?: string;
  position?: number;
};

const CATEGORY_META: Record<string, { label: string; color: string }> = {
  fitness: { label: "Fitness", color: "#22B573" },
  reading: { label: "Reading", color: "#3B82F6" },
  mindfulness: { label: "Mindfulness", color: "#A855F7" },
  wellness: { label: "Wellness", color: "#06B6D4" },
};

const CUSTOM_COLORS = ["#E9642C", "#EC4899", "#8B5CF6", "#14B8A6", "#F59E0B", "#6366F1"];

function Confetti() {
  const colors = ["#E9642C", "#FF8A4C", "#22B573", "#3B82F6", "#A855F7", "#F59E0B", "#EC4899"];
  const pieces = Array.from({ length: 60 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    color: colors[Math.floor(Math.random() * colors.length)],
    delay: Math.random() * 0.8,
    size: 6 + Math.random() * 6,
  }));

  return (
    <div className="confetti-container">
      {pieces.map((p) => (
        <div
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            background: p.color,
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

function HeatmapModal({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const [dates, setDates] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(() => new Date().getFullYear());

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await api.getHabitHistory(habit.id);
        setDates(new Set(res.dates));
      } finally {
        setLoading(false);
      }
    })();
  }, [habit.id]);

  const meta = CATEGORY_META[habit.category] || { label: habit.category, color: "var(--accent)" };
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const jan1 = new Date(year, 0, 1);
  const startOffset = jan1.getDay();
  const gridStart = new Date(jan1);
  gridStart.setDate(gridStart.getDate() - startOffset);

  type CellData = { dateStr: string; done: boolean; isToday: boolean; isFuture: boolean; inYear: boolean };
  const weeks: CellData[][] = [];
  const cursor = new Date(gridStart);
  const dec31 = new Date(year, 11, 31);
  while (cursor <= dec31 || cursor.getDay() !== 0) {
    if (cursor.getDay() === 0) weeks.push([]);
    const ds = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    weeks[weeks.length - 1].push({
      dateStr: ds,
      done: dates.has(ds),
      isToday: ds === todayStr,
      isFuture: cursor > today,
      inYear: cursor.getFullYear() === year,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  const monthLabels: { label: string; col: number }[] = [];
  const seenMonths = new Set<string>();
  weeks.forEach((week, wi) => {
    week.forEach((cell) => {
      if (!cell.inYear) return;
      const m = cell.dateStr.substring(0, 7);
      if (!seenMonths.has(m)) {
        seenMonths.add(m);
        const monthName = new Date(parseInt(m.split("-")[0]), parseInt(m.split("-")[1]) - 1, 1).toLocaleDateString("en-US", { month: "short" });
        monthLabels.push({ label: monthName, col: wi });
      }
    });
  });

  const completedCount = Array.from(dates).filter((d) => d.startsWith(String(year))).length;
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const cellSize = 11;
  const cellGap = 3;
  const labelWidth = 34;
  const gridWidth = weeks.length * (cellSize + cellGap);

  const canGoNext = year < today.getFullYear();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-card modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720, background: "var(--bg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{habit.name}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: meta.color }}>{meta.label}</div>
          </div>
          <button className="auth-link" onClick={onClose} style={{ color: "var(--accent)" }}><X size={18} /></button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div>
            <div className="display-font" style={{ fontSize: 22, fontWeight: 800 }}>{year}</div>
            <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Annual Completion Heatmap</div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="btn-ghost" onClick={() => setYear((y) => y - 1)} style={{ padding: "6px 10px", borderRadius: 8, background: "var(--surface-solid)" }}><ChevronLeft size={16} /></button>
            <button className="btn-ghost" onClick={() => canGoNext && setYear((y) => y + 1)} style={{ padding: "6px 10px", borderRadius: 8, opacity: canGoNext ? 1 : 0.3, background: "var(--surface-solid)" }}><ChevronRight size={16} /></button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: 30, color: "var(--text-dim)", fontSize: 13 }}>Loading…</div>
        ) : (
          <div style={{ overflowX: "auto", paddingBottom: 8, marginTop: 10 }}>
            <div style={{ display: "flex", minWidth: gridWidth + labelWidth + 10 }}>
              <div style={{ width: labelWidth, flexShrink: 0, display: "flex", flexDirection: "column", gap: cellGap, paddingTop: 0 }}>
                {dayLabels.map((d, i) => (
                  <div key={i} style={{ height: cellSize, fontSize: 9.5, fontWeight: 600, color: "var(--text-dim)", display: "flex", alignItems: "center" }}>{d}</div>
                ))}
              </div>

              <div style={{ display: "flex", gap: cellGap }}>
                {weeks.map((week, wi) => (
                  <div key={wi} style={{ display: "flex", flexDirection: "column", gap: cellGap }}>
                    {week.map((cell) => {
                      let bg = "var(--border)";
                      let border = "none";
                      if (!cell.inYear) {
                        bg = "transparent";
                      } else if (cell.isFuture) {
                        bg = "var(--border)";
                      } else if (cell.done) {
                        bg = meta.color;
                      }
                      if (cell.isToday) {
                        border = `1.5px solid ${meta.color}`;
                      }
                      return (
                        <div
                          key={cell.dateStr}
                          title={`${cell.dateStr}${cell.done ? " ✓" : ""}`}
                          style={{
                            width: cellSize, height: cellSize, borderRadius: 2.5,
                            background: bg, border,
                            opacity: !cell.inYear ? 0 : cell.isFuture ? 0.25 : cell.done ? 1 : 0.35,
                            transition: "opacity 0.15s ease",
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", marginLeft: labelWidth, marginTop: 6 }}>
              {monthLabels.map((m, i) => {
                const nextCol = i < monthLabels.length - 1 ? monthLabels[i + 1].col : weeks.length;
                const span = nextCol - m.col;
                return (
                  <div key={m.label} style={{ width: span * (cellSize + cellGap), fontSize: 9.5, fontWeight: 600, color: "var(--text-dim)" }}>{m.label}</div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 12, color: "var(--text-dim)", fontWeight: 600 }}>
            {completedCount} day{completedCount !== 1 ? "s" : ""} completed in {year}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "var(--text-dim)" }}>
            <span>Less</span>
            {[0.15, 0.35, 0.65, 1].map((op, i) => (
              <div key={i} style={{ width: cellSize, height: cellSize, borderRadius: 2.5, background: meta.color, opacity: op }} />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HabitsPage() {
  const { showBadges } = useBadgeUnlock();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("fitness");
  const [customCat, setCustomCat] = useState("");
  const [customColor, setCustomColor] = useState(CUSTOM_COLORS[0]);
  
  const [freqType, setFreqType] = useState("daily");
  const [freqDays, setFreqDays] = useState<number[]>([]);
  const [freqCount, setFreqCount] = useState(3);
  const [reminderTime, setReminderTime] = useState("");
  const [goalId, setGoalId] = useState("");
  const [goals, setGoals] = useState<any[]>([]);

  const [showConfetti, setShowConfetti] = useState(false);
  const [heatmapHabit, setHeatmapHabit] = useState<Habit | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"today" | "all">("today");

  const load = async () => {
    setLoading(true);
    try {
      const [habitsData, goalsData] = await Promise.all([
        api.listHabits(),
        api.listGoals()
      ]);
      setHabits(habitsData);
      setGoals(goalsData || []);
    } catch(e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    const interval = setInterval(() => {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      habits.forEach((h) => {
        if (h.reminder_time === timeStr && !h.done) {
          const key = `notified_${h.id}_${now.toDateString()}`;
          if (!localStorage.getItem(key)) {
            if ("Notification" in window && Notification.permission === "granted") {
              new Notification(`Reminder: ${h.name}`);
            }
            localStorage.setItem(key, "true");
          }
        }
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [habits]);

  const toggle = async (id: string) => {
    const wasUndone = habits.find((h) => h.id === id && !h.done);
    setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, done: !h.done, streak: h.done ? h.streak - 1 : h.streak + 1 } : h)));

    try {
      const res = await api.toggleHabit(id);
      if (res.leveled_up) {
        setLeveledUp(true);
        setTimeout(() => setLeveledUp(false), 3000);
      }
      if (res.unlocked_badges?.length) {
        showBadges(res.unlocked_badges);
      }
    } catch {
      load();
      return;
    }

    if (wasUndone) {
      const updatedHabits = habits.map((h) => (h.id === id ? { ...h, done: true } : h));
      const allDone = updatedHabits.length > 0 && updatedHabits.every((h) => h.done);
      if (allDone) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 3000);
      }
    }
  };

  const saveHabit = async () => {
    if (!name.trim()) return;
    const catKey = category === "__custom" ? customCat.trim().toLowerCase() : category;
    if (!catKey) return;

    const payload = {
      name: name.trim(),
      category: catKey,
      frequency_type: freqType,
      frequency_days: freqType === "specific_days" ? freqDays : [],
      frequency_count: freqType === "weekly_count" ? freqCount : 0,
      reminder_time: reminderTime || null,
      goal_id: goalId || null,
    };

    try {
      if (editingId) {
        await api.updateHabit(editingId, payload);
      } else {
        await api.createHabit(payload);
      }
      closeForm();
      load();
    } catch (e: any) {
      alert("Failed to save habit: " + (e?.message || "unknown error"));
    }
  };

  const closeForm = () => {
    setAdding(false);
    setEditingId(null);
    setName("");
    setCategory("fitness");
    setCustomCat("");
    setFreqType("daily");
    setFreqDays([]);
    setFreqCount(3);
    setReminderTime("");
    setGoalId("");
  };

  const editHabit = (h: Habit) => {
    setEditingId(h.id);
    setName(h.name);
    
    if (CATEGORY_META[h.category]) {
      setCategory(h.category);
    } else {
      setCategory("__custom");
      setCustomCat(h.category);
    }
    
    setFreqType(h.frequency_type || "daily");
    setFreqDays(h.frequency_days || []);
    setFreqCount(h.frequency_count || 3);
    setReminderTime(h.reminder_time || "");
    setGoalId((h as any).goal_id || "");
    setAdding(true);
  };

  const removeHabit = async (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    await api.deleteHabit(id);
  };

  const reorder = async (from: number, to: number) => {
    const list = [...habits];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setHabits(list);
    await api.reorderHabits(list.map((h) => h.id));
  };

  const allCategories: Record<string, { label: string; color: string }> = { ...CATEGORY_META };
  habits.forEach((h) => {
    if (!allCategories[h.category]) {
      allCategories[h.category] = { label: h.category.charAt(0).toUpperCase() + h.category.slice(1), color: CUSTOM_COLORS[Object.keys(allCategories).length % CUSTOM_COLORS.length] };
    }
  });

  const todayDay = new Date().getDay();
  const displayedHabits = habits.filter(h => {
    if (activeTab === "all") return true;
    if (h.frequency_type === "specific_days") {
      return h.frequency_days?.includes(todayDay);
    }
    return true;
  });

  const doneCount = displayedHabits.filter((h) => h.done).length;
  const pct = displayedHabits.length ? Math.round((doneCount / displayedHabits.length) * 100) : 0;

  if (loading) {
    return (
      <div className="page-fade">
        <Skeleton height={40} borderRadius={14} style={{ marginBottom: 16 }} />
        <Skeleton height={70} borderRadius={14} style={{ marginBottom: 18 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Skeleton height={80} borderRadius={14} />
          <Skeleton height={80} borderRadius={14} />
          <Skeleton height={80} borderRadius={14} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-fade">
      {showConfetti && <Confetti />}
      {leveledUp && (
        <div className="glass-card" style={{ padding: "10px 14px", marginBottom: 14, fontSize: 12.5, fontWeight: 700, color: "var(--accent)", textAlign: "center" }}>
          🎉 Level up!
        </div>
      )}

      {pct === 100 && displayedHabits.length > 0 && activeTab === "today" && (
        <div className="glass-card" style={{ padding: "12px 16px", marginBottom: 14, fontSize: 13, fontWeight: 700, color: "#22B573", textAlign: "center", background: "rgba(34,181,115,0.1)" }}>
          🎉 Perfect day! All habits completed!
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button 
          onClick={() => setActiveTab("today")}
          style={{ 
            flex: 1, padding: "10px", borderRadius: "var(--radius-md)", fontWeight: 600, fontSize: 13,
            background: activeTab === "today" ? "var(--accent)" : "var(--surface)",
            color: activeTab === "today" ? "white" : "var(--text-dim)", border: "none", cursor: "pointer",
            transition: "all 0.2s ease"
          }}
        >
          Today
        </button>
        <button 
          onClick={() => setActiveTab("all")}
          style={{ 
            flex: 1, padding: "10px", borderRadius: "var(--radius-md)", fontWeight: 600, fontSize: 13,
            background: activeTab === "all" ? "var(--accent)" : "var(--surface)",
            color: activeTab === "all" ? "white" : "var(--text-dim)", border: "none", cursor: "pointer",
            transition: "all 0.2s ease"
          }}
        >
          All Habits
        </button>
      </div>

      <div className="glass-card" style={{ padding: "20px 22px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 16 }}>
        <div>
          <div className="display-font" style={{ fontSize: 17, fontWeight: 700 }}>{activeTab === "today" ? "Today's habits" : "All habits"}</div>
          <div style={{ fontSize: 13, color: "var(--text-dim)" }}>{doneCount} of {displayedHabits.length} complete</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 180 }}>
          <div style={{ flex: 1, height: 10, borderRadius: 999, background: "var(--border)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: "linear-gradient(90deg, var(--accent), var(--accent-2))", transition: "width 0.8s var(--ease-smooth)" }} />
          </div>
          <span style={{ fontWeight: 700, color: "var(--accent)", fontSize: 13 }}>{pct}%</span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {displayedHabits.map((h, i) => {
          const meta = allCategories[h.category] || { label: h.category, color: "var(--accent)" };
          return (
            <div 
              key={h.id} 
              className="glass-card" 
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (dragIndex !== null && dragIndex !== i) reorder(dragIndex, i); setDragIndex(null); }}
              style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", cursor: "grab", opacity: dragIndex === i ? 0.4 : 1 }} 
              onClick={() => setHeatmapHabit(h)}
            >
              <GripVertical size={14} color="var(--text-dim)" />
              <button
                onClick={(e) => { e.stopPropagation(); toggle(h.id); }}
                style={{
                  width: 26, height: 26, borderRadius: "50%", flexShrink: 0, cursor: "pointer",
                  border: `2px solid ${h.done ? meta.color : "var(--border)"}`,
                  background: h.done ? meta.color : "transparent",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  transition: "all 0.2s var(--ease-spring)",
                }}
              >
                {h.done && <Check size={14} color="white" strokeWidth={3} />}
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, textDecoration: h.done ? "line-through" : "none", opacity: h.done ? 0.7 : 1 }}>
                  {h.name}
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: meta.color, display: "flex", gap: 6, alignItems: "center" }}>
                  {meta.label}
                  {h.reminder_time && <span style={{ display: "flex", alignItems: "center", gap: 3, opacity: 0.8 }}><Clock size={10} /> {h.reminder_time}</span>}
                </div>
              </div>
              <div style={{ display: "flex", gap: 3 }}>
                {h.week.map((done, i) => (
                  <div key={i} style={{ width: 8, height: 8, borderRadius: 2, background: done ? meta.color : "var(--border)" }} />
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 700 }}>
                <Flame size={14} color={h.streak > 0 ? "var(--accent)" : "var(--text-dim)"} />
                {h.streak}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="auth-link" onClick={(e) => { e.stopPropagation(); editHabit(h); }} title="Edit"><Edit2 size={16} /></button>
                <button className="auth-link" onClick={(e) => { e.stopPropagation(); removeHabit(h.id); }} title="Delete"><X size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>

      {!adding ? (
        <button
          onClick={() => setAdding(true)}
          style={{
            display: "flex", alignItems: "center", gap: 8, width: "100%", marginTop: 12,
            padding: "13px 16px", border: "1.5px dashed var(--border)", borderRadius: "var(--radius-md)",
            background: "transparent", color: "var(--text-dim)", fontWeight: 600, fontSize: 13.5, cursor: "pointer",
          }}
        >
          <Plus size={16} /> Add a new habit
        </button>
      ) : (
        <div className="glass-card" style={{ marginTop: 12, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{editingId ? "Edit Habit" : "New Habit"}</div>
          <input className="text-input" autoFocus placeholder="e.g. Stretch for 5 minutes" value={name} onChange={(e) => setName(e.target.value)} />
          
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {Object.entries(CATEGORY_META).map(([key, m]) => (
              <button
                key={key} onClick={() => setCategory(key)}
                style={{
                  border: `1px solid ${category === key ? m.color : "var(--border)"}`,
                  background: category === key ? m.color : "transparent",
                  color: category === key ? "white" : "var(--text-dim)",
                  padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
                }}
              >
                {m.label}
              </button>
            ))}
            <button
              onClick={() => setCategory("__custom")}
              style={{
                border: `1px solid ${category === "__custom" ? customColor : "var(--border)"}`,
                background: category === "__custom" ? customColor : "transparent",
                color: category === "__custom" ? "white" : "var(--text-dim)",
                padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}
            >
              + Custom
            </button>
          </div>
          
          {category === "__custom" && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input className="text-input" placeholder="Category name" value={customCat} onChange={(e) => setCustomCat(e.target.value)} style={{ flex: 1 }} />
              <div style={{ display: "flex", gap: 4 }}>
                {CUSTOM_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCustomColor(c)}
                    style={{
                      width: 22, height: 22, borderRadius: "50%", border: customColor === c ? "2px solid var(--text)" : "2px solid transparent",
                      background: c, cursor: "pointer",
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />
          
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Frequency</div>
            <div style={{ display: "flex", gap: 8 }}>
              {(["daily", "specific_days", "weekly_count"] as const).map(type => (
                <button 
                  key={type} onClick={() => setFreqType(type)}
                  style={{
                    padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    border: `1px solid ${freqType === type ? "var(--accent)" : "var(--border)"}`,
                    background: freqType === type ? "var(--accent)" : "transparent",
                    color: freqType === type ? "white" : "var(--text-dim)",
                  }}
                >
                  {type === "daily" ? "Daily" : type === "specific_days" ? "Specific Days" : "Weekly Goal"}
                </button>
              ))}
            </div>

            {freqType === "specific_days" && (
              <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <button 
                    key={i} onClick={() => setFreqDays(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])}
                    style={{ 
                      width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 12, fontWeight: 700, cursor: "pointer",
                      background: freqDays.includes(i) ? "var(--accent)" : "var(--surface)", 
                      color: freqDays.includes(i) ? "white" : "var(--text-dim)",
                      border: "none"
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            {freqType === "weekly_count" && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-dim)", marginTop: 4 }}>
                Complete <input type="number" min={1} max={7} value={freqCount} onChange={e => setFreqCount(parseInt(e.target.value)||1)} className="text-input" style={{ width: 60, padding: "6px 10px" }} /> times a week
              </div>
            )}
          </div>

          <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />

          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 600 }}>
            <Clock size={16} color="var(--text-dim)" />
            Reminder Time (optional)
            <input 
              type="time" 
              value={reminderTime} 
              onChange={e => setReminderTime(e.target.value)} 
              className="text-input" 
              style={{ width: 120, padding: "6px 10px" }} 
            />
          </div>

          <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Link to a Goal (Optional)</div>
            <select className="text-input" value={goalId} onChange={e => setGoalId(e.target.value)}>
              <option value="">No goal linked</option>
              {goals.map(g => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
            <div style={{ fontSize: 11, color: "var(--text-dim)" }}>Linking a habit to a goal tracks your consistency inside the Goal Milestone Map.</div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
            <button className="btn-ghost" onClick={closeForm}>Cancel</button>
            <button className="btn-solid" style={{ width: "auto" }} onClick={saveHabit}>{editingId ? "Save changes" : "Add habit"}</button>
          </div>
        </div>
      )}

      {heatmapHabit && <HeatmapModal habit={heatmapHabit} onClose={() => setHeatmapHabit(null)} />}
    </div>
  );
}
