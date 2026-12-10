import { execFileSync } from "node:child_process";

import { testDatabaseUrl } from "./test-database";

/**
 * Vitest global setup for integration tests: applies the committed migrations with
 * `migrate deploy`, the same command production runs, so the migration files are tested too.
 */
export default function setup() {
  execFileSync("prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL_UNPOOLED: testDatabaseUrl() },
    stdio: "pipe"
  });
}
