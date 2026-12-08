"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/** Aparece subindo quando entra na tela (uma vez). Sem movimento com reduced-motion. */
export function Reveal({ children, delay = 0, className, as = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "li" | "section" }) {
  const Tag = motion[as];
  return (
    <Tag
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      transition={{ type: "spring", bounce: 0, duration: 0.6, delay }}
      className={className}
    >
      {children}
    </Tag>
  );
}
