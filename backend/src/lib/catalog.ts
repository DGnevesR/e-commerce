import type { Product } from "@/lib/types";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { products, stock } from "../db/schema.ts";

type Row = typeof products.$inferSelect;

/** Linha do banco + estoque → mesmo formato `Product` que o site usa. */
export function toProduct(row: Row, sizes: { size: string; qty: number }[]): Product {
  const data = row.data as Omit<Product, "id" | "slug" | "sku" | "name" | "category" | "gender" | "type" | "price" | "compareAt" | "sizes">;
  const order = (s: string) => (/^\d+$/.test(s) ? Number(s) : ["PP", "P", "M", "G", "GG", "U"].indexOf(s));
  return {
    ...data,
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    name: row.name,
    category: row.category as Product["category"],
    gender: row.gender as Product["gender"],
    type: row.type,
    price: row.priceCents / 100,
    compareAt: row.compareAtCents ? row.compareAtCents / 100 : undefined,
    sizes: sizes.sort((a, b) => order(a.size) - order(b.size)).map((s) => ({ label: s.size, stock: s.qty })),
  };
}

/** Catálogo inteiro com estoque atual (o catálogo é pequeno; filtra em memória). */
export async function loadCatalog(): Promise<Product[]> {
  const [rows, st] = await Promise.all([db.select().from(products), db.select().from(stock)]);
  const bySku = new Map<string, { size: string; qty: number }[]>();
  for (const s of st) bySku.set(s.productId, [...(bySku.get(s.productId) ?? []), { size: s.size, qty: s.qty }]);
  return rows.map((r) => toProduct(r, bySku.get(r.id) ?? [])).sort((a, b) => Number(a.id) - Number(b.id));
}

export async function loadProduct(slug: string) {
  const [row] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  if (!row) return null;
  const st = await db.select().from(stock).where(eq(stock.productId, row.id));
  return toProduct(row, st);
}
