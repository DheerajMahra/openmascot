import { z } from "zod";

import { hasOneWildcard } from "./origins";

/** "https://a.example, http://localhost:3000" → each one a bare origin: no path, no trailing slash. */
const OriginList = z
  .string()
  .transform(value => value.split(",").map(origin => origin.trim()))
  .pipe(
    z.array(z.string().refine(origin => URL.canParse(origin) && new URL(origin).origin === origin))
  );

/*
 * Everything that changes between local, CI, preview and production. Read once, at startup, by
 * the entry point; the rest of the app receives the parsed Config and never reads process.env.
 */
const EnvSchema = z.object({
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
  /** Queries; Neon's pooled host in deployments. Migrations use DATABASE_URL_UNPOOLED, read by Prisma's CLI. */
  DATABASE_URL: z.url(),
  /**
   * Clerk's PEM public key, so tokens are verified without a network call. Env files and some
   * dashboards keep values on one line, so `\n` is accepted for its line breaks.
   */
  CLERK_JWT_KEY: z
    .string()
    .min(1)
    .transform(key => key.replaceAll(String.raw`\n`, "\n")),
  /** The studio origins that may call the API and that tokens may be issued to. */
  CORS_ORIGINS: OriginList,
  /** Preview studios, such as `https://studio-*.vercel.app`, with one `*`. Unset in production. */
  CORS_PREVIEW_PATTERN: z.string().min(1).refine(hasOneWildcard).optional()
});

export type Config = z.infer<typeof EnvSchema>;

/** The checked config, or an error naming each bad variable. Never the values: some are secrets. */
export const loadConfig = (source: Record<string, string | undefined>): Config => {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map(issue => String(issue.path[0])))];
    throw new Error(`Invalid environment: ${names.join(", ")}`);
  }
  return result.data;
};
