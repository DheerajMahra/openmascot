import type { ErrorCode } from "@openmascot/schema";

/**
 * An error the API expects: a rule the request broke. Thrown anywhere (usually a service), it
 * becomes a response with its code's status and this message. Anything else that is thrown is a
 * bug or an outage and becomes a 500. Pass `{ cause }` when wrapping a library error, so the log
 * keeps its stack.
 */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
    this.code = code;
  }
}
