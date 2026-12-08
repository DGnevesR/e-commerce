import bodies from "@/data/bodies.json";
import type { BodyProfile } from "./types";

export const DEFAULT_BODY: BodyProfile = { sex: "feminino", height: 168, weight: 62 };
export const LIMITS = { height: [140, 210], weight: [40, 160] } as const;

export const SIZES = ["PP", "P", "M", "G", "GG"] as const;
export type Size = (typeof SIZES)[number];

export const bmi = (b: BodyProfile) => b.weight / (b.height / 100) ** 2;

/** Peso das shape keys do Blender a partir do IMC (22 = corpo base). */
export function morphWeights(b: BodyProfile) {
  const v = bmi(b);
  return {
    slim: v < 22 ? Math.min(1.15, (22 - v) / 4) : 0,
    heavy: v > 22 ? Math.min(1.7, (v - 22) / 8) : 0,
  };
}

export function silhouette(b: BodyProfile) {
  const v = bmi(b);
  if (v < 18.5) return "Magra";
  if (v < 25) return "Média";
  if (v < 30) return "Robusta";
  return "Ampla";
}

/** Medidas estimadas (cm) por altura e IMC — aproximação para sugerir tamanho. */
export function measurements(b: BodyProfile) {
  const d = bmi(b) - 22;
  const h = b.height;
  const f = b.sex === "feminino";
  return {
    chest: Math.round(0.28 * h + (f ? 1.8 : 1.9) * d + (f ? 44 : 46)),
    waist: Math.round((f ? 0.42 : 0.45) * h + (f ? 2.4 : 2.6) * d + (f ? -1 : 3)),
    hip: Math.round((f ? 0.55 : 0.5) * h + (f ? 2.0 : 1.9) * d + (f ? 8 : 7)),
  };
}

/** Faixas da tabela de medidas (cm) — mesma do guia de medidas. */
const CHEST = [86, 92, 98, 106, 114];
const HIP = [90, 96, 102, 110, 118];

function sizeByRange(value: number, maxes: number[]): Size {
  const i = maxes.findIndex((m) => value <= m);
  return SIZES[i === -1 ? SIZES.length - 1 : i];
}

/** Tamanho sugerido: tronco pelo tórax/busto, calças pelo quadril. */
export function recommendedSize(b: BodyProfile, part: "top" | "bottom"): Size {
  const m = measurements(b);
  return part === "top" ? sizeByRange(m.chest, CHEST) : sizeByRange(m.hip, HIP);
}

/** Diferença entre o tamanho escolhido e o sugerido → caimento. */
export function fitOf(chosen: string, recommended: Size) {
  const d = SIZES.indexOf(chosen as Size) - SIZES.indexOf(recommended);
  if (d <= -2) return { delta: d, label: "Muito justo", tone: "sale" as const };
  if (d === -1) return { delta: d, label: "Justo", tone: "warn" as const };
  if (d === 0) return { delta: d, label: "Ideal", tone: "ok" as const };
  if (d === 1) return { delta: d, label: "Folgado", tone: "warn" as const };
  return { delta: d, label: "Bem folgado", tone: "warn" as const };
}

type Shape = (typeof bodies)["feminino"]["shapes"]["base"];

/** Medidas do manequim (metros, altura base) misturando as shape keys. */
export function bodyAnchors(b: BodyProfile): Shape & { height: number } {
  const { slim, heavy } = morphWeights(b);
  return anchorsFor(b.sex, slim, heavy);
}

/** Igual a bodyAnchors, com pesos explícitos (usado durante a animação). */
export function anchorsFor(sex: BodyProfile["sex"], slim: number, heavy: number): Shape & { height: number } {
  const data = bodies[sex];
  const { base, slim: s, heavy: h } = data.shapes;
  const mix = {} as Shape;
  for (const k of Object.keys(base) as (keyof Shape)[]) {
    mix[k] = base[k] + slim * (s[k] - base[k]) + heavy * (h[k] - base[k]);
  }
  return { ...mix, height: data.height };
}

export const baseHeight = (sex: BodyProfile["sex"]) => bodies[sex].height;
