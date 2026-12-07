"use client";

import { Check, Search, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { btn } from "@/components/ui/bits";
import { getAllProducts, getProductById } from "@/lib/catalog";
import { brl } from "@/lib/pricing";
import { normalize } from "@/lib/search";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import type { LookLayer, Product } from "@/lib/types";

const LAYERS: { id: LookLayer; label: string }[] = [
  { id: "accessory", label: "Acessório" },
  { id: "outer", label: "Terceira peça" },
  { id: "top", label: "Parte de cima" },
  { id: "dress", label: "Vestido / conjunto" },
  { id: "bottom", label: "Parte de baixo" },
  { id: "shoes", label: "Calçado" },
];
/** Altura de cada camada no provador (empilhadas de cima para baixo). */
const STAGE_H: Record<LookLayer, string> = { accessory: "h-16", outer: "h-40", top: "h-36", dress: "h-64", bottom: "h-44", shoes: "h-20" };

const ITEMS = getAllProducts().filter((p) => p.category !== "infantil");

export function OutfitBuilder() {
  const [q, setQ] = useState("");
  const [layer, setLayer] = useState<LookLayer | "all">("all");
  const [picked, setPicked] = useState<Partial<Record<LookLayer, string>>>({});
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const hydrated = useShopHydrated();
  const looks = useShop((s) => s.looks);
  const saveLook = useShop((s) => s.saveLook);
  const removeLook = useShop((s) => s.removeLook);
  const add = useShop((s) => s.addToCart);
  const openCart = useUi((s) => s.openCart);
  const toast = useUi((s) => s.toast);

  const term = normalize(q);
  const visible = ITEMS.filter((p) => (layer === "all" || p.layer === layer) && (!term || normalize(`${p.name} ${p.type}`).includes(term)));
  const selected = LAYERS.map((l) => (picked[l.id] ? getProductById(picked[l.id]!) : undefined)).filter((p): p is Product => !!p);
  const total = selected.reduce((s, p) => s + p.price, 0);

  const toggle = (p: Product) =>
    setPicked((cur) => {
      const next = { ...cur };
      if (next[p.layer] === p.id) {
        delete next[p.layer];
        return next;
      }
      next[p.layer] = p.id;
      // Vestido/conjunto ocupa cima + baixo.
      if (p.layer === "dress") {
        delete next.top;
        delete next.bottom;
      }
      if (p.layer === "top" || p.layer === "bottom") delete next.dress;
      return next;
    });

  const sizeOf = (p: Product) => sizes[p.id] ?? p.sizes.find((s) => s.stock > 0)?.label ?? "";

  const buyAll = () => {
    selected.forEach((p) => add(p.id, p.colors[0].name, sizeOf(p)));
    toast({ title: `${selected.length} peças na sacola`, description: `Look completo por ${brl(total)}` });
    openCart();
  };

  const load = (ids: string[]) => {
    const next: Partial<Record<LookLayer, string>> = {};
    ids.forEach((id) => {
      const p = getProductById(id);
      if (p) next[p.layer] = p.id;
    });
    setPicked(next);
  };

  return (
    <div className="container-site py-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-sm">DROP 001 — PEÇAS + CAMADAS</p>
          <h1 className="display mt-2 text-5xl sm:text-7xl">Monte seu look</h1>
        </div>
        <p className="max-w-sm text-ink-soft">Escolha uma peça por camada, veja o conjunto no provador e leve tudo de uma vez.</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Peças */}
        <section aria-label="Peças" className="rounded-3xl bg-white p-4 sm:p-6 lg:col-span-7">
          <label className="flex h-12 items-center gap-3 border-2 border-ink px-4">
            <Search aria-hidden className="size-5" />
            <span className="sr-only">Buscar peças</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="BUSCAR PEÇAS..." className="h-full flex-1 bg-transparent font-mono uppercase outline-none placeholder:text-ink-soft" />
          </label>
          <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {[{ id: "all" as const, label: "Todas" }, ...LAYERS].map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={layer === l.id}
                onClick={() => setLayer(l.id)}
                className={`h-9 shrink-0 rounded-full border px-4 text-sm transition-colors ${layer === l.id ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <ul className="mt-5 grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
            {visible.map((p) => {
              const on = picked[p.layer] === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${p.name}, ${brl(p.price)}`}
                    onClick={() => toggle(p)}
                    className={`group relative block w-full overflow-hidden rounded-xl bg-studio text-left ring-offset-2 transition-shadow ${on ? "ring-2 ring-ink" : "hover:ring-1 hover:ring-line"}`}
                  >
                    <span className="relative block aspect-square">
                      <Image src={p.images[0]} alt="" fill sizes="(min-width:1024px) 18vw, 45vw" className="object-cover mix-blend-multiply" />
                    </span>
                    <span className="block truncate px-2.5 py-2 font-mono text-[11px] lowercase">{p.name}</span>
                    {on ? (
                      <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-ink text-white">
                        <Check aria-hidden className="size-4" />
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Provador */}
        <section aria-label="Provador" className="lg:col-span-5">
          <div className="lg:sticky lg:top-36">
            <div className="relative flex min-h-[460px] flex-col items-center justify-end overflow-hidden rounded-3xl bg-gradient-to-b from-studio to-studio-deep px-6 pb-10 pt-8">
              {selected.length ? (
                <ul className="relative z-10 flex w-full flex-col items-center">
                  {selected.map((p, k) => (
                    <li key={p.id} className={`relative w-44 animate-fade-in ${STAGE_H[p.layer]} ${k ? "-mt-3" : ""}`}>
                      <Image src={p.images[0]} alt={p.name} fill sizes="180px" className="rounded-xl object-cover mix-blend-multiply" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="relative z-10 mb-24 max-w-[16rem] text-center text-ink-soft">Seu provador está vazio. Escolha as peças ao lado.</p>
              )}
              <div aria-hidden className="absolute bottom-4 h-12 w-64 rounded-[50%] bg-white/70 shadow-[0_10px_30px_rgb(0_0_0/0.08)]" />
            </div>

            {selected.length ? (
              <div className="mt-4 space-y-3 rounded-3xl bg-white p-5">
                <ul className="divide-y divide-line">
                  {selected.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.sizes.length > 1 ? (
                        <select
                          aria-label={`Tamanho de ${p.name}`}
                          value={sizeOf(p)}
                          onChange={(e) => setSizes((s) => ({ ...s, [p.id]: e.target.value }))}
                          className="h-8 rounded-full border border-line bg-white px-2 font-mono text-xs"
                        >
                          {p.sizes.map((s) => (
                            <option key={s.label} value={s.label} disabled={!s.stock}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      ) : null}
                      <span className="w-24 text-right">{brl(p.price)}</span>
                      <button type="button" onClick={() => toggle(p)} aria-label={`Tirar ${p.name}`} className="rounded-full p-1 hover:bg-studio">
                        <X aria-hidden className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="flex items-baseline justify-between border-t border-line pt-3">
                  <span>Total do look</span>
                  <strong className="text-xl">{brl(total)}</strong>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      saveLook({ id: String(Date.now()), name: `Look ${looks.length + 1}`, productIds: selected.map((p) => p.id) });
                      toast({ title: "Look salvo" });
                    }}
                    className={`${btn.secondary} flex-1`}
                  >
                    Salvar look
                  </button>
                  <button type="button" onClick={buyAll} className={`${btn.primary} flex-[2]`}>
                    Comprar o look
                  </button>
                </div>
              </div>
            ) : null}

            {hydrated && looks.length ? (
              <div className="mt-4">
                <h2 className="mb-2 text-sm font-semibold">Looks salvos</h2>
                <ul className="flex flex-wrap gap-2">
                  {looks.map((l) => (
                    <li key={l.id} className="flex h-9 items-center rounded-full border border-line bg-white pl-4 text-sm">
                      <button type="button" onClick={() => load(l.productIds)} className="hover:underline">
                        {l.name} <span className="font-mono text-xs text-ink-soft">({l.productIds.length})</span>
                      </button>
                      <button type="button" onClick={() => removeLook(l.id)} aria-label={`Apagar ${l.name}`} className="ml-1 rounded-full p-2 hover:bg-studio">
                        <X aria-hidden className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
