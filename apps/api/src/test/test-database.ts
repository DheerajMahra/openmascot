import type { Db } from "../db";

/** The database docker-compose.yml creates for tests. CI sets TEST_DATABASE_URL instead. */
const LOCAL_TEST_DATABASE_URL =
  "postgresql://openmascot:openmascot@localhost:54320/openmascot_test";

/**
 * The URL integration tests use. They empty the table before every test, so this refuses
 * anything but a local database whose name ends in `_test`: never Neon, never the dev database.
 */
export const testDatabaseUrl = (): string => {
  const url = process.env.TEST_DATABASE_URL ?? LOCAL_TEST_DATABASE_URL;
  const { hostname, pathname } = new URL(url);
  if (!["localhost", "127.0.0.1"].includes(hostname) || !pathname.endsWith("_test")) {
    throw new Error(
      "TEST_DATABASE_URL must be a local database whose name ends in _test: tests delete its data"
    );
  }
  return url;
};

/** Every test starts from an empty table and creates what it needs. */
export const emptyTestDatabase = async (db: Db) => {
  await db.$executeRaw`TRUNCATE "Mascot"`;
};
