const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8080";

const ACCESS_KEY = "momentum_access_token";
const REFRESH_KEY = "momentum_refresh_token";

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access: string, refresh: string) => {
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) return null;
  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  localStorage.setItem(ACCESS_KEY, data.access_token);
  return data.access_token as string;
}

// Core request helper. Automatically attaches the bearer token, and if a
// call comes back 401, tries ONE silent refresh + retry before giving up.
export async function apiFetch(path: string, options: RequestInit = {}, retry = true): Promise<any> {
  const access = tokenStore.getAccess();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (access) headers["Authorization"] = `Bearer ${access}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiFetch(path, options, false);
    }
    tokenStore.clear();
    window.location.href = "/login";
    throw new ApiError("session expired", 401);
  }

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(body?.error || "request failed", res.status);
  }
  return body;
}

export const api = {
  register: (email: string) => apiFetch("/auth/register", { method: "POST", body: JSON.stringify({ email }) }),
  resendOtp: (email: string) => apiFetch("/auth/resend-otp", { method: "POST", body: JSON.stringify({ email }) }),
  verifyOtp: (email: string, code: string) =>
    apiFetch("/auth/verify-otp", { method: "POST", body: JSON.stringify({ email, code }) }),
  setPassword: (pendingToken: string, password: string, displayName: string) =>
    apiFetch("/auth/set-password", {
      method: "POST",
      body: JSON.stringify({ pending_token: pendingToken, password, display_name: displayName }),
    }),
  login: (email: string, password: string) =>
    apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => apiFetch("/auth/logout", { method: "POST", body: JSON.stringify({ refresh_token: tokenStore.getRefresh() }) }),

  // ---------- user & auth endpoints ----------
  me: () => apiFetch("/api/me"),
  completeOnboarding: () => apiFetch("/api/onboarding/complete", { method: "POST" }),
  setTheme: (theme: "light" | "dark") =>
    apiFetch("/api/theme", { method: "PATCH", body: JSON.stringify({ theme }) }),
  changePassword: (payload: any) =>
    apiFetch("/api/password", { method: "PUT", body: JSON.stringify(payload) }),
  deleteAccount: () => apiFetch("/api", { method: "DELETE" }),
  exportData: async () => {
    const res = await fetch(`${API_BASE}/api/export`, {
      headers: { Authorization: `Bearer ${tokenStore.getAccess()}` },
    });
    if (!res.ok) throw new Error("Failed to export data");
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = "momentum_export.json";
    a.click();
    window.URL.revokeObjectURL(url);
  },

  forgotPassword: (email: string) =>
    apiFetch("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (payload: any) =>
    apiFetch("/auth/reset-password", { method: "POST", body: JSON.stringify(payload) }),

  listHabits: () => apiFetch("/api/habits"),
  createHabit: (payload: any) =>
    apiFetch("/api/habits", { method: "POST", body: JSON.stringify(payload) }),
  updateHabit: (id: string, payload: any) =>
    apiFetch(`/api/habits/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  reorderHabits: (ids: string[]) =>
    apiFetch("/api/habits/reorder", { method: "PUT", body: JSON.stringify({ ids }) }),
  toggleHabit: (id: string) => apiFetch(`/api/habits/${id}/toggle`, { method: "POST" }),
  deleteHabit: (id: string) => apiFetch(`/api/habits/${id}`, { method: "DELETE" }),
  getHabitHistory: (id: string) => apiFetch(`/api/habits/${id}/history`),

  // ---------- fitness ----------
  listWorkouts: () => apiFetch("/api/fitness/workouts"),
  createWorkout: (payload: any) => apiFetch("/api/fitness/workouts", { method: "POST", body: JSON.stringify(payload) }),
  updateWorkout: (id: string, payload: any) =>
    apiFetch(`/api/fitness/workouts/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteWorkout: (id: string) => apiFetch(`/api/fitness/workouts/${id}`, { method: "DELETE" }),
  importWorkoutsCsv: async (file: File) => {
    const access = tokenStore.getAccess();
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE}/api/fitness/import`, {
      method: "POST",
      headers: access ? { Authorization: `Bearer ${access}` } : {},
      body: form,
    });
    const body = await res.json();
    if (!res.ok) throw new ApiError(body?.error || "import failed", res.status);
    return body;
  },

  // ---------- body metrics ----------
  listBodyMetrics: () => apiFetch("/api/fitness/body-metrics"),
  upsertBodyMetric: (payload: any) =>
    apiFetch("/api/fitness/body-metrics", { method: "POST", body: JSON.stringify(payload) }),
  deleteBodyMetric: (id: string) =>
    apiFetch(`/api/fitness/body-metrics/${id}`, { method: "DELETE" }),

  // ---------- nutrition ----------
  listNutrition: () => apiFetch("/api/fitness/nutrition"),
  upsertNutrition: (payload: any) =>
    apiFetch("/api/fitness/nutrition", { method: "POST", body: JSON.stringify(payload) }),
  deleteNutrition: (id: string) =>
    apiFetch(`/api/fitness/nutrition/${id}`, { method: "DELETE" }),

  // ---------- calorie goal ----------
  getCalorieGoal: () => apiFetch("/api/fitness/calorie-goal"),
  setCalorieGoal: (goal: number) =>
    apiFetch("/api/fitness/calorie-goal", { method: "PUT", body: JSON.stringify({ daily_calorie_goal: goal }) }),

  // ---------- goals ----------
  listGoals: () => apiFetch("/api/goals"),
  createGoal: (payload: any) => apiFetch("/api/goals", { method: "POST", body: JSON.stringify(payload) }),
  toggleMilestone: (goalId: string, milestoneId: string) =>
    apiFetch(`/api/goals/${goalId}/milestones/${milestoneId}`, { method: "PATCH" }),
  deleteGoal: (id: string) => apiFetch(`/api/goals/${id}`, { method: "DELETE" }),

  // ---------- tasks / calendar ----------
  listTasks: () => apiFetch("/api/tasks"),
  createTask: (payload: any) => apiFetch("/api/tasks", { method: "POST", body: JSON.stringify(payload) }),
  toggleTask: (id: string) => apiFetch(`/api/tasks/${id}/toggle`, { method: "POST" }),
  deleteTask: (id: string) => apiFetch(`/api/tasks/${id}`, { method: "DELETE" }),
  reorderTasks: (taskDate: string, taskIds: string[]) =>
    apiFetch("/api/tasks/reorder", { method: "POST", body: JSON.stringify({ task_date: taskDate, task_ids: taskIds }) }),

  // ---------- achievements ----------
  getAchievements: () => apiFetch("/api/achievements"),
  levelUp: () => apiFetch("/api/achievements/level-up", { method: "POST" }),
  unlockBadge: (id: string) => apiFetch(`/api/achievements/badges/${id}/unlock`, { method: "POST" }),

  // ---------- dashboard ----------
  updateDashboardOrder: (order: string[]) =>
    apiFetch("/api/user/dashboard-order", { method: "PATCH", body: JSON.stringify({ order }) }),

  getDashboard: (range: "today" | "week" | "month" = "week") => apiFetch(`/api/dashboard?range=${range}`),
  getReport: (range: "week" | "month" = "week") => apiFetch(`/api/report?range=${range}`),
};
