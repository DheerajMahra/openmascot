import { pino } from "pino";
import { describe, expect, it } from "vitest";

import { createLogger } from "./logger";

describe("createLogger", () => {
  it("writes to stdout synchronously, so a suspended instance can't lose a line", () => {
    // pino keeps its stream under a symbol its types don't declare.
    const logger = createLogger("info") as unknown as Record<symbol, unknown>;
    expect(logger[pino.symbols.streamSym]).toMatchObject({ fd: 1, sync: true });
  });
});
