"use client";

import { useEffect } from "react";
import { getProductById } from "@/lib/catalog";
import { useShop, useShopHydrated } from "@/lib/store";
import type { Product } from "@/lib/types";
import { ProductRail } from "./ProductRail";

/** Registra a visita (alimenta "Baseado no seu gosto" e "Vistos recentemente"). */
export function TrackView({ id }: { id: string }) {
  const hydrated = useShopHydrated();
  const addRecent = useShop((s) => s.addRecent);
  useEffect(() => {
    if (hydrated) addRecent(id);
  }, [hydrated, id, addRecent]);
  return null;
}

export function RecentlyViewed({ exclude }: { exclude?: string }) {
  const hydrated = useShopHydrated();
  const recent = useShop((s) => s.recent);
  const items = hydrated
    ? recent
        .filter((id) => id !== exclude)
        .map(getProductById)
        .filter((p): p is Product => !!p)
    : [];
  return <ProductRail title="Vistos recentemente" products={items} />;
}
