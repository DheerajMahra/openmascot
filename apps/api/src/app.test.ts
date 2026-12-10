import { describe, expect, it } from "vitest";

import { createApp } from "./app";
import { AppError } from "./errors";
import { createLogger } from "./logger";
import { createMascotsService } from "./modules/mascots/mascots.service";
import { createFakeMascotsDao } from "./test/fake-mascots-dao";
import { testAuth } from "./test/test-auth";

const STUDIO = "https://studio.example";

type LogLine = Record<string, unknown> & { level: number; msg: string; requestId?: string };

/** An app whose log lines land in an array, plus two routes that fail on purpose. */
const setup = () => {
  const lines: LogLine[] = [];
  const logger = createLogger("debug", { write: line => void lines.push(JSON.parse(line)) });
  const app = createApp({
    logger,
    isAllowedOrigin: origin => origin === STUDIO,
    auth: testAuth(),
    mascots: createMascotsService(createFakeMascotsDao())
  });
  app.get("/boom", () => {
    throw new Error("db password is hunter2");
  });
  app.get("/taken", () => {
    throw new AppError("forbidden", "That mascot belongs to someone else");
  });
  return { app, lines };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("GET /health", () => {
  it("answers 200 with a fresh request ID", async () => {
    const { app } = setup();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("x-request-id")).toMatch(UUID);
    const again = await app.request("/health");
    expect(again.headers.get("x-request-id")).not.toBe(res.headers.get("x-request-id"));
  });

  it("makes its own ID rather than trusting the client's", async () => {
    const { app } = setup();
    const res = await app.request("/health", { headers: { "x-request-id": "chosen-by-client" } });
    expect(res.headers.get("x-request-id")).toMatch(UUID);
  });
});

describe("the request log", () => {
  it("writes one line per request, under the response's request ID", async () => {
    const { app, lines } = setup();
    const res = await app.request("/health");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 30,
      msg: "request",
      requestId: res.headers.get("x-request-id"),
      method: "GET",
      path: "/health",
      route: "/health",
      status: 200
    });
    expect(lines[0]?.ms).toEqual(expect.any(Number));
  });

  it("never logs headers or bodies", async () => {
    const { app, lines } = setup();
    await app.request("/health", {
      method: "GET",
      headers: { authorization: "Bearer secret-token", cookie: "session=secret-cookie" }
    });
    expect(JSON.stringify(lines)).not.toMatch(/secret-token|secret-cookie/);
  });
});

describe("errors", () => {
  it("answers an unknown route with 404 not_found, and logs it", async () => {
    const { app, lines } = setup();
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "not_found", message: expect.any(String) }
    });
    expect(lines).toEqual([expect.objectContaining({ msg: "request", status: 404 })]);
  });

  it("turns an AppError into its status and code, without an error log", async () => {
    const { app, lines } = setup();
    const res = await app.request("/taken");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: "forbidden", message: "That mascot belongs to someone else" }
    });
    expect(lines.map(line => line.level)).toEqual([30]);
  });

  it("answers anything else with 500 internal, keeping the details in the log", async () => {
    const { app, lines } = setup();
    const res = await app.request("/boom");
    const body = await res.text();
    expect(res.status).toBe(500);
    expect(JSON.parse(body)).toEqual({ error: { code: "internal", message: expect.any(String) } });
    expect(body).not.toMatch(/hunter2|at /);

    const requestId = res.headers.get("x-request-id");
    const [error, request] = lines;
    expect(error).toMatchObject({ level: 50, msg: "unhandled error", requestId });
    expect(error?.err).toMatchObject({
      message: "db password is hunter2",
      stack: expect.stringContaining("app.test.ts")
    });
    expect(request).toMatchObject({ msg: "request", requestId, status: 500 });
  });
});

/** What the browser sends before `GET /mascots` with a token: no token, just the question. */
const preflight = (origin: string) =>
  setup().app.request("/mascots", {
    method: "OPTIONS",
    headers: {
      origin,
      "access-control-request-method": "GET",
      "access-control-request-headers": "authorization"
    }
  });

describe("CORS", () => {
  it("answers a studio's preflight itself, before auth, allowing our methods and headers", async () => {
    const res = await preflight(STUDIO);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(STUDIO);
    expect(res.headers.get("access-control-allow-methods")).toBe("GET,PUT,DELETE");
    expect(res.headers.get("access-control-allow-headers")).toBe("Authorization,Content-Type");
    expect(res.headers.get("access-control-max-age")).toBe("600");
    expect(res.headers.get("vary")).toContain("Origin");
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("allows no other origin", async () => {
    const res = await preflight("https://evil.example");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("marks errors too, so the studio can read a 401 and ask the user to sign in", async () => {
    const res = await setup().app.request("/mascots", { headers: { origin: STUDIO } });
    expect(res.status).toBe(401);
    expect(res.headers.get("access-control-allow-origin")).toBe(STUDIO);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
  });
});

describe("GET /mascots", () => {
  it("lists the signed-in caller's mascots, behind auth", async () => {
    const { app } = setup();
    const res = await app.request("/mascots", { headers: { "x-test-user": "user_a" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ mascots: [] });
  });
});
