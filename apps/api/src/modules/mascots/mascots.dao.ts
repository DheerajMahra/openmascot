import type { Db } from "../../db";
import type { Mascot } from "../../generated/prisma/client";
import type { MascotsDao, StoredMascot } from "./mascots.service";
import type { MascotDoc } from "openmascot";

import { Prisma } from "../../generated/prisma/client";

/*
 * The doc crosses into and out of a JSONB column. Prisma types JSON loosely, so the casts live
 * here and nowhere else. Reading back is safe because every doc was validated with the strict
 * schema before it was written.
 */
const toJson = (doc: MascotDoc) => doc as unknown as Prisma.InputJsonObject;

const toStored = ({ id, ownerId, doc, updatedAt }: Mascot): StoredMascot => ({
  id,
  ownerId,
  doc: doc as unknown as MascotDoc,
  updatedAt
});

/** Postgres refused a second row with the same primary key. */
const isTakenId = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** The Prisma `MascotsDao`. `name` is copied from the doc on every write, so the two can't drift. */
export const createMascotsDao = (db: Db): MascotsDao => ({
  listByOwner: async ownerId => {
    const rows = await db.mascot.findMany({ where: { ownerId }, orderBy: { updatedAt: "desc" } });
    return rows.map(toStored);
  },

  findOwned: async (ownerId, id) => {
    const row = await db.mascot.findFirst({ where: { id, ownerId } });
    return row && toStored(row);
  },

  exists: async id => (await db.mascot.count({ where: { id } })) > 0,

  countByOwner: ownerId => db.mascot.count({ where: { ownerId } }),

  // One UPDATE … WHERE id AND ownerId … RETURNING: someone else's row can't match.
  updateOwned: async (ownerId, doc) => {
    const [row] = await db.mascot.updateManyAndReturn({
      where: { id: doc.id, ownerId },
      data: { name: doc.name, doc: toJson(doc) }
    });
    return row ? toStored(row) : null;
  },

  // The primary key settles races: of two creates with one id, exactly one succeeds.
  create: async (ownerId, doc) => {
    try {
      const row = await db.mascot.create({
        data: { id: doc.id, ownerId, name: doc.name, doc: toJson(doc) }
      });
      return toStored(row);
    } catch (error) {
      if (isTakenId(error)) return "taken";
      throw error;
    }
  },

  removeOwned: async (ownerId, id) => {
    const { count } = await db.mascot.deleteMany({ where: { id, ownerId } });
    return count > 0;
  }
});
