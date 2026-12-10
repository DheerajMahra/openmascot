import type { MascotsDao, StoredMascot } from "../modules/mascots/mascots.service";

/**
 * An in-memory MascotsDao for service and app unit tests. It keeps the real DAO's promises (owner
 * scoping, "taken", newest first), which the DAO's integration tests check against Postgres.
 */
export const createFakeMascotsDao = (): MascotsDao => {
  const rows = new Map<string, StoredMascot>();
  const owned = (ownerId: string, id: string) => {
    const row = rows.get(id);
    return row?.ownerId === ownerId ? row : undefined;
  };
  return {
    listByOwner: async ownerId =>
      [...rows.values()]
        .filter(row => row.ownerId === ownerId)
        .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    findOwned: async (ownerId, id) => owned(ownerId, id) ?? null,
    exists: async id => rows.has(id),
    countByOwner: async ownerId => [...rows.values()].filter(row => row.ownerId === ownerId).length,
    updateOwned: async (ownerId, doc) => {
      if (!owned(ownerId, doc.id)) return null;
      const row = { id: doc.id, ownerId, doc, updatedAt: new Date() };
      rows.set(doc.id, row);
      return row;
    },
    create: async (ownerId, doc) => {
      if (rows.has(doc.id)) return "taken";
      const row = { id: doc.id, ownerId, doc, updatedAt: new Date() };
      rows.set(doc.id, row);
      return row;
    },
    removeOwned: async (ownerId, id) => (owned(ownerId, id) ? rows.delete(id) : false)
  };
};
