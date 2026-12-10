# TODO: Phase 2 — Accounts

Details, acceptance criteria and verification for each task are in [PLAN.md](PLAN.md).

## Phase 0: Format decision

- [x] 0. Rename `MascotDoc.version` to `schema` (only if approved)

## Phase 1: Foundation

- [x] 1. `packages/schema`: strict zod `MascotDoc`, DTOs, error codes
- [x] 2. `apps/api` skeleton: env, request ID, logger, error handler, `GET /health`
- [x] 3. API on Vercel: `/health` live on preview and production
- [ ] Checkpoint A: CI green, `/health` live, review

## Phase 2: Signed in, see your library

- [x] 4. Postgres (Docker), Prisma model + migration, DAO, integration harness in CI
- [x] 5. Clerk auth middleware, CORS, `GET /mascots`
- [x] 6. Studio: Clerk, Sign in / account menu, library from the API
- [x] 7. Neon preview database for PR previews, studio preview → API preview
- [ ] Checkpoint B: sign in on a preview and list mascots end to end, review

## Phase 3: Signed in, mascots save to the account

- [ ] 8. `GET /mascots/:id` and `PUT /mascots/:id` (owner rule, limit 20, 64 KB)
- [ ] 9. Studio: remote repository, gate, autosave (pause, single flight, latest doc)
- [ ] 10. `DELETE /mascots/:id`, delete from library, full-account message
- [ ] Checkpoint C: success criteria 5, 8, 9, 13, 14, review

## Phase 4: Signed out, one draft in the browser

- [ ] 11. Draft store replaces the local library; account URLs ask to sign in
- [ ] 12. Replace warning (Cancel / Delete and start new / Sign in to keep it)
- [ ] 13. Signing in saves the draft (retry, limit keeps it in the browser)
- [ ] Checkpoint D: success criteria 1–4 on a preview, review

## Phase 5: Session edges and launch

- [ ] 14. Sign out: flush pending save, reset, keep nothing
- [ ] 15. Session expired: keep the doc, save after sign-in
- [ ] 16. ADRs: layered Hono API, Clerk without users table, Postgres JSONB via Prisma
- [ ] 17. Production launch on Vercel + Neon `openmascot`
- [ ] Checkpoint E: all 14 success criteria, CI runs unit + integration tests
