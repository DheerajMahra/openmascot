import type { MascotDoc } from "openmascot";

import { z } from "zod";

import { MascotDocSchema } from "./mascot-doc";

/*
 * What the API and the studio say to each other (SPEC.md, API). Request bodies are schemas, since
 * the API checks them; responses are types, since the API builds them.
 */

/** How many mascots one account can hold. Replacing one is always allowed. */
export const MAX_MASCOTS_PER_USER = 20;

/** Largest request body `PUT /mascots/:id` accepts, in bytes. */
export const MAX_BODY_BYTES = 64 * 1024;

/** `PUT /mascots/:id`. The doc's id must match the URL's; the API checks that. */
export const PutMascotBodySchema = z.strictObject({ doc: MascotDocSchema });

export type PutMascotBody = z.infer<typeof PutMascotBodySchema>;

/** A mascot as the account keeps it. */
export interface SavedMascot {
  doc: MascotDoc;
  /** ISO time of the last save. */
  updatedAt: string;
}

/** `GET /mascots`: newest first. */
export interface ListMascotsResponse {
  mascots: SavedMascot[];
}

/** The HTTP status each error code is sent with. */
export const ERROR_STATUS = {
  invalid_body: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  limit_reached: 409,
  payload_too_large: 413,
  internal: 500
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export const ERROR_CODES = Object.keys(ERROR_STATUS) as ErrorCode[];

/** Every error response has this body, and never a stack trace. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
