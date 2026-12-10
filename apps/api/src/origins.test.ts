import { describe, expect, it } from "vitest";

import { createOriginPolicy } from "./origins";

describe("createOriginPolicy", () => {
  const isAllowed = createOriginPolicy(
    ["https://studio.example", "http://localhost:3000"],
    "https://openmascot-studio-*-team.vercel.app"
  );

  it("allows the listed origins exactly", () => {
    expect(isAllowed("https://studio.example")).toBe(true);
    expect(isAllowed("http://localhost:3000")).toBe(true);
    expect(isAllowed("http://studio.example")).toBe(false);
    expect(isAllowed("https://studio.example:8443")).toBe(false);
    expect(isAllowed("")).toBe(false);
  });

  it("allows preview origins that match the pattern", () => {
    expect(isAllowed("https://openmascot-studio-git-feat-x-team.vercel.app")).toBe(true);
    expect(isAllowed("https://openmascot-studio-a1b2c3-team.vercel.app")).toBe(true);
  });

  it("won't let the wildcard cross a dot or the pattern match part of an origin", () => {
    expect(isAllowed("https://openmascot-studio-x.evil.example-team.vercel.app")).toBe(false);
    expect(isAllowed("https://openmascot-studio-x-team.vercel.app.evil.example")).toBe(false);
    expect(isAllowed("https://evil.example/https://openmascot-studio-x-team.vercel.app")).toBe(
      false
    );
    expect(isAllowed("https://openmascot-studio--team.vercel.app")).toBe(false);
  });

  it("refuses a pattern with more than one *, which could backtrack for seconds", () => {
    expect(() => createOriginPolicy([], "https://studio-*-*.vercel.app")).toThrow("exactly one *");
  });

  it("rejects a long crafted origin quickly", () => {
    const started = performance.now();
    expect(isAllowed(`https://openmascot-studio-${"-".repeat(50_000)}.evil`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(100);
  });

  it("treats the pattern's other characters literally", () => {
    const strict = createOriginPolicy([], "https://a.b-*.app");
    expect(strict("https://a.b-1.app")).toBe(true);
    expect(strict("https://aXb-1.app")).toBe(false);
  });

  it("allows only the list when there's no pattern, as in production", () => {
    const production = createOriginPolicy(["https://studio.example"]);
    expect(production("https://studio.example")).toBe(true);
    expect(production("https://openmascot-studio-x-team.vercel.app")).toBe(false);
  });
});
