import type { ErrorBody, ListMascotsResponse } from "@openmascot/schema";
import type { MascotDoc } from "openmascot";

import { clawd, moss } from "@openmascot/samples";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../app";
import { createDb } from "../../db";
import { createLogger } from "../../logger";
import { testAuth } from "../../test/test-auth";
import { emptyTestDatabase, testDatabaseUrl } from "../../test/test-database";
import { createMascotsDao } from "./mascots.dao";
import { createMascotsService } from "./mascots.service";

const db = createDb(testDatabaseUrl());
const dao = createMascotsDao(db);
const app = createApp({
  logger: createLogger("error", { write: () => {} }),
  isAllowedOrigin: () => false,
  auth: testAuth(),
  mascots: createMascotsService(dao)
});

/** A request as `user`, through every real layer except Clerk. */
const get = (path: string, user?: string) =>
  app.request(path, { headers: user ? { "x-test-user": user } : {} });

const doc = (id: string, base: MascotDoc = clawd): MascotDoc => ({ ...base, id });

beforeEach(() => emptyTestDatabase(db));
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

describe("GET /mascots", () => {
  it("lists only the caller's mascots, most recently saved first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    await dao.create("user_a", doc("m_old"));
    await dao.create("user_b", doc("m_theirs", moss));
    vi.setSystemTime(new Date("2026-12-01T10:01:00Z"));
    await dao.create("user_a", doc("m_new", moss));
    vi.useRealTimers();

    const res = await get("/mascots", "user_a");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      mascots: [
        { doc: doc("m_new", moss), updatedAt: "2026-12-01T10:01:00.000Z" },
        { doc: doc("m_old"), updatedAt: "2026-12-01T10:00:00.000Z" }
      ]
    } satisfies ListMascotsResponse);

    const theirs = (await (await get("/mascots", "user_b")).json()) as ListMascotsResponse;
    expect(theirs.mascots.map(m => m.doc.id)).toEqual(["m_theirs"]);
  });

  it("answers an account with no mascots with an empty list", async () => {
    const res = await get("/mascots", "user_new");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ mascots: [] });
  });

  it("refuses a caller who isn't signed in", async () => {
    await dao.create("user_a", doc("m_1"));
    const res = await get("/mascots");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: expect.any(String) }
    } satisfies ErrorBody);
  });
});
