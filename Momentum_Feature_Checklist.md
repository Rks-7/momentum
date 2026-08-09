# Momentum — Full Feature Checklist & Behavior Spec

Legend: **✅ Built** (exists in the current prototype/backend) · **🔲 Recommended** (not yet built — a sensible next addition)

---

## 1. Onboarding

**Purpose:** get a brand-new user to a personalized first habit in under a minute, shown exactly once.

- [x] ✅ 3-step flow, shown only when `onboarding_completed = false` on the user's account (persisted server-side, not localStorage — survives switching devices)
- [x] ✅ Step 1 — pick focus areas (Habits, Fitness, Reading, Mindfulness, Goals) as multi-select chips
- [x] ✅ Step 2 — choose Light/Dark theme (applies live as you pick) + choose a starter habit template
- [x] ✅ Step 3 — summary confirmation + "Get started," which creates the chosen habit and flips `onboarding_completed` to true
- [x] ✅ Progress dots showing current step; Back/Continue navigation
- [x] ✅ Confetti burst on completion
- [ ] 🔲 Let the user skip onboarding entirely (with a "set up later" link) instead of forcing all 3 steps
- [ ] 🔲 Ask for a display name during onboarding rather than only in account settings
- [ ] 🔲 Re-offer a lightweight "what's new" tour after major feature releases (separate flag from `onboarding_completed`)

---

## 2. Authentication & Account Security

**Purpose:** low-friction signup, no password-reset-by-email complexity for a v1, safe against brute force.

- [x] ✅ Register with email only → 6-digit OTP emailed → verify OTP → set password → auto-logged in
- [x] ✅ Subsequent logins: email + password only
- [x] ✅ JWT access token (15 min) + rotating opaque refresh token (30 days), refresh token stored hashed server-side so logout actually revokes it
- [x] ✅ OTP: 10-minute expiry, 5 max guess attempts, single-use, hashed at rest (never stored in plaintext)
- [x] ✅ A "pending" token issued right after OTP verification can *only* call set-password — can't be used to access any other data if leaked
- [x] ✅ Rate limiting: in-memory per-IP token bucket (tighter on login/OTP, looser on registration) + a Postgres-backed per-account attempt log that survives restarts
- [ ] 🔲 "Forgot password" flow (currently there is no way back in if a user forgets their password — needs its own OTP-based reset path)
- [ ] 🔲 "Change password" from within the app (requires current password)
- [ ] 🔲 "Change email" flow (re-verify via OTP on the new address before switching)
- [ ] 🔲 Session management screen — list active sessions/devices, allow revoking one remotely
- [ ] 🔲 Optional 2FA (the `otp_codes` table already supports a `login_2fa` purpose value, unused so far)
- [ ] 🔲 Account deletion (GDPR-style full data wipe) and data export ("download my data" as JSON/CSV)
- [ ] 🔲 Social login (Google/Apple) as an alternative to email+password, for lower friction

---

## 3. App Shell / Navigation

**Purpose:** the persistent frame every other section lives inside.

- [x] ✅ Sidebar navigation: Dashboard, Habits, Fitness, Goals, Calendar, Achievements
- [x] ✅ Collapsible sidebar (desktop), slide-out drawer (mobile), with an overlay to dismiss
- [x] ✅ Top bar: search input (visual only — not yet wired to real search), theme toggle, avatar
- [x] ✅ Light theme (warm white + orange accent) / Dark theme (warm charcoal + orange glow), toggle persists per-user via `theme_preference`
- [x] ✅ Page-to-page fade/slide transition on navigation
- [x] ✅ Floating "+" quick-add action button
- [ ] 🔲 Make the search bar functional — global search across habits, tasks, goals, exercises by name
- [ ] 🔲 Make the quick-add button context-aware (opens the right "add" flow for whichever section you're on, or a picker if on Dashboard)
- [ ] 🔲 Breadcrumb or page title in the top bar so deep sub-views (e.g. a workout detail modal) show where you are
- [ ] 🔲 Keyboard shortcuts (e.g. `g h` for Habits, `g f` for Fitness) for power users
- [ ] 🔲 Command palette (⌘K) for fast navigation + quick actions

---

## 4. Dashboard

**Purpose:** one glance answers "how am I doing today, and this week."

- [x] ✅ Personalized greeting with the user's name
- [x] ✅ Real aggregate stats pulled live from every module (not a separate table that can drift): habits done today/total, workouts this week, minutes trained, goals on track/completed, tasks due/done today, current level & XP, badges unlocked, longest habit streak
- [x] ✅ Animated stat-card count-ups, progress rings, gradient hero banner
- [x] ✅ XP progress bar toward next level
- [ ] 🔲 Weekly contribution heatmap (GitHub-style) — was in the original prototype's design, not yet wired to the real backend
- [ ] 🔲 Recent activity timeline (last habit completed, last workout, last goal milestone) pulled from real data across modules
- [ ] 🔲 Motivational quote / tip of the day
- [ ] 🔲 Widget rearranging (drag cards into the order the user prefers)
- [ ] 🔲 "This week vs last week" trend arrows on each stat card
- [ ] 🔲 A configurable date range (today / this week / this month) instead of a fixed window

---

## 5. Habits

**Purpose:** daily check-off list with streaks, the app's simplest and most-used loop.

- [x] ✅ List habits with category (Fitness, Reading, Mindfulness, Wellness), each with its own accent color
- [x] ✅ One-tap check-off for "done today," with a springy animated checkmark
- [x] ✅ Streak counter per habit (increments on completion, decrements if you undo same-day)
- [x] ✅ Daily progress bar ("6 of 9 done") that fills smoothly
- [x] ✅ Confetti burst when every habit for the day is completed
- [x] ✅ Add new habit (name + category)
- [x] ✅ Delete a habit
- [x] ✅ Completing a habit awards real XP and checks badge conditions (first completion, 7-day streak, 21-day mindfulness streak, 10-day reading streak, perfect day)
- [x] ✅ 7-day mini heatmap per habit row (last week's pattern at a glance)
- [ ] 🔲 Per-habit full history heatmap (was in the original prototype's design — click a habit to see months of history, not yet wired to the real backend)
- [ ] 🔲 Edit an existing habit (rename, change category) — currently create/delete only, no update
- [ ] 🔲 Custom frequency (e.g. "3x per week," "every Mon/Wed/Fri") instead of implicitly daily
- [ ] 🔲 Reminders/notifications at a chosen time of day
- [ ] 🔲 Archive instead of hard-delete, so streak history isn't lost if you pause a habit
- [ ] 🔲 Habit notes/journal entry per completion ("how did it go today")
- [ ] 🔲 Reordering habits (drag-and-drop, like Tasks already has)

---

## 6. Fitness

**Purpose:** the most feature-dense section — workout logging, strength progress, and bulk import.

### Logging & the workout log
- [x] ✅ Log a workout manually: duration, intensity, and for strength workouts, a full exercise/set builder (add/remove exercises, add/remove sets, weight × reps per set)
- [x] ✅ Edit an existing logged workout (name, duration, intensity, exercises/sets) inline
- [x] ✅ Delete a workout entry
- [x] ✅ Expandable workout rows — tap to reveal exercises and sets without leaving the log
- [x] ✅ Manually logging a workout awards XP and checks time-of-day badges (early bird / night owl) and volume-based badges (Iron Will at 10 workouts)

### CSV import
- [x] ✅ Upload a CSV export (title, start/end time, exercise_title, weight_kg, reps) and have it parsed **server-side in Go**
- [x] ✅ Groups rows into one session per (title, start_time); computes duration from start/end time
- [x] ✅ Clubs repeated rows of the same exercise into one entry with all its sets
- [x] ✅ Replaces the stored workout log with the imported sessions (with a success/error toast)
- [x] ✅ Import checks badge conditions against historical data but does **not** retroactively award XP (backfill vs. real-time distinction)

### Workouts tab (grouped by template)
- [x] ✅ Sessions grouped by workout name (e.g. "Arm & Shoulders," "Leg Day") into collapsible cards
- [x] ✅ Growth badge per workout template comparing first-vs-latest session's total volume (e.g. "+8% volume"), or "New" with only one session
- [x] ✅ Each exercise inside a template shows its all-time PR and most recent sets
- [x] ✅ Click an exercise → progression graph (weight vs. date/time) scoped to that specific workout template

### Charts & stats
- [x] ✅ Weekly training volume bar chart
- [x] ✅ Workout-type donut (running/strength/yoga/cycling split)
- [x] ✅ Exercise progress line chart (pick any tracked exercise from a dropdown)
- [x] ✅ Volume-per-session chart (weight × reps summed, over time)
- [x] ✅ Personal records row (top 4 heaviest lifts, computed automatically once real data exists)
- [ ] 🔲 Body metrics tracking (weight, body fat %, measurements) over time — not modeled yet
- [ ] 🔲 Rest timer between sets while logging a workout
- [ ] 🔲 Exercise library/autocomplete (right now exercise names are free-text, so "Bench Press" and "bench press" are different entries)
- [ ] 🔲 Superset / circuit grouping within a workout
- [ ] 🔲 Cardio-specific fields (distance, pace, heart rate) — currently only duration/intensity for non-strength types
- [ ] 🔲 Estimated 1RM calculation from logged sets
- [ ] 🔲 Export workout history back out as CSV

---

## 7. Goals

**Purpose:** longer-horizon objectives broken into checkable milestones.

- [x] ✅ Create a goal: title, category, optional deadline text, and a list of milestones
- [x] ✅ Toggle milestone completion; card's progress bar fills accordingly
- [x] ✅ Expand/collapse a goal card to show its milestone checklist
- [x] ✅ Confetti + permanent green "Done" badge the moment the last milestone completes
- [x] ✅ Delete a goal
- [x] ✅ Completing a milestone awards XP; completing the whole goal awards a bonus
- [ ] 🔲 Edit a goal after creation (add/remove/reword milestones, change deadline) — currently create/delete only
- [ ] 🔲 Real date picker for deadlines instead of free-text (enables actual countdown/overdue logic)
- [ ] 🔲 Link a goal to a habit or workout template, so relevant activity auto-progresses it (e.g. "Run a half marathon" ticks up from logged runs)
- [ ] 🔲 Sub-goals / nested milestones for more complex objectives
- [ ] 🔲 Goal templates (like the habit templates in onboarding) for common objectives
- [ ] 🔲 Archive completed goals into a "Past goals" view instead of leaving them in the main list forever

---

## 8. Calendar / Tasks

**Purpose:** a day planner, separate from the habit/goal/fitness tracking loops.

- [x] ✅ Month calendar grid with prev/next navigation, today highlighted, selected day filled
- [x] ✅ Up to 3 color-coded priority dots per day for at-a-glance density
- [x] ✅ Day panel: task list with live "X/Y done" counter
- [x] ✅ Add a task (title + priority: low/medium/high)
- [x] ✅ Toggle a task done/undone
- [x] ✅ Delete a task
- [x] ✅ Drag-and-drop reordering within a day, persisted server-side via `sort_order`
- [x] ✅ Completing a task awards a small amount of XP
- [ ] 🔲 Edit a task's title/priority/date after creation
- [ ] 🔲 Move a task to a different day (currently locked to the day it was created on)
- [ ] 🔲 Recurring tasks (daily/weekly/custom)
- [ ] 🔲 Due-time (not just due-date) with time-of-day reminders
- [ ] 🔲 Week view / agenda view as an alternative to the month grid
- [ ] 🔲 Sync with an external calendar (Google/Outlook) — read-only at first, then two-way

---

## 9. Achievements / Gamification

**Purpose:** make consistent use feel rewarding, not just functional.

- [x] ✅ Real per-user level and XP, driven by actual actions across every module (not just a demo button)
- [x] ✅ Animated XP bar with shimmer, avatar with a tier-colored glow ring (bronze/silver/gold/legendary by level)
- [x] ✅ "Simulate level up" trigger still available in addition to real progression
- [x] ✅ 8 badges with original fantasy-crest artwork (not copyrighted characters), each with a tier and a real unlock condition:
  - First Step (any first habit completion)
  - Consistency I (7-day habit streak)
  - Bookworm (10-day reading-category streak)
  - Perfect Week (every habit done in one day)
  - Iron Will (10 workouts logged)
  - Zen Master (21-day mindfulness streak)
  - Early Bird (workout logged before 7am)
  - Night Owl (workout logged at/after 10pm)
- [x] ✅ Level-up celebration overlay (confetti + counting number)
- [ ] 🔲 More badges as the app grows (goal-completion streaks, fitness volume milestones, task-completion streaks)
- [ ] 🔲 A visible "how to unlock" hint on locked badges (currently they're just dimmed with a lock icon, no explanation)
- [ ] 🔲 Leaderboards (opt-in, friends-only) — no social/multiplayer layer exists yet
- [ ] 🔲 Seasonal/limited-time badges (mentioned in the original design goals, not implemented)
- [ ] 🔲 Avatar customization beyond the auto-generated tier ring (e.g. choosing an icon/color)
- [ ] 🔲 A visible XP breakdown ("+10 for habit, +20 for workout") rather than just the running total

---

## 10. Profile & Settings

**Purpose:** the one section not yet built out — where account-level control belongs.

- [x] ✅ Backend fields already exist: email, display name, theme preference, onboarding status
- [x] ✅ Theme toggle (currently lives in the top bar, functionally part of "settings")
- [ ] 🔲 A dedicated Profile page showing: display name, email, member-since date, current level/streak summary
- [ ] 🔲 Edit display name
- [ ] 🔲 Change password / change email (see Auth section above)
- [ ] 🔲 Notification preferences (which reminders, what time, email vs. push)
- [ ] 🔲 Units preference (kg vs. lb for Fitness, since the backend is currently kg-only)
- [ ] 🔲 Week start day preference (Mon vs. Sun) — affects the Calendar and habit-week views
- [ ] 🔲 Data export ("download my data") and account deletion
- [ ] 🔲 Accent color choice beyond the fixed orange (the original design brief mentioned letting users pick an accent theme)
- [ ] 🔲 Connected accounts / integrations (once any exist — e.g. calendar sync, wearables)
- [ ] 🔲 A "Danger zone" area for account deletion, clearly separated from normal settings

---

## 11. Graphs & Analytics — full inventory

Every chart in the app, gathered in one place for reference:

| Chart | Section | Status | Type |
|---|---|---|---|
| Weekly XP trend | Dashboard (prototype) | 🔲 not yet wired to real backend | Animated area chart |
| Category time-breakdown donut | Dashboard (prototype) | 🔲 not yet wired to real backend | Pie/donut |
| Contribution heatmap (18-week) | Dashboard/Habits (prototype) | 🔲 not yet wired to real backend | Custom grid |
| Per-habit history heatmap | Habits (prototype) | 🔲 not yet wired to real backend | Custom grid |
| Weekly training volume | Fitness | ✅ | Bar chart |
| Workout-type donut | Fitness | ✅ | Pie/donut |
| Exercise progress (by exercise, global) | Fitness | ✅ | Line chart |
| Volume-per-session | Fitness | ✅ | Area chart |
| Exercise progress (scoped to one workout template) | Fitness → Workouts tab | ✅ | Line chart |
| XP bar / level progress | Achievements, Dashboard | ✅ | Progress bar |
| Goal completion bars | Goals | ✅ | Per-card progress bar |
| Daily habit completion bar | Habits | ✅ | Progress bar |

- [ ] 🔲 A dedicated "Analytics" or "Insights" page that surfaces cross-module correlations (e.g. "you complete more habits on days you also work out")
- [ ] 🔲 Exportable/printable weekly or monthly summary report

---

## 12. Non-Functional Requirements

- [x] ✅ Light/dark theme with accessible contrast in both
- [x] ✅ Responsive layout (sidebar collapses to a drawer on mobile)
- [x] ✅ Rate limiting on all auth endpoints (two layers — see Auth section)
- [x] ✅ Passwords bcrypt-hashed; OTPs and refresh tokens SHA-256-hashed at rest
- [x] ✅ Automated backend tests: auth (password/OTP/JWT), CSV parser, rate limiter, XP/leveling math
- [x] ✅ Automated frontend test: calendar date-math utilities
- [ ] 🔲 Integration tests against a real database (current tests only cover logic that doesn't need a DB connection)
- [ ] 🔲 Frontend component tests (React Testing Library) beyond the one extracted utility
- [ ] 🔲 Structured logging + uptime monitoring in production
- [ ] 🔲 Accessibility audit (screen reader labels, keyboard navigation, focus states) — not yet formally checked
- [ ] 🔲 Loading skeletons for slow network conditions (currently just "Loading…" text)
- [ ] 🔲 Offline support / optimistic-then-sync behavior beyond the simple optimistic UI already used for toggles
- [ ] 🔲 Internationalization (currently English-only, hardcoded strings throughout)

---

## How it should all fit together (summary)

1. **Sign up once** (email → OTP → password), **see onboarding once**, land on a **Dashboard** that's a live mirror of every other section.
2. **Habits** is the daily loop — quick taps, streaks, confetti.
3. **Fitness** is the deep section — manual logging or bulk CSV import, grouped workout templates with growth tracking, and per-exercise progress graphs.
4. **Goals** is the long-horizon layer — milestones roll up into visible progress and a payoff moment on completion.
5. **Calendar/Tasks** is the day-level planner, deliberately separate from the streak-based habit loop.
6. **Achievements** is the connective tissue — every real action across Habits, Fitness, Goals, and Tasks feeds one shared level/XP/badge system, so progress in any one section visibly contributes to overall momentum.
7. **Profile/Settings** (the one gap) should be where account identity, preferences, and data control live — everything the other six sections assume exists (theme, units, name) but that a user should be able to see and change in one place.
