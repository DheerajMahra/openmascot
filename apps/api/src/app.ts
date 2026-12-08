import type { AppEnv } from "./context";
import type { Logger } from "./logger";

import { Hono } from "hono";

import { errorHandler, notFound } from "./middleware/error-handler";
import { requestLogger } from "./middleware/logger";
import { requestId } from "./middleware/request-id";

export interface AppDeps {
  logger: Logger;
}

/**
 * The whole API, with no platform code: server.ts runs it on Node, tests call `app.request()`.
 * Layers run outside in, in the order they're added: request ID, then the request log, then routes.
 */
export const createApp = ({ logger }: AppDeps) => {
  const app = new Hono<AppEnv>();

  app.use(requestId());
  app.use(requestLogger(logger));
  app.onError(errorHandler(logger));
  app.notFound(notFound);

  app.get("/health", c => c.json({ ok: true }));

  return app;
};
