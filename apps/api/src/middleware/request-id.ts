import type { AppEnv } from "../context";
import type { MiddlewareHandler } from "hono";

/**
 * The outermost layer: gives each request an ID, for every later layer and log line, and sends it
 * back as `x-request-id`. An ID sent by the client is ignored, so nobody can file their request
 * under someone else's. (Hono's own requestId middleware reuses an incoming one, hence this.)
 */
export const requestId = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const id = crypto.randomUUID();
  c.set("requestId", id);
  c.header("x-request-id", id);
  await next();
};
