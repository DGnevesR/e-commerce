"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Badges } from "./ProductCard";
import type { Product } from "@/lib/types";

/** Galeria: miniaturas no desktop, deslizar no celular. A última vista é um zoom de detalhe. */
export function Gallery({ p }: { p: Product }) {
  const views = [...p.images.map((src) => ({ src, zoom: false })), { src: p.images[0], zoom: true }];
  const [active, setActive] = useState(0);
  const track = useRef<HTMLUListElement>(null);

  const goTo = (i: number) => {
    setActive(i);
    const el = track.current?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  };

  return (
    <div className="lg:grid lg:grid-cols-[88px_minmax(0,1fr)] lg:gap-4">
      <ul className="hidden flex-col gap-3 lg:flex" aria-label="Miniaturas">
        {views.map((v, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ver imagem ${i + 1}`}
              aria-current={i === active}
              className={`relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-studio ring-offset-2 transition-shadow ${i === active ? "ring-2 ring-ink" : "hover:ring-1 hover:ring-line"}`}
            >
              <Image src={v.src} alt="" fill sizes="88px" className={`object-cover mix-blend-multiply ${v.zoom ? "scale-[1.8]" : ""}`} />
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
            <li key={i} className="relative aspect-[3/4] w-full shrink-0 snap-start overflow-hidden bg-studio">
              <Image
                src={v.src}
                alt={v.zoom ? `${p.name} — detalhe do tecido` : `${p.name} — foto ${i + 1}`}
                fill
                preload={i === 0}
                sizes="(min-width:1024px) 50vw, 100vw"
                className={`object-cover mix-blend-multiply ${v.zoom ? "scale-[1.8]" : ""}`}
              />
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
