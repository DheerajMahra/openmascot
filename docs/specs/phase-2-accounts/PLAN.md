# Implementation Plan: Phase 2 — Accounts and a backend for saved mascots

Spec: [SPEC.md](SPEC.md). Task list: [TODO.md](TODO.md).

## Overview

Add `apps/api` (Hono, layered: middleware → controller → service → DAO, Prisma on Postgres) and
Clerk sign-in to the studio. Signed out, the studio keeps one draft in the browser. Signed in,
mascots live in the account and autosave to the API. The work is cut into vertical slices: each
one ends in something a person can do, and leaves `main` deployable.

## Architecture decisions

- **Deploy the API skeleton before it has a database.** Hono on Vercel functions is the least
  known part of the stack, so `/health` goes live in task 3, before anything depends on it.
- **First slice is "signed in, see an empty library".** It crosses every layer (Clerk in the
  studio, token on the request, auth middleware, controller, service, DAO, Postgres) with the
  smallest behaviour, so the wiring is proven before the rules pile on.
- **Signed-in saving before the signed-out draft.** The draft's only new behaviour is moving to
  the account on sign-in, which needs `PUT` and the remote repository to exist first.
- **`MascotRepository` stays the seam in the studio.** The editor talks to a repository; signed
  in it is the remote one, signed out it is the draft store. Autosave and the gate don't need to
  know which.
- **One shared contract package.** `packages/schema` holds the strict zod `MascotDoc` and the
  request/response types. The API validates with it; the studio types its client with Hono `hc`.
  `packages/embed` keeps its own lenient `parseMascotDoc` and gains no dependency.
- **Integration tests replace auth, not the database.** They call `app.request()` against real
  Postgres with a test auth middleware that sets the user ID. The Clerk middleware has its own
  unit tests.

## Dependency graph

```
                      [0] version → schema (if approved)
                               │
                      [1] packages/schema (zod doc + DTOs)
                               │
        [2] API skeleton ──────┼──────────────► [3] API on Vercel (/health)
        (env, ids, logs,       │                         │
         errors, /health)      │                         │
               │               │                         │
        [4] Postgres + Prisma + integration harness      │
               │                                         │
        [5] auth middleware + GET /mascots ──► [6] studio sign-in + library
               │                                         │
               │                          [7] Neon + previews + CORS
               │
        [8] GET /:id + PUT ──► [9] studio editing signed in (remote repo, autosave)
               │                         │
        [10] DELETE + limit UI ◄─────────┘
                                         │
               [11] signed-out draft store ──► [12] replace warning
                                         │
                               [13] sign-in saves the draft
                                         │
               [14] sign out ── [15] session expired (401)
                                         │
               [16] ADRs ── [17] production launch
```

## Task list

### Phase 0: Format decision

#### Task 0: Rename `MascotDoc.version` to `schema` (only if approved)

**Description:** ADR-002 planned this before documents reach a database. Do it before the first
row is written, since there is nothing to stay compatible with.

**Acceptance criteria:**

- [ ] `MascotDoc` has `schema: 1` instead of `version`; `parseMascotDoc` reads it.
- [ ] Samples, studio code and docs use the new field; ADR-002 notes the change.

**Verification:**

- [ ] `pnpm test` and `pnpm check` pass; `pnpm --filter openmascot build` succeeds.
- [ ] Studio opens every sample and the embed demo renders.

**Dependencies:** None. **Files:** `packages/embed/src/{types,parse}.ts`, samples, ADR-002.
**Scope:** S

### Phase 1: Foundation

#### Task 1: Shared contract package

**Description:** Create `packages/schema` with the strict zod `MascotDoc`, the `SavedMascot`
response type, the `PUT` body, and the error body and codes.

**Acceptance criteria:**

- [ ] Every studio sample parses; malformed docs (wrong grid size, unknown palette index, bad id)
      fail with a readable path.
- [ ] The zod type is assignable to `openmascot`'s `MascotDoc` (a type test fails if they drift).
- [ ] No runtime dependency added to `packages/embed`.

**Verification:**

- [ ] `pnpm --filter @openmascot/schema test` passes; `pnpm check` passes.

**Dependencies:** Task 0 decided. **Files:** `packages/schema/{package.json,tsconfig.json}`,
`src/{mascot-doc,api,index}.ts`, `src/mascot-doc.test.ts`. **Scope:** M

#### Task 2: API skeleton

**Description:** `apps/api` with `app.ts` (no platform code), `server.ts` (Node, port 8787),
`env.ts` (zod-checked env, fails fast), request-ID, logger (pino) and error-handler middleware,
`errors.ts` (`AppError` → status + code), and `GET /health`.

**Acceptance criteria:**

- [ ] `GET /health` returns `200 { ok: true }` with an `x-request-id` header.
- [ ] Each request logs one JSON line with method, path, status, duration and request ID; no
      headers or bodies.
- [ ] An unknown route returns `404 { error: { code: "not_found" } }`; a thrown error returns
      `500 internal` with no stack trace in the body.

**Verification:**

- [ ] `pnpm --filter @openmascot/api test` passes (middleware tests via `app.request()`).
- [ ] `pnpm --filter @openmascot/api dev` then `curl localhost:8787/health`.
- [ ] `pnpm check` passes; CI runs the new tests.

**Dependencies:** None. **Files:** `apps/api/{package.json,tsconfig.json}`,
`src/{app,server,env,errors}.ts`, `src/middleware/{request-id,logger,error-handler}.ts` + tests.
**Scope:** M

#### Task 3: API on Vercel

**Description:** Add `vercel.ts` and a Vercel project for `apps/api` so every PR gets a preview
API and `main` deploys to production. No database yet.

**Acceptance criteria:**

- [ ] The preview and production URLs answer `GET /health` with 200.
- [ ] Logs show the JSON line per request in Vercel's log view.

**Verification:**

- [ ] `curl https://<api-preview>/health` from the PR's preview deployment.

**Dependencies:** Task 2. **Files:** `apps/api/src/vercel.ts`, `apps/api/vercel.json` (if
needed), `.env.example`. **Scope:** S

### Checkpoint A: Foundation

- [ ] `pnpm check`, `pnpm test` pass; CI green.
- [ ] `/health` live on a Vercel preview.
- [ ] Review before adding the database.

### Phase 2: First slice — signed in, see your library

#### Task 4: Postgres, Prisma and the integration harness

**Description:** `docker-compose.yml` with Postgres, the Prisma `Mascot` model and first
migration, `db.ts`, and an integration-test setup that resets the table per test. CI gets a
Postgres service container and runs `test:integration`.

**Acceptance criteria:**

- [ ] `db:up` and `db:migrate` create the `Mascot` table with the `(ownerId, updatedAt desc)`
      index.
- [ ] `MascotsDao` (`listByOwner`, `findOwned`, `exists`, `countByOwner`, `updateOwned`,
      `create`, `removeOwned`) passes integration tests on real Postgres; every write is scoped by
      owner.
- [ ] CI runs integration tests on every PR.

**Verification:**

- [ ] `pnpm --filter @openmascot/api db:up && pnpm --filter @openmascot/api db:migrate`
- [ ] `pnpm --filter @openmascot/api test:integration` passes locally and in CI.

**Dependencies:** Task 2. **Files:** `apps/api/{docker-compose.yml,prisma/schema.prisma}`,
`prisma/migrations/*`, `src/db.ts`, `src/modules/mascots/mascots.dao.ts` + int test,
`.github/workflows/ci.yml`. **Scope:** M

#### Task 5: Auth middleware and `GET /mascots`

**Description:** Clerk middleware verifies the Bearer token locally (`CLERK_JWT_KEY`,
`authorizedParties`) and sets the user ID. `GET /mascots` goes through controller → service →
DAO and returns the caller's mascots, newest first.

**Acceptance criteria:**

- [ ] A missing, bad or expired token, or one from another origin, returns 401
      `unauthorized`.
- [ ] `GET /mascots` returns only the caller's mascots, newest first.
- [ ] CORS allows `CORS_ORIGINS`, and `CORS_PREVIEW_PATTERN` outside production.

**Verification:**

- [ ] Auth middleware unit tests; `mascots.routes.int.test.ts` covers two owners.
- [ ] `pnpm test`, `pnpm --filter @openmascot/api test:integration` pass.

**Dependencies:** Tasks 1, 4. **Files:** `src/middleware/auth.ts` + test,
`src/modules/mascots/{mascots.controller,mascots.service}.ts`, `mascots.routes.int.test.ts`,
`src/app.ts`. **Scope:** M

#### Task 6: Studio sign-in and the account library

**Description:** Add `@clerk/nextjs`. The top bar's right end shows **Sign in** (opens Clerk,
GitHub and Google) or the avatar with a menu (name, email, Sign out). Signed in, the start screen
lists the account's mascots from the API through a typed `hc` client.

**Acceptance criteria:**

- [ ] Signed out, the top bar shows only **Sign in**; nothing else in the studio changes.
- [ ] Signed in, the avatar menu shows name, email and Sign out; the start screen shows the
      account's mascots (empty at first) in today's row design.
- [ ] The API client attaches a fresh Clerk token to each request.

**Verification:**

- [ ] `pnpm test`, `pnpm check`, `pnpm build` pass.
- [ ] Locally, sign in with GitHub and with Google; the library request carries a Bearer token
      and returns 200.

**Dependencies:** Task 5. **Files:** `apps/studio/src/app/layout.tsx`, `proxy.ts` (Clerk; Next 16 renamed `middleware.ts`),
`components/layout/app-header.tsx`, `components/layout/account-control.tsx`,
`lib/api-client.ts`, `features/start/hooks/use-saved-mascots.ts`. **Scope:** M

#### Task 7: Neon and preview environments

**Description:** Connect the Vercel API to a shared preview Neon project (`openmascot-preview`),
separate from production's (`openmascot`), with the studio preview pointing at its API preview.
Each deploy migrates its own environment's database.

**Acceptance criteria:**

- [ ] A PR's studio preview signs in and loads the (empty) library from its API preview.
- [ ] Pooled `DATABASE_URL` for queries, `DATABASE_URL_UNPOOLED` for migrations.
- [ ] Nothing in previews can reach the production database.

**Verification:**

- [ ] Open the PR's studio preview, sign in, and check the network tab for `200 /mascots`.

**Dependencies:** Tasks 3, 6. **Files:** Vercel and Neon settings, `.env.example`, deploy
script in `apps/api/package.json`. **Scope:** S

### Checkpoint B: The wiring works

- [ ] Signing in on a preview lists the account's mascots end to end.
- [ ] Logs show one line per request with the matching request ID (success criterion 10).
- [ ] Review before adding writes.

### Phase 3: Signed in, mascots save to the account

#### Task 8: `GET /mascots/:id` and `PUT /mascots/:id`

**Description:** Read one and create-or-replace one, with the spec's rules.

**Acceptance criteria:**

- [ ] `GET` returns 200 for the owner and 404 for a missing id or another owner's.
- [ ] `PUT` returns 200 with `SavedMascot`; 400 for an invalid doc or `doc.id ≠ :id`; 403 for
      another owner's id; 409 `limit_reached` on a 21st create (a replace still works); 413 over
      64 KB.
- [ ] `name` is copied from `doc.name`; the owner ID comes only from the token.

**Verification:**

- [ ] Service unit tests (owner rule, limit) and route integration tests for every status.

**Dependencies:** Task 5. **Files:** `mascots.{controller,service,dao}.ts`,
`mascots.service.test.ts`, `mascots.routes.int.test.ts`. **Scope:** M

#### Task 9: Studio editing while signed in

**Description:** Add `remote-mascot-repository.ts` behind `MascotRepository`. The gate opens
mascots from it and autosave waits for a pause (~1 s), sends one save at a time and always the
latest doc.

**Acceptance criteria:**

- [ ] Signed in, a new mascot from the start screen saves to the account on its first change and
      appears in the library on another browser.
- [ ] A one-minute drawing session sends at most about one save per second; reload shows the last
      edit (success criterion 5).
- [ ] A failed save is retried with the latest doc; the editor never blocks.
- [ ] The name, pose and move fields stop at the schema's limits (`MAX_NAME_LENGTH`,
      `MAX_KEY_LENGTH`), so a save can't fail on a name the studio let through.

**Verification:**

- [ ] `mascot-autosave.test.ts` (fake timers: debounce, single flight, latest wins, retry).
- [ ] Manual: draw for a minute with the network tab open; reload.

**Dependencies:** Tasks 6, 8. **Files:** `lib/{remote-mascot-repository,mascot-autosave}.ts` +
tests, `lib/mascot-store.tsx`, `components/editor/mascot-gate.tsx`. **Scope:** M

#### Task 10: Delete and the full-account message

**Description:** `DELETE /mascots/:id`, deleting from the library while signed in, and the
studio's message when the account holds 20 mascots.

**Acceptance criteria:**

- [ ] `DELETE` returns 204 (also when already gone) and 404 for another owner's.
- [ ] Deleting from the library removes it on every browser and closes it in the editor.
- [ ] Starting a 21st mascot tells the user the account is full and that deleting makes room.

**Verification:**

- [ ] Route integration tests; studio unit test for the full-account state.
- [ ] Manual: delete on one browser, reload the other.

**Dependencies:** Tasks 8, 9. **Files:** `mascots.{controller,service,dao}.ts` + tests,
`features/start/*` (library row, full message). **Scope:** M

### Checkpoint C: Signed-in flow complete

- [ ] Success criteria 5, 8, 9, 13 and 14 hold (14: a PR preview signs in and saves).
- [ ] Review before reworking the signed-out path.

### Phase 4: Signed out, one draft in the browser

#### Task 11: The draft store

**Description:** Replace the local library with `draft-store.ts`: one draft under one key,
behind `MascotRepository`. Remove `local-mascot-repository.ts`, its tests and the legacy keys.
Signed out, an account mascot's URL (`/make/<id>` that isn't the draft) asks to sign in and
comes back.

**Acceptance criteria:**

- [ ] Signed out, the studio works as today; closing and reopening the tab offers the draft to
      continue (success criteria 1–2).
- [ ] The start screen shows the draft in today's row design, or nothing when there is none.
- [ ] No other `openmascot:*` keys are read or written.

**Verification:**

- [ ] `draft-store.test.ts`; reducer tests for `draft`/`saved` status.
- [ ] Manual: make a mascot signed out, close the tab, reopen.

**Dependencies:** Task 9. **Files:** `lib/draft-store.ts` + test, remove
`lib/local-mascot-repository.ts` + test, `lib/mascot-store.tsx`, `mascot-gate.tsx`,
`features/start/*`. **Scope:** M

#### Task 12: The replace warning

**Description:** Signed out with a draft, starting a new mascot asks "Replace <name>?" with
Cancel, Delete <name> and start new, and Sign in to keep it.

**Acceptance criteria:**

- [ ] Cancel keeps the draft; Delete replaces it; Sign in saves it to the account first, then
      starts the new mascot signed in (success criterion 3).
- [ ] The dialog is keyboard reachable and has an accessible name.

**Verification:**

- [ ] Component test for the three choices; manual run of each.

**Dependencies:** Task 11. **Files:** `features/start/{start-screen,replace-draft-dialog}.tsx` +
test. **Scope:** S

#### Task 13: Signing in saves the draft

**Description:** Any sign-in with a draft present `PUT`s it, then removes it from the browser.
Failures retry; the draft is never dropped. At the limit, it stays in the browser with the
full-account message. Signing in without a draft shows the library.

**Acceptance criteria:**

- [ ] After sign-in the draft is in the account and gone from `localStorage`; the editor keeps
      it open as saved (success criterion 4).
- [ ] With the network down, the draft stays in the browser and is saved once the network
      returns.
- [ ] With 20 mascots, the draft stays and the user sees why.

**Verification:**

- [ ] Unit test for the move (success, failure, limit) with a fake repository.
- [ ] Manual on a preview: draw signed out, sign in, open the account on another browser.

**Dependencies:** Tasks 10, 11. **Files:** `lib/draft-sign-in.ts` + test, `lib/mascot-store.tsx`,
`components/layout/account-control.tsx`. **Scope:** M

### Checkpoint D: Signed-out flow complete

- [ ] Success criteria 1–4 hold on a preview.
- [ ] Review before session edge cases.

### Phase 5: Session edges and launch

#### Task 14: Sign out

**Description:** Sign out sends any pending save, resets the editor and leaves nothing of the
account in the browser.

**Acceptance criteria:**

- [ ] A save in flight or waiting finishes before Clerk signs out.
- [ ] After sign out the studio shows the signed-out start screen; no account mascot is in
      memory or `localStorage` (success criterion 6).

**Verification:**

- [ ] Unit test for flush-then-reset; manual: edit, sign out within a second, sign back in, check
      the edit is there.

**Dependencies:** Task 9. **Files:** `components/layout/account-control.tsx`,
`lib/mascot-autosave.ts`, `lib/mascot-reducer.ts` (reset action) + tests. **Scope:** S

#### Task 15: Session expired

**Description:** A `401` on save keeps the doc in memory, asks the user to sign in again, and
saves after sign-in. It never writes the doc to the draft.

**Acceptance criteria:**

- [ ] After a 401 the editor keeps working; after sign-in the latest doc saves (success
      criterion 7).
- [ ] Nothing is written to the browser draft.

**Verification:**

- [ ] Autosave unit test with a repository that returns 401 then 200.
- [ ] Manual: revoke the session in the Clerk dashboard, edit, sign in.

**Dependencies:** Task 9. **Files:** `lib/{api-client,mascot-autosave}.ts` + tests,
`components/layout/account-control.tsx`. **Scope:** S

#### Task 16: Decision records

**Description:** ADRs for the layered Hono API, Clerk with no users table, and Postgres JSONB via
Prisma. Update the docs index and README for running the API.

**Acceptance criteria:**

- [ ] Three ADRs in `docs/decisions/` using the template, each with the options weighed.
- [ ] README's local setup covers `db:up`, `db:migrate` and the env files.

**Verification:** `pnpm format:check` passes; links resolve.

**Dependencies:** None (can run any time after Task 5). **Files:** `docs/decisions/00{4,5,6}-*.md`,
`docs/decisions/README.md`, `README.md`. **Scope:** S

#### Task 17: Production launch

**Description:** Production env on Vercel for both apps against the `openmascot` Neon project, with migrations on
production deploys only.

**Acceptance criteria:**

- [ ] Production `GET /health` returns 200; sign-in, save, reload and delete work on the
      production studio (success criterion 11).
- [ ] No secret is in the repo; `.env.example` lists every variable.

**Verification:**

- [ ] Smoke run of success criteria 1–7 on production with a test account, then delete its
      mascots.

**Dependencies:** All above. **Files:** Vercel and Neon settings, deploy scripts. **Scope:** S

### Checkpoint E: Done

- [ ] All 14 success criteria hold.
- [ ] CI runs typecheck, lint, format, unit and integration tests (success criterion 12).
- [ ] Ready for review.

## Parallel work

- Task 16 (ADRs) can run alongside anything after Task 5.
- Tasks 14 and 15 are independent of each other and of Phase 4 once Task 9 is in.
- Tasks 3 and 4 are independent after Task 2.
- Everything touching `mascot-store.tsx`, `mascot-gate.tsx` or `mascot-autosave.ts` (9, 11, 13,
  14, 15) goes one at a time.

## Risks and mitigations

| Risk                                                                   | Impact | Mitigation                                                                                              |
| ---------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| Hono + Prisma on Vercel functions (bundling, engine, cold starts)      | High   | Deploy the skeleton in task 3 and the database in task 7, before any studio code depends on them.       |
| Too many Postgres connections from serverless functions                | Med    | Neon's pooled URL for queries, direct URL only for migrations; one Prisma client per function instance. |
| Clerk `authorizedParties` doesn't accept a pattern for preview origins | Med    | Check `azp` against `CORS_PREVIEW_PATTERN` ourselves outside production; test it in task 5.             |
| PR previews share one Neon preview database, so migrations can collide | Low    | One migration this phase; later changes stay additive. Reset the preview database if it drifts.         |
| Clerk's redirect sign-in reloads the page mid-edit                     | Low    | The signed-out draft is already in `localStorage`; signed-in edits flush before sign-out or redirect.   |
| Strict zod doc and lenient `parseMascotDoc` disagree                   | Med    | Task 1 runs every sample through both; a type test fails if the shapes drift.                           |
| Autosave rework breaks phase 1 editing                                 | Med    | Existing reducer and autosave tests stay; new behaviour lands test-first with fake timers.              |

## Open questions

- **PR size.** Proposed: one PR per phase, one commit per task, rebase-and-merge. Phase 1 and
  Phase 2 could each split in two if they get long.
