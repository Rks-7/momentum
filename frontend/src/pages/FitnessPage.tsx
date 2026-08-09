import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, AreaChart, Area } from "recharts";
import { ChevronDown, ChevronUp, Clock, Dumbbell, Plus, TrendingUp, TrendingDown, Upload, X, Trophy, Activity as ActivityIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { api } from "../api/client";
import { Skeleton } from "../components/Skeleton";
import { useBadgeUnlock } from "../components/BadgeUnlockModal";

type SetT = { id?: string; weight_kg: number; reps: number };
type ExerciseT = { id?: string; name: string; sets: SetT[] };
type WorkoutT = {
  id: string;
  type: string;
  title: string;
  duration_min: number;
  intensity: "low" | "medium" | "high";
  performed_at: string;
  exercises: ExerciseT[];
};

const INTENSITY_COLORS: Record<string, string> = { low: "#22B573", medium: "#F59E0B", high: "#EF4444" };
const CHART_COLORS = ["#E9642C", "#3B82F6", "#22B573", "#A855F7", "#F59E0B", "#EC4899"];

// =========================================================
// Helpers
// =========================================================
function volumeOf(w: WorkoutT) {
  return w.exercises.reduce((s, ex) => s + ex.sets.reduce((ss, set) => ss + set.weight_kg * set.reps, 0), 0);
}

function weekKey(dateStr: string) {
  const d = new Date(dateStr);
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
  return `W${week}`;
}

// =========================================================
// Tab 1: Log
// =========================================================
function LogTab({ workouts, load }: { workouts: WorkoutT[]; load: () => void }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("Manual workout");
  const [workoutType, setWorkoutType] = useState("strength");
  const [duration, setDuration] = useState("30");
  const [intensity, setIntensity] = useState("medium");
  const [exercises, setExercises] = useState<ExerciseT[]>([{ name: "", sets: [{ weight_kg: 0, reps: 0 }] }]);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const { showBadges } = useBadgeUnlock();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const addExerciseRow = () => setExercises((prev) => [...prev, { name: "", sets: [{ weight_kg: 0, reps: 0 }] }]);
  const addSetRow = (exIdx: number) =>
    setExercises((prev) => prev.map((ex, i) => (i === exIdx ? { ...ex, sets: [...ex.sets, { weight_kg: 0, reps: 0 }] } : ex)));

  const submitWorkout = async () => {
    const cleaned = exercises
      .filter((ex) => ex.name.trim())
      .map((ex) => ({ name: ex.name.trim(), sets: ex.sets.filter((s) => s.weight_kg > 0 && s.reps > 0) }))
      .filter((ex) => ex.sets.length > 0);

    const res = await api.createWorkout({
      type: workoutType,
      title: title.trim() || "Manual workout",
      duration_min: parseInt(duration, 10) || 30,
      intensity,
      exercises: cleaned,
    });
    if (res.leveled_up) {
      setLeveledUp(true);
      setTimeout(() => setLeveledUp(false), 3000);
    }
    if (res.unlocked_badges?.length) {
      showBadges(res.unlocked_badges);
    }
    setAdding(false);
    setExercises([{ name: "", sets: [{ weight_kg: 0, reps: 0 }] }]);
    setDuration("30");
    setTitle("Manual workout");
    load();
  };

  const removeWorkout = async (id: string) => {
    await api.deleteWorkout(id);
    load();
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    try {
      const res = await api.importWorkoutsCsv(file);
      setImportMsg(`Imported ${res.imported} workouts.`);
      load();
    } catch (err: any) {
      setImportMsg(err.message || "Import failed.");
    }
    setTimeout(() => setImportMsg(null), 4000);
  };

  const totalMinutes = workouts.reduce((a, w) => a + w.duration_min, 0);

  return (
    <>
      {leveledUp && (
        <div className="glass-card" style={{ padding: "10px 14px", marginBottom: 14, fontSize: 12.5, fontWeight: 700, color: "var(--accent)", textAlign: "center" }}>
          🎉 Level up!
        </div>
      )}
      <div className="r-grid-3" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 20 }}>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{workouts.length}</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Workouts logged</div>
        </div>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{totalMinutes}</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Minutes trained</div>
        </div>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{workouts.reduce((a, w) => a + w.exercises.length, 0)}</div>
          <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Exercises logged</div>
        </div>
      </div>

      {importMsg && (
        <div className="glass-card" style={{ padding: "10px 14px", marginBottom: 14, fontSize: 12.5, color: "var(--accent)" }}>
          {importMsg}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {workouts.map((w) => {
          const volume = volumeOf(w);
          const isExpanded = expanded[w.id];
          return (
            <div key={w.id} className="glass-card" style={{ padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer" }} onClick={() => setExpanded((p) => ({ ...p, [w.id]: !p[w.id] }))}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: "var(--accent-soft)", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Dumbbell size={16} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{w.title || w.type}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                    {new Date(w.performed_at).toLocaleDateString()} &middot; {Math.round(volume)} kg volume
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: "var(--text-dim)" }}>
                  <Clock size={13} /> {w.duration_min} min
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, color: INTENSITY_COLORS[w.intensity], background: `${INTENSITY_COLORS[w.intensity]}1c` }}>
                  {w.intensity}
                </span>
                {isExpanded ? <ChevronUp size={16} color="var(--text-dim)" /> : <ChevronDown size={16} color="var(--text-dim)" />}
                <button className="auth-link" onClick={(e) => { e.stopPropagation(); removeWorkout(w.id); }}><X size={16} /></button>
              </div>
              {isExpanded && w.exercises.length > 0 && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
                  {w.exercises.map((ex, i) => (
                    <div key={i}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>{ex.name}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {ex.sets.map((s, si) => (
                          <span key={si} style={{ fontSize: 11, fontWeight: 600, color: "var(--text-dim)", background: "var(--surface)", border: "1px solid var(--border)", padding: "3px 9px", borderRadius: 999 }}>
                            {s.weight_kg}kg &times; {s.reps}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!adding ? (
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <button onClick={() => setAdding(true)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "13px 16px", border: "1.5px dashed var(--border)", borderRadius: "var(--radius-md)", background: "transparent", color: "var(--text-dim)", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
            <Plus size={16} /> Log a workout
          </button>
          <button onClick={() => fileInput.current?.click()} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "13px 16px", border: "1.5px dashed var(--border)", borderRadius: "var(--radius-md)", background: "transparent", color: "var(--text-dim)", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
            <Upload size={16} /> Import CSV
          </button>
          <input ref={fileInput} type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => { handleFile(e.target.files?.[0] || null); e.target.value = ""; }} />
        </div>
      ) : (
        <div className="glass-card" style={{ marginTop: 12, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <input className="text-input" placeholder="Workout name" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div style={{ display: "flex", gap: 8 }}>
            {["strength", "running", "yoga", "cycling"].map((t) => (
              <button key={t} onClick={() => setWorkoutType(t)} style={{ border: `1px solid ${workoutType === t ? "var(--accent)" : "var(--border)"}`, background: workoutType === t ? "var(--accent)" : "transparent", color: workoutType === t ? "white" : "var(--text-dim)", padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer", textTransform: "capitalize" }}>{t}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="text-input" type="number" placeholder="Duration (min)" value={duration} onChange={(e) => setDuration(e.target.value)} style={{ flex: 1 }} />
            <select className="text-input" value={intensity} onChange={(e) => setIntensity(e.target.value)} style={{ flex: 1 }}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          {exercises.map((ex, exIdx) => (
            <div key={exIdx} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10 }}>
              <input className="text-input" placeholder="Exercise name" value={ex.name}
                onChange={(e) => setExercises((prev) => prev.map((x, i) => (i === exIdx ? { ...x, name: e.target.value } : x)))}
                style={{ marginBottom: 8 }} />
              {ex.sets.map((s, setIdx) => (
                <div key={setIdx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 6 }}>
                  <input className="text-input" type="number" placeholder="Weight (kg)" value={s.weight_kg || ""}
                    onChange={(e) => setExercises((prev) => prev.map((x, i) => i === exIdx ? { ...x, sets: x.sets.map((ss, si) => si === setIdx ? { ...ss, weight_kg: parseFloat(e.target.value) || 0 } : ss) } : x))} />
                  <input className="text-input" type="number" placeholder="Reps" value={s.reps || ""}
                    onChange={(e) => setExercises((prev) => prev.map((x, i) => i === exIdx ? { ...x, sets: x.sets.map((ss, si) => si === setIdx ? { ...ss, reps: parseInt(e.target.value, 10) || 0 } : ss) } : x))} />
                </div>
              ))}
              <button className="auth-link" onClick={() => addSetRow(exIdx)}>+ Add set</button>
            </div>
          ))}
          <button className="btn-ghost" onClick={addExerciseRow}>+ Add exercise</button>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn-solid" style={{ width: "auto" }} onClick={submitWorkout}>Log workout</button>
          </div>
        </div>
      )}
    </>
  );
}

// =========================================================
// Tab 2: Workouts (grouped by template)
// =========================================================
function WorkoutsTab({ workouts }: { workouts: WorkoutT[] }) {
  const [expandedTemplate, setExpandedTemplate] = useState<string | null>(null);
  const [exerciseChart, setExerciseChart] = useState<{ name: string; template: string } | null>(null);

  // Group workouts by title
  const templates = useMemo(() => {
    const map: Record<string, WorkoutT[]> = {};
    workouts.forEach((w) => {
      const key = w.title || w.type || "Untitled";
      if (!map[key]) map[key] = [];
      map[key].push(w);
    });
    // Sort each group by date ascending
    Object.values(map).forEach((arr) => arr.sort((a, b) => new Date(a.performed_at).getTime() - new Date(b.performed_at).getTime()));
    return map;
  }, [workouts]);

  if (Object.keys(templates).length === 0) {
    return <div style={{ textAlign: "center", padding: 40, color: "var(--text-dim)", fontSize: 13 }}>No workouts logged yet. Start logging to see your templates!</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {Object.entries(templates).map(([templateName, sessions]) => {
        const first = sessions[0];
        const latest = sessions[sessions.length - 1];
        const firstVol = volumeOf(first);
        const latestVol = volumeOf(latest);
        const growthPct = sessions.length > 1 && firstVol > 0 ? Math.round(((latestVol - firstVol) / firstVol) * 100) : null;
        const isExpanded = expandedTemplate === templateName;

        // Collect unique exercises across all sessions
        const exerciseMap: Record<string, { prWeight: number; prReps: number; recentSets: SetT[] }> = {};
        sessions.forEach((s, sIdx) => {
          s.exercises.forEach((ex) => {
            if (!exerciseMap[ex.name]) exerciseMap[ex.name] = { prWeight: 0, prReps: 0, recentSets: [] };
            ex.sets.forEach((set) => {
              if (set.weight_kg > exerciseMap[ex.name].prWeight) {
                exerciseMap[ex.name].prWeight = set.weight_kg;
                exerciseMap[ex.name].prReps = set.reps;
              }
            });
            // latest session's sets
            if (sIdx === sessions.length - 1) {
              exerciseMap[ex.name].recentSets = ex.sets;
            }
          });
        });

        return (
          <div key={templateName} className="glass-card" style={{ padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }} onClick={() => setExpandedTemplate(isExpanded ? null : templateName)}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--accent-soft)", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Dumbbell size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{templateName}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                  {sessions.length} session{sessions.length !== 1 ? "s" : ""} &middot; {new Date(first.performed_at).toLocaleDateString()} — {new Date(latest.performed_at).toLocaleDateString()}
                </div>
              </div>
              {growthPct !== null ? (
                <span className={`badge-pill ${growthPct >= 0 ? "growth" : "decline"}`}>
                  <TrendingUp size={12} /> {growthPct >= 0 ? "+" : ""}{growthPct}% volume
                </span>
              ) : (
                <span className="badge-pill new">New</span>
              )}
              {isExpanded ? <ChevronUp size={16} color="var(--text-dim)" /> : <ChevronDown size={16} color="var(--text-dim)" />}
            </div>

            {isExpanded && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                {Object.entries(exerciseMap).map(([exName, data]) => (
                  <div key={exName} style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                      <button
                        onClick={() => setExerciseChart(exerciseChart?.name === exName && exerciseChart?.template === templateName ? null : { name: exName, template: templateName })}
                        style={{ fontSize: 13, fontWeight: 700, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontFamily: "inherit", padding: 0, textAlign: "left" }}
                      >
                        {exName}
                      </button>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#22B573" }}>
                        PR: {data.prWeight}kg × {data.prReps}
                      </div>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {data.recentSets.map((s, si) => (
                        <span key={si} style={{ fontSize: 11, fontWeight: 600, color: "var(--text-dim)", background: "var(--surface)", border: "1px solid var(--border)", padding: "2px 8px", borderRadius: 999 }}>
                          {s.weight_kg}kg × {s.reps}
                        </span>
                      ))}
                    </div>

                    {/* Inline exercise progression chart */}
                    {exerciseChart?.name === exName && exerciseChart?.template === templateName && (
                      <div style={{ marginTop: 10 }}>
                        <ResponsiveContainer width="100%" height={180}>
                          <LineChart data={sessions.flatMap((s) => s.exercises.filter((e) => e.name === exName).flatMap((e) => e.sets.map((set) => ({ date: new Date(s.performed_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), weight: set.weight_kg }))))}>
                            <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={10} />
                            <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} />
                            <Tooltip contentStyle={{ background: "var(--surface-solid)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                            <Line type="monotone" dataKey="weight" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3, fill: "var(--accent)" }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// =========================================================
// Tab 3: Charts & Stats
// =========================================================
function ChartsTab({ workouts }: { workouts: WorkoutT[] }) {
  const [selectedExercise, setSelectedExercise] = useState("");

  // Weekly volume data
  const weeklyData = useMemo(() => {
    const map: Record<string, number> = {};
    workouts.forEach((w) => {
      const wk = weekKey(w.performed_at);
      map[wk] = (map[wk] || 0) + volumeOf(w);
    });
    return Object.entries(map).map(([week, vol]) => ({ week, volume: Math.round(vol) })).slice(-12);
  }, [workouts]);

  // Workout type distribution
  const typeData = useMemo(() => {
    const map: Record<string, number> = {};
    workouts.forEach((w) => {
      const t = w.type || "other";
      map[t] = (map[t] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));
  }, [workouts]);

  // All unique exercise names
  const exerciseNames = useMemo(() => {
    const names = new Set<string>();
    workouts.forEach((w) => w.exercises.forEach((ex) => names.add(ex.name)));
    return Array.from(names).sort();
  }, [workouts]);

  // Exercise progress data for selected exercise
  const exerciseData = useMemo(() => {
    if (!selectedExercise) return [];
    const points: { date: string; weight: number }[] = [];
    [...workouts].sort((a, b) => new Date(a.performed_at).getTime() - new Date(b.performed_at).getTime()).forEach((w) => {
      w.exercises.filter((ex) => ex.name === selectedExercise).forEach((ex) => {
        const maxWeight = Math.max(...ex.sets.map((s) => s.weight_kg), 0);
        if (maxWeight > 0) points.push({ date: new Date(w.performed_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), weight: maxWeight });
      });
    });
    return points;
  }, [workouts, selectedExercise]);

  // Volume per session
  const volumePerSession = useMemo(() => {
    return [...workouts]
      .sort((a, b) => new Date(a.performed_at).getTime() - new Date(b.performed_at).getTime())
      .map((w) => ({ 
        date: new Date(w.performed_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), 
        volume: Math.round(volumeOf(w)),
        name: w.title || w.type || "Workout"
      }))
      .filter((d) => d.volume > 0);
  }, [workouts]);

  // Exercise Insights (Growing vs Lagging)
  const exerciseInsights = useMemo(() => {
    const history: Record<string, { date: Date; maxWeight: number; maxReps: number }[]> = {};
    
    // Group all sets by exercise chronologically
    [...workouts].sort((a, b) => new Date(a.performed_at).getTime() - new Date(b.performed_at).getTime()).forEach(w => {
      w.exercises.forEach(ex => {
        const maxWeight = Math.max(...ex.sets.map(s => s.weight_kg), 0);
        if (maxWeight > 0) {
          const maxRepsAtMaxWeight = Math.max(...ex.sets.filter(s => s.weight_kg === maxWeight).map(s => s.reps), 0);
          if (!history[ex.name]) history[ex.name] = [];
          history[ex.name].push({ date: new Date(w.performed_at), maxWeight, maxReps: maxRepsAtMaxWeight });
        }
      });
    });

    const growing: { name: string; score: number; msg: string }[] = [];
    const lagging: { name: string; stuckSince: Date; msg: string }[] = [];

    const now = new Date();

    Object.entries(history).forEach(([name, sessions]) => {
      if (sessions.length < 3) return; // Need at least 3 sessions to establish a trend

      // Look at progress over the last 45 days
      const cutoff = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);
      const recentSessions = sessions.filter(s => s.date >= cutoff);

      if (recentSessions.length > 0) {
        const firstRecent = recentSessions[0];
        const lastRecent = recentSessions[recentSessions.length - 1];

        if (lastRecent.maxWeight > firstRecent.maxWeight) {
          // Growing in weight
          const diff = lastRecent.maxWeight - firstRecent.maxWeight;
          growing.push({ name, score: diff * 10, msg: `+${diff}kg recently` });
        } else if (lastRecent.maxWeight === firstRecent.maxWeight && lastRecent.maxReps > firstRecent.maxReps) {
          // Growing in reps at same weight
          const diff = lastRecent.maxReps - firstRecent.maxReps;
          growing.push({ name, score: diff, msg: `+${diff} reps at ${lastRecent.maxWeight}kg` });
        } else if (sessions.length >= 4) {
          // Check if stuck for a while (no weight OR rep increase)
          // Find when this exact (maxWeight, maxReps) was first achieved
          const firstAchieved = sessions.find(s => s.maxWeight === lastRecent.maxWeight && s.maxReps === lastRecent.maxReps)?.date || lastRecent.date;
          const daysStuck = Math.round((now.getTime() - firstAchieved.getTime()) / (1000 * 60 * 60 * 24));
          
          if (daysStuck > 21) { // Stuck for over 3 weeks
            lagging.push({ name, stuckSince: firstAchieved, msg: `Stuck at ${lastRecent.maxWeight}kg × ${lastRecent.maxReps} for ${daysStuck} days` });
          }
        }
      }
    });

    return { 
      growing: growing.sort((a, b) => b.score - a.score).slice(0, 5), 
      lagging: lagging.sort((a, b) => a.stuckSince.getTime() - b.stuckSince.getTime()).slice(0, 5) 
    };
  }, [workouts]);

  // Personal records — top 4 heaviest single sets
  const prs = useMemo(() => {
    const all: { exercise: string; weight: number; reps: number; date: string }[] = [];
    workouts.forEach((w) => {
      w.exercises.forEach((ex) => {
        ex.sets.forEach((s) => {
          all.push({ exercise: ex.name, weight: s.weight_kg, reps: s.reps, date: new Date(w.performed_at).toLocaleDateString() });
        });
      });
    });
    all.sort((a, b) => b.weight - a.weight);
    // Deduplicate by exercise name, keep heaviest per exercise
    const seen = new Set<string>();
    const unique: typeof all = [];
    for (const pr of all) {
      if (!seen.has(pr.exercise)) {
        seen.add(pr.exercise);
        unique.push(pr);
      }
      if (unique.length >= 4) break;
    }
    return unique;
  }, [workouts]);

  const tooltipStyle = { background: "var(--surface-solid)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 };

  if (workouts.length === 0) {
    return <div style={{ textAlign: "center", padding: 40, color: "var(--text-dim)", fontSize: 13 }}>Log some workouts to see charts and stats!</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Personal Records */}
      {prs.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: -4 }}>
            <Trophy size={16} color="var(--accent)" />
            <span style={{ fontSize: 14, fontWeight: 700 }}>Personal Records</span>
          </div>
          <div className="r-grid-4" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(prs.length, 4)}, 1fr)`, gap: 12 }}>
            {prs.map((pr, i) => (
              <div key={i} className="glass-card pr-card">
                <div className="pr-weight">{pr.weight}kg</div>
                <div className="pr-exercise">{pr.exercise}</div>
                <div className="pr-detail">{pr.reps} reps · {pr.date}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Exercise Insights */}
      {(exerciseInsights.growing.length > 0 || exerciseInsights.lagging.length > 0) && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: -4, marginTop: 10 }}>
            <ActivityIcon size={16} color="#3B82F6" />
            <span style={{ fontSize: 14, fontWeight: 700 }}>Insights & Trends</span>
          </div>
          <div className="r-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {exerciseInsights.growing.length > 0 && (
              <div className="glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#22B573", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                  <TrendingUp size={15} /> Growing Rapidly
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {exerciseInsights.growing.map(ex => (
                    <div key={ex.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{ex.name}</span>
                      <span style={{ fontSize: 11.5, color: "#22B573", fontWeight: 700, background: "rgba(34,181,115,0.12)", padding: "2px 8px", borderRadius: 999 }}>{ex.msg}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {exerciseInsights.lagging.length > 0 && (
              <div className="glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#E9642C", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                  <TrendingDown size={15} /> Plateaued / Lagging
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {exerciseInsights.lagging.map(ex => (
                    <div key={ex.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{ex.name}</span>
                      <span style={{ fontSize: 11, color: "var(--text-dim)", fontWeight: 500 }}>{ex.msg}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <div className="r-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* Weekly training volume */}
        <div className="glass-card chart-card">
          <div className="chart-title" style={{ marginBottom: 2 }}>Weekly Training Volume (kg)</div>
          <div style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 14 }}>Calculated as total sum of (Weight × Reps) per week</div>

          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weeklyData}>
              <XAxis dataKey="week" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
              <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="volume" fill="var(--accent)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Workout type donut */}
        <div className="glass-card chart-card">
          <div className="chart-title">Workout Type Split</div>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={typeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} innerRadius={40} paddingAngle={3} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} fontSize={10}>
                {typeData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Exercise progress */}
      <div className="glass-card chart-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div className="chart-title" style={{ margin: 0 }}>Exercise Progress</div>
          <select className="text-input" value={selectedExercise} onChange={(e) => setSelectedExercise(e.target.value)} style={{ width: "auto", minWidth: 180, padding: "6px 10px", fontSize: 12 }}>
            <option value="">Pick an exercise…</option>
            {exerciseNames.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        {selectedExercise && exerciseData.length > 0 ? (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={exerciseData}>
              <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
              <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} unit="kg" />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="weight" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3, fill: "var(--accent)" }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ height: 200, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-dim)", fontSize: 12.5 }}>
            {selectedExercise ? "No data for this exercise" : "Select an exercise to see progress"}
          </div>
        )}
      </div>

      {/* Volume per session */}
      {volumePerSession.length > 0 && (
        <div className="glass-card chart-card">
          <div className="chart-title" style={{ marginBottom: 2 }}>Volume Per Session (kg)</div>
          <div style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 14 }}>Total (Weight × Reps) for each individual workout session</div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={volumePerSession}>
              <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
              <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} />
              <Tooltip 
                contentStyle={tooltipStyle} 
                labelFormatter={(label, payloads) => {
                  if (payloads && payloads.length > 0) {
                    return `${label} — ${payloads[0].payload.name}`;
                  }
                  return label;
                }}
              />
              <Area type="monotone" dataKey="volume" stroke="var(--accent)" fill="var(--accent-soft)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// =========================================================
// Tab 4: Body & Nutrition
// =========================================================
type BodyMetric = {
  id: string;
  recorded_on: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  bicep_cm: number | null;
  thigh_cm: number | null;
};

type NutritionEntry = {
  id: string;
  recorded_on: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  note: string | null;
};

function CalorieRing({ consumed, goal }: { consumed: number; goal: number }) {
  const pct = goal > 0 ? Math.min((consumed / goal) * 100, 100) : 0;
  const r = 54;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const isOver = consumed > goal;
  const color = isOver ? "#EF4444" : pct > 75 ? "#22B573" : "var(--accent)";

  return (
    <div style={{ position: "relative", width: 130, height: 130 }}>
      <svg viewBox="0 0 120 120" width={130} height={130}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle
          cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.8s ease", transform: "rotate(-90deg)", transformOrigin: "60px 60px" }}
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontSize: 20, fontWeight: 800, color }}>{consumed}</div>
        <div style={{ fontSize: 10, color: "var(--text-dim)", fontWeight: 600 }}>/ {goal} kcal</div>
      </div>
    </div>
  );
}

function BodyNutritionTab() {
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [nutrition, setNutrition] = useState<NutritionEntry[]>([]);
  const [calorieGoal, setCalorieGoal] = useState(2000);
  const [loading, setLoading] = useState(true);

  // Body metric form
  const [bmDate, setBmDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [weight, setWeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [chest, setChest] = useState("");
  const [waist, setWaist] = useState("");
  const [hips, setHips] = useState("");
  const [bicep, setBicep] = useState("");
  const [thigh, setThigh] = useState("");

  // Nutrition form
  const [nDate, setNDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [note, setNote] = useState("");

  // Calorie goal edit
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");

  // Section visibility
  const [showBodyForm, setShowBodyForm] = useState(false);
  const [showNutritionForm, setShowNutritionForm] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [bm, nut, goal] = await Promise.all([
        api.listBodyMetrics(),
        api.listNutrition(),
        api.getCalorieGoal(),
      ]);
      setMetrics(bm);
      setNutrition(nut);
      setCalorieGoal(goal.daily_calorie_goal);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const saveBodyMetric = async () => {
    const payload: any = { recorded_on: bmDate };
    if (weight) payload.weight_kg = parseFloat(weight);
    if (bodyFat) payload.body_fat_pct = parseFloat(bodyFat);
    if (chest) payload.chest_cm = parseFloat(chest);
    if (waist) payload.waist_cm = parseFloat(waist);
    if (hips) payload.hips_cm = parseFloat(hips);
    if (bicep) payload.bicep_cm = parseFloat(bicep);
    if (thigh) payload.thigh_cm = parseFloat(thigh);
    try {
      await api.upsertBodyMetric(payload);
      setWeight(""); setBodyFat(""); setChest(""); setWaist(""); setHips(""); setBicep(""); setThigh("");
      setShowBodyForm(false);
      load();
    } catch (e: any) {
      alert("Failed to save: " + (e?.message || "unknown error"));
    }
  };

  const saveNutrition = async () => {
    try {
      await api.upsertNutrition({
        recorded_on: nDate,
        calories: parseInt(calories) || 0,
        protein_g: parseFloat(protein) || 0,
        carbs_g: parseFloat(carbs) || 0,
        fat_g: parseFloat(fat) || 0,
        note: note || null,
      });
      setCalories(""); setProtein(""); setCarbs(""); setFat(""); setNote("");
      setShowNutritionForm(false);
      load();
    } catch (e: any) {
      alert("Failed to save: " + (e?.message || "unknown error"));
    }
  };

  const saveGoal = async () => {
    const g = parseInt(goalInput);
    if (!g || g <= 0) return;
    await api.setCalorieGoal(g);
    setCalorieGoal(g);
    setEditingGoal(false);
  };

  if (loading) return <div style={{ padding: 20, color: "var(--text-dim)", fontSize: 13 }}>Loading body metrics…</div>;

  // Chart data
  const weightData = [...metrics]
    .filter((m) => m.weight_kg != null)
    .reverse()
    .map((m) => ({ date: m.recorded_on.slice(5), weight: m.weight_kg }));

  const bodyFatData = [...metrics]
    .filter((m) => m.body_fat_pct != null)
    .reverse()
    .map((m) => ({ date: m.recorded_on.slice(5), bf: m.body_fat_pct }));

  const macroData = [...nutrition]
    .slice(0, 14)
    .reverse()
    .map((n) => ({
      date: n.recorded_on.slice(5),
      Protein: n.protein_g,
      Carbs: n.carbs_g,
      Fat: n.fat_g,
    }));

  const todayStr = new Date().toISOString().split("T")[0];
  const todayNutrition = nutrition.find((n) => n.recorded_on === todayStr);

  const latestWeight = metrics.find((m) => m.weight_kg != null);
  const prevWeight = metrics.filter((m) => m.weight_kg != null)[1];
  const weightChange = latestWeight && prevWeight ? (latestWeight.weight_kg! - prevWeight.weight_kg!).toFixed(1) : null;

  const inputStyle = { width: "100%", padding: "8px 12px" } as const;
  const labelStyle = { fontSize: 11, fontWeight: 600, color: "var(--text-dim)", marginBottom: 4 } as const;

  return (
    <>
      {/* ===== BODY METRICS SECTION ===== */}
      <div className="glass-card" style={{ padding: "18px 20px", marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div className="display-font" style={{ fontSize: 15, fontWeight: 700 }}>Body Metrics</div>
          <button className="btn-solid" style={{ width: "auto", fontSize: 12, padding: "6px 14px" }} onClick={() => setShowBodyForm(!showBodyForm)}>
            {showBodyForm ? "Cancel" : <><Plus size={14} /> Log</>}
          </button>
        </div>

        {/* Quick stats */}
        <div style={{ display: "flex", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
          {latestWeight && (
            <div style={{ flex: 1, minWidth: 100, padding: "12px 14px", borderRadius: "var(--radius-md)", background: "var(--surface)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-dim)" }}>Weight</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{latestWeight.weight_kg} <span style={{ fontSize: 12, fontWeight: 600 }}>kg</span></div>
              {weightChange && (
                <div style={{ fontSize: 11, fontWeight: 600, color: parseFloat(weightChange) > 0 ? "#EF4444" : "#22B573" }}>
                  {parseFloat(weightChange) > 0 ? "+" : ""}{weightChange} kg
                </div>
              )}
            </div>
          )}
          {latestWeight?.body_fat_pct != null && (
            <div style={{ flex: 1, minWidth: 100, padding: "12px 14px", borderRadius: "var(--radius-md)", background: "var(--surface)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-dim)" }}>Body Fat</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{latestWeight.body_fat_pct}<span style={{ fontSize: 12, fontWeight: 600 }}>%</span></div>
            </div>
          )}
        </div>

        {showBodyForm && (
          <div style={{ padding: 14, borderRadius: "var(--radius-md)", background: "var(--surface)", marginBottom: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Log Body Metrics</div>
            <div style={labelStyle}>Date</div>
            <input type="date" className="text-input" value={bmDate} onChange={(e) => setBmDate(e.target.value)} style={inputStyle} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><div style={labelStyle}>Weight (kg)</div><input className="text-input" type="number" step="0.1" placeholder="75.0" value={weight} onChange={(e) => setWeight(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Body Fat %</div><input className="text-input" type="number" step="0.1" placeholder="18.0" value={bodyFat} onChange={(e) => setBodyFat(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Chest (cm)</div><input className="text-input" type="number" step="0.1" placeholder="95" value={chest} onChange={(e) => setChest(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Waist (cm)</div><input className="text-input" type="number" step="0.1" placeholder="80" value={waist} onChange={(e) => setWaist(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Hips (cm)</div><input className="text-input" type="number" step="0.1" placeholder="95" value={hips} onChange={(e) => setHips(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Bicep (cm)</div><input className="text-input" type="number" step="0.1" placeholder="35" value={bicep} onChange={(e) => setBicep(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Thigh (cm)</div><input className="text-input" type="number" step="0.1" placeholder="55" value={thigh} onChange={(e) => setThigh(e.target.value)} style={inputStyle} /></div>
            </div>
            <button className="btn-solid" style={{ width: "auto", alignSelf: "flex-end" }} onClick={saveBodyMetric}>Save</button>
          </div>
        )}

        {/* Weight trend chart */}
        {weightData.length >= 2 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)", marginBottom: 8 }}>Weight Trend</div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={weightData}>
                <defs>
                  <linearGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
                <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} domain={["dataMin - 2", "dataMax + 2"]} />
                <Tooltip contentStyle={{ background: "var(--surface-solid)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="weight" stroke="var(--accent)" strokeWidth={2} fill="url(#weightGrad)" dot={{ r: 3, fill: "var(--accent)" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Body fat trend chart */}
        {bodyFatData.length >= 2 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)", marginBottom: 8 }}>Body Fat % Trend</div>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={bodyFatData}>
                <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
                <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} domain={["dataMin - 1", "dataMax + 1"]} />
                <Tooltip contentStyle={{ background: "var(--surface-solid)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="bf" stroke="#A855F7" strokeWidth={2} dot={{ r: 3, fill: "#A855F7" }} name="Body Fat %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Recent entries */}
        {metrics.length > 0 && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)", marginBottom: 8 }}>Recent Entries</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {metrics.slice(0, 10).map((m) => (
                <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "var(--surface)", fontSize: 12 }}>
                  <span style={{ fontWeight: 700, minWidth: 80 }}>{m.recorded_on}</span>
                  <div style={{ display: "flex", gap: 12, color: "var(--text-dim)", fontWeight: 600, flexWrap: "wrap" }}>
                    {m.weight_kg != null && <span>{m.weight_kg} kg</span>}
                    {m.body_fat_pct != null && <span>{m.body_fat_pct}%</span>}
                    {m.chest_cm != null && <span>C:{m.chest_cm}</span>}
                    {m.waist_cm != null && <span>W:{m.waist_cm}</span>}
                    {m.hips_cm != null && <span>H:{m.hips_cm}</span>}
                    {m.bicep_cm != null && <span>B:{m.bicep_cm}</span>}
                    {m.thigh_cm != null && <span>T:{m.thigh_cm}</span>}
                  </div>
                  <button className="auth-link" onClick={() => { api.deleteBodyMetric(m.id); load(); }} title="Delete"><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ===== NUTRITION SECTION ===== */}
      <div className="glass-card" style={{ padding: "18px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div className="display-font" style={{ fontSize: 15, fontWeight: 700 }}>Nutrition</div>
          <button className="btn-solid" style={{ width: "auto", fontSize: 12, padding: "6px 14px" }} onClick={() => setShowNutritionForm(!showNutritionForm)}>
            {showNutritionForm ? "Cancel" : <><Plus size={14} /> Log</>}
          </button>
        </div>

        {/* Calorie goal + ring */}
        <div style={{ display: "flex", gap: 20, alignItems: "center", marginBottom: 18, flexWrap: "wrap" }}>
          <CalorieRing consumed={todayNutrition?.calories || 0} goal={calorieGoal} />
          <div style={{ flex: 1, minWidth: 140 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Today's Intake</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--surface)" }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-dim)" }}>Protein</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#3B82F6" }}>{todayNutrition?.protein_g || 0}<span style={{ fontSize: 10, fontWeight: 600 }}>g</span></div>
              </div>
              <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--surface)" }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-dim)" }}>Carbs</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#F59E0B" }}>{todayNutrition?.carbs_g || 0}<span style={{ fontSize: 10, fontWeight: 600 }}>g</span></div>
              </div>
              <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--surface)" }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-dim)" }}>Fat</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#EF4444" }}>{todayNutrition?.fat_g || 0}<span style={{ fontSize: 10, fontWeight: 600 }}>g</span></div>
              </div>
              <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--surface)" }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-dim)" }}>Goal</div>
                {editingGoal ? (
                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <input className="text-input" type="number" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} style={{ width: 60, padding: "4px 8px", fontSize: 12 }} autoFocus />
                    <button className="auth-link" onClick={saveGoal} style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)" }}>✓</button>
                  </div>
                ) : (
                  <div onClick={() => { setGoalInput(String(calorieGoal)); setEditingGoal(true); }} style={{ fontSize: 16, fontWeight: 800, color: "#22B573", cursor: "pointer" }}>{calorieGoal}<span style={{ fontSize: 10, fontWeight: 600 }}>kcal</span></div>
                )}
              </div>
            </div>
          </div>
        </div>

        {showNutritionForm && (
          <div style={{ padding: 14, borderRadius: "var(--radius-md)", background: "var(--surface)", marginBottom: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Log Nutrition</div>
            <div style={labelStyle}>Date</div>
            <input type="date" className="text-input" value={nDate} onChange={(e) => setNDate(e.target.value)} style={inputStyle} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><div style={labelStyle}>Calories</div><input className="text-input" type="number" placeholder="2000" value={calories} onChange={(e) => setCalories(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Protein (g)</div><input className="text-input" type="number" step="0.1" placeholder="120" value={protein} onChange={(e) => setProtein(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Carbs (g)</div><input className="text-input" type="number" step="0.1" placeholder="200" value={carbs} onChange={(e) => setCarbs(e.target.value)} style={inputStyle} /></div>
              <div><div style={labelStyle}>Fat (g)</div><input className="text-input" type="number" step="0.1" placeholder="65" value={fat} onChange={(e) => setFat(e.target.value)} style={inputStyle} /></div>
            </div>
            <div><div style={labelStyle}>Note (optional)</div><input className="text-input" placeholder="e.g. Cheat day 🍕" value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} /></div>
            <button className="btn-solid" style={{ width: "auto", alignSelf: "flex-end" }} onClick={saveNutrition}>Save</button>
          </div>
        )}

        {/* Macro breakdown chart */}
        {macroData.length >= 2 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)", marginBottom: 8 }}>Macro Breakdown (past 14 days)</div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={macroData}>
                <XAxis dataKey="date" fontSize={10} tick={{ fill: "var(--text-dim)" }} minTickGap={20} />
                <YAxis fontSize={10} tick={{ fill: "var(--text-dim)" }} />
                <Tooltip contentStyle={{ background: "var(--surface-solid)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="Protein" stackId="a" fill="#3B82F6" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Carbs" stackId="a" fill="#F59E0B" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Fat" stackId="a" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#3B82F6" }}>● Protein</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#F59E0B" }}>● Carbs</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#EF4444" }}>● Fat</span>
            </div>
          </div>
        )}

        {/* Nutrition history */}
        {nutrition.length > 0 && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)", marginBottom: 8 }}>Recent Entries</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {nutrition.slice(0, 10).map((n) => (
                <div key={n.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "var(--surface)", fontSize: 12 }}>
                  <span style={{ fontWeight: 700, minWidth: 80 }}>{n.recorded_on}</span>
                  <div style={{ display: "flex", gap: 10, color: "var(--text-dim)", fontWeight: 600 }}>
                    <span>{n.calories} kcal</span>
                    <span style={{ color: "#3B82F6" }}>P:{n.protein_g}g</span>
                    <span style={{ color: "#F59E0B" }}>C:{n.carbs_g}g</span>
                    <span style={{ color: "#EF4444" }}>F:{n.fat_g}g</span>
                  </div>
                  <button className="auth-link" onClick={() => { api.deleteNutrition(n.id); load(); }} title="Delete"><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// =========================================================
// Main Fitness Page
// =========================================================
export default function FitnessPage() {
  const [workouts, setWorkouts] = useState<WorkoutT[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"log" | "workouts" | "charts" | "body">("log");

  const load = async () => {
    setLoading(true);
    try {
      setWorkouts(await api.listWorkouts());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="page-fade">
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          <Skeleton width={100} height={36} borderRadius={20} />
          <Skeleton width={100} height={36} borderRadius={20} />
          <Skeleton width={100} height={36} borderRadius={20} />
        </div>
        <Skeleton height={200} borderRadius={14} style={{ marginBottom: 20 }} />
        <Skeleton height={200} borderRadius={14} style={{ marginBottom: 20 }} />
      </div>
    );
  }

  return (
    <div className="page-fade">
      <div className="tab-bar">
        <button className={`tab-btn ${tab === "log" ? "active" : ""}`} onClick={() => setTab("log")}>Log</button>
        <button className={`tab-btn ${tab === "workouts" ? "active" : ""}`} onClick={() => setTab("workouts")}>Workouts</button>
        <button className={`tab-btn ${tab === "charts" ? "active" : ""}`} onClick={() => setTab("charts")}>Charts</button>
        <button className={`tab-btn ${tab === "body" ? "active" : ""}`} onClick={() => setTab("body")}>Body & Nutrition</button>
      </div>

      {tab === "log" && <LogTab workouts={workouts} load={load} />}
      {tab === "workouts" && <WorkoutsTab workouts={workouts} />}
      {tab === "charts" && <ChartsTab workouts={workouts} />}
      {tab === "body" && <BodyNutritionTab />}
    </div>
  );
}
