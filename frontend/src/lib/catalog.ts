/**
 * Camada de consulta do catálogo (lado do site). Lê o mesmo arquivo que semeia o
 * banco do backend; as operações que mudam dados (pedido, estoque, conta) vão pela API.
 */
import { collections } from "@/data/categories";
import { imagesFor, products } from "@/data/products";
import type { Collection, Product } from "./types";

export { imagesFor };

const byId = new Map(products.map((p) => [p.id, p]));
const bySlug = new Map(products.map((p) => [p.slug, p]));

export const getAllProducts = () => products;
export const getProductById = (id: string) => byId.get(id);
export const getProductBySlug = (slug: string) => bySlug.get(slug);

export const getCollections = () => collections;
export const getCollection = (slug: string): Collection | undefined => collections.find((c) => c.slug === slug);

const RULES: Record<string, (p: Product) => boolean> = {
  novidades: (p) => !!p.isNew,
  "drop-001": (p) => !!p.tryOn,
  masculino: (p) => p.gender !== "feminino",
  feminino: (p) => p.gender !== "masculino",
  esportivo: (p) => !!p.sport,
  calcados: (p) => p.category === "calcados" || (p.category === "esportivo" && p.type === "Tênis"),
  acessorios: (p) => p.category === "acessorios",
  promocoes: (p) => !!p.compareAt,
};

/** Regra de cada coleção (compartilhada com o backend). */
export const collectionRule = (slug: string): ((p: Product) => boolean) | undefined => RULES[slug];

export function getCollectionProducts(slug: string): Product[] {
  const rule = RULES[slug];
  return rule ? products.filter(rule) : [];
}

/** Coleção usada no breadcrumb do produto. */
export function primaryCollection(p: Product) {
  const slug = p.tryOn ? "drop-001" : p.category === "unissex" ? "masculino" : p.category;
  return collections.find((c) => c.slug === slug);
}

export function discountPct(p: Pick<Product, "price" | "compareAt">) {
  return p.compareAt ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
}

export const getBestSellers = (n = 12) => [...products].sort((a, b) => b.sold - a.sold).slice(0, n);
export const getNewArrivals = (n = 12) => products.filter((p) => p.isNew).slice(0, n);
export const getDrop = () => products.filter((p) => p.tryOn);
export const getFlashSale = (n = 10) =>
  products
    .filter((p) => p.compareAt)
    .sort((a, b) => discountPct(b) - discountPct(a))
    .slice(0, n);

/** Tipos de peça presentes numa lista, com contagem (filtros e mega menu). */
export function typesOf(list: Product[]) {
  const counts = new Map<string, number>();
  for (const p of list) counts.set(p.type, (counts.get(p.type) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

const GROUP: Record<string, "top" | "bottom" | "outer" | "shoes" | "acc"> = {
  Camisetas: "top", Camisas: "top", Moletons: "outer", Jaquetas: "outer", Tricô: "outer",
  Calças: "bottom", Tênis: "shoes", Sapatos: "shoes", Saltos: "shoes",
};
const groupOf = (p: Product) => GROUP[p.type] ?? "acc";

/** "Complete o look": uma peça de cada outro grupo, priorizando o drop e os mais vendidos. */
export function getCompleteTheLook(p: Product, n = 8): Product[] {
  const mine = groupOf(p);
  return products
    .filter((q) => q.id !== p.id && groupOf(q) !== mine && (q.gender === "unissex" || p.gender === "unissex" || q.gender === p.gender))
    .sort((a, b) => Number(!!b.tryOn) - Number(!!a.tryOn) || b.sold - a.sold)
    .slice(0, n);
}
