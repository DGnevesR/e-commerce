"use client";

import Image from "next/image";
import Link from "next/link";
import { discountPct } from "@/lib/catalog";
import { useShop, useUi } from "@/lib/store";
import type { Product } from "@/lib/types";
import { FavoriteButton } from "./FavoriteButton";
import { Price } from "./Price";

export function Badges({ p }: { p: Product }) {
  const lowStock = p.sizes.some((s) => s.stock > 0 && s.stock <= 2) && p.sizes.filter((s) => s.stock > 0).length <= 2;
  const items: { label: string; cls: string }[] = [];
  if (p.isNew) items.push({ label: "Novo", cls: "bg-ink text-white" });
  if (p.compareAt) items.push({ label: `-${discountPct(p)}%`, cls: "bg-sale text-white" });
  if (p.exclusive) items.push({ label: "Exclusivo", cls: "bg-white text-ink" });
  if (lowStock) items.push({ label: "Últimas unidades", cls: "bg-white text-sale" });
  if (!items.length) return null;
  return (
    <ul className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-1">
      {items.map((b) => (
        <li key={b.label} className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${b.cls}`}>
          {b.label}
        </li>
      ))}
    </ul>
  );
}

/** Tamanhos no hover (desktop): adiciona direto à sacola. */
function QuickAdd({ p }: { p: Product }) {
  const add = useShop((s) => s.addToCart);
  const openCart = useUi((s) => s.openCart);
  const toast = useUi((s) => s.toast);
  const available = p.sizes.filter((s) => s.stock > 0);
  if (!available.length) return null;
  return (
    <div className="absolute inset-x-3 bottom-3 z-10 hidden translate-y-2 rounded-2xl bg-white/95 p-2 opacity-0 shadow-lg backdrop-blur transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 lg:block">
      <p className="mb-1.5 px-1 text-[11px] text-ink-soft">Adicionar tamanho</p>
      <div className="flex flex-wrap gap-1">
        {p.sizes.map((s) => (
          <button
            key={s.label}
            type="button"
            disabled={!s.stock}
            onClick={() => {
              add(p.id, p.colors[0].name, s.label);
              toast({ title: "Adicionado à sacola", description: `${p.name} · ${s.label}` });
              openCart();
            }}
            className="h-8 min-w-8 rounded-full border border-line px-2 font-mono text-xs transition-colors hover:border-ink hover:bg-ink hover:text-white disabled:line-through disabled:hover:bg-transparent disabled:hover:text-ink"
            aria-label={`Adicionar ${p.name} tamanho ${s.label}`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProductCard({ p, sizes = "(min-width:1280px) 22vw, (min-width:768px) 31vw, 48vw", preload = false }: { p: Product; sizes?: string; preload?: boolean }) {
  const href = `/produto/${p.slug}`;
  const hasAlt = p.images.length > 1;
  return (
    <article className="group relative">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-studio">
        <Link href={href} className="absolute inset-0" aria-label={p.name}>
          <Image
            src={p.images[0]}
            alt={p.name}
            fill
            sizes={sizes}
            preload={preload}
            className={`object-cover mix-blend-multiply transition-[opacity,transform] duration-500 ease-soft group-hover:scale-[1.03] ${hasAlt ? "group-hover:opacity-0" : ""}`}
          />
          {hasAlt ? (
            <Image src={p.images[1]} alt="" fill sizes={sizes} className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          ) : null}
        </Link>
        <Badges p={p} />
        <FavoriteButton productId={p.id} name={p.name} className="absolute right-3 top-3 z-10" />
        <QuickAdd p={p} />
      </div>
      <div className="mt-3 space-y-1.5 px-0.5">
        {p.colors.length > 1 ? (
          <ul className="flex gap-1.5" aria-label={`${p.colors.length} cores`}>
            {p.colors.map((c) => (
              <li key={c.name} title={c.name} className="size-3 rounded-full border border-ink/20" style={{ background: c.hex }} />
            ))}
          </ul>
        ) : null}
        <h3 className="text-sm leading-snug">
          <Link href={href} className="hover:underline">
            {p.name}
          </Link>
        </h3>
        <Price price={p.price} compareAt={p.compareAt} />
      </div>
    </article>
  );
}
