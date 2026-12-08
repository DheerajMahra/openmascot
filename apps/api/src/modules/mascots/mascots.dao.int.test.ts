import type { MascotDoc } from "openmascot";

import { clawd, moss } from "@openmascot/samples";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDb } from "../../db";
import { emptyTestDatabase, testDatabaseUrl } from "../../test/test-database";
import { createMascotsDao } from "./mascots.dao";

const db = createDb(testDatabaseUrl());
const dao = createMascotsDao(db);

const doc = (id: string, name = "Clawd"): MascotDoc => ({ ...clawd, id, name });

/** Prisma stamps updatedAt with the clock; moving it makes "saved later" exact, not a race. */
const at = (time: string) => vi.setSystemTime(new Date(time));

beforeEach(() => emptyTestDatabase(db));
afterEach(() => vi.useRealTimers());
afterAll(() => db.$disconnect());

describe("create", () => {
  it("stores the whole doc for its owner, with the name copied out", async () => {
    const created = await dao.create("user_a", moss);

    expect(created).toMatchObject({ id: moss.id, ownerId: "user_a", doc: moss });
    const row = await db.mascot.findUniqueOrThrow({ where: { id: moss.id } });
    expect(row.name).toBe(moss.name);
    expect(row.doc).toEqual(moss);
  });

  it("reports an id that's already taken, by anyone, and changes nothing", async () => {
    await dao.create("user_a", doc("m_1", "Mine"));

    expect(await dao.create("user_b", doc("m_1", "Theirs"))).toBe("taken");
    expect(await dao.create("user_a", doc("m_1", "Again"))).toBe("taken");
    expect(await dao.findOwned("user_a", "m_1")).toMatchObject({ doc: { name: "Mine" } });
  });
});

describe("updateOwned", () => {
  it("replaces the owner's doc and name, and moves updatedAt forward", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at("2026-12-01T10:00:00Z");
    await dao.create("user_a", doc("m_1", "Before"));
    at("2026-12-01T10:05:00Z");

    const updated = await dao.updateOwned("user_a", doc("m_1", "After"));

    expect(updated).toEqual({
      id: "m_1",
      ownerId: "user_a",
      doc: doc("m_1", "After"),
      updatedAt: new Date("2026-12-01T10:05:00Z")
    });
    const row = await db.mascot.findUniqueOrThrow({ where: { id: "m_1" } });
    expect(row.name).toBe("After");
  });

  it("leaves someone else's mascot alone", async () => {
    await dao.create("user_a", doc("m_1", "Mine"));

    expect(await dao.updateOwned("user_b", doc("m_1", "Theirs"))).toBeNull();
    expect(await dao.findOwned("user_a", "m_1")).toMatchObject({ doc: { name: "Mine" } });
  });

  it("returns null for an id nobody has, and creates nothing", async () => {
    expect(await dao.updateOwned("user_a", doc("m_1"))).toBeNull();
    expect(await dao.exists("m_1")).toBe(false);
  });
});

describe("listByOwner", () => {
  it("returns only the owner's mascots, most recently saved first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at("2026-12-01T10:00:00Z");
    await dao.create("user_a", doc("m_1", "Old"));
    await dao.create("user_b", doc("m_2", "Not mine"));
    at("2026-12-01T10:01:00Z");
    await dao.create("user_a", doc("m_3", "New"));
    at("2026-12-01T10:02:00Z");
    await dao.updateOwned("user_a", doc("m_1", "Old, saved again"));

    const list = await dao.listByOwner("user_a");

    expect(list.map(m => m.id)).toEqual(["m_1", "m_3"]);
    expect(await dao.listByOwner("user_c")).toEqual([]);
  });
});

describe("findOwned", () => {
  it("finds the owner's mascot, and nothing for someone else's or a missing id", async () => {
    await dao.create("user_a", doc("m_1"));

    expect(await dao.findOwned("user_a", "m_1")).toMatchObject({ id: "m_1", doc: doc("m_1") });
    expect(await dao.findOwned("user_b", "m_1")).toBeNull();
    expect(await dao.findOwned("user_a", "m_nope")).toBeNull();
  });
});

describe("exists and countByOwner", () => {
  it("see every owner's ids, but count one owner's mascots", async () => {
    await dao.create("user_a", doc("m_1"));
    await dao.create("user_a", doc("m_2"));
    await dao.create("user_b", doc("m_3"));

    expect(await dao.exists("m_3")).toBe(true);
    expect(await dao.exists("m_nope")).toBe(false);
    expect(await dao.countByOwner("user_a")).toBe(2);
    expect(await dao.countByOwner("user_c")).toBe(0);
  });
});

describe("removeOwned", () => {
  it("deletes the owner's mascot once", async () => {
    await dao.create("user_a", doc("m_1"));

    expect(await dao.removeOwned("user_a", "m_1")).toBe(true);
    expect(await dao.exists("m_1")).toBe(false);
    expect(await dao.removeOwned("user_a", "m_1")).toBe(false);
  });

  it("leaves someone else's mascot alone", async () => {
    await dao.create("user_a", doc("m_1"));

    expect(await dao.removeOwned("user_b", "m_1")).toBe(false);
    expect(await dao.exists("m_1")).toBe(true);
  });
});
