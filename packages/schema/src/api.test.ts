import { clawd } from "@openmascot/samples";
import { describe, expect, it } from "vitest";

import { ERROR_CODES, ERROR_STATUS, PutMascotBodySchema } from "./api";

describe("PutMascotBodySchema", () => {
  it("takes exactly one doc", () => {
    expect(PutMascotBodySchema.parse({ doc: clawd })).toEqual({ doc: clawd });
    expect(PutMascotBodySchema.safeParse({}).success).toBe(false);
    expect(PutMascotBodySchema.safeParse({ doc: clawd, ownerId: "user_1" }).success).toBe(false);
  });
});

describe("error codes", () => {
  it("map to the statuses the spec gives them", () => {
    expect(Object.fromEntries(ERROR_CODES.map(code => [code, ERROR_STATUS[code]]))).toEqual({
      unauthorized: 401,
      forbidden: 403,
      not_found: 404,
      limit_reached: 409,
      invalid_body: 400,
      payload_too_large: 413,
      internal: 500
    });
  });
});
