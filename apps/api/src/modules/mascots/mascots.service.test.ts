import type { MascotDoc } from "openmascot";

import { clawd } from "@openmascot/samples";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeMascotsDao } from "../../test/fake-mascots-dao";
import { createMascotsService } from "./mascots.service";

const doc = (id: string): MascotDoc => ({ ...clawd, id });

afterEach(() => vi.useRealTimers());

describe("list", () => {
  it("returns only the caller's mascots, most recently saved first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const dao = createFakeMascotsDao();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    await dao.create("user_a", doc("m_old"));
    await dao.create("user_b", doc("m_theirs"));
    vi.setSystemTime(new Date("2026-12-01T10:01:00Z"));
    await dao.create("user_a", doc("m_new"));

    const service = createMascotsService(dao);

    expect((await service.list("user_a")).map(m => m.id)).toEqual(["m_new", "m_old"]);
    expect((await service.list("user_b")).map(m => m.id)).toEqual(["m_theirs"]);
    expect(await service.list("user_c")).toEqual([]);
  });
});
