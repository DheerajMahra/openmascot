import type { AppEnv } from "../context";
import type { Logger } from "../logger";
import type { ErrorBody } from "@openmascot/schema";
import type { ErrorHandler, NotFoundHandler } from "hono";

import { ERROR_STATUS } from "@openmascot/schema";

import { AppError } from "../errors";

/**
 * The one place errors become responses. An AppError is expected: its code picks the status and
 * its message is safe to show. Anything else is a bug or an outage: the client gets a plain 500
 * and the full error, stack included, goes to the log under the request's ID.
 */
export const errorHandler =
  (logger: Logger): ErrorHandler<AppEnv> =>
  (err, c) => {
    if (err instanceof AppError) {
      // RFC 9110: a 401 names the scheme the client should authenticate with.
      if (err.code === "unauthorized") c.header("WWW-Authenticate", "Bearer");
      const body: ErrorBody = { error: { code: err.code, message: err.message } };
      return c.json(body, ERROR_STATUS[err.code]);
    }
    // The request logger may not have run yet if an outer layer threw.
    const log = (c.get("log") as Logger | undefined) ?? logger;
    log.error({ err }, "unhandled error");
    const body: ErrorBody = { error: { code: "internal", message: "Something went wrong" } };
    return c.json(body, 500);
  };

export const notFound: NotFoundHandler<AppEnv> = c => {
  const body: ErrorBody = {
    error: { code: "not_found", message: `No route for ${c.req.method} ${c.req.path}` }
  };
  return c.json(body, 404);
};
