"use client";

import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import type { Product } from "@/lib/types";
import { ProductCard } from "./ProductCard";

/** Trilho horizontal com rolagem por arrasto/scroll e setas no desktop. */
export function ProductRail({
  title,
  kicker,
  products,
  href,
  extra,
  dark = false,
}: {
  title: string;
  kicker?: string;
  products: Product[];
  href?: string;
  extra?: ReactNode;
  dark?: boolean;
}) {
  const track = useRef<HTMLUListElement>(null);
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.85, behavior: "smooth" });
  if (!products.length) return null;
  const arrow = `hidden size-10 place-items-center rounded-full border transition-colors md:grid ${
    dark ? "border-white/40 hover:bg-white hover:text-ink" : "border-line hover:border-ink hover:bg-ink hover:text-white"
  }`;

  return (
    <section aria-label={title} className="container-site">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          {kicker ? <p className={`mb-2 font-mono text-xs ${dark ? "text-white/60" : "text-ink-soft"}`}>{kicker}</p> : null}
          <h2 className="display text-3xl sm:text-4xl">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          {extra}
          {href ? (
            <Link href={href} className="mr-2 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
              Ver tudo <ArrowRight aria-hidden className="size-4" />
            </Link>
          ) : null}
          <button type="button" onClick={() => scroll(-1)} aria-label="Anteriores" className={arrow}>
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Próximos" className={arrow}>
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      </div>
      <ul ref={track} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 md:-mx-2 md:gap-5 md:px-2">
        {products.map((p) => (
          <li key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23%] xl:w-[19%]">
            <ProductCard p={p} sizes="(min-width:1280px) 19vw, (min-width:1024px) 23vw, (min-width:640px) 31vw, 46vw" />
          </li>
        ))}
      </ul>
    </section>
  );
}
