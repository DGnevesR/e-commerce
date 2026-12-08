import type { GarmentId, LookLayer } from "@/lib/types";
import garments from "./garments.json";

/**
 * Como cada recorte encaixa no manequim. Coordenadas da imagem de 0 a 1 (y para baixo).
 * - topY: ponto da peça preso ao corpo — gola na base do pescoço (parte de cima)
 *   ou cós na cintura (calça).
 * - lineY/lineHalf: linha de largura (costura do ombro ou quadril) e sua meia-largura.
 * - ease: folga sobre a largura do corpo (oversized > 1,2).
 * - hemY/hemTo/hemOffset: onde a barra termina no corpo (metros).
 * - clipTop: corta o topo da imagem (ex.: capuz, que fica atrás da cabeça).
 * As peças foram fotografadas penduradas; o encaixe achata o caimento do cabide
 * (proporção pode variar entre 0,68 e 1,15 da foto).
 */
export interface GarmentFit {
  layer: LookLayer;
  label: string;
  topY: number;
  topTo: "neckY" | "waistY";
  topOffset: number;
  lineY: number;
  lineHalf: number;
  bodyLine: "shoulder" | "hip";
  ease: number;
  hemY: number;
  hemTo: "crotchY" | "waistY" | "ankleY" | "hipY";
  hemOffset: number;
  clipTop?: number;
  width: number;
  height: number;
  axis: number;
}

const m = (id: GarmentId) => ({ width: garments[id].width, height: garments[id].height, axis: garments[id].axis });

export const GARMENT_FIT: Record<GarmentId, GarmentFit> = {
  tee: { layer: "top", label: "Parte de cima", topY: 0.03, topTo: "neckY", topOffset: 0.015, lineY: 0.3, lineHalf: 0.365, bodyLine: "shoulder", ease: 1.28, hemY: 0.99, hemTo: "crotchY", hemOffset: -0.08, ...m("tee") },
  shirt: { layer: "top", label: "Parte de cima", topY: 0.04, topTo: "neckY", topOffset: 0.02, lineY: 0.12, lineHalf: 0.31, bodyLine: "shoulder", ease: 1.14, hemY: 0.99, hemTo: "crotchY", hemOffset: -0.05, ...m("shirt") },
  hoodie: { layer: "outer", label: "Terceira peça", topY: 0.14, topTo: "neckY", topOffset: 0.0, clipTop: 0.1, lineY: 0.22, lineHalf: 0.42, bodyLine: "shoulder", ease: 1.4, hemY: 0.83, hemTo: "waistY", hemOffset: -0.07, ...m("hoodie") },
  jeans: { layer: "bottom", label: "Parte de baixo", topY: 0.02, topTo: "waistY", topOffset: 0.02, lineY: 0.2, lineHalf: 0.35, bodyLine: "hip", ease: 1.18, hemY: 0.99, hemTo: "ankleY", hemOffset: -0.075, ...m("jeans") },
};

/** Ordem de desenho: calça por baixo, camiseta, depois a terceira peça. */
export const LAYER_ORDER: LookLayer[] = ["bottom", "top", "outer"];
