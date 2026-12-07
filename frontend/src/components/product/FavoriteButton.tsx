"use client";

import { Heart } from "lucide-react";
import { useShop, useShopHydrated, useUi } from "@/lib/store";

export function FavoriteButton({ productId, name, className = "", variant = "float" }: { productId: string; name: string; className?: string; variant?: "float" | "outline" }) {
  const hydrated = useShopHydrated();
  const isFav = useShop((s) => s.favorites.includes(productId));
  const toggle = useShop((s) => s.toggleFavorite);
  const toast = useUi((s) => s.toast);
  const on = hydrated && isFav;

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remover ${name} dos favoritos` : `Favoritar ${name}`}
      onClick={() => {
        const added = toggle(productId);
        toast(added ? { title: "Salvo nos favoritos", href: "/favoritos", hrefLabel: "Ver favoritos" } : { title: "Removido dos favoritos" });
      }}
      className={`grid place-items-center rounded-full transition-[background-color,transform] duration-200 active:scale-90 ${
        variant === "float" ? "size-9 bg-white/85 backdrop-blur hover:bg-white" : "size-12 border border-ink hover:bg-studio"
      } ${className}`}
    >
      <Heart aria-hidden className={`size-[18px] transition-transform duration-200 ${on ? "scale-110 fill-sale text-sale" : ""}`} />
    </button>
  );
}
