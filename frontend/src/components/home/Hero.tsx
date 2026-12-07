"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/bits";
import { editorial } from "@/data/categories";
import { useReducedMotion } from "@/lib/hooks";

const SLIDES = editorial.hero;

export function Hero() {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduced = useReducedMotion();
  const playing = !hover && !stopped && !reduced;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((v) => (v + 1) % SLIDES.length), 6500);
    return () => clearInterval(t);
  }, [playing]);

  const go = (d: number) => setI((v) => (v + d + SLIDES.length) % SLIDES.length);

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Destaques"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setHover(true)}
      onBlurCapture={() => setHover(false)}
      className="on-dark relative isolate h-[min(78svh,720px)] min-h-[520px] overflow-hidden bg-ink text-white"
    >
      {SLIDES.map((s, k) => (
        <div
          key={s.title}
          role="group"
          aria-roledescription="slide"
          aria-label={`${k + 1} de ${SLIDES.length}`}
          aria-hidden={k !== i}
          inert={k !== i}
          className={`absolute inset-0 transition-opacity duration-700 ease-soft ${k === i ? "opacity-100" : "opacity-0"}`}
        >
          <Image src={s.image} alt="" fill preload={k === 0} sizes="100vw" style={{ objectPosition: s.focus }} className={`object-cover grayscale transition-transform duration-[7000ms] ease-out ${k === i ? "scale-105" : "scale-100"}`} />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/80 via-ink/40 to-ink/10" />
          <div className="container-site relative flex h-full flex-col justify-end pb-20 sm:justify-center sm:pb-0">
            <p className="font-mono text-xs text-white/75 sm:text-sm">{s.kicker}</p>
            <h1 className="display mt-3 max-w-[12ch] text-[clamp(3rem,10vw,7.5rem)]">{s.title}</h1>
            <p className="mt-5 max-w-md text-lg text-white/85">{s.text}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={s.primary.href} variant="light">
                {s.primary.label}
              </ButtonLink>
              <ButtonLink href={s.secondary.href} variant="ghostLight">
                {s.secondary.label}
              </ButtonLink>
            </div>
          </div>
        </div>
      ))}

      <div className="container-site absolute inset-x-0 bottom-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {SLIDES.map((s, k) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Ir para o destaque ${k + 1}`}
              aria-current={k === i}
              className="group/dot grid h-6 place-items-center"
            >
              <span className={`block h-1 rounded-full transition-[width,background-color] duration-300 ${k === i ? "w-10 bg-white" : "w-5 bg-white/40 group-hover/dot:bg-white/70"}`} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="mr-2 font-mono text-xs text-white/70">
            {String(i + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </span>
          <button type="button" onClick={() => setStopped((v) => !v)} aria-label={stopped ? "Retomar rotação" : "Pausar rotação"} className="grid size-9 place-items-center rounded-full border border-white/40 hover:bg-white hover:text-ink">
            {stopped ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
          </button>
          <button type="button" onClick={() => go(-1)} aria-label="Destaque anterior" className="grid size-9 place-items-center rounded-full border border-white/40 hover:bg-white hover:text-ink">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Próximo destaque" className="grid size-9 place-items-center rounded-full border border-white/40 hover:bg-white hover:text-ink">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
