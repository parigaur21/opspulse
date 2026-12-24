# OpsPulse — Incident & Service Status Tracker

A full-stack **MERN** application that helps engineering teams **report, coordinate and resolve production incidents**, and see the live health of every service they own.

**Live demo: [opspulse-sooty.vercel.app](https://opspulse-sooty.vercel.app)**. Log in with `demo@opspulse.dev` / `Demo1234` (shared demo data; anyone can change it).

![Dashboard](docs/screenshots/dashboard.jpg)

<details><summary>Dark mode</summary>

![Dashboard in dark mode](docs/screenshots/dashboard-dark.jpg)

</details>

---

## The problem

When something breaks in production, small teams usually coordinate in a chat thread. That causes three recurring problems:

1. **No single source of truth.** Nobody can quickly answer "what is broken right now, and how badly?"
2. **No history.** The steps taken during an incident are lost in chat, so post-mortems are guesswork.
3. **No metrics.** Without timestamps per status change you cannot measure *mean time to resolve* (MTTR) or see which services fail most.

**OpsPulse** gives each incident a severity, an owner service and a strict status workflow, records every change on an audit timeline, and turns that data into a live service-health dashboard.

## Features

| Area | What you can do |
|---|---|
| **Accounts** | Register / log in with JWT auth, passwords hashed with bcrypt, session restored on reload, auto-logout when the token expires |
| **Services** | Create, edit and delete the services your team owns (name, owner team, tier). Health is **derived automatically** from active incidents (Operational → Degraded → Partial outage → Major outage) |
| **Incidents** | Report an incident (title, severity SEV1–SEV4, affected service, description), edit it, delete it (reporter/admin only) |
| **Status workflow** | `open → investigating → identified → monitoring → resolved` enforced as a **state machine** on the server; resolved incidents can be re-opened |
| **Timeline** | Append-only audit log of creation, status changes (with notes), severity changes and team updates |
| **Search & filters** | Filter by status (incl. "active"), severity and service; full-text search; sort; pagination. Filters live in the URL, so views can be bookmarked/shared |
| **Dashboard** | Live status banner, active incidents, SEV1 count, **MTTR over 30 days**, a **14-day opened vs resolved chart**, a severity donut, service health (worst first) and recent incidents. **Auto-refreshes every 30 s** while the tab is visible |
| **CSV export** | Download every incident matching the current filters as a spreadsheet-ready CSV (formula-injection safe) |
| **Dark mode** | Light/dark theme toggle; follows the system setting until you choose, and remembers your choice |
| **Permissions** | Members edit their own services/incidents; admins can edit everything |
| **UX** | Inline form validation, server errors mapped to the right field, toasts, loading/empty/error states, accessible modals, responsive layout |

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Database | **MongoDB** + **Mongoose 9** | Incidents are document-shaped (timeline is embedded); aggregation pipeline for stats |
| API | **Node.js 20+**, **Express 5** | Express 5 forwards errors from `async` handlers to the error middleware natively, so no try/catch boilerplate |
| Validation | **Zod 4** | One schema per request; gives typed, trimmed, coerced data and field-level messages |
| Auth & security | **jsonwebtoken**, **bcryptjs**, **helmet**, **cors**, **express-rate-limit** | Stateless auth, secure headers, CORS allow-list, brute-force protection on login |
| Frontend | **React 19**, **React Router 7**, **Axios**, **Vite 8** | Small, fast SPA; plain CSS design system (no UI library) |
| Testing | **Vitest**, **Supertest**, **mongodb-memory-server**, **Testing Library** | API integration tests against a real (in-memory) MongoDB, component tests in jsdom |
| CI | **GitHub Actions** | Runs API tests, client lint, tests and build on every push / PR |
| AI tooling | **Code0 VS Code extension** | See [AI development experience](#ai-development-experience-code0) |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React SPA<br/>pages · components · hooks]
    CTX[AuthContext / ToastContext]
    AX[Axios client<br/>JWT interceptor]
    UI --> CTX --> AX
  end

  subgraph API["Express API (Node.js)"]
    MW[helmet · cors · json · rate-limit]
    R[Routes]
    V["validate (Zod)"]
    A["requireAuth (JWT)"]
    C[Controllers]
    S[health.service]
    E[errorHandler]
    MW --> R --> A --> V --> C --> S
    C -. throws ApiError .-> E
  end

  DB[(MongoDB<br/>users · services · incidents)]

  AX -- "/api/* (Vite proxy in dev, Vercel function in prod)" --> MW
  C --> DB
  S --> DB
```

**Request lifecycle** (e.g. `PATCH /api/incidents/:id/status`):

1. `requireAuth` verifies the JWT and loads the user (so deleted users / role changes take effect immediately).
2. `validate({ params, body })` parses the request with Zod; failures become a `400` with per-field `details`.
3. The controller checks the **state machine** (`utils/constants.js#STATUS_TRANSITIONS`), appends a timeline entry, sets/clears `resolvedAt` and saves.
4. Any thrown `ApiError`, Mongoose error, duplicate key or bad JSON is turned into a consistent `{ error: { message, details? } }` response by `errorHandler`.

### Project structure

```
opspulse/
├── server/                     Express + MongoDB API
│   ├── src/
│   │   ├── config/             env (validated on boot), db connection
│   │   ├── models/             User, Service, Incident (+ embedded timeline)
│   │   ├── validators/         Zod request schemas
│   │   ├── middleware/         auth, validate, errorHandler/notFound
│   │   ├── controllers/        auth, service, incident, stats
│   │   ├── services/           health.service (shared domain logic)
│   │   ├── routes/             route → middleware → controller wiring
│   │   ├── utils/              ApiError, shared enums + state machine
│   │   ├── scripts/seed.js     realistic demo data
│   │   ├── app.js              builds the Express app (imported by tests)
│   │   └── server.js           connects DB, starts HTTP, graceful shutdown
│   └── tests/                  Vitest + Supertest integration tests
├── client/                     React (Vite) SPA
│   └── src/
│       ├── api/client.js       Axios instance + typed API wrappers
│       ├── context/            AuthContext, ToastContext
│       ├── hooks/              useFetch (race-safe), useDebounce
│       ├── components/         Layout, forms, badges, modal, timeline, …
│       ├── pages/              Dashboard, Incidents, IncidentDetail, Services, Auth
│       ├── utils/              formatting, error mapping, validation rules
│       └── test/               component + unit tests
├── docs/                       API reference, Code0 log, screenshots
└── .github/workflows/ci.yml
```

### Data model

```mermaid
erDiagram
  USER ||--o{ SERVICE : creates
  USER ||--o{ INCIDENT : reports
  SERVICE ||--o{ INCIDENT : "affected by"
  INCIDENT ||--|{ TIMELINE_ENTRY : embeds
  USER {
    string name
    string email "unique, lowercase"
    string password "bcrypt hash, select:false"
    string role "member | admin"
  }
  SERVICE {
    string name "unique, case-insensitive"
    string ownerTeam
    string tier "critical | high | medium | low"
    ObjectId createdBy
  }
  INCIDENT {
    string title
    string severity "SEV1..SEV4"
    string status "open..resolved"
    ObjectId service
    ObjectId reporter
    date resolvedAt
  }
  TIMELINE_ENTRY {
    string type "created | status_change | severity_change | comment"
    string from
    string to
    string message
    ObjectId author
    date createdAt
  }
```

Design decisions worth calling out:

- **Timeline is embedded** in the incident: it is always read together with the incident and is bounded in size, so one document read serves the whole detail page. The list endpoint excludes it with `.select('-timeline')`.
- **Service health is computed, not stored.** One `$group` aggregation over active incidents gives each service's worst severity, so health can never get out of sync (and there is no N+1 query per service).
- **Indexes** match the real queries: `{status, severity, createdAt}`, `{service, status}`, and a case-insensitive unique index on service name.
- **Search input is regex-escaped** before querying, so `(p95)` matches literally and user input cannot inject a slow regex.
- **Same error for wrong email and wrong password** on login, so the API does not reveal which emails are registered.

Full endpoint reference: **[docs/API.md](docs/API.md)**.

## Deployment

The live demo runs on **Vercel** with **MongoDB Atlas** (free tier):

- The React app is built to static files (`client/dist`).
- The Express API runs as one serverless function: [`api/index.js`](api/index.js) wraps the same `createApp()` the local server and the tests use, and reuses one MongoDB connection across requests (`connectOnce` in `server/src/config/db.js`).
- [`vercel.json`](vercel.json) sends `/api/*` to that function and every other path to `index.html`, so React Router deep links work.
- Settings: `MONGODB_URI` (from the Vercel MongoDB Atlas integration) and `JWT_SECRET`, stored in Vercel, never in the repo. Every push to `main` redeploys.

## Getting started

### Prerequisites

- **Node.js 20+** and npm
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (MongoDB Community Server), *or* a free MongoDB Atlas connection string, *or* Docker:
  ```bash
  docker run -d --name opspulse-mongo -p 27017:27017 mongo:8
  ```

### Installation

```bash
git clone https://github.com/parigaur21/opspulse.git
cd opspulse
npm run install:all          # installs root, server and client dependencies
cp server/.env.example server/.env   # then edit if your MongoDB URI differs
```

`server/.env` settings:

| Variable | Default | Purpose |
|---|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/opspulse` | Database connection string (**required**) |
| `JWT_SECRET` | – | Secret used to sign tokens (**required**; use a long random string) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `PORT` | `5000` | API port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Comma-separated CORS allow-list |

### Run the application

```bash
npm run seed   # optional: loads demo services, incidents and two users (wipes existing data)
npm run dev    # starts API on :5000 and React app on :5173
```

Open **http://localhost:5173** and log in with a seeded account:

| Email | Password | Role |
|---|---|---|
| `demo@opspulse.dev` | `Demo1234` | member |
| `admin@opspulse.dev` | `Admin1234` | admin |

Or run each part separately: `cd server && npm run dev` and `cd client && npm run dev`.

**Production build:** `npm run build` outputs the static SPA to `client/dist`; set `VITE_API_URL` (see `client/.env.example`) if the API is on a different origin, and run the API with `cd server && npm start`.

## Testing

```bash
npm test            # runs server + client test suites
```

| Suite | Tool | Count | What it covers |
|---|---|---|---|
| `server/tests/auth.test.js` | Supertest | 6 | register/login, password hashing, duplicate email, protected route, bad JSON, unknown route |
| `server/tests/services.test.js` | Supertest | 7 | CRUD, case-insensitive uniqueness, derived health, ownership/admin rules, delete protection, bad ids |
| `server/tests/incidents.test.js` | Supertest | 8 | creation + timeline, validation, **status state machine**, **concurrent status changes (409)**, severity/comment logging, filters/search/pagination, delete permissions |
| `server/tests/stats.test.js` | Supertest | 5 | empty DB, severity counts, **MTTR calculation**, worst-first service ordering, **14-day trend** |
| `server/tests/export.test.js` | Supertest | 5 | CSV escaping, **formula-injection protection**, auth, filters, file headers |
| `server/tests/health.test.js` | Vitest | 3 | severity→health mapping, state machine integrity, `/api/health` |
| `client/src/test/*.test.*` | Vitest + Testing Library | 21 | formatting, error mapping, validation rules, `IncidentForm` inline errors, trimming, server field errors, `useFetch` loading/errors/reload and **out-of-order responses**, charts, theme toggle |

API tests run against **mongodb-memory-server** — a real MongoDB binary in memory — so database operations (indexes, aggregations, unique constraints) are actually exercised, and each test starts from an empty database. *(The first run downloads the MongoDB binary, ~80 MB.)*

### Manual end-to-end checks performed

Run in the browser against the seeded database:

- [x] Empty login form shows inline errors; invalid credentials show a generic error
- [x] Login → dashboard shows correct counts, MTTR and service health (worst first)
- [x] Incidents: filter by status/severity/service, debounced search, sort, URL keeps filters after refresh
- [x] Report incident → redirected to detail page, toast shown, "created" timeline entry
- [x] Status change with note, team update, timeline ordering
- [x] Services: only creator/admin sees Edit/Delete; duplicate name shows server error in the form
- [x] Token invalidated (DB re-seeded) → next request logs the user out and redirects to login

### Bugs found and fixed during testing

| Bug | Cause | Fix |
|---|---|---|
| `mongodb-memory-server` failed to start on Windows (`spawn ENOENT`) | Project path longer than Windows' 260-char `MAX_PATH` | Documented `MONGOMS_DOWNLOAD_DIR` workaround (see Known limitations) |
| Modal forms ignored `autoFocus`; focus landed on the × button | `dialog.showModal()` moves focus to the first focusable element after React's `autoFocus` ran | `Modal` now focuses the first input after `showModal()` |
| Duplicate service name showed only a banner, not the field | Duplicate-key errors returned no `details` | Error handler now returns `details: [{ field, message }]` for `E11000` (covered by a test) |
| Dashboard listed healthy services before broken ones | Alphabetical sort | Services sorted worst-health first (covered by a test) |
| Deprecation warning from `express-rate-limit` default import | API change in v8 | Switched to the named `rateLimit` export |

## AI development experience (Code0)

The assessment requires using the **[Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** (shown in VS Code as **CodeZero**, id `frigga.code0`). The repo recommends it automatically (`.vscode/extensions.json`).

I used Code0 in Chat mode with **"asks first"** turned on, so it had to show me a plan before changing any file. I used it in four ways: to understand code, to find and fix a bug, to write tests, and to review code. In the review I rejected about half its findings after checking them against the codebase.

The most useful thing I learned: a broad, whole-repo question ("explain the flow from route to database") ran for 15+ minutes without answering, but **naming the exact file and function** got an accurate answer in 16 seconds. I scoped every later prompt that way.

I never accepted output on trust:
- I checked every file and line reference it gave me.
- I ran the full test suites after each change.
- For new tests, I broke the code on purpose to confirm the tests actually fail when they should.

Full details of each task are in **[docs/CODE0_LOG.md](docs/CODE0_LOG.md)**.

| # | Task | How Code0 helped | What I verified myself | Outcome |
|---|---|---|---|---|
| 1 | **Understanding** the incident status-change flow (`changeStatus`) | Step-by-step walkthrough of middleware → validation → state-machine check → timeline → save; it also **spotted a race condition** | Opened every cited file and line (all correct); traced the race by hand to confirm it was real | Understood the flow end to end; found a real bug |
| 2 | **Debugging / DB integration:** fixing that race condition | Replaced read → check → `save()` with one atomic `findOneAndUpdate({ _id, status })` that returns **409** if someone changed the status first; added 2 tests, one forcing the race and one with real simultaneous requests | Read the diff line by line; ran all tests (27/27 API); checked that timeline entries still get `createdAt` after switching to `$push` | Concurrent status changes are now safe |
| 3 | **Testing** the `useFetch` hook | Wrote 5 `renderHook` tests with a hand-resolved promise helper, including out-of-order responses | Removed the hook's stale-response guard and confirmed exactly that test failed, then restored it; 15/15 client tests pass | The hook behind every page's data loading is covered; client tests 10 → 15 |
| 4 | **Code review** of the dashboard stats | Listed 13 performance/bug findings; then moved the "recent incidents" query into `Promise.all` and fixed a misleading comment | Checked every finding against the code: fixed 1, documented 1, deferred 3, **rejected 7** (e.g. "`SEV10` breaks severity order" is impossible because `severity` is a schema enum); 27/27 + 15/15 tests pass | Dashboard queries now all run in parallel |

## Known limitations

- **Near-real-time only.** The dashboard polls every 30 s; other pages update on refresh or navigation. WebSockets/SSE would push changes instantly.
- **JWT is stored in `localStorage`** for simplicity. An httpOnly, `SameSite` cookie would be more resistant to XSS token theft.
- **No refresh tokens / revocation.** Logging out deletes the token on the client only; it stays valid until it expires (7 days by default).
- **Single organization.** All users see all services and incidents; there are no teams/tenants.
- **Basic roles.** Only `member` and `admin`; admins are created via the seed script or directly in the database.
- **Search uses a case-insensitive regex**, which is fine for this scale but cannot use an index; a MongoDB text/Atlas Search index would scale better.
- **Deleting a service also deletes its resolved incidents.** Soft-delete/archiving would preserve history.
- **MTTR for reopened incidents** is measured from creation to the *final* resolve, so it includes the time the incident sat resolved before being reopened. Per-cycle resolve times would need extra timeline processing.
- **Dashboard stats scan the whole incident collection** (`$facet` cannot use indexes). That is fine at this scale; with large data, active/MTTR counts should move to indexed `$match` queries or pre-computed counters.
- **Serverless cold starts.** The first request after a quiet period takes a second or two longer while the function and its database connection start.
- **Windows long paths:** if `npm test` in `server/` fails with `spawn ... mongod ... ENOENT`, the repo is in a very deep folder. Move it to a shorter path or set `MONGOMS_DOWNLOAD_DIR` to a short folder (e.g. `C:\mongoms`).

## Future improvements

Incident assignee and on-call rotation · Slack/email notifications on SEV1 · public status page per service · post-mortem template attached to resolved incidents · Docker Compose for one-command setup.

## Screenshots

| Incidents list | Incident detail |
|---|---|
| ![Incidents](docs/screenshots/incidents.jpg) | ![Incident detail](docs/screenshots/incident-detail.jpg) |

| Services | Login |
|---|---|
| ![Services](docs/screenshots/services.jpg) | ![Login](docs/screenshots/login.jpg) |

---

Built by **Pari Gaur** as the technical assessment for the Software Developer Intern role at Frigga Cloud Labs.
