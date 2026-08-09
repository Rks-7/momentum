import { useState } from "react";
import {
  LayoutDashboard, CheckSquare, Dumbbell, Target, Calendar, Trophy,
  Sun, Moon, Sparkles, LogOut, Settings, FileText, MoreHorizontal
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import HabitsPage from "./HabitsPage";
import FitnessPage from "./FitnessPage";
import GoalsPage from "./GoalsPage";
import CalendarPage from "./CalendarPage";
import AchievementsPage from "./AchievementsPage";
import SettingsPage from "./SettingsPage";
import DashboardPage from "./DashboardPage";
import ReportPage from "./ReportPage";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "habits", label: "Habits", icon: CheckSquare },
  { id: "fitness", label: "Fitness", icon: Dumbbell },
  { id: "goals", label: "Goals", icon: Target },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "achievements", label: "Achievements", icon: Trophy },
  { id: "reports", label: "Reports", icon: FileText },
  { id: "settings", label: "Settings", icon: Settings },
];

// First 4 items shown directly in bottom nav, rest in "More" menu
const MOBILE_PRIMARY = ["dashboard", "habits", "fitness", "goals"];
const MOBILE_OVERFLOW = ["calendar", "achievements", "reports", "settings"];

export default function AppShell() {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState<"light" | "dark">(user?.theme_preference || "light");
  const [active, setActive] = useState("dashboard");
  const [moreOpen, setMoreOpen] = useState(false);

  const renderPage = () => {
    switch (active) {
      case "habits":
        return <HabitsPage />;
      case "fitness":
        return <FitnessPage />;
      case "goals":
        return <GoalsPage />;
      case "calendar":
        return <CalendarPage />;
      case "achievements":
        return <AchievementsPage />;
      case "reports":
        return <ReportPage />;
      case "settings":
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className={`app-root ${theme} app-layout`} style={{ display: "flex" }}>
      {/* ========= DESKTOP SIDEBAR ========= */}
      <aside className="desktop-sidebar" style={{
        width: 220, flexShrink: 0, padding: 20, display: "flex", flexDirection: "column",
        borderRight: "1px solid var(--border)", background: "var(--surface)", backdropFilter: "blur(20px)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 22 }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(135deg, var(--accent), var(--accent-2))", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Sparkles size={17} color="white" />
          </div>
          <span className="display-font" style={{ fontWeight: 700, fontSize: 16.5 }}>Momentum</span>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV_ITEMS.map((item) => (
            <div
              key={item.id}
              data-nav={item.id}
              onClick={() => setActive(item.id)}
              style={{
                display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 10,
                cursor: "pointer", fontWeight: 500, fontSize: 14,
                background: active === item.id ? "var(--accent-soft)" : "transparent",
                color: active === item.id ? "var(--accent)" : "var(--text-dim)",
              }}
            >
              <item.icon size={18} /> {item.label}
            </div>
          ))}
        </nav>

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
          <button
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            className="btn-ghost" style={{ justifyContent: "flex-start" }}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />} Toggle theme
          </button>
          <button onClick={logout} className="btn-ghost" style={{ justifyContent: "flex-start" }}>
            <LogOut size={16} /> Log out
          </button>
        </div>
      </aside>

      {/* ========= MAIN CONTENT ========= */}
      <main className="app-main" style={{ flex: 1, padding: 28, maxWidth: 1000, margin: "0 auto", width: "100%" }}>
        <div style={{ marginBottom: 18, fontSize: 13, color: "var(--text-dim)" }}>
          Signed in as {user?.display_name || user?.email}
        </div>
        {renderPage()}
      </main>

      {/* ========= MOBILE BOTTOM NAV ========= */}
      <div className="mobile-bottom-nav">
        {MOBILE_PRIMARY.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          return (
            <button
              key={item.id}
              className={`mobile-nav-item ${active === item.id ? "active" : ""}`}
              onClick={() => { setActive(item.id); setMoreOpen(false); }}
            >
              <item.icon size={20} />
              {item.label}
            </button>
          );
        })}
        <button
          className={`mobile-nav-item ${MOBILE_OVERFLOW.includes(active) ? "active" : ""}`}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          <MoreHorizontal size={20} />
          More
        </button>
      </div>

      {/* More menu popup */}
      {moreOpen && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 1000 }} onClick={() => setMoreOpen(false)} />
          <div className="mobile-nav-more-menu">
            {MOBILE_OVERFLOW.map((id) => {
              const item = NAV_ITEMS.find((n) => n.id === id)!;
              return (
                <button
                  key={item.id}
                  className={active === item.id ? "active" : ""}
                  onClick={() => { setActive(item.id); setMoreOpen(false); }}
                >
                  <item.icon size={16} /> {item.label}
                </button>
              );
            })}
            <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "4px 0" }} />
            <button onClick={() => { setTheme((t) => (t === "light" ? "dark" : "light")); setMoreOpen(false); }}>
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />} Toggle theme
            </button>
            <button onClick={() => { logout(); setMoreOpen(false); }}>
              <LogOut size={16} /> Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
