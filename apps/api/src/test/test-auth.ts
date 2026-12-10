import type { AppEnv } from "../context";
import type { MiddlewareHandler } from "hono";

import { AppError } from "../errors";

/**
 * Stands in for clerkAuth in tests: the caller is whoever `x-test-user` names, and nobody without
 * it. Tests can act as any user with no Clerk and no tokens. The entry points never use it.
 */
export const testAuth = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const userId = c.req.header("x-test-user");
  if (!userId) throw new AppError("unauthorized", "Sign in to continue");
  c.set("userId", userId);
  await next();
};
