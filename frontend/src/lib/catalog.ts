/**
 * Camada de consulta do catálogo. Hoje lê os mocks de src/data;
 * no backend, troque o corpo destas funções por chamadas à API.
 */
import { collections } from "@/data/categories";
import { products } from "@/data/products";
import type { Collection, LookLayer, Product } from "./types";

const byId = new Map(products.map((p) => [p.id, p]));
const bySlug = new Map(products.map((p) => [p.slug, p]));

export const getAllProducts = () => products;
export const getProductById = (id: string) => byId.get(id);
export const getProductBySlug = (slug: string) => bySlug.get(slug);

export const getCollections = () => collections;
export const getCollection = (slug: string): Collection | undefined =>
  collections.find((c) => c.slug === slug);

export function getCollectionProducts(slug: string): Product[] {
  if (slug === "novidades") return products.filter((p) => p.isNew);
  if (slug === "promocoes") return products.filter((p) => p.compareAt);
  return products.filter((p) => p.category === slug);
}

export function discountPct(p: Pick<Product, "price" | "compareAt">) {
  return p.compareAt ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
}

export const getBestSellers = (n = 12) => [...products].sort((a, b) => b.sold - a.sold).slice(0, n);
export const getNewArrivals = (n = 12) => products.filter((p) => p.isNew).slice(0, n);
export const getFlashSale = (n = 10) =>
  products
    .filter((p) => p.compareAt)
    .sort((a, b) => discountPct(b) - discountPct(a))
    .slice(0, n);

/** Tipos de peça presentes numa lista, com contagem (para filtros e mega menu). */
export function typesOf(list: Product[]) {
  const counts = new Map<string, number>();
  for (const p of list) counts.set(p.type, (counts.get(p.type) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

const COMPLEMENT: Record<LookLayer, LookLayer[]> = {
  top: ["bottom", "outer", "shoes", "accessory"],
  bottom: ["top", "outer", "shoes", "accessory"],
  dress: ["outer", "shoes", "accessory"],
  outer: ["top", "bottom", "shoes"],
  shoes: ["top", "bottom", "dress", "accessory"],
  accessory: ["top", "dress", "shoes"],
};

/** "Complete o look": peças de outras camadas, do mesmo universo. */
export function getCompleteTheLook(p: Product, n = 8): Product[] {
  const layers = COMPLEMENT[p.layer];
  const sameWorld = (q: Product) =>
    q.category === p.category ||
    ["calcados", "acessorios"].includes(q.category) ||
    ["calcados", "acessorios"].includes(p.category);
  return products
    .filter((q) => q.id !== p.id && layers.includes(q.layer) && sameWorld(q) && q.category !== "infantil")
    .sort((a, b) => b.sold - a.sold)
    .slice(0, n);
}
