import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as schema from "./schema.ts";

/**
 * Banco: PGlite (Postgres embutido) gravando em backend/data/.
 * Para produção, troque por drizzle-orm/node-postgres com DATABASE_URL
 * (mesmo schema e mesmas migrações).
 * DB_DIR=memory:// usa um banco em memória (testes).
 */
const dir = process.env.DB_DIR ?? fileURLToPath(new URL("../../data/pglite", import.meta.url));
if (!dir.includes("://")) mkdirSync(dir, { recursive: true });

export const pg = new PGlite(dir);
export const db = drizzle(pg, { schema });
export type DB = typeof db;

export async function runMigrations() {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
}
