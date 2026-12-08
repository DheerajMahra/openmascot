import { defineConfig } from "vitest/config";

/**
 * Integration tests against a real Postgres (`pnpm db:up` locally, a service container in CI).
 * Files run one at a time: they share one database, and each test empties it first.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.int.test.ts"],
    globalSetup: ["src/test/migrate-test-database.ts"],
    fileParallelism: false
  }
});
