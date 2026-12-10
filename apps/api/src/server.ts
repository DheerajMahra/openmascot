import { serve } from "@hono/node-server";

import { composeApp } from "./compose";
import { loadConfig } from "./env";

// Local entry point. A bad environment stops here, before the port opens.
const config = loadConfig(process.env);
const { app, logger } = composeApp(config);

serve({ fetch: app.fetch, port: config.PORT }, info => {
  logger.info({ port: info.port }, "listening");
});
