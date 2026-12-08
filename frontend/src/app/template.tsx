"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { spring } from "@/lib/motion";

/**
 * Transição de página: o template remonta a cada navegação.
 * Curta e já começando visível — a página nunca "espera" a animação para aparecer.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0.4, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring.snappy}>
      {children}
    </motion.div>
  );
}
