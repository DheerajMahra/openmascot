import type { MascotDoc } from "openmascot";

import { clawd, moss } from "@openmascot/samples";
import { GRID } from "openmascot";
import { describe, expect, expectTypeOf, it } from "vitest";

import { MascotDocSchema } from "./mascot-doc";

const cells = GRID.w * GRID.h;

const doc = {
  id: "m_test1",
  name: "Testy",
  schema: 1,
  grid: { w: GRID.w, h: GRID.h },
  tick: 60,
  palette: ["#141413", "#4F8A34"],
  poses: { default: "0".repeat(cells), squish: `1${".".repeat(cells - 1)}` },
  sequences: {
    wave: [
      { pose: "default", hold: 2 },
      { pose: "squish", hold: 120, x: -24, y: 16 }
    ]
  },
  triggers: { click: "wave", "interval:6": "wave", "interval:2.5": "wave", "custom:win": "wave" }
} satisfies MascotDoc;

/** The issue paths of a doc that must fail, so each test says where it broke. */
const issuePaths = (value: unknown): string[] => {
  const result = MascotDocSchema.safeParse(value);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map(issue => issue.path.join("."));
};

const trigger = (triggers: Record<string, string>) => issuePaths({ ...doc, triggers });

describe("MascotDocSchema", () => {
  it("accepts the samples and a doc the studio would save", () => {
    expect(MascotDocSchema.parse(clawd)).toEqual(clawd);
    expect(MascotDocSchema.parse(moss)).toEqual(moss);
    expect(MascotDocSchema.parse(doc)).toEqual(doc);
  });

  it("accepts an empty name, which the studio saves while the field is being retyped", () => {
    expect(MascotDocSchema.safeParse({ ...doc, name: "" }).success).toBe(true);
  });

  it("rejects fields it doesn't know instead of dropping them", () => {
    expect(issuePaths({ ...doc, color: "red" })).toEqual([""]);
    expect(issuePaths({ ...doc, grid: { ...doc.grid, d: 1 } })).toEqual(["grid"]);
    expect(
      issuePaths({ ...doc, sequences: { wave: [{ pose: "default", hold: 1, z: 1 }] } })
    ).toEqual(["sequences.wave.0"]);
  });

  it("rejects a bad id, format, grid, tick or name", () => {
    expect(issuePaths({ ...doc, id: "mascot-1" })).toEqual(["id"]);
    expect(issuePaths({ ...doc, schema: 2 })).toEqual(["schema"]);
    expect(issuePaths({ ...doc, grid: { w: 32, h: 16 } })).toEqual(["grid.w"]);
    expect(issuePaths({ ...doc, tick: 0 })).toEqual(["tick"]);
    expect(issuePaths({ ...doc, tick: 60.5 })).toEqual(["tick"]);
    expect(issuePaths({ ...doc, name: "x".repeat(101) })).toEqual(["name"]);
  });

  it("rejects a palette that is empty, too long or not hex colors", () => {
    // Every pose then points past the palette too, and says so.
    expect(issuePaths({ ...doc, palette: [] })).toEqual([
      "palette",
      "poses.default",
      "poses.squish"
    ]);
    expect(issuePaths({ ...doc, palette: Array(37).fill("#000000") })).toEqual(["palette"]);
    expect(issuePaths({ ...doc, palette: ["#000000", "red"] })).toEqual(["palette.1"]);
  });

  it("rejects poses with the wrong number of cells or colors outside the palette", () => {
    expect(issuePaths({ ...doc, poses: { ...doc.poses, squish: "0" } })).toEqual(["poses.squish"]);
    // "2" points at the third color; this palette has two.
    expect(issuePaths({ ...doc, poses: { ...doc.poses, squish: "2".repeat(cells) } })).toEqual([
      "poses.squish"
    ]);
    expect(issuePaths({ ...doc, poses: { ...doc.poses, squish: "#".repeat(cells) } })).toEqual([
      "poses.squish"
    ]);
  });

  it("requires a default pose and names that fit", () => {
    const { default: _default, ...noDefault } = doc.poses;
    expect(issuePaths({ ...doc, poses: noDefault, sequences: {}, triggers: {} })).toContain(
      "poses.default"
    );
    expect(
      issuePaths({ ...doc, poses: { ...doc.poses, ["p".repeat(65)]: doc.poses.default } })
    ).toHaveLength(1);
  });

  it("rejects moves without steps and steps that don't fit", () => {
    expect(issuePaths({ ...doc, sequences: {}, triggers: {} })).toEqual(["sequences"]);
    expect(issuePaths({ ...doc, sequences: { wave: [] } })).toEqual(["sequences.wave"]);
    const step = (frame: object) => issuePaths({ ...doc, sequences: { wave: [frame] } });
    expect(step({ pose: "default", hold: 0 })).toEqual(["sequences.wave.0.hold"]);
    expect(step({ pose: "default", hold: 121 })).toEqual(["sequences.wave.0.hold"]);
    expect(step({ pose: "default", hold: 1.5 })).toEqual(["sequences.wave.0.hold"]);
    expect(step({ pose: "default", hold: 1, x: 25 })).toEqual(["sequences.wave.0.x"]);
    expect(step({ pose: "default", hold: 1, y: -17 })).toEqual(["sequences.wave.0.y"]);
    expect(step({ pose: "missing", hold: 1 })).toEqual(["sequences.wave.0.pose"]);
  });

  it("rejects triggers the runtime can't read or that name no move", () => {
    expect(trigger({ dblclick: "wave" })).toHaveLength(1);
    expect(trigger({ "interval:0": "wave" })).toHaveLength(1);
    expect(trigger({ "interval:soon": "wave" })).toHaveLength(1);
    expect(trigger({ "custom:": "wave" })).toHaveLength(1);
    expect(trigger({ click: "dance" })).toEqual(["triggers.click"]);
  });

  it("doesn't take built-in object names for poses or moves that exist", () => {
    const steps = { wave: [{ pose: "constructor", hold: 1 }] };
    expect(issuePaths({ ...doc, sequences: steps, triggers: {} })).toEqual([
      "sequences.wave.0.pose"
    ]);
    expect(trigger({ click: "toString" })).toEqual(["triggers.click"]);
  });

  it("rejects a pose, move or trigger named __proto__ instead of dropping it", () => {
    // JSON.parse makes "__proto__" an own key, the way a request body arrives.
    const withKey = (field: "poses" | "sequences" | "triggers", value: unknown) =>
      JSON.parse(
        JSON.stringify(doc).replace(
          `"${field}":{`,
          `"${field}":{"__proto__":${JSON.stringify(value)},`
        )
      );
    expect(issuePaths(withKey("poses", doc.poses.default))).toHaveLength(1);
    expect(issuePaths(withKey("sequences", doc.sequences.wave))).toHaveLength(1);
    expect(issuePaths(withKey("triggers", "wave"))).toHaveLength(1);
  });

  it("reads the same doc type the runtime plays", () => {
    expectTypeOf<ReturnType<typeof MascotDocSchema.parse>>().toExtend<MascotDoc>();
    expectTypeOf<keyof ReturnType<typeof MascotDocSchema.parse>>().toEqualTypeOf<keyof MascotDoc>();
  });
});
