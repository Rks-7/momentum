# Momentum — production scaffold

Stack: **React + Vite + TypeScript** (frontend) · **Go / Gin** (backend) · **PostgreSQL via Supabase** (database).

## What's fully wired end-to-end

- **Auth**: register (email) → email OTP → set password → subsequent logins with email + password. JWT access tokens (15 min) + rotating opaque refresh tokens (30 days) stored server-side so sessions can be revoked.
- **Onboarding**: a one-time 3-step flow, gated by a persistent `onboarding_completed` flag on the user row — shown exactly once, right after registration, never again after that.
- **Dashboard**: real aggregate stats pulled live from every other module's tables (habits done today, workouts this week, goals on track/completed, tasks due/done today, level/XP) — no separate "dashboard" table to drift out of sync.
- **Habits**: list, create, toggle-today, delete. Completing one awards XP and checks badge conditions.
- **Fitness**: log strength workouts with exercises/sets, edit, delete, and **CSV import** (parsed server-side in Go, replacing the user's log in Postgres). Manually logging a workout awards XP and checks time-of-day badges; a bulk CSV import checks badges but doesn't award XP for backfilled history.
- **Goals**: create with milestones, toggle milestone completion (awards XP, plus a completion bonus when the last milestone finishes the goal), delete.
- **Calendar / Tasks**: day-by-day planner with priority tags and drag-and-drop reordering (persisted via `sort_order`). Completing a task awards a small amount of XP.
- **Achievements**: real per-user level/XP, driven by the actions above — not just the "simulate level up" button (which still exists, additively). Badges auto-unlock from real conditions: first habit completion, a 7-day streak, a 21-day mindfulness streak, a 10-day reading streak, a perfect day (every habit done), 10 workouts logged, and time-of-day logging (early bird / night owl).
- **Rate limiting**: two layers on every `/auth/*` route — an in-memory per-IP token bucket (different thresholds per route) plus a Postgres-backed per-account attempt log that survives restarts.
- **Migrations**: `golang-migrate`-format SQL in `backend/internal/db/migrations/`, embedded into the binary and auto-applied on every boot; a `Makefile` wraps the `migrate` CLI for manual rollback/versioning.
- **Automated tests**:
  - Go: `internal/auth` (password hashing, OTP hashing, JWT issue/parse/expiry), `internal/fitness` (the CSV parser — grouping, exercise clubbing, duration math — checked against the exact shape of a real export), `internal/ratelimit` (the token-bucket limiter), `internal/achievements` (the pure XP/leveling arithmetic, extracted into its own function specifically so it's testable without a database).
  - Frontend: `vitest` covering the calendar month-grid date math (`src/utils/calendar.ts`), extracted out of `CalendarPage.tsx` specifically so it's unit-testable.

Every module follows the same pattern: `internal/<module>/models.go` (DTOs) → `repo.go` (data access) → `handlers.go` (HTTP) → registered in `cmd/server/main.go`, with a matching `src/pages/<Module>Page.tsx` calling typed methods in `src/api/client.ts`.

## Local development

### 1. Backend
```bash
cd backend
cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET, SMTP_*
go mod tidy             # resolves exact versions + generates go.sum
go run ./cmd/server
```
Migrations run automatically on startup. Runs on `http://localhost:8080`; health check at `GET /healthz`.

Run tests: `make test` (or `go test ./... -v`).

### 2. Frontend
```bash
cd frontend
cp .env.example .env.local   # VITE_API_URL=http://localhost:8080
npm install
npm run dev
```
Runs on `http://localhost:5173`. Run tests: `npm run test`.

### Manual migration control (optional)
```bash
go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
cd backend
make migrate-version
make migrate-new name=add_something
make migrate-down-1
```

## Deploying for ~$0/month

1. **Database (Aiven)**: Create a free PostgreSQL instance on Aiven. Get the connection URI and set it as `DATABASE_URL` for your backend.
2. **Backend (Render)**: Push `backend/` to Render (Free Web Service). Set the Build Command to `go build -o main ./cmd/api` and Start Command to `./main`. Add environment variables from `.env.example`.
3. **Frontend (Vercel)**: Push `frontend/` to Vercel (Hobby Tier). Set the `VITE_API_URL` environment variable to your deployed Render URL.
4. **CORS Configuration**: Once Vercel generates your frontend URL, update the backend's `FRONTEND_URL` on Render to match, so CORS allows the requests.
5. **Email**: Use a real Gmail App Password or a free Resend/Brevo account for OTP delivery in production.

## Security Architecture

- Passwords hashed with bcrypt; OTPs and refresh tokens stored as SHA-256 hashes, never in plaintext.
- OTPs expire in 10 minutes, max 5 guess attempts, single-use.
- A "pending" JWT (issued right after OTP verification) can *only* call `set-password`.
- Refresh tokens are revocable server-side (logout actually invalidates the session).
- Every `/auth/*` route is rate-limited per-IP (in-memory) and, for login/register, per-account (Postgres-persisted).
