"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { project, spring } from "@/lib/motion";
import { useUi } from "@/lib/store";

/**
 * Avisos estilo iOS: sobem de baixo com mola, os outros abrem espaço suavemente
 * e dá para dispensar arrastando para baixo (ou para os lados).
 */
export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  // Avisos dispensados no gesto saem na direção do dedo, não pelo caminho padrão.
  const [flung] = useState(() => new Map<number, { x: number; y: number }>());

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
            className="on-dark pointer-events-auto flex w-full max-w-sm cursor-grab touch-none items-start gap-3 rounded-2xl bg-ink/90 px-4 py-3 text-white shadow-xl backdrop-blur-xl active:cursor-grabbing"
          >
            <div className="flex-1">
              <p className="font-semibold">{t.title}</p>
              {t.description ? <p className="text-sm text-white/75">{t.description}</p> : null}
              {t.href ? (
                <Link href={t.href} className="mt-1 inline-block text-sm underline underline-offset-4">
                  {t.hrefLabel ?? "Ver"}
                </Link>
              ) : null}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Fechar aviso" className="press p-1 text-white/70 hover:text-white">
              <X className="size-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
