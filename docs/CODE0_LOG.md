# Code0 development log

> **Fill this in yourself, as you do each task.** Frigga Cloud evaluates honest, specific use of Code0 (15% of the score) and says it will reject code the candidate cannot explain. Do not copy example text here; record what Code0 actually suggested, what you checked, and the commit that resulted.

Install: VS Code → Extensions → search **Code0** (publisher *frigga*), or open this repo and accept the recommended extension prompt (`.vscode/extensions.json`).

---

## Suggested activities (pick 3–5 and actually do them)

Each one is a real improvement or check this codebase still has room for, so the outcome is a genuine commit.

| # | Activity type | What to ask Code0 | How to verify it yourself |
|---|---|---|---|
| 1 | Application understanding | "Explain how a `PATCH /api/incidents/:id/status` request flows through this server, from route to database." | Read `routes/incident.routes.js` → `middleware/validate.js` → `controllers/incident.controller.js#changeStatus` → `middleware/errorHandler.js`; compare with Code0's answer and note anything it got wrong. |
| 2 | Refactoring | "`IncidentForm`, `ServiceForm` and `useAuthForm` repeat the same values/errors/submitting logic. Extract a reusable `useForm` hook." | `cd client && npm test` must stay green; manually submit each form with bad and good input. |
| 3 | Feature / API creation | "Add an optional `assignee` (User ref) to incidents: model, Zod validator, PATCH support, and show it on the detail page." | Add a Supertest case in `server/tests/incidents.test.js`; check the field in MongoDB (`mongosh opspulse --eval "db.incidents.findOne()"`). |
| 4 | Testing | "Write Vitest + Testing Library tests for `useFetch` (stale responses must be ignored) and for `ServiceForm`." | Break the code on purpose (e.g. remove the `requestId` check) and confirm the new test fails, then restore. |
| 5 | Debugging / review | "Review `controllers/stats.controller.js` and `services/health.service.js` for bugs, edge cases and performance problems." | For each claim Code0 makes, write a test or query that proves or disproves it. Record which suggestions you rejected and why. |

---

## Log

### Activity 1 — _title_
- **Date:**
- **Type:** (understanding / component development / API creation / database integration / debugging / refactoring / testing)
- **Prompt given to Code0:**
- **What Code0 produced / suggested:**
- **What I verified independently (and how):**
- **What I changed or rejected:**
- **Outcome:** (commit link / test result)

### Activity 2 — _title_
- **Date:**
- **Type:**
- **Prompt given to Code0:**
- **What Code0 produced / suggested:**
- **What I verified independently (and how):**
- **What I changed or rejected:**
- **Outcome:**

### Activity 3 — _title_
- **Date:**
- **Type:**
- **Prompt given to Code0:**
- **What Code0 produced / suggested:**
- **What I verified independently (and how):**
- **What I changed or rejected:**
- **Outcome:**

<!-- Add Activity 4 and 5 the same way if you do them. -->
