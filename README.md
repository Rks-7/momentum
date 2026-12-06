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

### Quick start (both backend + frontend)
1. Ensure you have a PostgreSQL database (either local Postgres, e.g. `createdb momentum`, or a free Neon/Supabase database).
2. Configure `backend/.env` (copy from `backend/.env.example`) and set `DATABASE_URL`. Leave `BREVO_API_KEY`, `RESEND_API_KEY`, and `SMTP_HOST` blank in local dev to print OTP codes directly in the backend terminal.
3. Run both servers together from the repo root:
```bash
./dev.sh
# or: make dev
```

### Manual setup

#### 1. Backend
```bash
cd backend
cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET, and optional email settings
go mod tidy
go run ./cmd/server
```
Migrations run automatically on startup. Runs on `http://localhost:8080`; health check at `GET /healthz`.

Run tests: `make test` (or `go test ./... -v`).

#### 2. Frontend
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

## Deploying for $0/month (All Free Tiers)

Recommended stack (no credit card required for DB/Frontend/Email):

1. **Database — Neon (Free Tier)** or **Supabase (Free Tier)**:
   - **Neon** (`neon.tech`): 0.5 GB Postgres, never permanently pauses, standard connection string with `?sslmode=require`.
   - **Supabase**: Use the **Session Pooler** connection string (port `5432`) so `golang-migrate` and prepared statements work cleanly.
2. **Email / OTP Service — Brevo (Free Tier)** or **Resend (Free Tier)**:
   - **Brevo** (`brevo.com`): 300 emails/day free forever over HTTPS (no SMTP port blocking on free cloud hosts, and lets you verify a single Gmail sender without buying a domain). Set `BREVO_API_KEY` and `EMAIL_FROM=Momentum <your-verified@gmail.com>`.
   - **Resend** (`resend.com`): 3,000 emails/month free over HTTPS. Set `RESEND_API_KEY` and `EMAIL_FROM`.
   - **Gmail SMTP**: Works locally and on hosts that allow outbound port `587` (`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`).
3. **Backend — Render (Free Web Service)** (or **Koyeb** via `backend/Dockerfile`):
   - Connect your GitHub repo on Render (a `render.yaml` Blueprint is included at the repo root).
   - **Root Directory**: `backend`
   - **Build Command**: `go build -o main ./cmd/server`
   - **Start Command**: `./main`
   - **Health Check Path**: `/healthz`
   - **Environment Variables**: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, plus `BREVO_API_KEY` (or `RESEND_API_KEY` / `SMTP_*`) and `EMAIL_FROM`.
   - *(Note: Render's free web service sleeps after 15 minutes of inactivity; the first request takes ~30–50s to wake up. Koyeb's free service also supports `backend/Dockerfile`.)*
4. **Frontend — Vercel (Hobby Tier)** or **Cloudflare Pages**:
   - Connect your GitHub repo and set **Root Directory** to `frontend`.
   - **Build Command**: `npm run build`, **Output Directory**: `dist`.
   - Set environment variable `VITE_API_URL` to your deployed backend URL (e.g. `https://momentum-backend.onrender.com`).
   - SPA routing rewrites are preconfigured via `frontend/vercel.json` and `frontend/public/_redirects`.
5. **CORS**:
   - Once your frontend URL is live, set `FRONTEND_URL` on the backend to your exact frontend origin (comma-separated if you want multiple, e.g. `https://your-app.vercel.app,http://localhost:5173`).

## Security Architecture

- Passwords hashed with bcrypt; OTPs and refresh tokens stored as SHA-256 hashes, never in plaintext.
- OTPs expire in 10 minutes, max 5 guess attempts, single-use.
- A "pending" JWT (issued right after OTP verification) can *only* call `set-password`.
- Refresh tokens are revocable server-side (logout actually invalidates the session).
- Every `/auth/*` route is rate-limited per-IP (in-memory) and, for login/register, per-account (Postgres-persisted).
