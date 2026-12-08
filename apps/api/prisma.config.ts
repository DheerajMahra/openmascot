import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ quiet: true }); // .env, when there is one; real environment variables win

/*
 * Config for the Prisma CLI only (generate, migrate). It uses DIRECT_URL: migrations need a real
 * session, which Neon's pooled URL can't promise. The app connects with DATABASE_URL in db.ts.
 * The URL may be unset: `prisma generate` doesn't connect, and runs on every install.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_URL }
});
