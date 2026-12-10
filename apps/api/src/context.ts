import type { Logger } from "./logger";

/** What middleware stores on each request's context, readable with `c.get(...)`. */
export interface AppEnv {
  Variables: {
    /** Made fresh for each request and sent back as `x-request-id`. */
    requestId: string;
    /** The app's logger with this request's ID bound to every line. */
    log: Logger;
    /** The caller's Clerk user ID, set by the auth middleware from the verified token. */
    userId: string;
  };
}
