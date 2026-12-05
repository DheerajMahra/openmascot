/**
 * One step of a sequence. `hold` is how many ticks the pose stays on screen, from 1 to MAX_HOLD
 * (120); a value outside that range plays as the nearest end of it.
 */
export interface MascotFrame {
  pose: string;
  hold: number;
  /** Columns to move the drawing right (negative = left). */
  x?: number;
  /**
   * Rows to move the drawing up off the floor (a hop). Negative sinks it into the floor,
   * which cuts off its bottom rows.
   */
  y?: number;
}

export type MascotSequence = MascotFrame[];

/**
 * The whole mascot. Poses are strings with one character per cell, row by row:
 * "." is transparent, any other character is a base-36 palette index.
 */
export interface MascotDoc {
  id: string;
  name: string;
  /** The format version the doc is written in (MASCOT_SCHEMA). Not a count of edits. */
  schema: number;
  grid: { w: number; h: number };
  /** Milliseconds per animation tick. */
  tick: number;
  palette: string[];
  poses: Record<string, string>;
  sequences: Record<string, MascotSequence>;
  /**
   * Event → sequence name. Keys: "load", "click", "hover", "interval:<seconds>",
   * "custom:<name>". Every sequence plays once; between them the mascot rests on its default pose.
   */
  triggers: Record<string, string>;
}

export type MascotPosition = "bottom-right" | "bottom-left";

export interface MascotOptions {
  /** Screen pixels per mascot cell. Default 4. */
  scale?: number;
  /** Fixed corner placement. Omit to render inline where the element sits. */
  position?: MascotPosition | null;
  /** Force reduced motion on or off. Defaults to the OS preference. */
  reducedMotion?: boolean;
  /** Wire the doc's triggers (click, hover, intervals, load). Default true. */
  triggers?: boolean;
}
