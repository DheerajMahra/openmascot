import { describe, expect, it } from "vitest";

import { loadConfig } from "./env";

describe("loadConfig", () => {
  it("fills in defaults for local development", () => {
    expect(loadConfig({})).toEqual({ LOG_LEVEL: "info", PORT: 8787 });
  });

  it("reads values from the environment", () => {
    expect(loadConfig({ LOG_LEVEL: "debug", PORT: "3100" })).toEqual({
      LOG_LEVEL: "debug",
      PORT: 3100
    });
  });

  it("refuses to start on a bad value, naming the variable but never its value", () => {
    expect(() => loadConfig({ LOG_LEVEL: "loud", PORT: "s3cr3t" })).toThrow(
      "Invalid environment: LOG_LEVEL, PORT"
    );
    expect(() => loadConfig({ PORT: "s3cr3t" })).not.toThrow(/s3cr3t/);
  });
});
