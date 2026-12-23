# OpsPulse REST API

Base URL: `http://localhost:5000/api`. All endpoints except `/health`, `/auth/register` and `/auth/login` need an `Authorization: Bearer <token>` header.

Every error has the same shape:

```json
{ "error": { "message": "Validation failed", "details": [{ "field": "title", "message": "Title must be at least 5 characters" }] } }
```

| Status | When |
|---|---|
| 400 | Invalid body/query/id, malformed JSON, invalid status transition |
| 401 | Missing, invalid or expired token; wrong email/password |
| 403 | Authenticated, but not allowed (e.g. editing someone else's service) |
| 404 | Resource or route not found |
| 409 | Duplicate email/service name; deleting a service with active incidents |
| 429 | Too many login/register attempts (20 per 15 min per IP) |
| 500 | Unexpected error (logged server-side, generic message to client) |

## Health

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `200 {status:"ok",db:"up"}` or `503` if MongoDB is disconnected |

## Auth

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password }` | `201 { user, token }` |
| POST | `/auth/login` | `{ email, password }` | `200 { user, token }` |
| GET | `/auth/me` | – | `200 { user }` |

Password rules: 8–72 characters, at least one letter and one number.

## Services

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/services` | – | Each service includes computed `health` and `activeIncidents` |
| POST | `/services` | `{ name, ownerTeam, tier?, description? }` | `tier`: critical/high/medium/low. Names are unique, case-insensitive |
| GET | `/services/:id` | – | |
| PATCH | `/services/:id` | any subset of the create fields | Creator or admin only |
| DELETE | `/services/:id` | – | Creator or admin only. `409` while it has active incidents; also removes its resolved incidents |

`health` is derived from the worst active incident: SEV1 → `major_outage`, SEV2 → `partial_outage`, SEV3/SEV4 → `degraded`, none → `operational`.

## Incidents

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| GET | `/incidents` | `?status=&severity=&service=&q=&sort=&page=&limit=` | `status` also accepts `active` (= not resolved). `sort`: newest/oldest/severity. `limit` ≤ 50. Returns `{ incidents, pagination }` |
| GET | `/incidents/export` | same filters + `sort` as above | All matches (up to 5,000) as a CSV download. Cells starting with `= + - @` are prefixed with `'` so spreadsheets don't run them as formulas |
| POST | `/incidents` | `{ title, severity, service, description? }` | Adds a `created` timeline entry |
| GET | `/incidents/:id` | – | Includes populated service, reporter and timeline authors |
| PATCH | `/incidents/:id` | `{ title?, description?, severity? }` | Severity change is logged on the timeline |
| PATCH | `/incidents/:id/status` | `{ status, note? }` | Enforces the workflow below; sets/clears `resolvedAt` |
| POST | `/incidents/:id/comments` | `{ message }` | Adds a `comment` timeline entry |
| DELETE | `/incidents/:id` | – | Reporter or admin only |

### Status workflow

```
open ──────────► investigating ◄──► identified ◄──► monitoring
  │                  │                  │               │
  └──────────────────┴──────────────────┴───────────────┴──► resolved
                                                                │
                       investigating ◄──── (re-open) ───────────┘
```

| From | Allowed next statuses |
|---|---|
| open | investigating, identified, resolved |
| investigating | identified, monitoring, resolved |
| identified | investigating, monitoring, resolved |
| monitoring | investigating, identified, resolved |
| resolved | investigating (re-open) |

## Stats

| Method | Path | Response |
|---|---|---|
| GET | `/stats` | `{ totals, byStatus, activeBySeverity, mttrMinutes, resolvedLast30Days, services, trend, recent }` |

`mttrMinutes` = mean time to resolve for incidents resolved in the last 30 days (`null` if none). Computed with one `$facet` aggregation.

`trend` = 14 entries `{ date: 'YYYY-MM-DD', opened, resolved }`, oldest first, in UTC days, with zeros for quiet days.

## Example (curl)

```bash
TOKEN=$(curl -s -X POST localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@opspulse.dev","password":"Demo1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl -s localhost:5000/api/incidents?status=active -H "Authorization: Bearer $TOKEN"
```
