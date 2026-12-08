import { serve } from "@hono/node-server";

import { createApp } from "./app";
import { loadConfig } from "./env";
import { createLogger } from "./logger";

// Local entry point. A bad environment stops here, before the port opens.
const config = loadConfig(process.env);
const logger = createLogger(config.LOG_LEVEL);
const app = createApp({ logger });

serve({ fetch: app.fetch, port: config.PORT }, info => {
  logger.info({ port: info.port }, "listening");
});
