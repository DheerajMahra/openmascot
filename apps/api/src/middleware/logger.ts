import type { AppEnv } from "../context";
import type { Logger } from "../logger";
import type { MiddlewareHandler } from "hono";

import { routePath } from "hono/route";

/**
 * Binds the request ID to a child logger for the layers inside, then writes one line when the
 * request is done: its method, path, matched route, status, duration and, once signed in, the
 * user ID. Errors are turned into
 * responses inside `next()`, so a failed request still gets its line, with its error status.
 * Headers and bodies are never logged.
 */
export const requestLogger =
  (logger: Logger): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const log = logger.child({ requestId: c.get("requestId") });
    c.set("log", log);
    const start = performance.now();
    await next();
    log.info(
      {
        method: c.req.method,
        path: c.req.path,
        route: routePath(c, -1),
        status: c.res.status,
        userId: c.get("userId"),
        ms: Math.round(performance.now() - start)
      },
      "request"
    );
  };
