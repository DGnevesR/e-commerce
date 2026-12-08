/**
 * Popula produtos e estoque a partir do catálogo do site (frontend/src/data/products.ts),
 * que é a fonte única. Idempotente: atualiza produtos e só cria estoque que não existe.
 * Uso: npm run db:seed
 */
import { products as catalog } from "@/data/products";
import { sql } from "drizzle-orm";
import { db, runMigrations } from "./client.ts";
import { products, stock } from "./schema.ts";

const cents = (v: number) => Math.round(v * 100);

export async function seed() {
  await runMigrations();
  for (const p of catalog) {
    const { id, slug, sku, name, category, gender, type, price, compareAt, sizes, ...rest } = p;
    const row = { id, slug, sku, name, category, gender, type, priceCents: cents(price), compareAtCents: compareAt ? cents(compareAt) : null, data: rest };
    await db.insert(products).values(row).onConflictDoUpdate({ target: products.id, set: row });
    for (const s of sizes) {
      await db.insert(stock).values({ productId: id, size: s.label, qty: s.stock }).onConflictDoNothing();
    }
  }
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from products`)).rows as { n: number }[];
  return n;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  const n = await seed();
  console.log(`[seed] ${n} produtos no banco`);
  process.exit(0);
}
