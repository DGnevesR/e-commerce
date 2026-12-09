"use client";

import { Heart } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { spring } from "@/lib/motion";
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
      className={`press grid place-items-center rounded-full ${
        variant === "float" ? "size-9 bg-white/85 text-ink backdrop-blur hover:bg-white" : "size-12 border border-ink hover:bg-studio"
      } ${className}`}
    >
      {/* O coração "salta" com mola ao favoritar; ao desfavoritar, só assenta. */}
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={on ? "on" : "off"}
          initial={{ scale: on ? 0.3 : 0.8 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={on ? spring.pop : spring.snappy}
          className="grid place-items-center"
        >
          <Heart aria-hidden className={`size-[18px] ${on ? "fill-sale text-sale" : ""}`} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
