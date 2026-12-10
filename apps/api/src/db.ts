import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./generated/prisma/client";

/** pg waits forever for a free connection by default; fail the request instead. */
const CONNECTION_TIMEOUT_MS = 5_000;

/**
 * One client per process (on Vercel, per instance), made by the entry point and passed down. Each
 * client owns a small pg pool, so never make one per request. `connectionString` is the pooled
 * DATABASE_URL; migrations use DATABASE_URL_UNPOOLED through prisma.config.ts instead.
 */
export const createDb = (connectionString: string) =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS })
  });

export type Db = ReturnType<typeof createDb>;
