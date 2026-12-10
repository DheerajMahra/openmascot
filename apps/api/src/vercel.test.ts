import { describe, expect, it } from "vitest";

// The entry reads its config on import, so set it first. "error" also keeps the request line
// out of the test output.
process.env.LOG_LEVEL = "error";
// /health touches neither the database nor Clerk, so these only need to be well formed.
process.env.DATABASE_URL = "postgresql://openmascot:openmascot@localhost:54320/openmascot";
process.env.CLERK_JWT_KEY = "-----BEGIN PUBLIC KEY-----";
process.env.CORS_ORIGINS = "http://localhost:3000";
const { default: app } = await import("./vercel");

// Vercel calls the default export's fetch, so that's what this checks.
describe("the Vercel entry", () => {
  it("default-exports an app that answers GET /health", async () => {
    const res = await app.fetch(new Request("http://localhost/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});
