"use client";

import { Check, ShoppingBag, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { project, spring } from "@/lib/motion";
import { useUi, type Toast } from "@/lib/store";

// three.js só carrega quando precisa (e é aquecido no ócio, para a primeira sacola já estar pronta).
const loadBag = () => import("@/components/cart/Bag3D");
const Bag3D = dynamic(loadBag, { ssr: false, loading: () => <BagIcon /> });

function BagIcon() {
  return (
    <span className="grid size-full place-items-center">
      <ShoppingBag className="size-9 text-white/80" strokeWidth={1.4} />
    </span>
  );
}

/**
 * Sacola do aviso: modelo 3D (Blender) + a peça que chegou voando cai pela boca e some atrás
 * da borda da frente (o recorte acompanha a boca projetada da sacola, quadro a quadro).
 */
function BagSlot({ t, live }: { t: Toast; live: boolean }) {
  const dropped = useUi((s) => s.drops.includes(t.id));
  const flying = useUi((s) => s.flights.some((f) => f.id === t.id));
  const mouth = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  // Chegou = já caiu (ou caindo) e não está mais voando.
  const [done, setDone] = useState(false);
  if (dropped && !done) setDone(true);
  const arrived = dropped || done;
  const src = t.bag!.src;
  const cutout = src.startsWith("/");

  return (
    <div className="relative h-[92px] w-[80px] shrink-0">
      {live ? (
        <Bag3D
          drop={dropped}
          onMouth={(m) => {
            if (mouth.current) {
              mouth.current.style.left = `${m.x - m.w / 2}px`;
              mouth.current.style.top = `${m.y}px`;
              mouth.current.style.width = `${m.w}px`;
            }
            if (slot.current) slot.current.style.height = `${m.front + 200}px`;
          }}
        />
      ) : (
        <BagIcon />
      )}
      <div ref={mouth} data-bag-mouth={t.id} className="pointer-events-none absolute h-0" style={{ left: 18, top: 26, width: 44 }} />
      <div ref={slot} className="pointer-events-none absolute inset-x-[-24px] top-[-200px] overflow-hidden" style={{ height: 226 }}>
        <AnimatePresence>
          {dropped ? (
            <DropIn key="drop" src={src} cutout={cutout} mouth={mouth} />
          ) : null}
        </AnimatePresence>
      </div>
      {/* Selo de confirmação depois que a peça entrou. */}
      <AnimatePresence>
        {arrived && !flying ? (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...spring.pop, delay: 0.32 }}
            className="absolute -right-1 bottom-1 grid size-5 place-items-center rounded-full bg-white text-ink shadow"
          >
            <Check className="size-3" strokeWidth={3} />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** A peça entra pela boca: desce e passa por trás da borda da frente (cortada pelo recorte). */
function DropIn({ src, cutout, mouth }: { src: string; cutout: boolean; mouth: React.RefObject<HTMLDivElement | null> }) {
  const [box] = useState(() => {
    const m = mouth.current;
    const w = m ? Math.max(28, m.offsetWidth * 0.78) : 34;
    const left = m ? m.offsetLeft + m.offsetWidth / 2 - w / 2 + 24 : 23;
    const top = m ? m.offsetTop + 200 : 226;
    return { w, h: w * 1.25, left, top };
  });
  return (
    <motion.div
      initial={{ y: -box.h, rotate: -6 }}
      animate={{ y: box.h * 0.7, rotate: 0 }}
      transition={{ duration: 0.32, ease: [0.55, 0, 0.9, 0.5] }}
      className={`absolute ${cutout ? "" : "overflow-hidden rounded-md"}`}
      style={{ left: box.left, top: box.top, width: box.w, height: box.h }}
    >
      <Image src={src} alt="" fill sizes="64px" className={cutout ? "object-contain p-[9%]" : "object-cover"} />
    </motion.div>
  );
}

/**
 * Avisos estilo iOS: sobem de baixo com mola, os outros abrem espaço suavemente
 * e dá para dispensar arrastando para baixo (ou para os lados).
 */
export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  // Avisos dispensados no gesto saem na direção do dedo, não pelo caminho padrão.
  const [flung] = useState(() => new Map<number, { x: number; y: number }>());
  // Só a sacola mais recente é 3D (um contexto WebGL); as anteriores viram ícone.
  const lastBag = [...toasts].reverse().find((t) => t.bag)?.id;

  useEffect(() => {
    const warm = () => void loadBag();
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 4000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 2500);
    return () => clearTimeout(id);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      <AnimatePresence initial={false} custom={flung}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            custom={flung}
            variants={{
              hidden: { opacity: 0, y: 32, scale: 0.94 },
              shown: { opacity: 1, y: 0, x: 0, scale: 1 },
              gone: (m: Map<number, { x: number; y: number }>) => {
                const f = m.get(t.id);
                return f ? { opacity: 0, x: f.x, y: f.y } : { opacity: 0, y: 32, scale: 0.94 };
              },
            }}
            initial="hidden"
            animate="shown"
            exit="gone"
            transition={spring.ui}
            drag
            dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.9, left: 0.9, right: 0.9 }}
            onDragEnd={(_, info) => {
              const x = info.offset.x + project(info.velocity.x);
              const y = info.offset.y + project(info.velocity.y);
              if (y > 70 || Math.abs(x) > 140) {
                flung.set(t.id, Math.abs(x) > y ? { x: Math.sign(x) * 480, y: 0 } : { x: 0, y: 200 });
                dismiss(t.id);
              }
            }}
            className={`on-dark pointer-events-auto flex w-full max-w-sm cursor-grab touch-none gap-3 rounded-2xl bg-ink/90 text-white shadow-xl backdrop-blur-xl active:cursor-grabbing ${
              t.bag ? "items-center py-2 pl-2 pr-4" : "items-start px-4 py-3"
            }`}
          >
            {t.bag ? <BagSlot t={t} live={t.id === lastBag} /> : null}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.title}</p>
              {t.description ? <p className="text-sm text-white/75">{t.description}</p> : null}
              {t.href ? (
                <Link href={t.href} className="mt-1 inline-block text-sm underline underline-offset-4">
                  {t.hrefLabel ?? "Ver"}
                </Link>
              ) : null}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Fechar aviso" className="press self-start p-1 text-white/70 hover:text-white">
              <X className="size-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
