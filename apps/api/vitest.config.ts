import { defineConfig } from "vitest/config";

/** Unit tests: no database, so `pnpm test` runs anywhere. */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["src/**/*.int.test.ts"]
  }
});
