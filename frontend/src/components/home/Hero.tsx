"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/bits";
import garments from "@/data/garments.json";
import { getDrop, imagesFor } from "@/lib/catalog";
import { useReducedMotion } from "@/lib/hooks";
import { brl } from "@/lib/pricing";

const DROP = getDrop();
/** Todas as peças vêm da mesma foto: a proporção entre elas é real. */
const W = (id: keyof typeof garments) => garments[id].width;
const ease = [0.32, 0.72, 0, 1] as const; // curva das sheets do iOS

function Hanger() {
  return (
    <svg viewBox="0 0 40 46" className="mx-auto h-9 w-8 text-ink/80 sm:h-12 sm:w-10" aria-hidden>
      <path d="M20 44 V30 M20 30 C20 20 12 22 12 14 C12 8 16 4 20 4 C24 4 27 7 27 11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Hero() {
  const reduced = useReducedMotion();
  const [shade, setShade] = useState(0);
  const [hover, setHover] = useState<string | null>(null);

  // Troca as cores das peças em sequência (mostra as variações do drop).
  useEffect(() => {
    if (reduced || hover) return;
    const t = setInterval(() => setShade((v) => v + 1), 3200);
    return () => clearInterval(t);
  }, [reduced, hover]);

  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-[radial-gradient(ellipse_at_50%_20%,var(--color-white),var(--color-studio)_55%,var(--color-studio-deep))]">
      {/* Cantos em mono, como nos pôsteres de drop. */}
      <div className="container-site relative z-20 flex justify-between pt-6 font-mono text-[11px] uppercase sm:text-xs">
        <p>
          Lançamento
          <br />
          limitado
        </p>
        <p className="text-right">
          Drop 001
          <br />
          Dez 2026
        </p>
      </div>

      {/* Palavra gigante atrás das roupas. */}
      <p aria-hidden className="display pointer-events-none absolute inset-x-0 top-[24%] z-0 select-none text-center text-[clamp(4.5rem,19vw,17rem)] text-white [text-shadow:0_2px_30px_rgb(0_0_0/0.06)]">
        <motion.span initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }} className="inline-block">
          Nova era
        </motion.span>
      </p>

      {/* Arara com as peças. */}
      <div className="container-site relative z-10 mt-6 sm:mt-10">
        <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.9, ease }} className="mx-auto h-[5px] max-w-5xl origin-left rounded-full bg-gradient-to-b from-ink/60 via-ink to-ink/70 shadow-[0_2px_4px_rgb(0_0_0/0.25)]" />
        <ul className="mx-auto -mt-[3px] flex max-w-5xl items-start justify-center gap-[2.5%]">
          {DROP.map((p, i) => {
            const id = p.tryOn!;
            const color = p.colors[(shade + i) % p.colors.length];
            return (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: -60 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease, delay: 0.35 + i * 0.12 }}
                style={{ width: `${(W(id) / 1270) * 100}%` }}
                className="relative"
                onMouseEnter={() => setHover(p.id)}
                onMouseLeave={() => setHover(null)}
              >
                <Link href={`/produto/${p.slug}`} className="group block origin-top animate-sway" style={{ animationDelay: `${i * -1.3}s` }} aria-label={`${p.name}, ${color.name}`}>
                  <Hanger />
                  <div className="relative -mt-1 transition-transform duration-500 ease-soft group-hover:-translate-y-3" style={{ aspectRatio: `${W(id)} / ${garments[id].height}` }}>
                    <AnimatePresence initial={false}>
                      <motion.span key={color.name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }} className="absolute inset-0">
                        <Image src={imagesFor(p, color.name)[0]} alt="" fill preload={i < 2} sizes="(min-width:1024px) 22vw, 24vw" className="object-contain" />
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <span className="pointer-events-none absolute left-1/2 top-[45%] hidden -translate-x-1/2 translate-y-2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs text-white opacity-0 shadow-lg transition-[opacity,transform] duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:block">
                    {p.name.split(" ").slice(0, 2).join(" ")} · {brl(p.price)}
                  </span>
                </Link>
                {/* Sombra no "chão", como na foto de estúdio. */}
                <span aria-hidden className="absolute -bottom-10 left-[10%] h-4 w-[80%] rounded-[50%] bg-ink/25 blur-md sm:-bottom-16 sm:h-6" />
              </motion.li>
            );
          })}
        </ul>
      </div>

      <div className="container-site relative z-20 flex flex-col items-center pb-12 pt-20 text-center sm:pt-28">
        <h1 id="hero-title" className="display max-w-3xl text-3xl sm:text-5xl">
          Quatro peças. Dezesseis cores.
        </h1>
        <p className="mt-4 max-w-md text-ink-soft">Prove no manequim 3D com a sua altura e o seu peso antes de comprar.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/categoria/drop-001">Comprar o drop</ButtonLink>
          <ButtonLink href="/monte-seu-look" variant="secondary">
            Abrir o provador 3D
          </ButtonLink>
        </div>
      </div>

      <div className="container-site relative z-20 flex justify-between pb-6 font-mono text-[11px] uppercase sm:text-xs">
        <p>
          Nunca
          <br />
          básico
        </p>
        <Link href="/categoria/drop-001" className="text-right underline-offset-4 hover:underline">
          Ver
          <br />
          tudo →
        </Link>
      </div>
    </section>
  );
}
