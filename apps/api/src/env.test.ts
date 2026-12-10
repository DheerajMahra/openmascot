import { describe, expect, it } from "vitest";

import { loadConfig } from "./env";

/** The variables every environment must set. */
const required = {
  DATABASE_URL: "postgresql://openmascot:openmascot@localhost:54320/openmascot",
  CLERK_JWT_KEY: "-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----",
  CORS_ORIGINS: "http://localhost:3000"
};

describe("loadConfig", () => {
  it("fills in defaults for the optional values", () => {
    expect(loadConfig(required)).toEqual({
      ...required,
      CORS_ORIGINS: ["http://localhost:3000"],
      CORS_PREVIEW_PATTERN: undefined,
      LOG_LEVEL: "info",
      PORT: 8787
    });
  });

  it("reads values from the environment", () => {
    const config = loadConfig({
      ...required,
      CORS_ORIGINS: "https://studio.example, http://localhost:3000",
      CORS_PREVIEW_PATTERN: "https://studio-*.vercel.app",
      LOG_LEVEL: "debug",
      PORT: "3100"
    });
    expect(config).toMatchObject({
      CORS_ORIGINS: ["https://studio.example", "http://localhost:3000"],
      CORS_PREVIEW_PATTERN: "https://studio-*.vercel.app",
      LOG_LEVEL: "debug",
      PORT: 3100
    });
  });

  it("accepts the Clerk key with its line breaks written as \\n, as one-line env files need", () => {
    const config = loadConfig({ ...required, CLERK_JWT_KEY: String.raw`-----BEGIN-----\nabc` });
    expect(config.CLERK_JWT_KEY).toBe("-----BEGIN-----\nabc");
  });

  it("refuses to start without the required values", () => {
    expect(() => loadConfig({})).toThrow(
      "Invalid environment: DATABASE_URL, CLERK_JWT_KEY, CORS_ORIGINS"
    );
  });

  it("refuses an allowed origin that isn't a bare origin, such as one with a path", () => {
    expect(() => loadConfig({ ...required, CORS_ORIGINS: "https://studio.example/" })).toThrow(
      "Invalid environment: CORS_ORIGINS"
    );
  });

  it("refuses a preview pattern without exactly one *", () => {
    for (const pattern of ["https://studio.vercel.app", "https://studio-*-*.vercel.app"]) {
      expect(() => loadConfig({ ...required, CORS_PREVIEW_PATTERN: pattern })).toThrow(
        "Invalid environment: CORS_PREVIEW_PATTERN"
      );
    }
  });

  it("refuses to start on a bad value, naming the variable but never its value", () => {
    expect(() => loadConfig({ ...required, LOG_LEVEL: "loud", PORT: "s3cr3t" })).toThrow(
      "Invalid environment: LOG_LEVEL, PORT"
    );
    expect(() => loadConfig({ ...required, PORT: "s3cr3t" })).not.toThrow(/s3cr3t/);
  });
});
