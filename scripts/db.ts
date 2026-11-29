// Database helper for command-line scripts (migrate, seed).
import * as schema from "../src/db/schema";

export async function openDb() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: url, max: 2 });
    const db = drizzle(pool, { schema });
    return { db, migrate: () => migrate(db, { migrationsFolder: "./drizzle" }), close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
  (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  return { db, migrate: () => migrate(db, { migrationsFolder: "./drizzle" }), close: () => client.close() };
}
