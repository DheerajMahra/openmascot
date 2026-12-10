import type { AppEnv } from "../context";
import type { Context, MiddlewareHandler } from "hono";

import { verifyToken } from "@clerk/backend";
import { TokenVerificationError } from "@clerk/backend/errors";

import { AppError } from "../errors";

export interface ClerkAuthOptions {
  /** Clerk's PEM public key: verification needs no network call. */
  jwtKey: string;
  /** The origins a token may have been issued to (its `azp`); the same policy CORS uses. */
  isAllowedOrigin: (origin: string) => boolean;
}

/**
 * Who is calling. Verifies the Clerk session token in `Authorization: Bearer` (any case, as HTTP
 * allows): Clerk's signature,
 * `exp` and `nbf` (with Clerk's small clock skew), and that it was issued to a studio origin. Then
 * the token's subject is the user ID for every later layer, and the only place an owner comes
 * from. Every failure is the same 401 to the client; the reason goes to the log, the token never.
 */
export const clerkAuth =
  ({ jwtKey, isAllowedOrigin }: ClerkAuthOptions): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const token = c.req.header("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return refuse(c, "missing-token");

    let payload: Awaited<ReturnType<typeof verifyToken>>;
    try {
      payload = await verifyToken(token, { jwtKey });
    } catch (error) {
      // verifyToken throws on any failure: malformed, wrong signature, expired, not yet valid.
      return refuse(c, error instanceof TokenVerificationError ? error.reason : "token-invalid");
    }
    // Clerk only checks `azp` against an exact list, and previews need a pattern, so it's here.
    if (!payload.azp || !isAllowedOrigin(payload.azp)) return refuse(c, "origin-not-allowed");

    c.set("userId", payload.sub);
    await next();
  };

const refuse = (c: Context<AppEnv>, reason: string): never => {
  c.get("log").info({ reason }, "token refused");
  throw new AppError("unauthorized", "Sign in to continue");
};
