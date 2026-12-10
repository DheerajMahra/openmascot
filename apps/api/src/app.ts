import type { AppEnv } from "./context";
import type { Logger } from "./logger";
import type { MascotsService } from "./modules/mascots/mascots.service";
import type { MiddlewareHandler } from "hono";

import { Hono } from "hono";
import { cors } from "hono/cors";

import { errorHandler, notFound } from "./middleware/error-handler";
import { requestLogger } from "./middleware/logger";
import { requestId } from "./middleware/request-id";
import { mascotsController } from "./modules/mascots/mascots.controller";

export interface AppDeps {
  logger: Logger;
  /** Which origins' pages may call the API: the studio, and its previews outside production. */
  isAllowedOrigin: (origin: string) => boolean;
  /** Sets `userId` or refuses with 401: clerkAuth in the entry points, testAuth in tests. */
  auth: MiddlewareHandler<AppEnv>;
  mascots: MascotsService;
}

/**
 * The whole API, with no platform code: server.ts runs it on Node, vercel.ts on Vercel, tests call
 * `app.request()`. Layers run outside in, in the order they're added: request ID, the request log,
 * CORS (before auth: a browser's preflight carries no token), then routes. Everything except
 * /health needs a signed-in caller.
 */
export const createApp = ({ logger, isAllowedOrigin, auth, mascots }: AppDeps) => {
  const app = new Hono<AppEnv>();

  app.use(requestId());
  app.use(requestLogger(logger));
  app.use(
    cors({
      origin: origin => (isAllowedOrigin(origin) ? origin : null),
      allowMethods: ["GET", "PUT", "DELETE"],
      allowHeaders: ["Authorization", "Content-Type"],
      maxAge: 600
    })
  );
  app.onError(errorHandler(logger));
  app.notFound(notFound);

  app.use("/mascots/*", auth);

  // Routes are chained so their types add up: AppType carries every path, method and response.
  return app
    .get("/health", c => c.json({ ok: true }))
    .route("/mascots", mascotsController(mascots));
};

/** The API's routes as types, for the studio's typed `hc` client. Types only: no server code. */
export type AppType = ReturnType<typeof createApp>;
