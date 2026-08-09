import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, Plus, X } from "lucide-react";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";
import { useBadgeUnlock } from "../components/BadgeUnlockModal";
import { isoKey, buildMonthGrid } from "../utils/calendar";

type Task = { id: string; task_date: string; title: string; priority: "low" | "medium" | "high"; done: boolean; sort_order: number };

const PRIORITY_COLORS: Record<string, string> = { low: "#22B573", medium: "#F59E0B", high: "#EF4444" };
const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

export default function CalendarPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthDate, setMonthDate] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const { showBadges } = useBadgeUnlock();

  const load = async () => {
    setLoading(true);
    try {
      setTasks(await api.listTasks());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const cells = useMemo(() => buildMonthGrid(monthDate), [monthDate]);
  const selectedKey = isoKey(selected);
  const dayTasks = tasks.filter((t) => t.task_date === selectedKey).sort((a, b) => a.sort_order - b.sort_order);

  const toggle = async (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    try {
      const res = await api.toggleTask(id);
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

  const addTask = async () => {
    if (!title.trim()) return;
    await api.createTask({ task_date: selectedKey, title: title.trim(), priority });
    setTitle(""); setAdding(false);
    load();
  };

  const removeTask = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await api.deleteTask(id);
  };

  const reorder = async (from: number, to: number) => {
    const list = [...dayTasks];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setTasks((prev) => {
      const others = prev.filter((t) => t.task_date !== selectedKey);
      return [...others, ...list];
    });
    await api.reorderTasks(selectedKey, list.map((t) => t.id));
  };

  if (loading) {
    return (
      <div className="page-fade r-grid-aside" style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16, alignItems: "start" }}>
        <Skeleton height={400} borderRadius={14} />
        <Skeleton height={200} borderRadius={14} />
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
      <div className="r-grid-aside" style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16, alignItems: "start" }}>
      <div className="glass-card" style={{ padding: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <button className="btn-ghost" onClick={() => setMonthDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
          <div className="display-font" style={{ fontSize: 15, fontWeight: 700 }}>{monthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div>
          <button className="btn-ghost" onClick={() => setMonthDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}><ChevronRight size={16} /></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", fontSize: 11, color: "var(--text-dim)", fontWeight: 600, textAlign: "center", marginBottom: 6 }}>
          {DAY_LABELS.map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {cells.map((date, i) => {
            if (!date) return <div key={i} />;
            const key = isoKey(date);
            const isSelected = key === selectedKey;
            const isToday = key === isoKey(new Date());
            const dTasks = tasks.filter((t) => t.task_date === key);
            return (
              <div
                key={i} onClick={() => setSelected(date)}
                style={{
                  aspectRatio: "1", borderRadius: 10, cursor: "pointer", display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center", gap: 3,
                  background: isSelected ? "linear-gradient(135deg, var(--accent), var(--accent-2))" : "transparent",
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: isToday ? 800 : 600, color: isSelected ? "white" : isToday ? "var(--accent)" : "var(--text)" }}>{date.getDate()}</span>
                {dTasks.length > 0 && (
                  <div style={{ display: "flex", gap: 3 }}>
                    {dTasks.slice(0, 3).map((t, ti) => (
                      <span key={ti} style={{ width: 5, height: 5, borderRadius: "50%", background: isSelected ? "rgba(255,255,255,0.85)" : PRIORITY_COLORS[t.priority] }} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass-card" style={{ padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{selected.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{dayTasks.filter((t) => t.done).length}/{dayTasks.length} done</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {dayTasks.length === 0 && <div style={{ fontSize: 13, color: "var(--text-dim)", textAlign: "center", padding: 14 }}>No tasks yet — add one below.</div>}
          {dayTasks.map((t, i) => (
            <div
              key={t.id} draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (dragIndex !== null && dragIndex !== i) reorder(dragIndex, i); setDragIndex(null); }}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, background: "var(--surface)", opacity: dragIndex === i ? 0.4 : 1, cursor: "grab" }}
            >
              <GripVertical size={14} color="var(--text-dim)" />
              <button onClick={() => toggle(t.id)} style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, border: `2px solid ${t.done ? PRIORITY_COLORS[t.priority] : "var(--border)"}`, background: t.done ? PRIORITY_COLORS[t.priority] : "transparent" }} />
              <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500, textDecoration: t.done ? "line-through" : "none", opacity: t.done ? 0.7 : 1 }}>{t.title}</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, color: PRIORITY_COLORS[t.priority], background: `${PRIORITY_COLORS[t.priority]}1c` }}>{t.priority}</span>
              <button className="auth-link" onClick={() => removeTask(t.id)}><X size={14} /></button>
            </div>
          ))}
        </div>

        {!adding ? (
          <button onClick={() => setAdding(true)} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", marginTop: 12, padding: "12px 14px", border: "1.5px dashed var(--border)", borderRadius: 10, background: "transparent", color: "var(--text-dim)", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
            <Plus size={16} /> Add a task
          </button>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <input className="text-input" placeholder="e.g. Prep slides for Monday" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTask()} />
            <div style={{ display: "flex", gap: 8 }}>
              {(["low", "medium", "high"] as const).map((p) => (
                <button key={p} onClick={() => setPriority(p)} style={{ border: `1px solid ${priority === p ? PRIORITY_COLORS[p] : "var(--border)"}`, background: priority === p ? PRIORITY_COLORS[p] : "transparent", color: priority === p ? "white" : "var(--text-dim)", padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{p}</button>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn-solid" style={{ width: "auto" }} onClick={addTask}>Add task</button>
            </div>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
