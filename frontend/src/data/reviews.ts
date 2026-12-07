import type { Product, Review } from "@/lib/types";

/* Avaliações de EXEMPLO para desenhar a interface. No backend virão da API. */
const POOL: Omit<Review, "size">[] = [
  { author: "Camila R.", city: "São Paulo, SP", date: "28/11/2026", rating: 5, fit: "Veste bem", text: "Tecido grosso e caimento perfeito. Já lavei várias vezes e não perdeu a forma." },
  { author: "Lucas M.", city: "Belo Horizonte, MG", date: "21/11/2026", rating: 5, fit: "Grande", text: "Modelagem mais ampla, como eu queria. Se prefere justo, peça um número menor." },
  { author: "Beatriz S.", city: "Recife, PE", date: "14/11/2026", rating: 4, fit: "Veste bem", text: "Cor igual à da foto. Chegou antes do prazo e bem embalado." },
  { author: "Rafael T.", city: "Curitiba, PR", date: "09/11/2026", rating: 5, fit: "Veste bem", text: "Acabamento muito bom, costuras firmes. Comprei a segunda cor." },
  { author: "Juliana P.", city: "Porto Alegre, RS", date: "02/11/2026", rating: 4, fit: "Pequeno", text: "Gostei muito, mas veste um pouco justo. Troquei pelo tamanho acima sem custo." },
  { author: "Diego A.", city: "Salvador, BA", date: "27/10/2026", rating: 5, fit: "Veste bem", text: "Confortável o dia inteiro. Vale o preço." },
];

export function getReviews(p: Product): Review[] {
  const n = Number(p.id);
  const sizes = p.sizes.filter((s) => s.stock > 0).map((s) => s.label);
  return [0, 1, 2].map((k) => {
    const r = POOL[(n + k * 2) % POOL.length];
    return { ...r, size: sizes[(n + k) % Math.max(1, sizes.length)] ?? "U" };
  });
}

/** Distribuição 5★…1★ coerente com a média do produto. */
export function ratingBreakdown(p: Product) {
  const five = Math.round(p.reviewCount * (p.rating - 4) * 0.9);
  const four = Math.round((p.reviewCount - five) * 0.75);
  const rest = p.reviewCount - five - four;
  const three = Math.ceil(rest * 0.6);
  const two = Math.ceil((rest - three) * 0.6);
  return [five, four, three, two, Math.max(0, rest - three - two)];
}
