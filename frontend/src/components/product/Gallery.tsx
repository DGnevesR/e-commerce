"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { Badges } from "./ProductCard";
import type { Product } from "@/lib/types";

const isCutout = (src: string) => src.startsWith("/");

/**
 * Galeria: miniaturas no desktop, deslizar no celular, lupa ao passar o mouse.
 * Recortes aparecem sobre o cinza de estúdio com sombra; a última vista é um detalhe.
 */
export function Gallery({ p, images }: { p: Product; images: string[] }) {
  const views = [...images.map((src) => ({ src, zoom: false })), { src: images[0], zoom: true }];
  const [active, setActive] = useState(0);
  const [lens, setLens] = useState<{ x: number; y: number } | null>(null);
  const track = useRef<HTMLUListElement>(null);

  const goTo = (i: number) => {
    setActive(i);
    const el = track.current?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  };
  const onMove = (e: PointerEvent<HTMLLIElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    setLens({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div className="lg:grid lg:grid-cols-[88px_minmax(0,1fr)] lg:gap-4">
      <ul className="hidden flex-col gap-3 lg:flex" aria-label="Miniaturas">
        {views.map((v, i) => (
          <li key={`${v.src}-${i}`}>
            <button
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ver imagem ${i + 1}`}
              aria-current={i === active}
              className={`relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-studio ring-offset-2 transition-shadow ${i === active ? "ring-2 ring-ink" : "hover:ring-1 hover:ring-line"}`}
            >
              <Image src={v.src} alt="" fill sizes="88px" className={`${isCutout(v.src) ? "object-contain p-1.5" : "object-cover mix-blend-multiply"} ${v.zoom ? "scale-[1.8]" : ""}`} />
            </button>
          </li>
        ))}
      </ul>

      <div className="relative">
        <ul
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== active) setActive(i);
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-3xl lg:overflow-hidden"
        >
          {views.map((v, i) => (
            <li
              key={`${v.src}-${i}`}
              onPointerMove={onMove}
              onPointerLeave={() => setLens(null)}
              className="relative aspect-[3/4] w-full shrink-0 cursor-zoom-in snap-start overflow-hidden bg-gradient-to-b from-studio to-studio-deep"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={v.src}
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -24 }}
                  transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}
                  className={`absolute ${isCutout(v.src) ? "inset-[7%]" : "inset-0"}`}
                  style={lens && i === active ? { transformOrigin: `${lens.x}% ${lens.y}%` } : undefined}
                >
                  <Image
                    src={v.src}
                    alt={v.zoom ? `${p.name} — detalhe` : `${p.name} — foto ${i + 1}`}
                    fill
                    preload={i === 0}
                    sizes="(min-width:1024px) 50vw, 100vw"
                    className={`transition-transform duration-300 ${isCutout(v.src) ? "object-contain drop-shadow-[0_30px_30px_rgb(0_0_0/0.18)]" : "object-cover mix-blend-multiply"} ${v.zoom ? "scale-[1.8]" : ""} ${lens && i === active ? "scale-[1.9]" : ""}`}
                    style={lens && i === active ? { transformOrigin: `${lens.x}% ${lens.y}%` } : undefined}
                  />
                </motion.div>
              </AnimatePresence>
            </li>
          ))}
        </ul>
        <Badges p={p} />
        <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5 lg:hidden" aria-hidden>
          {views.map((_, i) => (
            <span key={i} className={`h-1 rounded-full transition-[width,background-color] duration-300 ${i === active ? "w-6 bg-ink" : "w-3 bg-ink/30"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
