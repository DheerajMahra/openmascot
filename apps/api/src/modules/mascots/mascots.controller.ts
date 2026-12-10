import type { AppEnv } from "../../context";
import type { MascotsService, StoredMascot } from "./mascots.service";
import type { ListMascotsResponse, SavedMascot } from "@openmascot/schema";

import { Hono } from "hono";

/** The API's shape of a stored mascot: the doc, and when it was last saved as an ISO string. */
const toSaved = ({ doc, updatedAt }: StoredMascot): SavedMascot => ({
  doc,
  updatedAt: updatedAt.toISOString()
});

/**
 * The /mascots routes: HTTP in, a service call, JSON out. No rules live here. The owner is always
 * the signed-in caller (`userId`, set by the auth middleware), never anything from the request.
 */
export const mascotsController = (mascots: MascotsService) =>
  new Hono<AppEnv>().get("/", async c => {
    const list = await mascots.list(c.get("userId"));
    return c.json({ mascots: list.map(toSaved) } satisfies ListMascotsResponse);
  });
