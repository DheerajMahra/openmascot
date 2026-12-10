import type { Config } from "./env";

import { createApp } from "./app";
import { createDb } from "./db";
import { createLogger } from "./logger";
import { clerkAuth } from "./middleware/auth";
import { createMascotsDao } from "./modules/mascots/mascots.dao";
import { createMascotsService } from "./modules/mascots/mascots.service";
import { createOriginPolicy } from "./origins";

/**
 * Builds the real app from the config, once per process: the one place the real pieces (Clerk,
 * Prisma, the origin policy) are plugged together. Both entry points call it; tests build the app
 * from their own pieces instead.
 */
export const composeApp = (config: Config) => {
  const logger = createLogger(config.LOG_LEVEL);
  const isAllowedOrigin = createOriginPolicy(config.CORS_ORIGINS, config.CORS_PREVIEW_PATTERN);
  const db = createDb(config.DATABASE_URL);
  const app = createApp({
    logger,
    isAllowedOrigin,
    auth: clerkAuth({ jwtKey: config.CLERK_JWT_KEY, isAllowedOrigin }),
    mascots: createMascotsService(createMascotsDao(db))
  });
  return { app, logger };
};
