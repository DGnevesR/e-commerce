import type { Product } from "./types";

/**
 * "Baseado no seu gosto": pontua cada produto pela afinidade com o que a
 * pessoa favoritou, visitou e colocou na sacola (categoria, tipo e tags).
 */
export function recommend(
  all: Product[],
  signals: { favorites: string[]; recent: string[]; cart: string[] },
  n = 12,
): Product[] {
  const weights = new Map<string, number>();
  const bump = (key: string, w: number) => weights.set(key, (weights.get(key) ?? 0) + w);
  const seen = new Set([...signals.favorites, ...signals.cart]);

  const feed = (ids: string[], w: number) => {
    for (const id of ids) {
      const p = all.find((x) => x.id === id);
      if (!p) continue;
      bump(`c:${p.category}`, w);
      bump(`t:${p.type}`, w * 1.5);
      for (const tag of p.tags) bump(`g:${tag}`, w * 0.5);
    }
  };
  feed(signals.favorites, 3);
  feed(signals.cart, 2);
  feed(signals.recent, 1);
  if (!weights.size) return [];

  return all
    .filter((p) => !seen.has(p.id))
    .map((p) => {
      let score = (weights.get(`c:${p.category}`) ?? 0) + (weights.get(`t:${p.type}`) ?? 0);
      for (const tag of p.tags) score += weights.get(`g:${tag}`) ?? 0;
      return { p, score: score + p.sold / 10000 };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.p);
}
