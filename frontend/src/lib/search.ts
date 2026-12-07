import { collections } from "@/data/categories";
import type { Product } from "./types";

export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const stem = (t: string) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t);

function haystack(p: Product) {
  const cat = collections.find((c) => c.slug === p.category)?.name ?? "";
  return normalize([p.name, p.type, cat, ...p.colors.map((c) => c.name), ...p.tags].join(" "));
}

/** Busca simples no cliente: todas as palavras precisam aparecer; nome pesa mais. */
export function searchProducts(list: Product[], query: string): Product[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean).map(stem);
  if (!tokens.length) return [];
  return list
    .map((p) => {
      const hay = haystack(p);
      if (!tokens.every((t) => hay.includes(t))) return null;
      const name = normalize(p.name);
      const score = tokens.reduce((s, t) => s + (name.includes(t) ? 3 : 1), 0) + p.sold / 10000;
      return { p, score };
    })
    .filter((x): x is { p: Product; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

export function searchCollections(query: string) {
  const q = normalize(query);
  if (!q) return [];
  return collections.filter((c) => normalize(c.name).includes(q));
}

export const popularSearches = ["camiseta oversized", "moletom", "tênis", "vestido", "jaqueta", "boné"];
