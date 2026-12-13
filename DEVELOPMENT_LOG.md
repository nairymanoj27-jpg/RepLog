# REPLOG — Development Log

Status: **complete and verified locally**
Build date: **2026-12-13**
Environment: Windows 11, Node 24.15.0, npm 11.12.1, Python 3.12.10, PostgreSQL 18.6, Chromium 160 (Playwright 1.66)

## 1. Objective

Build a production-quality personal workout tracker with a focused scope:

- Six muscle groups only: Shoulders, Back, Arms, Chest, Core, Legs.
- One reusable page architecture for every group.
- Maximum 5 exercises per group per day, exactly 3 sets per exercise.
- Decimal weights and positive reps.
- Workout dates and recovery scheduling in Asia/Kolkata.
- GitHub-style heatmap and exercise analytics derived only from saved database records.
- Independent next-day recovery feedback per session and group.
- Rule-based progressive overload with explicit acknowledgement and preserved history.
- Secure training-partner invitations for registered users, privacy-preserving shared activity and mutually opted-in progress comparison.
- Pytest, Vitest/React Testing Library and Playwright coverage.
- No fabricated production data and no localStorage primary store.

## 2. Architecture decisions

| Decision | Rationale | Consequence |
| --- | --- | --- |
| One session per user, group and date | A group is trained at most once per calendar day, and the session is the anchor for recovery feedback | Unique constraint `user_id + muscle_group_id + workout_date` |
| Entries are exercises inside a session | Keeps the 5-exercise cap and daily history atomic | `workout_entries` and `workout_sets` with cascading deletes |
| Six groups seeded with fixed IDs | Stable slugs during development and E2E, no client-defined group list | Alembic seed + startup upsert |
| Validation in both API and PostgreSQL | App rules can be bypassed by scripts, migrations or future clients | Triggers validate caps, set counts, ownership and dates |
| Deferred constraint triggers for sets | An entry is temporarily empty while its three sets are inserted | Exactly-3 rule is checked at commit, not per row |
| Advisory lock for the daily cap | Two concurrent inserts could both pass a naive count | Writes serialize per session before counting |
| httpOnly JWT cookie | No token in localStorage; browser requests stay first-party through a proxy | Vite proxy in dev, Vercel rewrite in production |
| Argon2 password hashing | Current recommended memory-hard password hash | `pwdlib[argon2]` |
| Asia/Kolkata everywhere | A late-night workout must not slip into the previous/next UTC day | App date helpers plus `now() AT TIME ZONE 'Asia/Kolkata'` in triggers |
| Streak = consecutive feedback records | Requirement explicitly avoids calendar-day streaks | Ordered by workout date, newest first; any non-`nothing` response stops the count |
| Immutable `progression_events` history | Acknowledged and dismissed reviews must remain auditable | Event rows store the recommendations shown at close time |
| Pain suppresses, never closes | A painful check-in should stop increases without hiding the review | Latest feedback gates all recommendations as `paused` |
| Explicit close only | No auto-changing weights or auto-dismissing reviews | Acknowledge/dismiss are separate POSTs; weights and targets are untouched |
| Database-per-test-suite isolation | Tests must never erase development data | `replog_test` for Pytest, `replog_e2e` for Playwright |
| Real backend in E2E | Browser tests must exercise cookies, validation, triggers and transactions | Playwright starts Uvicorn and Vite, not mocks |
| Canonical partner pair ordering | A connection is undirected, so reversed duplicates must be impossible | `user_a_id < user_b_id` check plus `uq_training_partners_pair` |
| Partial unique index for pending invitations | A→B and B→A must not both be pending | `uq_invitation_pending_pair` on `LEAST/GREATEST` where status is `pending` |
| Invitation targets an existing account | Codes are delivered out of band, so an unknown email cannot become a user later | Email lookup on invite; 7-day expiry; invitee-only accept/redeem |
| Per-user, per-partner sharing preference | Comparison must require two independent opt-ins and allow one-sided revocation | `sharing_preferences` unique per `(training_partner_id, user_id)` |
| Shared activity selects sessions only | Dates and counts are safe; exercise and set rows are not | No entry names, weights, reps, notes or recovery in the shared payload |
| Compare exact normalized exercise names | Different movements must never be treated as equivalent | Match on `(muscle_group_id, normalized_name)` only |
| Locked comparison response | A disabled comparison must not leak metrics through partial fields | `enabled=false`, null totals, empty weekly and exercise arrays |

## 3. Implementation phases

### Phase 1 — Database and domain model

- Created SQLAlchemy 2.x models for users, muscle groups, exercises, sessions, entries, sets, recovery feedback, progression state and progression events.
- Added check constraints for weight, reps, set numbers, target reps, feedback values and event types.
- Added unique constraints for user email, exercise names per group, session per group/day, entry per exercise/session, set numbers and feedback per session.
- Wrote the Alembic initial migration with:
  - `replog_entry_guard` — validates exercise ownership/group and enforces the 5-entry cap under `pg_advisory_xact_lock`.
  - `trg_entry_three_sets` — deferred constraint trigger requiring exactly three sets per entry.
  - `trg_sets_exactly_three` — deferred constraint trigger protecting set inserts, updates and deletes.
  - `trg_session_date_guard` — rejects future workout dates in IST.
  - `trg_recovery_guard` — validates session ownership/group, non-empty workouts, next-day minimum and no future feedback.
  - Seed rows for the six groups with stable UUIDs.
- Added Alembic URL override support via `ALEMBIC_DATABASE_URL` so tests and E2E can migrate an isolated database.

### Phase 2 — API

- Implemented cookie authentication with registration, login, logout and `/me`.
- Added validation and consistent error envelopes for domain errors, HTTP errors, Pydantic validation errors, integrity errors and unhandled errors.
- Implemented workout session CRUD and exercise entry CRUD with single-transaction commits, rollbacks and ownership checks.
- Implemented pagination, date/group filters and day lookups.
- Implemented dashboard totals, streaks, muscle-group cards, 12-month heatmap and statistics.
- Implemented exercise analytics: summary, weight/reps series and weekly progression.
- Implemented next-day recovery eligibility, feedback submission, pain warnings and paginated history.
- Implemented progression state, streak recomputation, review triggers, recommendations, acknowledgment, dismissal and event history.
- Added production configuration guards: strong secret required, secure cookie required, `SameSite=None` requires HTTPS.
- Added security headers and restrictive CORS configuration.
- Made workout deletion recompute streaks without automatically opening or closing a review.

### Phase 3 — Frontend

- Built the Tailwind design system with the required palette (`#101312`, `#191F1C`, `#35D07F`), custom heat colors, Inter variable font and calm motion.
- Added reusable layout, sidebar/mobile navigation, protected routes, auth shell and toast system.
- Built the dashboard with stats, heatmap, recovery prompt, group cards, recent history, progression alert and day-details dialog.
- Built a single reusable `MuscleGroupPage` driven by a slug, with:
  - date selection in IST,
  - 5-exercise cap states,
  - three-set workout form with React Hook Form + Zod,
  - edit/delete history,
  - analytics modal with Recharts,
  - recovery and progression panels.
- Added loading, empty and error states, a 404 page and a top-level error boundary.
- Added responsive desktop/mobile behavior and accessible interactions:
  - heatmap roving tabindex and arrow/Home/End keys,
  - `aria-live` selected-day summary,
  - focus-visible rings,
  - labelled dialogs and icon-only buttons,
  - reduced-motion media query.
- Centralized API calls in typed services; no component writes directly to storage or invents data.
- Kept `/api` as the frontend base so Vite (dev) and Vercel (production) can proxy first-party cookies.

### Phase 4 — Tests and hardening

#### Backend

- 49 Pytest tests across auth, workouts, analytics, dashboard, recovery/progression and constraints/isolation (59 after Phase 5).
- Tests reset `replog_test`, run Alembic from scratch and truncate between cases.
- Covers future dates, entry cap, exact-three-set enforcement, duplicate exercises, weight/reps limits, feedback timing, pain suppression, streak behavior, acknowledgement/dismissal, history preservation and cross-user isolation.

#### Frontend

- 23 Vitest/RTL tests across 7 files (32 across 10 after Phase 5):
  - `WorkoutForm` — required fields, three valid sets, zero-rep rejection, numeric payload.
  - `Heatmap` — exercise-count intensity levels, day selection, keyboard movement.
  - `RecoveryPrompt` — exact-session submission, pain warning, failure handling.
  - `ProgressionAlert` — recommendation rendering, explicit close, pain pause and history.
  - `WorkoutHistory` — set display and edit/analytics/delete actions.
  - `Sidebar` — six groups, training-partners link and auth identity.
  - `MuscleGroupPage` — five-exercise cap and date reload.
- TypeScript strict typecheck and Vite production build pass.

#### End-to-end

- Four initial Playwright journeys run against a real Uvicorn server, real Vite frontend and a freshly reset `replog_e2e` database (Phase 5 adds a fifth):
  1. **Access control** — private logs redirect to login, registration works, future dates normalize to today.
  2. **Workout logging** — five exercises save, a sixth is blocked, fewer/more than three sets is blocked, heatmap and day dialog reflect the saved data.
  3. **Recovery/progression** — three `nothing` check-ins open a review, performance supports 42.5 kg, acknowledgement is explicit, history and current weight are preserved, other groups stay independent.
  4. **Pain safety** — painful feedback warns the user and suppresses the increase.

### Phase 5 — Training partners and private comparison

Added after the original tracker was complete, without changing the six-group workout model.

#### Schema

- `training_partners` — canonical undirected connection (`user_a_id < user_b_id`), unique pair, cascade on user deletion.
- `invitation_codes` — inviter, invitee, single-use code, `pending/accepted/rejected/expired/cancelled` status, 7-day expiry, response timestamp.
- `sharing_preferences` — one row per `(training_partner_id, user_id)` with `comparison_enabled`; cascades when the connection is deleted.
- Alembic revision `5041d6cec6c2` adds the three tables, foreign keys, checks, lookup indexes and the partial unique index `uq_invitation_pending_pair` over `LEAST(inviter_id, invitee_id), GREATEST(inviter_id, invitee_id)` where the invitation is pending.

#### Invitations and connections

- Invite by the email of an existing account; self-invites, existing partners and pending duplicate/reverse invitations are rejected.
- Codes use an unambiguous uppercase alphabet (`RPLG-XXXX-XXXX-XXXX-XXXX`, roughly 80 bits of randomness).
- Only the invitee can accept, reject or redeem; only the inviter can cancel. Non-participants receive 404.
- Expiry is evaluated on every partner read/mutation, and stale rows are persisted as `expired` before any error is raised.
- Accepting creates one canonical partner row in the same transaction as the status change. Disconnect hard-deletes the connection, cancels any pending invitation between the pair and cascades preferences.

#### Shared activity

- `GET /api/partners/{id}` returns a shared calendar, co-training days, jointly trained muscle groups and up to a bounded recent activity list.
- Each activity item contains only date, user identity, muscle group and exercise count. The query loads sessions and counts entries; it never serializes entries, sets, notes or recovery.
- Windows support 7–365 days and default to 90 days.

#### Comparison

- Comparison requires both preference rows to be enabled. The locked response returns `enabled=false`, null totals and empty weekly/exercise arrays.
- Totals, active days, volume, consistency and current streak cover all sessions in the window.
- Exercise matching uses `(muscle_group_id, exercise.normalized_name)`. Different exercises are never compared, even within the same muscle group.
- Revoking updates one preference row; the next request is locked for both users.

#### Frontend

- Added `partnerService`, partner types and `/partners`, `/partners/:partnerId` and `/partners/:partnerId/comparison` routes.
- Added desktop and mobile navigation, invite/redeem modals, copyable codes, pending incoming/outgoing invitations, connected partner cards and disconnect confirmation.
- Added a shared month calendar with per-user training dots, shared-day highlighting and a selected-day summary.
- Added the comparison gate, totals table, weekly grouped bar chart and exact-exercise line chart. When the API reports `enabled=false`, no metrics or exercise cards are rendered.
- Added 9 partner UI tests covering invitation creation/acceptance, shared activity privacy, the comparison gate, exact matching, revoke and range changes (32 frontend tests total).
- Added 10 partner API tests covering lifecycle, expiry persistence, duplicate/reverse prevention, redeem authorization, reject/cancel, privacy, mutual opt-in, revocation, IDOR and database constraints (59 backend tests total).
- Added a fifth Playwright journey with two browser contexts: Alice invites Bob, Bob accepts, shared activity omits exercise names and weights, both opt in, comparison shows exact Bench Press data, then revoke and disconnect.

## 4. Bugs, failures and fixes

### E2E servers reused stale state

Playwright originally reused servers already running from earlier manual sessions. The suite sometimes connected to old code, and in one run both web servers disappeared mid-test. Fixes:

- `reuseExistingServer: false` for both servers.
- Dedicated E2E ports `8001` and `5174` instead of `8000`/`5173`.
- `--strictPort` on Vite so a busy port fails loudly rather than silently moving.

This makes startup deterministic at the cost of requiring those ports to be free.

### Database reset ran too late

`globalSetup` is executed after Playwright's `webServer` plugins, so resetting the E2E database there meant Uvicorn could connect to old data. Fix:

- Chain `e2e/scripts/setup_db.py` into the backend `webServer.command` before `uvicorn`.
- The script refuses to reset any database whose name does not end in `_e2e`.

### Email validation rejected test domains

Pydantic's email validator rejects reserved domains such as `.test`. E2E accounts now use unique `@gmail.com` addresses and clean up through the isolated database reset.

### Exactly-three-set validation raced the insert

Checking set count immediately after inserting an entry fails because sets are added afterward. Fix:

- Use `DEFERRABLE INITIALLY DEFERRED` constraint triggers on entries and sets so the invariant is checked at commit.
- Cascaded deletes are explicitly ignored when the parent entry no longer exists.

### Concurrent writes could exceed the exercise cap

A plain `COUNT(*)` check is not safe under concurrency. Fix:

- Acquire `pg_advisory_xact_lock` keyed by session ID inside the entry trigger before counting.
- Keep the service-level friendly error for normal API use.

### Cookie would be cross-site in production

Calling Render directly from Vercel would require `SameSite=None`, HTTPS and precise CORS. Fix:

- Use a Vercel rewrite for `/api/*` so the browser sees a same-origin request.
- Keep `SameSite=lax` and `COOKIE_SECURE=true` in production.
- Document the direct-call alternative explicitly.

### Heatmap test failed on accessible-name whitespace

The rendered day label contained collapsed DOM whitespace, so a literal regex failed. Fix:

- Match the count and labels with whitespace-tolerant patterns.
- Keep the accessible summary meaningful rather than changing the UI to satisfy a brittle test.

### Recovery button matched multiple controls

A substring selector could hit more than one action. Fix:

- Match the recovery action by its full accessible name pattern.
- Keep distinct labels for save/dismiss actions.

### Workout form assertion assumed a reset

After the fifth save, the form intentionally remains mounted with cap messaging; asserting a reset was wrong. Fix:

- Assert the cap state and saved history instead of form disappearance.

### Minor UI defects

- Removed an unused `gridStart` return value from the heatmap layout calculation.
- Removed an invalid `max-w-3` utility from progress bars.
- Removed a pointless fixture assertion from the sidebar test.

### Heatmap intensity revision

The first heatmap colored cells by the number of workout sessions, which equals the number of muscle groups trained that day. This made a five-exercise Chest day look the same as a one-exercise day, and made three one-exercise groups look brighter than one five-exercise group.

The scale now uses the day's total saved `exercise_count`:

| Exercises that day | Level | Appearance |
| --- | --- | --- |
| 0 | 0 | Dark / no training |
| 1 | 1 | Dark green |
| 2 | 2 | Medium green |
| 3 | 3 | Bright green |
| 4 or more | 4 | Bright green with glow |

Because the heatmap is one cell per calendar day, a multi-group day sums its exercises. `HeatmapCell` was renamed from `count` to `exerciseCount`, the day summary keeps showing both workouts and exercises, and the unit/E2E expectations were updated.

### Expired invitations reverted to pending

`expire_stale_invitations` updated overdue rows but did not commit. When an invitee then tried to accept an expired code, the service marked it expired and raised `invitation_expired`; the request rollback discarded the status change, leaving the invitation pending forever. Fix:

- Commit inside `expire_stale_invitations` before authorization checks.
- This persists the expiry even when the caller subsequently raises, and the test asserts the stored status after an overview refresh.

### Partner test expectations did not match the share semantics

Two initial assertions were wrong, not the API:

- `shared_muscle_groups` means groups both users trained in the window, so Alice's solo Legs session must not appear.
- Comparison totals count distinct workout sessions, including a second group on the same date, so three sessions were expected rather than two.

The assertions were corrected to encode the intended rules.

### E2E heading matcher was ambiguous

`getByRole("heading", { name: "Training partners" })` matched more than one element because accessible-name matching is substring-based by default. Fix:

- Use `exact: true` for the page heading and keep card-level assertions scoped to partner articles.

### Shared calendar month navigation used an ISO string slice

Month paging originally derived the next month from `toISOString().slice(0, 7)`, which is UTC-based and can select the wrong month near a timezone boundary. Fix:

- Use `date-fns` `format(addMonths(monthStart, ±1), "yyyy-MM")`.

### Invitation copy overpromised email privacy

The invite modal said REPLOG never reveals whether an account exists, but inviting an unknown email intentionally returns `invitee_not_found` so the inviter gets a useful error. The copy now states that the email must belong to an existing account and that invitations are visible only to the two people involved.

### Other hardening

- Normalize `postgres://` and `postgresql://` URLs to the psycopg 3 dialect for Render/Neon compatibility.
- Escape `%` in the Alembic URL before passing it through config parsing.
- Guard production startup against development secrets and insecure cookies.
- Return 404 for cross-user resource IDs instead of leaking existence.
- Recompute progression streaks after deletion without auto-opening or auto-closing reviews.

## 5. Final verification

Run from the repository root on 2026-12-13.

### Backend

```powershell
cd backend
.venv\Scripts\python.exe -m pytest
```

```text
59 passed, 1 warning
```

The warning is Starlette's upstream `httpx` deprecation notice, not a REPLOG failure.

### Frontend tests

```powershell
cd frontend
npm run test:run
```

```text
Test Files  10 passed (10)
Tests       32 passed (32)
Duration    46.30s
```

### Frontend typecheck and build

```powershell
cd frontend
npm run build
```

```text
tsc --noEmit: passed
vite build: 2364 modules transformed
dist/assets/index-I_ikQuJZ.js   881.20 kB │ gzip: 244.21 kB
dist/assets/index-TH0n0ozk.css   43.80 kB │ gzip:   8.44 kB
built in 23.40s
```

Vite warns that the JS chunk exceeds 500 kB. This is expected with Recharts in a single bundle and is recorded as a follow-up, not a correctness issue.

### End-to-end

```powershell
cd e2e
npm test
```

```text
5 passed (1.0m)
```

The run reset `replog_e2e`, migrated from zero through the partner schema, started Uvicorn on 8001 and Vite on 5174, and completed all five journeys.

## 6. Security review

- Argon2 hashes only; no plaintext password storage.
- JWT in an httpOnly cookie; no auth token in localStorage.
- All resource reads and writes scoped by the authenticated user.
- Partner routes require an active connection; non-partners and non-participants receive 404.
- Partner responses expose display names and member-since dates, never email addresses.
- Shared activity selects sessions only and returns date, muscle group and entry count.
- Comparison requires two independent preference rows; one revocation locks the response immediately.
- Exercise matching is restricted to the same muscle group and normalized name.
- Database triggers validate ownership for entries and feedback.
- Invitation codes are unique, single-use and expire after 7 days; the pending-pair index blocks duplicate and reverse invitations.
- Production startup refuses weak secrets and non-secure cookies.
- `SameSite=lax` + same-origin proxy used by default.
- Credential-aware CORS limited to configured origins.
- Validation limits mirror database checks.
- Generic 500 responses; detailed exceptions remain server-side.
- No fake production data seeded; only the six required muscle groups.

## 7. Deployment readiness

Added:

- `frontend/vercel.json` — Vite build, SPA fallback and `/api/:path*` rewrite template.
- `render.yaml` — Python web service, Alembic migration on start, health check, production env and generated secret.
- Root `.gitignore` — secrets, virtualenvs, caches, build output, Playwright artifacts and logs.

Not executed:

- No Vercel, Render or Neon account credentials were available in this environment. The configs are templates and the Vercel rewrite host must be replaced with the real Render hostname before deployment.
- No live production smoke test was possible for the same reason.

Deployment steps, environment variables, post-deploy checks and rollback guidance are in `README.md`.

## 8. Known gaps and next steps

1. **CI pipeline** — add GitHub Actions jobs for backend, frontend and Playwright with service containers; the E2E database URL is already env-overridable.
2. **Bundle splitting** — lazy-load Recharts/analytics and route components to remove the 500 kB warning.
3. **Live deployment validation** — point the Vercel rewrite at a real Render URL and run the post-deploy checklist.
4. **Rate limiting** — add login/registration throttling at the edge or reverse proxy.
5. **Account lifecycle** — password reset and email verification are out of scope for this personal tracker.
6. **Partner notifications** — invitation codes are shared manually; add email delivery or in-app notifications as a separate, consent-aware feature.
7. **Partner safety controls** — blocking, reporting and invitation rate limits are not implemented; add them before opening the feature to a broad public audience.
8. **Recovery UX** — add an optional "later" action without weakening the one-feedback-per-session rule.
9. **Coverage reporting** — current suites are integration-focused; add coverage thresholds once the feature set stabilizes.

## 9. How to resume

```powershell
# Database
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D "C:\Users\nairy\AppData\Local\RepLog\pgdata" -o "-p 5433" start

# API
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# UI
cd frontend
npm run dev

# All checks
cd backend; .venv\Scripts\python.exe -m pytest
cd ..\frontend; npm run test:run; npm run build
cd ..\e2e; npm test
```

## 10. Deployment and the Alembic URL fix

REPLOG now runs on Vercel (frontend) to Render (API) to Neon (PostgreSQL).

- Neon project `RepLog` (`square-king-37195405`), branch `production`, database `neondb`. Both revisions (`98d4c925e22f`, `5041d6cec6c2`) are applied, and the six muscle groups are seeded by the API lifespan on first boot.
- `neon init` linked the directory (`.neon`, `neon.ts`, root `package.json`). The TypeScript config is unused by the Python backend and exists only for Neon CLI branch workflows.
- Render blueprint `render.yaml` deploys `backend`, runs `alembic upgrade head` before Uvicorn, health checks `/health`, and uses the Neon direct URL.
- `frontend/vercel.json` rewrites `/api/:path*` to `https://replog-api-ihls.onrender.com/api/:path*`, keeping the session cookie first-party.

**Bug found during the first production migration.** `alembic/env.py` read `ALEMBIC_DATABASE_URL` straight from the environment, bypassing the `Settings` validator. A plain Neon `postgresql://` string therefore selected SQLAlchemy's psycopg2 dialect and failed with `ModuleNotFoundError: psycopg2`. The normalization logic now lives in `app.config.normalize_database_url` and is applied to the override as well, so both the app and Alembic accept `postgres://`, `postgresql://` and `postgresql+psycopg://` forms. All 59 backend tests pass after the change.

**Configuration hardening.** `Settings.cors_origin_list` strips whitespace and trailing slashes (a trailing slash never matches a browser `Origin`), and production startup refuses `CORS_ORIGINS=*`, which browsers reject once credentials are enabled.

**Operational notes.** Render's free tier sleeps after 15 minutes; `/health` is database-free by design, so an uptime monitor can keep the container warm while Neon auto-suspends. Regenerating `SECRET_KEY` invalidates all sessions and surfaces as `invalid_token`. Local development still uses the PostgreSQL instance on `127.0.0.1:5433`; only the deployed API reads Neon.
