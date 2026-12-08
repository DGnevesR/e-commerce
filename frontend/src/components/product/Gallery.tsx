"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { Badges } from "./ProductCard";
import { spring } from "@/lib/motion";
import type { Product } from "@/lib/types";

const isCutout = (src: string) => src.startsWith("/");

type View = { src: string; zoom: boolean; origin?: string };

/** Vistas de detalhe: estampa e barra nos recortes; centro do produto nas fotos. */
function detailViews(images: string[]): View[] {
  const first = images[0];
  if (isCutout(first)) return [{ src: first, zoom: true, origin: "50% 30%" }, { src: first, zoom: true, origin: "50% 92%" }];
  const last = images[images.length - 1];
  return [{ src: first, zoom: true, origin: "50% 50%" }, ...(images.length > 1 ? [{ src: last, zoom: true, origin: "50% 40%" }] : [])];
}

/**
 * Galeria: miniaturas no desktop, deslizar no celular, lupa ao passar o mouse.
 * Recortes aparecem sobre o cinza de estúdio com sombra; as últimas vistas são detalhes.
 * No desktop a foto principal tem altura limitada à tela (não domina a página).
 */
export function Gallery({ p, images }: { p: Product; images: string[] }) {
  const views: View[] = [...images.map((src) => ({ src, zoom: false })), ...detailViews(images)];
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
    <div className="lg:sticky lg:top-36 lg:grid lg:grid-cols-[72px_minmax(0,1fr)] lg:gap-4">
      <ul className="hidden flex-col gap-3 lg:flex" aria-label="Miniaturas">
        {views.map((v, i) => (
          <li key={`${v.src}-${i}`}>
            <button
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ver imagem ${i + 1}`}
              aria-current={i === active}
              className="press relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-studio"
            >
              <Image src={v.src} alt="" fill sizes="72px" className={`${isCutout(v.src) ? "object-contain p-1.5" : "object-cover mix-blend-multiply"} ${v.zoom ? "scale-[1.8]" : ""}`} style={v.origin ? { transformOrigin: v.origin } : undefined} />
              {/* A moldura desliza de uma miniatura para a outra. */}
              {i === active ? <motion.span layoutId={`thumb-${p.id}`} transition={spring.snappy} className="absolute inset-0 rounded-xl border-2 border-ink" /> : null}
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
              data-product-media={i === active ? "" : undefined}
              className="relative aspect-[3/4] w-full shrink-0 cursor-zoom-in snap-start lg:aspect-auto lg:h-[min(calc(100vh-11rem),680px)] overflow-hidden bg-gradient-to-b from-studio to-studio-deep"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={v.src}
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -24 }}
                  transition={spring.ui}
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
                    style={lens && i === active ? { transformOrigin: `${lens.x}% ${lens.y}%` } : v.origin ? { transformOrigin: v.origin } : undefined}
                  />
                </motion.div>
              </AnimatePresence>
            </li>
          ))}
        </ul>
        <Badges p={p} />
        <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5 lg:hidden" aria-hidden>
          {views.map((_, i) => (
            <span key={i} className={`h-1 rounded-full transition-[width,background-color] duration-300 ease-soft ${i === active ? "w-6 bg-ink" : "w-3 bg-ink/30"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
