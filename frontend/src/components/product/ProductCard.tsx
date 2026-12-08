"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { discountPct, imagesFor } from "@/lib/catalog";
import { spring } from "@/lib/motion";
import { useShop, useUi } from "@/lib/store";
import type { Product } from "@/lib/types";
import { FavoriteButton } from "./FavoriteButton";
import { Price } from "./Price";

export const isCutout = (src: string) => src.startsWith("/");

export function Badges({ p }: { p: Product }) {
  const available = p.sizes.filter((s) => s.stock > 0);
  const lowStock = available.length <= 2 && available.some((s) => s.stock <= 2);
  const items: { label: string; cls: string }[] = [];
  if (p.isNew) items.push({ label: "Novo", cls: "bg-ink text-white" });
  if (p.compareAt) items.push({ label: `-${discountPct(p)}%`, cls: "bg-sale text-white" });
  if (p.tryOn) items.push({ label: "Provador 3D", cls: "bg-white text-ink" });
  else if (p.exclusive) items.push({ label: "Exclusivo", cls: "bg-white text-ink" });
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

/** Tamanhos no hover (desktop): adiciona direto à sacola, com a imagem voando até ela. */
function QuickAdd({ p, color }: { p: Product; color: string }) {
  const add = useShop((s) => s.addToCart);
  const addedToBag = useUi((s) => s.addedToBag);
  if (!p.sizes.some((s) => s.stock > 0)) return null;
  return (
    <div className="absolute inset-x-3 bottom-3 z-10 hidden translate-y-3 rounded-2xl bg-white/95 p-2 opacity-0 shadow-lg backdrop-blur transition-[opacity,transform] duration-300 ease-soft group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 lg:block">
      <p className="mb-1.5 px-1 text-[11px] text-ink-soft">Adicionar tamanho</p>
      <div className="flex flex-wrap gap-1">
        {p.sizes.map((s) => (
          <button
            key={s.label}
            type="button"
            disabled={!s.stock}
            onClick={(e) => {
              add(p.id, color, s.label);
              addedToBag({
                title: "Adicionado à sacola",
                description: `${p.name} · ${color} · ${s.label}`,
                src: imagesFor(p, color)[0],
                from: e.currentTarget.closest("[data-product-media]"),
              });
            }}
            className="press h-8 min-w-8 rounded-full border border-line px-2 font-mono text-xs hover:border-ink hover:bg-ink hover:text-white disabled:line-through disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink"
            aria-label={`Adicionar ${p.name} tamanho ${s.label}`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Shot({ src, alt, sizes, preload, className = "" }: { src: string; alt: string; sizes: string; preload?: boolean; className?: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      className={`${isCutout(src) ? "object-contain p-[9%] drop-shadow-[0_22px_18px_rgb(0_0_0/0.16)]" : "object-cover mix-blend-multiply"} transition-[opacity,transform] duration-500 ease-soft ${className}`}
    />
  );
}

export function ProductCard({ p, sizes = "(min-width:1280px) 22vw, (min-width:768px) 31vw, 48vw", preload = false, index = 0 }: { p: Product; sizes?: string; preload?: boolean; index?: number }) {
  const href = `/produto/${p.slug}`;
  const [color, setColor] = useState(p.colors[0].name);
  const main = imagesFor(p, color)[0];
  // Hover: 2ª foto do produto ou a próxima cor.
  const alt = p.images[1] ?? (p.colors.length > 1 ? imagesFor(p, p.colors[(p.colors.findIndex((c) => c.name === color) + 1) % p.colors.length].name)[0] : undefined);

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ ...spring.ui, delay: Math.min(index, 8) * 0.04 }}
      className="group relative"
    >
      <div data-product-media className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-gradient-to-b from-studio to-studio-deep">
        <Link href={`${href}${color !== p.colors[0].name ? `?cor=${encodeURIComponent(color)}` : ""}`} className="absolute inset-0" aria-label={p.name}>
          <Shot src={main} alt={p.name} sizes={sizes} preload={preload} className={`group-hover:scale-[1.04] ${alt ? "group-hover:opacity-0" : ""}`} />
          {alt ? <Shot src={alt} alt="" sizes={sizes} className="scale-[0.98] opacity-0 group-hover:scale-100 group-hover:opacity-100" /> : null}
        </Link>
        <Badges p={p} />
        <FavoriteButton productId={p.id} name={p.name} className="absolute right-3 top-3 z-10" />
        <QuickAdd p={p} color={color} />
      </div>
      <div className="mt-3 space-y-1.5 px-0.5">
        {p.colors.length > 1 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={`${p.colors.length} cores`}>
            {p.colors.map((c) => (
              <li key={c.name}>
                <button
                  type="button"
                  title={c.name}
                  aria-label={`Ver ${p.name} na cor ${c.name}`}
                  aria-pressed={color === c.name}
                  onMouseEnter={() => setColor(c.name)}
                  onFocus={() => setColor(c.name)}
                  onClick={() => setColor(c.name)}
                  className={`block size-4 rounded-full border border-ink/20 ring-offset-1 transition-shadow ${color === c.name ? "ring-1 ring-ink" : ""}`}
                  style={{ background: c.hex }}
                />
              </li>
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
    </motion.article>
  );
}
