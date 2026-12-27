import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { allowMemoryDatabase } from "@/lib/env";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;
// Share the in-memory database between server components and route handlers.
const shared = globalThis as typeof globalThis & { hearthLocalDatabase?: Promise<PGlite> };

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await pool.query(text, params)).rows as T[];
  }
  if (!allowMemoryDatabase()) {
    throw new Error("production_memory_database_blocked");
  }
  shared.hearthLocalDatabase ??= startLocal().catch((error: unknown) => {
    shared.hearthLocalDatabase = undefined;
    throw error;
  });
  return (await (await shared.hearthLocalDatabase).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const files = (await readdir("migrations").catch(() => []))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  return db;
}
