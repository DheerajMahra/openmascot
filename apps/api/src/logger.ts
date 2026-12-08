import type { Config } from "./env";
import type { DestinationStream, Logger } from "pino";

import { pino } from "pino";

export type { Logger };

/**
 * JSON lines to stdout (or `destination`, for tests). Stdout writes are synchronous: pino's default
 * is async, and a serverless instance suspended right after a response could lose the request's
 * line. Redaction is a safety net: nothing should log headers in the first place, but a token that
 * slips into a line still comes out censored.
 */
export const createLogger = (level: Config["LOG_LEVEL"], destination?: DestinationStream): Logger =>
  pino(
    {
      level,
      redact: {
        paths: [
          "headers.authorization",
          "headers.cookie",
          "*.headers.authorization",
          "*.headers.cookie"
        ],
        censor: "[Redacted]"
      }
    },
    destination ?? pino.destination({ dest: 1, sync: true })
  );
