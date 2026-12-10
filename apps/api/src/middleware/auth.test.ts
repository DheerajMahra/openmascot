import type { AppEnv } from "../context";

import { Hono } from "hono";
import { exportSPKI, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";

import { createLogger } from "../logger";
import { clerkAuth } from "./auth";
import { errorHandler } from "./error-handler";
import { requestLogger } from "./logger";
import { requestId } from "./request-id";

const STUDIO = "https://studio.example";
/** The header Clerk puts on session tokens; verifyToken refuses tokens of any other category. */
const SESSION_TOKEN = "cl_B7d4PD111AAA";

/** Our stand-in for Clerk: a key pair made for this test run, so no network and no secrets. */
let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;
let jwtKey: string;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  jwtKey = await exportSPKI(pair.publicKey);
  otherPrivateKey = (await generateKeyPair("RS256")).privateKey;
});

/** A session token shaped like Clerk's, valid unless a test changes it. */
const token = ({
  key = privateKey,
  azp = STUDIO as string | null,
  expiresIn = 60,
  sub = "user_a"
} = {}) => {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sid: "sess_1", ...(azp === null ? {} : { azp }) })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: "ins_test", cat: SESSION_TOKEN })
    .setSubject(sub)
    .setIssuer("https://test.clerk.accounts.dev")
    .setIssuedAt(now - 10)
    .setNotBefore(now - 10)
    .setExpirationTime(now + expiresIn)
    .sign(key);
};

type LogLine = Record<string, unknown> & { msg: string };

/** The auth middleware between the real request ID, log and error layers, guarding one route. */
const setup = () => {
  const lines: LogLine[] = [];
  const logger = createLogger("debug", { write: line => void lines.push(JSON.parse(line)) });
  const app = new Hono<AppEnv>();
  app.use(requestId());
  app.use(requestLogger(logger));
  app.onError(errorHandler(logger));
  app.use(clerkAuth({ jwtKey, isAllowedOrigin: origin => origin === STUDIO }));
  app.get("/me", c => c.json({ userId: c.get("userId") }));
  const get = (authorization?: string) =>
    app.request("/me", { headers: authorization ? { authorization } : {} });
  return { get, lines };
};

/** Every rejection looks the same to the client: 401, the error body, and how to authenticate. */
const expectUnauthorized = async (res: Response) => {
  expect(res.status).toBe(401);
  expect(res.headers.get("www-authenticate")).toBe("Bearer");
  expect(await res.json()).toEqual({
    error: { code: "unauthorized", message: expect.any(String) }
  });
};

describe("clerkAuth", () => {
  it("lets a valid token through, with the user ID from its subject", async () => {
    const { get, lines } = setup();
    const res = await get(`Bearer ${await token({ sub: "user_2xY" })}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user_2xY" });
    expect(lines.at(-1)).toMatchObject({ msg: "request", userId: "user_2xY", status: 200 });
  });

  it("refuses a request with no token, or one that isn't a Bearer token", async () => {
    const { get } = setup();
    await expectUnauthorized(await get());
    await expectUnauthorized(await get(`Basic ${btoa("user:pass")}`));
    await expectUnauthorized(await get("Bearer"));
  });

  it("accepts the Bearer scheme in any case, as HTTP allows", async () => {
    const { get } = setup();
    expect((await get(`bearer ${await token()}`)).status).toBe(200);
    expect((await get(`BEARER ${await token()}`)).status).toBe(200);
  });

  it("refuses a token that isn't a JWT", async () => {
    await expectUnauthorized(await setup().get("Bearer not.a.jwt"));
  });

  it("refuses a token signed by any key but Clerk's", async () => {
    await expectUnauthorized(await setup().get(`Bearer ${await token({ key: otherPrivateKey })}`));
  });

  it("refuses a token whose payload was edited after signing", async () => {
    const [header, , signature] = (await token()).split(".");
    const forged = btoa(JSON.stringify({ sub: "user_b", azp: STUDIO })).replaceAll("=", "");
    await expectUnauthorized(await setup().get(`Bearer ${header}.${forged}.${signature}`));
  });

  it("refuses an expired token", async () => {
    await expectUnauthorized(await setup().get(`Bearer ${await token({ expiresIn: -30 })}`));
  });

  it("refuses a token issued to another origin, or to none", async () => {
    const { get } = setup();
    await expectUnauthorized(await get(`Bearer ${await token({ azp: "https://evil.example" })}`));
    await expectUnauthorized(await get(`Bearer ${await token({ azp: null })}`));
  });

  it("logs why a token was refused, but never the token", async () => {
    const { get, lines } = setup();
    const expired = await token({ expiresIn: -30 });
    await get(`Bearer ${expired}`);
    expect(lines).toContainEqual(
      expect.objectContaining({ msg: "token refused", reason: expect.any(String) })
    );
    expect(JSON.stringify(lines)).not.toContain(expired);
  });
});
