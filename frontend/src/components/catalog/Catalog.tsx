"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { Drawer } from "@/components/ui/Drawer";
import { btn, EmptyState } from "@/components/ui/bits";
import { discountPct, getBestSellers, typesOf } from "@/lib/catalog";
import { brl } from "@/lib/pricing";
import type { Product } from "@/lib/types";

const SORTS = {
  relevancia: "Relevância",
  novidades: "Novidades",
  vendidos: "Mais vendidos",
  "menor-preco": "Menor preço",
  "maior-preco": "Maior preço",
  desconto: "Maior desconto",
} as const;
type SortKey = keyof typeof SORTS;

const SIZE_ORDER = ["PP", "P", "M", "G", "GG", "U", "2", "4", "6", "8", "10", ...Array.from({ length: 11 }, (_, i) => String(34 + i))];
const PRICE_RANGES = [
  { label: "Até R$ 150", min: 0, max: 150 },
  { label: "R$ 150 a R$ 300", min: 150, max: 300 },
  { label: "R$ 300 a R$ 500", min: 300, max: 500 },
  { label: "Acima de R$ 500", min: 500, max: 0 },
];
const PAGE = 12;

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

export function Catalog({ products }: { products: Product[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const f = {
    tipo: list(params.get("tipo")),
    tam: list(params.get("tam")),
    cor: list(params.get("cor")),
    min: Number(params.get("min")) || 0,
    max: Number(params.get("max")) || 0,
    promo: params.get("promo") === "1",
    ordem: (params.get("ordem") as SortKey) in SORTS ? (params.get("ordem") as SortKey) : "relevancia",
  };

  const update = (changes: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      const val = Array.isArray(v) ? v.join(",") : v;
      if (val) next.set(k, val);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const toggle = (key: "tipo" | "tam" | "cor", value: string) => {
    const cur = f[key];
    update({ [key]: cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value] });
  };

  const facets = useMemo(() => {
    const sizes = new Set<string>();
    const colors = new Map<string, string>();
    for (const p of products) {
      p.sizes.forEach((s) => sizes.add(s.label));
      p.colors.forEach((c) => colors.set(c.name, c.hex));
    }
    return {
      types: typesOf(products),
      sizes: SIZE_ORDER.filter((s) => sizes.has(s)),
      colors: [...colors].map(([name, hex]) => ({ name, hex })),
    };
  }, [products]);

  const results = useMemo(() => {
    const r = products.filter(
      (p) =>
        (!f.tipo.length || f.tipo.includes(p.type)) &&
        (!f.tam.length || p.sizes.some((s) => s.stock > 0 && f.tam.includes(s.label))) &&
        (!f.cor.length || p.colors.some((c) => f.cor.includes(c.name))) &&
        (!f.min || p.price >= f.min) &&
        (!f.max || p.price <= f.max) &&
        (!f.promo || !!p.compareAt),
    );
    const sorters: Record<SortKey, (a: Product, b: Product) => number> = {
      relevancia: () => 0,
      novidades: (a, b) => Number(!!b.isNew) - Number(!!a.isNew),
      vendidos: (a, b) => b.sold - a.sold,
      "menor-preco": (a, b) => a.price - b.price,
      "maior-preco": (a, b) => b.price - a.price,
      desconto: (a, b) => discountPct(b) - discountPct(a),
    };
    return [...r].sort(sorters[f.ordem]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, params]);

  const chips = [
    ...f.tipo.map((v) => ({ label: v, clear: () => toggle("tipo", v) })),
    ...f.tam.map((v) => ({ label: `Tam. ${v}`, clear: () => toggle("tam", v) })),
    ...f.cor.map((v) => ({ label: v, clear: () => toggle("cor", v) })),
    ...(f.min || f.max ? [{ label: f.max ? `${brl(f.min)} – ${brl(f.max)}` : `Acima de ${brl(f.min)}`, clear: () => update({ min: null, max: null }) }] : []),
    ...(f.promo ? [{ label: "Em promoção", clear: () => update({ promo: null }) }] : []),
  ];
  const clearAll = () => update({ tipo: null, tam: null, cor: null, min: null, max: null, promo: null });

  const panel = (
    <div className="space-y-1 divide-y divide-line">
      {facets.types.length > 1 ? (
        <FilterGroup title="Tipo de peça">
          <ul className="space-y-1">
            {facets.types.map((t) => (
              <li key={t.name}>
                <label className="flex cursor-pointer items-center gap-3 py-1.5">
                  <input type="checkbox" checked={f.tipo.includes(t.name)} onChange={() => toggle("tipo", t.name)} className="size-4 accent-ink" />
                  <span className="flex-1">{t.name}</span>
                  <span className="font-mono text-xs text-ink-soft">{t.count}</span>
                </label>
              </li>
            ))}
          </ul>
        </FilterGroup>
      ) : null}
      <FilterGroup title="Tamanho">
        <div className="flex flex-wrap gap-2">
          {facets.sizes.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={f.tam.includes(s)}
              onClick={() => toggle("tam", s)}
              className={`h-10 min-w-10 rounded-full border px-3 font-mono text-sm transition-colors ${f.tam.includes(s) ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Cor">
        <div className="flex flex-wrap gap-2">
          {facets.colors.map((c) => (
            <button
              key={c.name}
              type="button"
              aria-pressed={f.cor.includes(c.name)}
              onClick={() => toggle("cor", c.name)}
              className={`flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3 text-sm transition-colors ${f.cor.includes(c.name) ? "border-ink bg-white" : "border-line bg-white hover:border-ink"}`}
            >
              <span className={`size-6 rounded-full border border-ink/15 ${f.cor.includes(c.name) ? "ring-2 ring-ink ring-offset-1" : ""}`} style={{ background: c.hex }} />
              {c.name}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Preço">
        <ul className="space-y-1">
          {PRICE_RANGES.map((r) => {
            const on = f.min === r.min && f.max === r.max;
            return (
              <li key={r.label}>
                <label className="flex cursor-pointer items-center gap-3 py-1.5">
                  <input type="radio" name="preco" checked={on} onChange={() => update({ min: r.min ? String(r.min) : null, max: r.max ? String(r.max) : null })} className="size-4 accent-ink" />
                  {r.label}
                </label>
              </li>
            );
          })}
        </ul>
      </FilterGroup>
      <div className="py-4">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="font-semibold">Só promoções</span>
          <input type="checkbox" role="switch" checked={f.promo} onChange={() => update({ promo: f.promo ? null : "1" })} className="size-5 accent-sale" />
        </label>
      </div>
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <aside aria-label="Filtros" className="hidden lg:block">
        <div className="sticky top-36">{panel}</div>
      </aside>

      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft" aria-live="polite">
            <strong className="font-mono text-ink">{results.length}</strong> {results.length === 1 ? "produto" : "produtos"}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setFiltersOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold lg:hidden">
              <SlidersHorizontal aria-hidden className="size-4" /> Filtrar
              {chips.length ? <span className="grid size-5 place-items-center rounded-full bg-ink font-mono text-[10px] text-white">{chips.length}</span> : null}
            </button>
            <label className="flex items-center gap-2 text-sm">
              <span className="hidden sm:inline">Ordenar por</span>
              <select value={f.ordem} onChange={(e) => update({ ordem: e.target.value === "relevancia" ? null : e.target.value })} className="h-10 rounded-full border border-line bg-white px-4 text-sm font-semibold outline-none focus:border-ink">
                {Object.entries(SORTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {chips.length ? (
          <ul className="mb-6 flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
            {chips.map((c) => (
              <li key={c.label}>
                <button type="button" onClick={c.clear} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink pl-3 pr-2 text-sm text-white" aria-label={`Remover filtro ${c.label}`}>
                  {c.label} <X aria-hidden className="size-3.5" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={clearAll} className="px-2 text-sm underline underline-offset-4">
                Limpar tudo
              </button>
            </li>
          </ul>
        ) : null}

        {results.length ? (
          <Grid key={params.toString()} items={results} />
        ) : (
          <>
            <EmptyState
              icon={<SlidersHorizontal aria-hidden className="size-7" />}
              title="Nada por aqui"
              text="Nenhuma peça combina com esses filtros. Tente tirar algum."
              action={
                <button type="button" onClick={clearAll} className={btn.primary}>
                  Limpar filtros
                </button>
              }
            />
            <h2 className="display mb-6 text-2xl">Talvez você goste</h2>
            <Grid items={getBestSellers(4)} />
          </>
        )}
      </div>

      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filtrar"
        footer={
          <div className="flex gap-3">
            <button type="button" onClick={clearAll} className={`${btn.secondary} flex-1`}>
              Limpar
            </button>
            <button type="button" onClick={() => setFiltersOpen(false)} className={`${btn.primary} flex-1`}>
              Ver {results.length}
            </button>
          </div>
        }
      >
        <div className="px-5">{panel}</div>
      </Drawer>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="group py-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between pb-3 font-semibold">
        {title}
        <span aria-hidden className="font-mono text-ink-soft transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      {children}
    </details>
  );
}

function Grid({ items }: { items: Product[] }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
        {items.slice(0, shown).map((p, i) => (
          <li key={p.id}>
            <ProductCard p={p} preload={i < 4} />
          </li>
        ))}
      </ul>
      {shown < items.length ? (
        <div className="mt-12 flex flex-col items-center gap-3">
          <p className="text-sm text-ink-soft">
            Mostrando {shown} de {items.length}
          </p>
          <div className="h-1 w-48 overflow-hidden rounded-full bg-studio-deep">
            <div className="h-full origin-left bg-ink" style={{ transform: `scaleX(${shown / items.length})` }} />
          </div>
          <button type="button" onClick={() => setShown((s) => s + PAGE)} className={btn.secondary}>
            Carregar mais
          </button>
        </div>
      ) : null}
    </>
  );
}
