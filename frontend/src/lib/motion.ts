import type { Transition } from "motion/react";

/**
 * Movimento no estilo iOS (skill apple-design / WWDC "Designing Fluid Interfaces").
 * Molas em vez de duração fixa: começam do valor atual na tela, herdam a velocidade
 * do gesto e podem ser interrompidas a qualquer momento.
 *
 * `duration` aqui é o "response" da Apple (quão rápido chega ao alvo) e
 * `bounce: 0` equivale a damping 1.0 (sem passar do ponto).
 */
export const spring = {
  /** Padrão para quase tudo: sem quique. */
  ui: { type: "spring", bounce: 0, duration: 0.4 },
  /** Trocas rápidas (indicadores, seleção, números). */
  snappy: { type: "spring", bounce: 0, duration: 0.3 },
  /** Gaveta/sheet: um leve quique, porque costuma vir de um gesto com impulso. */
  sheet: { type: "spring", bounce: 0.12, duration: 0.38 },
  /** Confirmação de ação (favoritar, contador da sacola). */
  pop: { type: "spring", bounce: 0.5, duration: 0.45 },
} satisfies Record<string, Transition>;

/**
 * Para onde o gesto está indo (fórmula de desaceleração da Apple).
 * Use no fim de um arrasto: `posição + project(velocidade)` decide se fecha ou volta.
 */
export function project(velocity: number, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}
