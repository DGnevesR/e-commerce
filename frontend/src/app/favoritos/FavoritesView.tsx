"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductRail } from "@/components/product/ProductRail";
import { btn, Breadcrumbs, EmptyState } from "@/components/ui/bits";
import { getBestSellers, getProductById } from "@/lib/catalog";
import { useShop, useShopHydrated } from "@/lib/store";
import type { Product } from "@/lib/types";

export function FavoritesView() {
  const hydrated = useShopHydrated();
  const ids = useShop((s) => s.favorites);
  const items = ids.map(getProductById).filter((p): p is Product => !!p);

  return (
    <div className="flex flex-col gap-24">
      <div className="container-site">
        <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Favoritos" }]} />
        <div className="mb-8 flex items-end justify-between gap-4">
          <h1 className="display text-4xl sm:text-6xl">Favoritos</h1>
          {hydrated && items.length ? <p className="font-mono text-sm text-ink-soft">{items.length} peças</p> : null}
        </div>
        {!hydrated ? (
          <div className="min-h-[40vh]" aria-busy="true" />
        ) : items.length ? (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
            {items.map((p) => (
              <li key={p.id}>
                <ProductCard p={p} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<Heart aria-hidden className="size-7" />}
            title="Nada salvo ainda"
            text="Toque no coração das peças que você curtir. Elas ficam aqui e ajudam a gente a recomendar seu estilo."
            action={
              <Link href="/categoria/novidades" className={btn.primary}>
                Explorar novidades
              </Link>
            }
          />
        )}
      </div>
      {hydrated && !items.length ? <ProductRail title="Mais vendidos" products={getBestSellers(10)} /> : null}
    </div>
  );
}
