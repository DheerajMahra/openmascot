import type { MascotDoc } from "openmascot";

/** A mascot as the database keeps it. The controller turns it into the API's `SavedMascot`. */
export interface StoredMascot {
  id: string;
  ownerId: string;
  doc: MascotDoc;
  updatedAt: Date;
}

/**
 * What the service needs from storage. The Prisma version lives in mascots.dao.ts; unit tests use
 * an in-memory fake. Each method reports what happened and never decides what's allowed. Every
 * write is one statement scoped by owner, so ownership never rests on an earlier read.
 */
export interface MascotsDao {
  /** This owner's mascots, most recently saved first. */
  listByOwner: (ownerId: string) => Promise<StoredMascot[]>;
  /** null when missing or owned by someone else: GET answers 404 for both. */
  findOwned: (ownerId: string, id: string) => Promise<StoredMascot | null>;
  /** Whether any owner has this id: tells DELETE's "already gone" from "not yours". */
  exists: (id: string) => Promise<boolean>;
  countByOwner: (ownerId: string) => Promise<number>;
  /** Replaces the doc only if this owner has it; null otherwise. */
  updateOwned: (ownerId: string, doc: MascotDoc) => Promise<StoredMascot | null>;
  /** "taken" when the id already exists, under any owner. */
  create: (ownerId: string, doc: MascotDoc) => Promise<StoredMascot | "taken">;
  /** Whether a row of this owner's was deleted. */
  removeOwned: (ownerId: string, id: string) => Promise<boolean>;
}

/**
 * The ownership rules. A user only ever reads or writes their own mascots: every method takes the
 * caller's ID, from the verified token, and there is no way to ask about anyone else's.
 */
export const createMascotsService = (dao: MascotsDao) => ({
  /** The caller's mascots, most recently saved first. */
  list: (ownerId: string) => dao.listByOwner(ownerId)
});

export type MascotsService = ReturnType<typeof createMascotsService>;
