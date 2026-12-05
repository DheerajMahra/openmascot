import { EMPTY_CELL, GRID, MASCOT_SCHEMA, MAX_COLORS, MAX_HOLD } from "openmascot";
import { z } from "zod";

/*
 * The strict mascot format: what the API accepts and stores. The runtime's parseMascotDoc stays
 * lenient on purpose (hand-edited files should still play); this one rejects anything the studio
 * wouldn't write, and says where. Unknown keys are rejected rather than dropped, so a client that
 * sends a field the API doesn't know finds out instead of losing it.
 */

/** Longest mascot name. */
export const MAX_NAME_LENGTH = 100;

/** Longest pose or move name. */
export const MAX_KEY_LENGTH = 64;

const key = z.string().min(1).max(MAX_KEY_LENGTH);

/**
 * A record that refuses a "__proto__" key. zod skips that key instead of checking it (a plain
 * object can't keep it), so it would vanish from the parsed doc; this schema rejects what it
 * can't keep.
 */
const ownRecord = <T extends z.ZodType>(record: T) =>
  z
    .custom(
      value => typeof value !== "object" || value === null || !Object.hasOwn(value, "__proto__"),
      { message: "can't have a key named __proto__" }
    )
    .pipe(record);

const offset = (cells: number) => z.int().min(-cells).max(cells).optional();

const FrameSchema = z.strictObject({
  pose: key,
  hold: z.int().min(1).max(MAX_HOLD),
  x: offset(GRID.w),
  y: offset(GRID.h)
});

/** "load", "click", "hover", "interval:<seconds above 0>" or "custom:<name>". */
const isTriggerKey = (value: string): boolean => {
  if (value === "load" || value === "click" || value === "hover") return true;
  const interval = /^interval:(\d+(?:\.\d+)?)$/.exec(value);
  if (interval) return Number(interval[1]) > 0;
  return /^custom:.+$/.test(value) && value.length <= "custom:".length + MAX_KEY_LENGTH;
};

const triggerKey = z
  .string()
  .refine(isTriggerKey, { message: "isn't a trigger the runtime reads" });

const isCell = (cell: string, colors: number): boolean =>
  cell === EMPTY_CELL || (/^[0-9a-z]$/.test(cell) && parseInt(cell, 36) < colors);

export const MascotDocSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^m_[a-z0-9]{1,32}$/, { message: "must look like m_ followed by a-z or 0-9" }),
    name: z.string().max(MAX_NAME_LENGTH),
    schema: z.literal(MASCOT_SCHEMA),
    grid: z.strictObject({ w: z.literal(GRID.w), h: z.literal(GRID.h) }),
    tick: z.int().min(1).max(1000),
    palette: z
      .array(z.string().regex(/^#[0-9a-f]{6}$/i, { message: "must be a #rrggbb color" }))
      .min(1)
      .max(MAX_COLORS),
    poses: ownRecord(
      z.record(key, z.string()).refine(poses => Object.hasOwn(poses, "default"), {
        message: "a mascot needs a default pose",
        path: ["default"]
      })
    ),
    sequences: ownRecord(
      z
        .record(key, z.array(FrameSchema).min(1))
        .refine(sequences => Object.keys(sequences).length > 0, {
          message: "a mascot needs at least one move"
        })
    ),
    triggers: ownRecord(z.record(triggerKey, key))
  })
  .superRefine((doc, ctx) => {
    const cells = doc.grid.w * doc.grid.h;
    for (const [name, pose] of Object.entries(doc.poses)) {
      if (pose.length !== cells) {
        ctx.addIssue({
          code: "custom",
          path: ["poses", name],
          message: `must have ${cells} cells`
        });
      } else if (![...pose].every(cell => isCell(cell, doc.palette.length))) {
        ctx.addIssue({
          code: "custom",
          path: ["poses", name],
          message: `cells must be "${EMPTY_CELL}" or a palette index below ${doc.palette.length}`
        });
      }
    }
    for (const [move, frames] of Object.entries(doc.sequences)) {
      frames.forEach((frame, i) => {
        if (!Object.hasOwn(doc.poses, frame.pose)) {
          ctx.addIssue({
            code: "custom",
            path: ["sequences", move, i, "pose"],
            message: `names no pose: "${frame.pose}"`
          });
        }
      });
    }
    for (const [trigger, move] of Object.entries(doc.triggers)) {
      if (!Object.hasOwn(doc.sequences, move)) {
        ctx.addIssue({
          code: "custom",
          path: ["triggers", trigger],
          message: `names no move: "${move}"`
        });
      }
    }
  });
