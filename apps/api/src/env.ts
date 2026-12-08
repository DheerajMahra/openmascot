import { z } from "zod";

/*
 * Everything that changes between local, CI, preview and production. Read once, at startup, by
 * the entry point (server.ts); the rest of the app receives the parsed Config and never reads
 * process.env. Later tasks add the database, Clerk and CORS settings here.
 */
const EnvSchema = z.object({
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8787)
});

export type Config = z.infer<typeof EnvSchema>;

/** The checked config, or an error naming each bad variable. Never the values: some are secrets. */
export const loadConfig = (source: Record<string, string | undefined>): Config => {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map(issue => issue.path.join(".")))];
    throw new Error(`Invalid environment: ${names.join(", ")}`);
  }
  return result.data;
};
