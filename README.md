# REPLOG

A dark, focused workout log for six muscle groups. REPLOG records every set, turns saved sessions into a GitHub-style activity heatmap and exercise analytics, asks how each workout felt the next day, and only suggests a weight increase when your own logged performance supports it. Training partners can share training dates and muscle groups privately, and opt in together before comparing progress on the exact same exercises.

No demo workouts, no fabricated charts, no localStorage as the source of truth. Every number in the UI comes from PostgreSQL.

![Stack](https://img.shields.io/badge/stack-React%20%2B%20FastAPI%20%2B%20PostgreSQL-35D07F?style=flat-square)
![Tests](https://img.shields.io/badge/tests-59%20API%20%C2%B7%2032%20UI%20%C2%B7%205%20E2E-35D07F?style=flat-square)

## Features

- **Six muscle groups only** — Shoulders, Back, Arms, Chest, Core, Legs — each rendered by the same reusable group page.
- **Structured logging** — up to 5 exercises per group per calendar day, exactly 3 sets per exercise, decimal weights and positive reps.
- **Activity heatmap** — a 12-month contribution grid whose colour scales with daily exercise count (1 = dark, 2 = medium, 3 = bright, 4+ = glow), with day details and keyboard navigation.
- **Exercise analytics** — top-set weight and volume trends, weekly progression, and per-set history.
- **Next-day recovery check-ins** — independent feedback for every completed session and muscle group.
- **Rule-based progression review** — a review opens after three consecutive "nothing" responses, backed by actual two-session performance, and never changes a weight automatically.
- **Pain-aware safety** — painful feedback pauses recommendations for that group and shows a clear warning.
- **Trends and totals** — weekly volume, session streaks, group balance, personal records and recent history.
- **Training partners** — invite a registered lifter by email with a single-use code, accept or decline, and disconnect at any time. Connections are unique per pair and never duplicate.
- **Private shared activity** — a shared calendar and recent activity list show dates, muscle groups and exercise counts only. Weights, reps, notes and recovery feedback are excluded.
- **Mutual progress comparison** — compare top-set weight, volume, consistency and streaks only when both partners opt in. Only identical exercises in the same muscle group are matched, and revoking access hides the data immediately.
- **Production-minded backend** — PostgreSQL constraints and triggers, transactional writes, per-user data isolation, cookie auth and IST date handling.
- **Responsive, accessible UI** — desktop sidebar/mobile navigation, keyboard-operable heatmap, focus management, live regions and reduced-motion support.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 6 |
| Forms & validation | React Hook Form, Zod |
| Charts & icons | Recharts, Lucide |
| Backend | FastAPI, SQLAlchemy 2.x, Pydantic 2, Alembic |
| Database | PostgreSQL 18 (works with Neon PostgreSQL) |
| Auth | Argon2 password hashing, httpOnly JWT cookie |
| API tests | Pytest, FastAPI TestClient |
| UI tests | Vitest, React Testing Library, jsdom |
| End-to-end | Playwright, Chromium |

## Repository layout

```text
RepLog/
├─ backend/
│  ├─ alembic/                 # schema, integrity triggers and seed migration
│  ├─ app/
│  │  ├─ api/                  # auth, workouts, dashboard, analytics, recovery, progression, partners
│  │  ├─ schemas/              # Pydantic request/response models
│  │  ├─ services/             # transactions and domain rules
│  │  ├─ models.py             # SQLAlchemy models and constraints
│  │  ├─ timeutils.py          # Asia/Kolkata date boundaries
│  │  └─ main.py               # FastAPI app, error handling, security headers
│  └─ tests/                   # API, constraint, isolation and partner-privacy tests
├─ frontend/
│  ├─ src/
│  │  ├─ components/           # heatmap, workout form, prompts, dialogs, shared calendar
│  │  ├─ charts/               # Recharts analytics and partner-comparison charts
│  │  ├─ contexts/             # auth and toast state
│  │  ├─ pages/                # dashboard, six group pages, partners, auth, 404
│  │  ├─ services/             # typed API clients
│  │  └─ lib/                  # date, muscle-group and formatting helpers
│  └─ vercel.json              # SPA fallback + /api reverse proxy
├─ e2e/
│  ├─ scripts/setup_db.py      # resets the isolated *_e2e database
│  ├─ tests/                   # five Playwright journeys, including two-user partner sharing
│  └─ playwright.config.ts     # isolated ports, DB and web servers
├─ render.yaml                 # Render Blueprint for the API
└─ DEVELOPMENT_LOG.md          # build history, decisions, bugs and verification
```

## Product rules

### Workouts and dates

- A workout session is unique per **user + muscle group + date**.
- All workout and feedback dates use **Asia/Kolkata (IST)**, including "today" checks and the heatmap window. The database triggers also evaluate the current date in `Asia/Kolkata`.
- Future workout dates are rejected by both the API and a database trigger.
- A day holds at most **5 exercise entries per muscle group**. The cap is enforced in the transaction, under a PostgreSQL advisory lock, and by a trigger for any writer that bypasses the API.
- Every entry must contain **exactly 3 sets**. Deferred constraint triggers validate this when the transaction commits, so temporary intermediate states are allowed while a request builds the entry.
- Weights are decimal kilograms (`>= 0`, max 1000); reps are integers (`> 0`, max 1000).
- Writes happen in one transaction: session, exercise, entry and all three sets either all commit or all roll back.
- Moving a session that already has recovery feedback is blocked; deleting a session also removes its feedback as part of the same transaction.

### Recovery

A session becomes eligible for feedback **the day after** the workout. Feedback options are:

| Value | Label |
| --- | --- |
| `painful` | Painful |
| `moderate` | Moderate soreness |
| `feels_good` | Feels good |
| `nothing` | No soreness |

Each session accepts exactly one feedback record. Feedback is independent per session and muscle group, cannot be future-dated, and cannot be dated before the day after the workout. Late check-ins are allowed. Painful feedback returns a safety warning that distinguishes normal soreness from sharp or persistent pain.

### Progression

Progression is intentionally conservative:

1. The streak counts **consecutive `nothing` feedback records**, newest workout first — not consecutive calendar days. Non-`nothing` feedback resets the streak.
2. Three consecutive `nothing` responses open a pending review for that muscle group. The review stays pending until the user explicitly **acknowledges** or **dismisses** it.
3. Recommendations are only built while a review is pending. An exercise needs **two sessions** of real data; both sessions must have all three sets at or above the exercise's target reps, and the latest top weight must not be lower than the previous one.
4. A supported recommendation suggests **+2.5 kg**, capped at 1000 kg. Otherwise the exercise is marked maintain, insufficient data, or paused.
5. If the latest feedback for the group is `painful`, all increases are suppressed and marked paused. The review is not auto-closed.
6. Acknowledging or dismissing never changes an exercise's weight or target reps. It records a `progression_events` row with the recommendations that were shown, closes the review and requires a fresh streak before the next one.
7. Bodyweight exercises (top weight 0) are never given a weight jump; the app suggests reps or added load instead.

### Training partners and privacy

- A user invites an existing REPLOG account by email. The API returns a single-use code shaped like `RPLG-XXXX-XXXX-XXXX-XXXX`, generated from a 32-character alphabet that excludes ambiguous characters.
- Invitations expire after **7 days**. Statuses are `pending`, `accepted`, `rejected`, `expired` and `cancelled`.
- Only the invited user can accept, reject or redeem an invitation. Only the inviter can cancel it. Expired invitations are persisted as `expired` and cannot be redeemed.
- One pending invitation per unordered pair is enforced by a partial unique index, so A→B and B→A cannot both be pending. A connected pair is stored once in canonical UUID order (`user_a_id < user_b_id`) and guarded by a unique pair constraint.
- Partner profiles expose only the display name and member-since date. Email addresses are never returned to a partner, and non-partner detail, comparison and disconnect requests return 404.
- Shared activity is limited to **dates, muscle groups and exercise counts**, plus a shared calendar, co-training days and jointly trained muscle groups. It never returns exercise names, weights, reps, notes or recovery feedback. Date windows accept 7–365 days.
- `sharing_preferences` stores one row per user per connection. Comparison is enabled only when **both** users opt in; until then the comparison endpoint returns `enabled=false` with no totals, weekly series or exercise data.
- Comparison matches exercises by **muscle group + normalized exercise name** only. Bench Press is never compared with another pressing movement, and unmatched exercises are reported as no matches. Totals cover all saved sessions in the selected window; per-exercise sections cover only exact matches.
- Either user can revoke comparison at any time. The next request immediately returns the locked response. Disconnecting hard-deletes the connection and cascades sharing preferences; workout history is untouched.

## Local development

### Prerequisites

- **Node.js 20+** and npm
- **Python 3.12** (3.11+ should work)
- **PostgreSQL 17/18**, locally or remote
- PowerShell examples below; equivalent Unix commands work with the matching paths.

### 1. Create the databases

Use any PostgreSQL instance and point `DATABASE_URL` at it. The reference setup uses a dedicated cluster on port **5433** so it does not touch an existing server on 5432.

```powershell
$PG = "C:\Program Files\PostgreSQL\18\bin"
$PGDATA = "$env:LOCALAPPDATA\RepLog\pgdata"

# One-time cluster initialization (skip if it already exists).
"replog_dev_password" | Out-File -Encoding ascii "$env:TEMP\replog-pw.txt"
& "$PG\initdb.exe" -D $PGDATA -U replog -A scram-sha-256 --pwfile="$env:TEMP\replog-pw.txt" --encoding=UTF8
Remove-Item "$env:TEMP\replog-pw.txt"

& "$PG\pg_ctl.exe" -D $PGDATA -o "-p 5433" start

$env:PGPASSWORD = "replog_dev_password"
& "$PG\createdb.exe" -h 127.0.0.1 -p 5433 -U replog replog
& "$PG\createdb.exe" -h 127.0.0.1 -p 5433 -U replog replog_test
& "$PG\createdb.exe" -h 127.0.0.1 -p 5433 -U replog replog_e2e
```

On later runs, start the cluster with:

```powershell
& "$PG\pg_ctl.exe" -D "$env:LOCALAPPDATA\RepLog\pgdata" -o "-p 5433" start
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and replace `CHANGE_ME` in both database URLs with your password. Then:

```powershell
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

- API: <http://127.0.0.1:8000>
- Interactive docs: <http://127.0.0.1:8000/docs>
- Health check: <http://127.0.0.1:8000/health>

The migration creates the schema, integrity triggers and the six fixed muscle groups. The app also upserts those groups on startup.

### 3. Frontend

```powershell
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` to `http://127.0.0.1:8000`, keeping the auth cookie first-party. Override the target with `VITE_BACKEND_URL` if the API runs elsewhere.

### 4. End-to-end tests (optional)

```powershell
cd e2e
npm ci
npx playwright install chromium
npm test
```

The Playwright config starts both servers itself on ports **8001** and **5174**, resets `replog_e2e`, and runs serially. Make sure nothing else is listening on those ports; `reuseExistingServer` is deliberately `false` so stale servers can never be reused.

## Configuration

Backend settings come from environment variables or `backend/.env`:

| Variable | Default | Notes |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `development`, `test` or `production` |
| `DATABASE_URL` | local `replog` | SQLAlchemy URL; `postgres://` and `postgresql://` are normalized |
| `TEST_DATABASE_URL` | local `replog_test` | Used by Pytest |
| `SECRET_KEY` | dev placeholder | Must be unique and 32+ chars in production |
| `SECRET_KEY_PREVIOUS` | empty | Optional rotation key, comma-separated |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | 7 days |
| `COOKIE_NAME` | `replog_session` | httpOnly cookie |
| `COOKIE_SECURE` | `false` | Must be `true` in production |
| `COOKIE_SAMESITE` | `lax` | Use `none` only for direct cross-site API calls |
| `CORS_ORIGINS` | local Vite origins | Comma-separated browser origins |
| `TIMEZONE` | `Asia/Kolkata` | Product date boundary |
| `max_entries_per_session` | `5` | Exercise cap per group/day |
| `max_weight_kg` | `1000` | Weight ceiling |
| `max_reps` | `1000` | Rep ceiling |

Frontend configuration:

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_BACKEND_URL` | `http://127.0.0.1:8000` | Vite dev proxy target only |

## API overview

All routes are under `/api`. Authentication is an httpOnly JWT cookie.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register` | Create account and sign in |
| `POST` | `/auth/login` | Sign in |
| `POST` | `/auth/logout` | Clear cookie |
| `GET` | `/auth/me` | Current user |
| `GET` | `/muscle-groups` | Six canonical groups |
| `GET` | `/dashboard` | Stats, recent sessions, group cards, heatmap |
| `GET` | `/dashboard/heatmap` | Heatmap for a 12-month window |
| `GET` | `/dashboard/statistics` | Totals and trends |
| `GET/POST` | `/workouts` | List or create sessions |
| `GET/PUT/DELETE` | `/workouts/{id}` | Read, move or delete a session |
| `POST` | `/workout-entries` | Add an exercise with 3 sets |
| `PUT/DELETE` | `/workout-entries/{id}` | Edit or remove an exercise |
| `GET` | `/analytics/{entry_id}` | Exercise summary |
| `GET` | `/analytics/{entry_id}/weight-reps` | Weight/reps series |
| `GET` | `/analytics/{entry_id}/weekly-progression` | Weekly volume series |
| `GET` | `/recovery/pending` | Sessions awaiting feedback |
| `POST` | `/recovery/feedback` | Submit next-day feedback |
| `GET` | `/recovery/history` | Paginated feedback history |
| `GET` | `/progression/{group_id}` | Review state, recommendations, event history |
| `POST` | `/progression/{group_id}/acknowledge` | Acknowledge a review |
| `POST` | `/progression/{group_id}/dismiss` | Dismiss a review |
| `GET` | `/partners` | Connected partners plus pending incoming/outgoing invitations |
| `POST` | `/partners/invitations` | Invite a registered user by email |
| `POST` | `/partners/invitations/redeem` | Redeem an invitation code |
| `POST` | `/partners/invitations/{id}/accept` | Accept a pending invitation (invitee only) |
| `POST` | `/partners/invitations/{id}/reject` | Decline a pending invitation (invitee only) |
| `DELETE` | `/partners/invitations/{id}` | Cancel a pending invitation (inviter only) |
| `DELETE` | `/partners/{partner_user_id}` | Disconnect a partner |
| `GET` | `/partners/{partner_user_id}` | Shared calendar and privacy-safe activity (`days=7..365`) |
| `GET` | `/partners/{partner_user_id}/comparison` | Opt-in comparison or a locked response |
| `PUT` | `/partners/{partner_user_id}/comparison` | Opt in or revoke comparison for the current user |

Errors use a consistent envelope:

```json
{
  "error": {
    "code": "entry_limit_reached",
    "message": "You can record up to 5 exercises per muscle group per day.",
    "details": { "limit": 5, "count": 5 }
  }
}
```

## Testing

| Suite | Command | What it covers |
| --- | --- | --- |
| Backend | `cd backend && .venv\Scripts\python.exe -m pytest` | Auth, CRUD, analytics, recovery, progression, DB constraints, user isolation, invitation lifecycle, partner IDOR, expiry, duplicate prevention and mutual-opt-in comparison |
| Frontend | `cd frontend && npm run test:run` | Workout form, heatmap keyboard use, recovery prompt, progression alert, history, sidebar, group page, partner invitations, shared activity privacy, comparison gate and revoke flow |
| Typecheck/build | `cd frontend && npm run build` | Strict TypeScript + production Vite build |
| E2E | `cd e2e && npm test` | Five real-browser journeys against two live servers and an isolated database, including a two-user partner flow |

Backend tests reset and migrate `replog_test`; E2E resets `replog_e2e` on every run. Neither touches the development database.

Latest verified results on **2026-12-13**:

```text
Backend pytest      59 passed, 1 deprecation warning
Frontend Vitest     32 passed across 10 files
Frontend build      passed; 881.20 kB JS (244.21 kB gzip), 43.80 kB CSS (8.44 kB gzip)
Playwright          5 passed (1.0m)
```

The large JS chunk is Recharts plus the application bundle; route-level code splitting is a sensible next optimization.

## Security and data isolation

- Passwords are hashed with **Argon2**; raw passwords are never stored or logged.
- Sessions use a signed JWT in an **httpOnly**, `SameSite` cookie. No tokens are kept in localStorage.
- Every workout, exercise, feedback and progression query is scoped by `user_id`; partner routes require an active connection. Cross-user IDs and non-partner IDs return 404, not another user's data.
- Partner invitations target an existing account, expose no email addresses in responses, and are visible only to the inviter and invitee.
- Shared activity is assembled from sessions only. Exercise entries, sets, notes and recovery records are never selected for the shared payload.
- Comparison data is returned only after both `sharing_preferences` rows confirm mutual opt-in. Revocation is immediate on the next request.
- Database triggers validate row ownership for entries and recovery feedback, not just API handlers.
- Request bodies are validated with Pydantic; the frontend mirrors limits with Zod.
- Production startup refuses weak `SECRET_KEY` values and insecure cookie settings.
- Responses include `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`; auth responses are `no-store`.
- CORS is credential-aware and limited to configured origins.

## Deployment

The repository is set up for **Vercel** (frontend), **Render** (API) and **Neon** (PostgreSQL). Deploying requires your own accounts and secrets; no credentials live in this repository.

| Component | Where |
| --- | --- |
| Frontend | Vercel, root directory `frontend`, domain assigned on first deploy |
| API | Render web service `replog-api-ihls.onrender.com`, defined by `render.yaml` |
| Database | Neon project `RepLog` (`square-king-37195405`), branch `production`, database `neondb` |

`frontend/vercel.json` rewrites `/api/:path*` to the Render host, so the browser only talks to the Vercel domain and the session cookie stays first-party.

### 1. Neon database

1. Create a Neon project and database (this deployment uses `neondb`).
2. Copy the **direct** (non-pooler) connection string. The Render start command runs Alembic, and a direct connection avoids transaction-pooler prepared-statement surprises.
3. Ensure the URL ends with `?sslmode=require` if it is not already present:
   `postgresql+psycopg://USER:PASSWORD@ep-xxx.region.aws.neon.tech/neondb?sslmode=require`
   Plain `postgres://` and `postgresql://` prefixes are normalized to psycopg 3 by `app.config.normalize_database_url`, so Neon's copy-paste string works unchanged.
4. Keep the string for Render's `DATABASE_URL`.
5. Create the schema once before the first deploy:
   ```powershell
   cd backend
   $env:ALEMBIC_DATABASE_URL = "<direct connection string>"
   .\.venv\Scripts\python.exe -m alembic upgrade head
   ```
   `ALEMBIC_DATABASE_URL` overrides `DATABASE_URL` for migrations only and is normalized the same way, so no driver edit is required.

### 2. Render API

1. Push this repository to GitHub/GitLab.
2. In Render, choose **New → Blueprint** and select the repo. `render.yaml` defines:
   - root directory `backend`
   - build `pip install -r requirements.txt`
   - start `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - health check `/health`
   - Python 3.12.8, production environment, secure cookies
3. When prompted, set:
   - `DATABASE_URL` — the Neon direct URL
   - `CORS_ORIGINS` — your Vercel URL, e.g. `https://replog.vercel.app`
     Use the bare origin: no trailing slash, no `*`. A wildcard is rejected at startup because the API allows credentialed requests, and a trailing slash never matches the browser's `Origin` header.
4. `SECRET_KEY` is generated by Render. Do not reuse the development key. Regenerating it invalidates every existing session, which surfaces as `invalid_token` on the next request.
5. Deploy and confirm `https://<service>.onrender.com/health` returns `{"status":"ok","service":"replog-api"}`.

Free Render services sleep after 15 minutes idle, so the first request after a pause can take 30-60 seconds. A free uptime monitor pointed at `/health` keeps the container warm without touching the database, which lets Neon keep auto-suspending. Never probe a database-backed endpoint instead: that would consume the free Neon compute allowance and suspend the project.

### 3. Vercel frontend

1. Import the same repository in Vercel.
2. Set **Root Directory** to `frontend`. Vercel detects Vite; the config also declares the build and output directory.
3. `frontend/vercel.json` already rewrites `/api/:path*` to the Render host. If you point the frontend at a different API service, update that destination. The rewrite keeps browser calls same-origin, so the auth cookie is first-party and `SameSite=lax` works.
4. Deploy. `vercel.json` also rewrites unknown paths to `index.html` for client-side routes.
5. Add the deployed Vercel domain to Render's `CORS_ORIGINS` if it is not already there.

If you choose to call the Render host directly instead of proxying through Vercel, the setup must change: set `COOKIE_SAMESITE=none`, keep `COOKIE_SECURE=true`, add the Vercel origin to CORS, and point the frontend API base at the Render URL. The included config intentionally uses the proxy path.

### Post-deploy checklist

- [ ] `GET /health` succeeds over HTTPS.
- [ ] `GET /api/auth/me` through the Vercel domain returns the JSON `not_authenticated` envelope, not a Vercel 404 page.
- [ ] A hard refresh on a deep link such as `/partners` serves `index.html` instead of a 404.
- [ ] Alembic is at head and all six muscle groups exist.
- [ ] Registration and login set an httpOnly `replog_session` cookie on the Vercel domain, not on the Render host.
- [ ] A workout saves exactly three sets and appears on the heatmap.
- [ ] Five exercises are accepted; a sixth is rejected with `entry_limit_reached`.
- [ ] Next-day feedback is accepted; same-day and future feedback are rejected.
- [ ] Three consecutive `nothing` check-ins open a review; acknowledge/dismiss requires an explicit click.
- [ ] A partner invitation can be created by email, accepted from the invitee account and disconnected.
- [ ] Shared activity shows dates and muscle groups but no weights, reps, notes or recovery feedback.
- [ ] Comparison stays locked until both partners opt in, and revoking hides it immediately.
- [ ] `SECRET_KEY`, database credentials and `COOKIE_SECURE` are production-safe.
- [ ] No development `.env` or test database URL is bundled in the frontend.

### Rollback

Redeploy the previous Render/Vercel build for application rollback. Treat Alembic downgrades on production data as a planned, backed-up operation rather than an automatic step.

## Design

The interface uses a restrained dark palette:

| Token | Value |
| --- | --- |
| Page background | `#101312` |
| Card background | `#191F1C` |
| Accent | `#35D07F` |
| Primary text | `#F2F5F3` |
| Muted text | `#929C95` |
| Border | `#2C3530` |
| Warning | `#E7AE47` |
| Danger | `#E45D5D` |

Accessibility details include visible `:focus-visible` rings, labelled dialogs, an `aria-live` heatmap summary, roving-tabindex keyboard navigation, semantic headings, screen-reader labels for icon-only controls, and reduced-motion support.

## Known limitations

- This is primarily a personal tracker. Partner sharing is limited to invitations, shared training activity and mutually opted-in comparison; there is no messaging, feed or partner editing.
- The +2.5 kg increment is fixed; plate availability and warm-up sets are not modeled.
- Pending recovery prompts list every eligible past session; there is no "snooze" action.
- Invitation codes must be shared privately by the inviter; REPLOG does not send email or push notifications.
- Comparison totals cover all sessions in the window, while exercise cards are limited to exact name-and-group matches.
- The E2E suite is local and not wired to a CI provider.
- Deployment files are templates and must be pointed at your own services.
- The production JS bundle is not yet route-split.

## Development log

Architecture choices, implementation phases, bugs found during testing and the final verification record are documented in [`DEVELOPMENT_LOG.md`](./DEVELOPMENT_LOG.md).
