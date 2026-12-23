# Code0 (CodeZero) development log

Tool: Code0 VS Code extension (`frigga.code0` v2.3.7, shown in VS Code as **CodeZero**), Chat mode with "asks first" enabled, so it could not change code without my approval.

## Log

### Activity 1 — Understanding the incident status-change flow
- **Date:** 23 Dec 2026
- **Type:** Application understanding
- **Prompt given to Code0:**
  1. First attempt: *"Explain how a PATCH /api/incidents/:id/status request flows through this server, from route to database."* It ran for over 15 minutes without answering, so I stopped it.
  2. Narrower retry: *"Explain what server/src/controllers/incident.controller.js changeStatus function does, step by step."* It answered in 16 seconds, reading the controller and searching for `STATUS_TRANSITIONS` / `changeStatus`.
- **What Code0 produced / suggested:** A step-by-step walkthrough of `changeStatus`:
  - the middleware before it: `requireAuth`, then `validate` with `changeStatusSchema`
  - loading the incident (404 if missing)
  - rejecting a change to the same status
  - checking the change against the `STATUS_TRANSITIONS` table
  - pushing a `status_change` timeline entry before updating the status
  - setting or clearing `resolvedAt`
  - one `save()`, then re-reading the incident with its related data filled in for the response

  It also pointed out a **race condition**: two simultaneous status changes can both pass the transition check against the same old status, and the last save wins.
- **What I verified independently (and how):** I opened every file and line it cited (`incident.controller.js:108`, `incident.routes.js:22`, `incident.validators.js:21`, `constants.js:13`) and confirmed each one matches the code. I confirmed that errors are thrown rather than sent with `res`, and that Express 5 forwards them to `errorHandler.js`. I traced the race condition by hand: both requests call `loadOr404`, both see the same old `status`, and nothing in the save checks that the status is still what was read. So it is a real issue.
- **What I changed or rejected:** No code changes in this activity. Lesson: Code0 hung on a broad, whole-repo question but answered quickly and accurately when I named the exact file and function, so I scoped all later prompts that way. The race condition is fixed in a later activity.
- **Outcome:** I understand the request path for status changes end to end, and found one real concurrency bug to fix.

### Activity 2 — Fixing the status-change race condition
- **Date:** 23 Dec 2026
- **Type:** Debugging + database integration + testing
- **Prompt given to Code0:** *"In server/src/controllers/incident.controller.js, changeStatus has a race condition: two simultaneous requests can both pass the STATUS_TRANSITIONS check against the same old status. Fix it so the save only succeeds if the status is still the one we read, and return a 409 Conflict otherwise. Also add a test for it in server/tests/incidents.test.js."* I reviewed its plan and approved it.
- **What Code0 produced / suggested:**
  - It replaced the read → modify → `save()` sequence with one atomic `Incident.findOneAndUpdate({ _id, status: <status we read> }, { $set: { status, resolvedAt }, $push: { timeline: … } })`.
  - If no document matches (someone else changed the status in between), it throws `ApiError.conflict` (409).
  - It added two tests:
    - **Deterministic race:** spies on `Incident.findById` to change the status between the read and the write. It then asserts a 409, and that the losing request wrote nothing (no status change, no `resolvedAt`, no timeline entry).
    - **Real concurrency:** fires two identical requests with `Promise.all`. It asserts exactly one 200, that the other gets 409 or 400, and that only one timeline entry exists.
- **What I verified independently (and how):**
  - I read the diff line by line. The filter `{ _id, status: incident.status }` makes MongoDB itself check the status and apply the update as one operation, so the check and the write can no longer be separated.
  - I ran the full suites: 27/27 API tests and 10/10 client tests pass.
  - Because `$push` bypasses `save()`, I checked that the new timeline entry still gets its `createdAt` timestamp, which the UI's "5m ago" display needs. It does: Mongoose applies child timestamps on `findOneAndUpdate` too.
  - The 409 already reaches the user: the frontend shows API error messages in a toast.
- **What I changed or rejected:** Accepted as proposed. I considered Mongoose's `optimisticConcurrency` option instead, but that would version-check every save on incidents (comments and edits too). The conditional update only guards status changes, which is where the bug was.
- **Outcome:** Concurrent status changes are now safe; the loser gets a clear 409 "changed by someone else" message. API tests went from 25 to 27, all passing.

### Activity 3 — Testing the `useFetch` data-loading hook
- **Date:** 23 Dec 2026
- **Type:** Testing
- **Prompt given to Code0:** *"Write tests in client/src/test/useFetch.test.jsx for client/src/hooks/useFetch.js: loading then data, error message on failure, reload(), and that an older response is ignored when a newer request finishes first."* I reviewed its plan and approved it.
- **What Code0 produced / suggested:** A new file with 5 tests using `renderHook` from Testing Library. It wrote a small `deferred()` helper: a promise you resolve by hand, so the test decides exactly when each fake request finishes. The tests cover:
  1. loading → data
  2. a plain `Error` message on failure
  3. the API's own error message winning, with previous data kept when a reload fails
  4. `reload()` showing loading and then the new data
  5. **out-of-order responses:** the first request finishes after the second, and the hook must keep the second result
- **What I verified independently (and how):**
  - All 15 client tests pass (10 existing + 5 new).
  - To prove test 5 actually tests something, I temporarily deleted the stale-response guard in `useFetch.js` (`if (id === requestId.current)`). Exactly that test failed and the other 4 still passed. After restoring the line, all pass again. So the test guards the real bug: without the guard, quickly changing filters on the Incidents page could show results for the old filter.
  - I checked that test 5 relies on the hook's effects running in order: `loaderRef` is updated before the reload effect runs, so `rerender({ id: 2 })` really calls `loader(2)`.
- **What I changed or rejected:** Nothing; accepted as written.
- **Outcome:** The hook behind every page's data loading is now covered, including its trickiest behaviour (race-safe responses). Client tests went from 10 to 15.

### Activity 4 — Code review of the dashboard stats (and rejecting wrong findings)
- **Date:** 23 Dec 2026
- **Type:** Code review + performance fix
- **Prompt given to Code0:**
  1. *"Review server/src/controllers/stats.controller.js and server/src/services/health.service.js for bugs, edge cases and performance problems. Don't change any code yet — just list your findings."*
  2. Then, for the one finding I accepted: *"…move the 'recent incidents' query into the existing Promise.all so it runs in parallel with the other queries instead of after them, and correct the doc comment at the top of getStats so it accurately describes the queries. Don't change anything else."* On the first try nothing was applied, because the plan was waiting for approval. After I approved it, the edit went through.
- **What Code0 produced / suggested:** 13 findings in 41 seconds: 5 about performance and 8 about bugs or edge cases. I checked each one against the code and sorted them:

  | Decision | Findings |
  |---|---|
  | **Accepted & fixed** | The "recent incidents" query ran *after* the other three instead of in parallel, adding a sequential database round trip to every dashboard load; the comment claiming "one round trip" was wrong. |
  | **Accepted, documented only** | Mean time to resolve for a reopened incident includes the time it sat "resolved". This is a product decision rather than a bug, so I added it to Known limitations. |
  | **Deferred (true, but not worth it at this scale)** | `$facet` scans the whole incident collection and can't use indexes; active incidents are aggregated twice; services are fetched with all fields and sorted twice. |
  | **Rejected (wrong for this codebase)** | **Alphabetical severity order breaks with `SEV10`:** `severity` is an enum in `Incident.js:23`, so only SEV1–SEV4 can exist.<br>**Totals drop unknown statuses:** the schema enums plus `runValidators` stop invalid values from being saved.<br>**Deleted services make counts drift:** the API refuses to delete a service with active incidents (409).<br>**`recent[i].service` can be null and crash the client:** `DashboardPage.jsx` never reads `service` from `recent`.<br>**Negative time to resolve:** the API always sets `resolvedAt` to the current time, after `createdAt`.<br>**`name` may be missing:** `name` is required in `Service.js:6`.<br>**Missing index on `resolvedAt`:** Code0 itself noted it wouldn't be used inside `$facet`. |
- **What I verified independently (and how):**
  - For every rejected finding, I opened the file it was about and found the schema rule, API guard or client code that disproves it (cited above).
  - For the fix, I read the diff: the query moved into `Promise.all`, its result was added to the destructured array, and the comment now lists the four parallel queries accurately.
  - I ran all tests: 27/27 API (including the stats tests that check the `recent` list) and 15/15 client.
- **What I changed or rejected:** Applied 1 fix, documented 1 limitation, deferred 3 findings, and rejected 7 with reasons. Code0's review was thorough, but about half its findings assumed data that the schema and API guards already rule out. It reviewed the two files in isolation from the rest of the codebase.
- **Outcome:** The dashboard's database queries now all run in parallel, and the docs say what the code actually does. This was the clearest example in the project of why AI review output has to be checked against the rest of the codebase.
