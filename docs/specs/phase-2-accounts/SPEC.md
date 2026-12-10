# Spec: Phase 2 — Accounts and a backend for saved mascots

Status: **Draft**, awaiting review. Written 2026-12-01, updated 2026-12-05 with the login-flow
decisions.

## Objective

Let a signed-in user's mascots follow them across browsers, while a signed-out visitor keeps the
whole studio, using a backend small enough that every layer stays simple, and that holds up
for real users.

This phase adds sign-in and server storage for what the studio already does. It adds no new
mascot features: no visibility, forks, gallery or hosted embed URLs.

### The account model: "sign in to save"

**Signed out**

- Make, Animate and Share work as they do today, including GIF/PNG downloads.
- The browser keeps **one draft**: the mascot being worked on. Every change autosaves to it. A
  returning visitor is offered that draft to continue.
- There is no local library. Starting a new mascot while a draft exists asks first: "Replace
  <name>?", with three actions: **Cancel**, **Delete <name> and start new**, and **Sign in to keep
  it**.
- **Sign in** in the top bar opens Clerk sign-in (GitHub or Google).

**Signing in with a draft**

- Any sign-in (from the top bar or the replace warning) saves the draft to the account, then
  removes it from the browser. This also runs after a return from a Clerk redirect. If that save
  fails, the draft stays in the browser and the save is retried; it is never dropped.
- Signing in without a draft just shows the account's library.

**Signed in**

- The library on the start screen lists the account's mascots, newest first.
- Every change autosaves to the server. Saves wait for a pause in editing, only one is in flight
  at a time, and only the latest doc is sent, so an older doc never overwrites a newer one.
- Saves are last-write-wins. Two tabs editing one mascot overwrite each other; that is accepted.

**Logging out**

- Any pending save is sent before the session ends.
- The editor resets to a new mascot. Nothing from the account is kept in the browser.

**Session expired** (a save returns 401)

- The doc stays in memory, the user is told to sign in to keep saving, and the save is retried
  after sign-in. It is never written to the browser's draft instead.

**Opening an account mascot while signed out**

- `/make/<id>`, `/animate/<id>` and `/share/<id>` for an id that isn't the local draft send the
  user to sign in, then back to the same page.

**What "saved" means in the editor**

The editor's store already marks a mascot `draft` until its first save and `saved` after. That
stays, with one meaning per account state:

- Signed out: `saved` means written to the browser draft.
- Signed in: `saved` means the server accepted it.

### Studio UI

The look of the studio doesn't change except where listed here. Mockups:
[OpenMascot Login Flows](https://claude.ai/artifact/1BPehmxodSAqLFHRkgvCZY).

- **Top bar.** Its right end holds only the account control, on every screen. Signed out, that is
  a **Sign in** button. Signed in, it is an avatar that opens an account menu with the user's name,
  email and **Sign out**. The top bar shows no tagline and no save-status label.
- **Start screen.** Keeps today's layout. The signed-out draft is shown with today's mascot-row
  design; signed in, the same rows list the account's mascots.
- **Replace warning.** The dialog described under "Signed out".

### No backward compatibility

The studio is live but has no real users. Mascots in phase 1's local library
(`openmascot:mascot:*` keys) are not migrated. The draft uses a new key.

## Tech Stack

| Layer          | Choice                                                                                                                                                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API framework  | Hono, on Node 24, TypeScript strict                                                                                                                                                                                                          |
| Auth           | Clerk (GitHub and Google sign-in), a development instance until launch. The API verifies session tokens locally with `CLERK_JWT_KEY`, so verification needs no network call, and checks the token was issued for a studio origin (its `azp`) |
| Database       | Postgres. Neon when deployed, Docker locally                                                                                                                                                                                                 |
| ORM            | Prisma, with migrations in `apps/api/prisma/migrations`                                                                                                                                                                                      |
| Validation     | zod schemas in a new `packages/schema`, shared by the API and studio. They are the one strict definition of a valid doc; the runtime keeps its own lenient `parseMascotDoc` for reading docs on third-party pages                            |
| Typed client   | Hono's `hc`, typed from the API's route types                                                                                                                                                                                                |
| Logging        | pino, JSON lines                                                                                                                                                                                                                             |
| Tests          | Vitest (as in the rest of the repo)                                                                                                                                                                                                          |
| Hosting        | API and studio on Vercel, the API on Vercel's default domain at first. `app.ts` stays free of platform code, so the same app can run as a long-running Node server later                                                                     |
| Studio auth UI | `@clerk/nextjs`                                                                                                                                                                                                                              |

Exact package versions and the Clerk/Prisma integration details (Hono middleware vs
`@clerk/backend`, Prisma driver adapter for Neon) are checked against current official docs in
the plan, not guessed here.

### API

All routes except `/health` require `Authorization: Bearer <Clerk session token>`. The owner is
the token's `sub` (the Clerk user ID).

| Method & path         | Body      | Success                                                            | Errors                                                                                                                                           |
| --------------------- | --------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`         |           | `200 { ok: true }`                                                 | none                                                                                                                                             |
| `GET /mascots`        |           | `200 { mascots: SavedMascot[] }`, newest `updatedAt` first         | 401                                                                                                                                              |
| `GET /mascots/:id`    |           | `200 SavedMascot`                                                  | 401; 404 if missing or owned by someone else (don't reveal that it exists)                                                                       |
| `PUT /mascots/:id`    | `{ doc }` | `200 SavedMascot` (create or replace; the server sets `updatedAt`) | 400 invalid doc, or `doc.id` ≠ `:id`; 401; 403 if the id belongs to another owner; 409 creating one past the per-user limit; 413 body over 64 KB |
| `DELETE /mascots/:id` |           | `204`, also when already gone                                      | 401; 404 if owned by someone else                                                                                                                |

`SavedMascot` is `{ doc: MascotDoc, updatedAt: string }`, the same shape the studio's
`MascotRepository` already uses.

Every error has the body `{ error: { code, message } }`. `code` is a stable string such as
`unauthorized`, `not_found`, `forbidden`, `invalid_body`, `limit_reached`, `payload_too_large` or
`internal`. Responses never contain stack traces or database errors.

**Per-user limit.** An account holds at most 20 mascots. The service refuses to create the 21st
with `409 limit_reached`; replacing an existing mascot is always allowed. The studio then tells the
user the account is full and that deleting a mascot makes room. A signed-out draft that hits the
limit on sign-in stays in the browser, as with any failed save.

The limit is checked with a count before the insert, so two creates racing at 19 mascots can both
pass and leave 21. Only the account itself can cause that, and the studio sends one save at a
time, so it's accepted; a per-account lock would close it if it ever matters.

CORS allows only the studio's origins and the `Authorization` and `Content-Type` headers. The
allowed origins are the production studio (`CORS_ORIGINS`) plus, outside production, the
project's Vercel preview domains (`CORS_PREVIEW_PATTERN`).

### Environments

| Environment | Studio                | API                               | Database                                      |
| ----------- | --------------------- | --------------------------------- | --------------------------------------------- |
| Local       | `localhost:3000`      | `localhost:8787`                  | Postgres in Docker                            |
| PR previews | Vercel preview per PR | Vercel preview per PR             | One shared Neon project, `openmascot-preview` |
| Production  | Vercel production     | Vercel production, default domain | Neon project `openmascot`                     |

Previews and production use separate Neon projects, not branches of one project, so a preview
never starts from a copy of production data and holds no credentials for it. Vercel's Neon
integration sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED` per environment. Each API deploy runs
`prisma migrate deploy` against its own environment's database before building.

Both databases and the API's functions run in Singapore (`sin1`), so queries stay in one region.

### Data model

```prisma
model Mascot {
  id        String   @id            // the doc's id, created by the client (ADR-002)
  ownerId   String                  // Clerk user ID; there is no users table
  name      String                  // copied from doc.name for listing and logs
  doc       Json                    // the whole MascotDoc, as JSONB
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([ownerId, updatedAt(sort: Desc)])
}
```

There is no `users` table and no Clerk webhook (see Not Doing).

### Environment

| App    | Variable                                                | Purpose                                                                           |
| ------ | ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| api    | `DATABASE_URL`                                          | Pooled connection for queries                                                     |
| api    | `DATABASE_URL_UNPOOLED`                                 | Direct connection for migrations (Neon's name for it on Vercel)                   |
| api    | `CLERK_JWT_KEY`                                         | Clerk's PEM public key: tokens are verified without a network call                |
| api    | `CORS_ORIGINS`                                          | Comma-separated studio origins; CORS and the token's `azp` check share them       |
| api    | `CORS_PREVIEW_PATTERN`                                  | Vercel preview origins (`*` = one label), for CORS and `azp`; unset in production |
| api    | `LOG_LEVEL`                                             | pino level, default `info`                                                        |
| studio | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk in Next.js                                                                  |
| studio | `NEXT_PUBLIC_API_URL`                                   | Base URL of `apps/api`                                                            |

Each app has a committed `.env.example`. Real values are never committed.

## Commands

From the repo root:

```bash
pnpm install                                   # install everything
pnpm --filter @openmascot/api db:up            # start local Postgres (docker compose)
pnpm --filter @openmascot/api db:migrate       # prisma migrate dev
pnpm --filter @openmascot/api dev              # API on http://localhost:8787, reloads on change
pnpm dev                                       # studio on http://localhost:3000
pnpm test                                      # unit tests in every package
pnpm --filter @openmascot/api test:integration # API tests against the local Postgres
pnpm check                                     # typecheck + oxlint + oxfmt --check
pnpm --filter @openmascot/api build            # type-check and bundle the API
```

CI runs `pnpm check`, `pnpm test`, and `test:integration` against a Postgres service container.

## Project Structure

```
apps/api/
  src/
    app.ts                  → builds the Hono app: middleware + routes; no platform code
    server.ts               → Node entry (local dev, a future long-running host)
    vercel.ts               → Vercel entry
    env.ts                  → reads and validates environment variables with zod, once
    middleware/
      request-id.ts         → request ID on every request and response
      logger.ts             → one pino line per request
      auth.ts               → verifies the Clerk token, sets the owner ID
      error-handler.ts      → maps errors to { error: { code, message } }
    errors.ts               → AppError and its codes
    modules/mascots/
      mascots.controller.ts → routes: parse input, call the service, shape the response
      mascots.service.ts    → owner rules; no Hono, no Prisma
      mascots.dao.ts        → the Prisma queries, behind an interface
      mascots.service.test.ts
      mascots.routes.int.test.ts
    db.ts                   → the Prisma client
  prisma/
    schema.prisma
    migrations/
  docker-compose.yml        → local Postgres
  .env.example

packages/schema/
  src/
    mascot-doc.ts           → zod schema for MascotDoc
    api.ts                  → request/response schemas (SavedMascot, error body)
    index.ts

apps/studio/src/lib/
  mascot-repository.ts      → interface stays; the remote one is the only library
  remote-mascot-repository.ts
  draft-store.ts            → the one signed-out draft: get / set / clear
  mascot-autosave.ts        → saves wait for a pause, one at a time, latest only
  api-client.ts             → hc client with the Clerk token attached

docs/
  specs/phase-2-accounts/   → SPEC.md (this), PLAN.md, TODO.md
  decisions/                → new ADRs for the API stack and the account model
```

Removed: `apps/studio/src/lib/local-mascot-repository.ts` and its tests, once the draft store
and remote repository replace it.

## Code Style

Same as the rest of the repo: oxfmt (double quotes, semicolons, no trailing commas, width 100,
`arrowParens: avoid`), strict TypeScript with `noUncheckedIndexedAccess`, named exports, arrow
functions, factory functions over classes, doc comments that say why. Files are kebab-case; API
modules use `<domain>.<layer>.ts`.

Each layer only knows the one below it. Services take a DAO and never import Hono or Prisma, so
they are tested with a fake DAO. The DAO reports what happened in storage; the service decides
what it means and throws `AppError`. Every DAO write is scoped by owner and is one atomic
statement, so ownership never depends on a read made earlier (no check-then-act):

```ts
import type { MascotDoc } from "openmascot";

import { MAX_MASCOTS_PER_USER } from "@openmascot/schema";

import { AppError } from "../../errors";

/** What the service needs from storage. The Prisma version lives in mascots.dao.ts. */
export interface MascotsDao {
  listByOwner: (ownerId: string) => Promise<StoredMascot[]>;
  /** null when missing or owned by someone else: GET answers 404 for both. */
  findOwned: (ownerId: string, id: string) => Promise<StoredMascot | null>;
  /** Whether any owner has this id: tells DELETE's "already gone" from "not yours". */
  exists: (id: string) => Promise<boolean>;
  countByOwner: (ownerId: string) => Promise<number>;
  /** Replaces the doc only if this owner has it; null otherwise. */
  updateOwned: (ownerId: string, doc: MascotDoc) => Promise<StoredMascot | null>;
  /** "taken" when the id already exists, under any owner. */
  create: (ownerId: string, doc: MascotDoc) => Promise<StoredMascot | "taken">;
  /** Whether a row of this owner's was deleted. */
  removeOwned: (ownerId: string, id: string) => Promise<boolean>;
}

/** The ownership rules. A user only ever reads or writes their own mascots. */
export const createMascotsService = (dao: MascotsDao) => ({
  /** Creates or replaces. Saving over someone else's id is refused, not silently forked. */
  save: async (ownerId: string, doc: MascotDoc) => {
    const updated = await dao.updateOwned(ownerId, doc);
    if (updated) return updated;
    if ((await dao.countByOwner(ownerId)) >= MAX_MASCOTS_PER_USER) {
      throw new AppError("limit_reached", "This account already has the most mascots it can hold");
    }
    const created = await dao.create(ownerId, doc);
    if (created !== "taken") return created;
    // The same user's two first saves can race; the loser's update now finds the row.
    const retried = await dao.updateOwned(ownerId, doc);
    if (retried) return retried;
    throw new AppError("forbidden", "This mascot belongs to another account");
  }
  // list, get, remove …
});
```

Controllers validate input with the `packages/schema` zod schemas and stay thin: no business
rules. `env.ts` is the only place that reads `process.env`.

## Testing Strategy

| Level                 | What it covers                                                                                                                                                                                  | How                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Unit: schema          | Valid and invalid docs and request bodies                                                                                                                                                       | Vitest, `packages/schema`                                                                                      |
| Unit: service         | Owner rules: list only your own, 404 for someone else's on GET, 403 on PUT, delete is idempotent; the 20-mascot limit                                                                           | Vitest with an in-memory fake DAO                                                                              |
| Unit: auth middleware | Missing, malformed, expired and valid tokens; a token issued for another origin                                                                                                                 | Vitest with tokens signed by a test key                                                                        |
| Integration: API      | Each route end to end through middleware, controller, service, DAO and Postgres; error shape; CORS; 413                                                                                         | `app.request()` against a real Postgres, with a test auth middleware that injects an owner ID (no Clerk calls) |
| Unit: studio          | Draft store; remote repository against a stubbed fetch; autosave waiting, ordering, flush on logout, 401 handling; saving the draft after sign-in; `draft`/`saved` status in each account state | Vitest, as the studio does today                                                                               |

- Integration tests truncate tables between tests and never touch Neon.
- No coverage percentage target. Every rule listed under Objective has at least one test.
- No end-to-end browser tests in this phase. The sign-in round trip is checked by hand against a
  Clerk development instance and the steps are recorded in the PR.

## Observability

- Every request gets a request ID (taken from `x-request-id` if present, otherwise generated) and
  returns it in `x-request-id`.
- One pino JSON line per request: request ID, method, route pattern, status, duration in ms, and
  owner ID when signed in.
- Errors log the stack on the server with the same request ID. The client gets only the error
  body.
- Never logged: tokens, the `Authorization` header, request bodies or mascot docs.

## Boundaries

**Always**

- Run `pnpm check`, `pnpm test` and the API integration tests before each commit.
- Validate every request body with the shared zod schemas before it reaches a service.
- Scope every query by `ownerId`. A service method that reads or writes a mascot takes the owner.
- Add a Prisma migration for every schema change and commit it.
- Write an ADR (Proposed) for the API stack and for the account model, per `docs/decisions`.
- Follow the repo's PR workflow: branch, one commit per step, conventional commits.

**Ask first**

- Adding a dependency not named in this spec.
- Changing the API routes, status codes or error codes above.
- Changing the `MascotDoc` format, including the `version` → `schema` change ADR-002 plans.
- Changing CI, Vercel or Neon configuration beyond adding the Postgres service and env vars.
- Anything that adds features beyond this spec (visibility, gallery, forks, hosted embed).

**Never**

- Commit secrets or real `.env` files.
- Log tokens, headers or mascot docs.
- Run tests or migrations against the Neon production database.
- Trust an owner ID from the request body or query; it only comes from the verified token.
- Add dependencies to `packages/embed` (`openmascot`).
- Delete or skip a failing test to get to green.

## Success Criteria

1. Signed out, a new visitor can make, animate and download a mascot without seeing sign-in.
2. Signed out, closing the tab and returning offers the same draft to continue.
3. Signed out, starting a new mascot while a draft exists shows the replace warning; Cancel keeps
   the draft, Delete replaces it, Sign in saves it to the account first.
4. Signing in with a draft saves it to the account and clears it from the browser; the mascot
   then appears in the library on another browser signed into the same account.
5. Signed in, a one-minute drawing session sends far fewer saves than edits (at most about one
   per second), and reloading shows the last edit.
6. Logging out sends any pending save, resets the editor and leaves no account data in the
   browser.
7. A save after the session expires keeps the doc and saves it after sign-in.
8. Opening another account's mascot id returns 404 on GET and 403 on PUT, checked by
   integration tests.
9. Every API error has the `{ error: { code, message } }` body and no stack trace.
10. Every API request produces one JSON log line with a request ID that matches the response
    header.
11. The API and studio are deployed on Vercel against Neon, and `GET /health` returns 200.
12. CI runs typecheck, lint, format, unit tests and API integration tests on every PR.
13. Creating a 21st mascot returns `409 limit_reached`; replacing one still works.
14. A PR preview of the studio can sign in and save against its preview API and the Neon dev
    branch.

## Not Doing (and Why)

- **A `users` table.** Without a webhook it would hold only the Clerk ID. `ownerId` is the Clerk
  user ID until the gallery needs profiles.
- **A Clerk webhook.** Nothing yet needs profile changes in the database.
- **Deleting a deleted account's mascots.** With no webhook, deleting an account in Clerk leaves
  its mascots in the database. Accepted for now; it comes with the webhook.
- **A local library for signed-out users.** One draft is enough, and it removes importing,
  merging and shared-computer leaks.
- **Migrating phase 1's local libraries.** No real users yet, so no backward compatibility.
- **Conflict detection or sync.** One person in one tab is the normal case; last-write-wins is
  enough.
- **Requiring sign-in to download.** GIF/PNG/JSON downloads stay open to everyone.
- **Visibility, forks, a public gallery, `GET /m/:id.json`.** Later in phase 2 and phase 3.
- **A custom API domain.** Vercel's default until the API needs a stable public address.

## Open Questions

None. Decided 2026-12-05: `MascotDoc` `version` becomes `schema` in this phase, before the first
deploy writes data (PLAN.md task 0).
