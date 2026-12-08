"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { spring } from "@/lib/motion";

/** Mola padrão para todo o site e respeito ao "reduzir movimento" do sistema (vira só fade). */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={spring.ui}>
      {children}
    </MotionConfig>
  );
}
