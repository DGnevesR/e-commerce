"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useUi } from "@/lib/store";

/** Miniatura do produto voa do botão até o ícone da sacola. */
export function FlyToCart() {
  const flights = useUi((s) => s.flights);
  const landed = useUi((s) => s.landed);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70]">
      <AnimatePresence>
        {flights.map((f) => {
          const target = document.querySelector<HTMLElement>("[data-cart-target]")?.getBoundingClientRect();
          const size = 72;
          const sx = f.from.x + f.from.w / 2 - size / 2;
          const sy = f.from.y + f.from.h / 2 - size / 2;
          const tx = target ? target.x + target.width / 2 - size / 2 : window.innerWidth - 60;
          const ty = target ? target.y + target.height / 2 - size / 2 : 20;
          return (
            <motion.div
              key={f.id}
              initial={{ x: sx, y: sy, scale: 1, opacity: 1 }}
              animate={{ x: [sx, (sx + tx) / 2, tx], y: [sy, Math.min(sy, ty) - 120, ty], scale: [1, 0.9, 0.25], opacity: [1, 1, 0.6] }}
              transition={{ duration: 0.75, ease: [0.4, 0, 0.2, 1], times: [0, 0.45, 1] }}
              onAnimationComplete={() => landed(f.id)}
              className="absolute left-0 top-0 size-[72px] overflow-hidden rounded-2xl bg-studio shadow-xl"
            >
              <Image src={f.src} alt="" fill sizes="72px" className="object-contain p-1" />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
