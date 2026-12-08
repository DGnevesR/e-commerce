"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { useUi, type Fly } from "@/lib/store";

/** Tempos do voo (ms): a peça se solta da página, depois faz o arco até a boca da sacola. */
const LIFT = 200;
const FLY = 760;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A peça "destacada" da página voando até a sacola 3D do aviso.
 * O alvo é lido a cada quadro (o aviso ainda está subindo com mola), então o arco nunca erra a boca.
 */
function Flight({ f }: { f: Fly }) {
  const el = useRef<HTMLDivElement>(null);
  const landed = useUi((s) => s.landed);
  const cutout = f.src.startsWith("/");

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      landed(f.id);
      return;
    }
    const start = performance.now();
    const sx = f.from.x + f.from.w / 2;
    const sy = f.from.y + f.from.h / 2;
    let raf = 0;
    const step = (now: number) => {
      const t = now - start;
      const mouth = document.querySelector<HTMLElement>(`[data-bag-mouth="${f.id}"]`)?.getBoundingClientRect();
      const tx = mouth ? mouth.x + mouth.width / 2 : window.innerWidth / 2;
      const ty = mouth ? mouth.y : window.innerHeight - 110;
      const endW = mouth ? Math.max(28, mouth.width * 0.78) : 40;
      let x = sx, y = sy, w = f.from.w, rot = 0, lift = 0;
      if (t < LIFT) {
        // Solta da página: cresce um pouco e sobe, a sombra aumenta.
        lift = ease(t / LIFT);
        y = sy - 10 * lift;
        w = f.from.w * (1 + 0.04 * lift);
      } else {
        const p = Math.min(1, (t - LIFT) / FLY);
        const e = ease(p);
        // Arco (Bézier quadrática): sobe e desce na boca da sacola.
        const cx = lerp(sx, tx, 0.5);
        const cy = Math.min(sy, ty) - Math.min(220, 80 + Math.abs(tx - sx) * 0.25);
        const ax = lerp(sx, cx, e), bx = lerp(cx, tx, e);
        const ay = lerp(sy - 10, cy, e), by = lerp(cy, ty, e);
        x = lerp(ax, bx, e);
        y = lerp(ay, by, e);
        w = lerp(f.from.w * 1.04, endW, Math.min(1, e * 1.15));
        rot = Math.sin(p * Math.PI) * -9;
        lift = 1;
        if (p >= 1) {
          landed(f.id);
          return;
        }
      }
      const h = (w * f.from.h) / f.from.w;
      // A âncora é a base da peça (é ela que entra na sacola primeiro).
      node.style.transform = `translate3d(${x - w / 2}px, ${y - h * (t < LIFT ? 0.5 : lerp(0.5, 1, Math.min(1, (t - LIFT) / FLY)))}px, 0) rotate(${rot}deg)`;
      node.style.width = `${w}px`;
      node.style.height = `${h}px`;
      node.style.filter = `drop-shadow(0 ${6 + 14 * lift}px ${8 + 14 * lift}px rgb(0 0 0 / ${0.12 + 0.16 * lift}))`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [f, landed]);

  return (
    <div
      ref={el}
      className={`absolute left-0 top-0 will-change-transform ${cutout ? "" : "overflow-hidden rounded-2xl"}`}
      style={{ width: f.from.w, height: f.from.h, transform: `translate3d(${f.from.x}px, ${f.from.y}px, 0)` }}
    >
      <Image src={f.src} alt="" fill sizes="320px" className={cutout ? "object-contain p-[9%]" : "object-cover"} />
    </div>
  );
}

export function FlyToBag() {
  const flights = useUi((s) => s.flights);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70]">
      {flights.map((f) => (
        <Flight key={f.id} f={f} />
      ))}
    </div>
  );
}
