// Gera as imagens de produto (recortes + variações de cor) para o site.
// 1) recorta as peças da foto da arara  2) recolore cada peça  3) exporta WebP 2x
// Saída: frontend/public/products/<peça>-<cor>.webp e frontend/src/data/garments.json
// Uso: npm run garments
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { cutAll } from "./cutout.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const PUBLIC = here("../../frontend/public/products/");
const DATA = here("../../frontend/src/data/garments.json");

/**
 * Cada cor: base = tom médio do tecido; print = cor da estampa (null mantém a original).
 * contrast < 1 suaviza o sombreamento (tecidos claros).
 */
const VARIANTS = {
  tee: [
    { slug: "preto-lavado", name: "Preto lavado", hex: "#2a2a2a", original: true },
    { slug: "grafite", name: "Grafite", hex: "#5b5d60", base: [92, 94, 97], print: [238, 236, 230] },
    { slug: "off-white", name: "Off-white", hex: "#e9e4d8", base: [228, 222, 208], print: [32, 30, 28], contrast: 0.55 },
    { slug: "marrom-cafe", name: "Marrom café", hex: "#4a3529", base: [78, 56, 43], print: [232, 220, 200] },
    { slug: "verde-militar", name: "Verde militar", hex: "#4b5236", base: [76, 84, 56], print: [230, 228, 214] },
  ],
  hoodie: [
    { slug: "preto", name: "Preto", hex: "#1f1f1f", original: true },
    { slug: "cinza-mescla", name: "Cinza mescla", hex: "#8f8f8c", base: [146, 146, 142], contrast: 0.8 },
    { slug: "marinho", name: "Marinho", hex: "#232c42", base: [38, 47, 70] },
    { slug: "marrom", name: "Marrom", hex: "#4b3326", base: [80, 54, 40] },
  ],
  jeans: [
    { slug: "preto-lavado", name: "Preto lavado", hex: "#2c2c2c", original: true },
    { slug: "indigo", name: "Índigo", hex: "#33476b", base: [50, 70, 108], print: [236, 236, 236] },
    { slug: "cinza-claro", name: "Cinza claro", hex: "#a9aaa8", base: [168, 169, 167], print: [36, 36, 36], contrast: 0.7 },
  ],
  shirt: [
    { slug: "off-white", name: "Off-white", hex: "#ece6da", original: true },
    { slug: "areia", name: "Areia", hex: "#d8c6a5", base: [214, 196, 162] },
    { slug: "verde-salvia", name: "Verde sálvia", hex: "#b4bea5", base: [178, 190, 165] },
    { slug: "azul-ceu", name: "Azul céu", hex: "#b9cde0", base: [182, 203, 224] },
  ],
};

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function recolor(file, v, darkBase) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (v.original) return { data, info };
  const out = Buffer.from(data);
  // Luminância média do tecido (sem estampa) para medir sombreamento relativo.
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue;
    const L = lumOf(data[i], data[i + 1], data[i + 2]);
    const isPrint = darkBase ? L > 120 : L < 150;
    if (isPrint) continue;
    sum += L;
    n++;
  }
  const mean = sum / n;
  const contrast = v.contrast ?? 1;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const L = lumOf(r, g, b);
    // Quanto do pixel é estampa (suave para não serrilhar).
    const s = darkBase ? smooth(95, 150, L) : 1 - smooth(110, 175, L);
    const shade = Math.pow(Math.min(2.2, Math.max(0.25, L / mean)), contrast);
    const fabric = v.base.map((c) => Math.min(255, c * shade));
    let print;
    if (!v.print) print = [r, g, b];
    else {
      const k = darkBase ? L / 235 : 1;
      print = v.print.map((c) => Math.min(255, c * (darkBase ? Math.min(1.08, k) : 1)));
    }
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(fabric[c] * (1 - s) + print[c] * s);
  }
  return { data: out, info };
}

const cut = await cutAll();
await mkdir(PUBLIC, { recursive: true });
const manifest = {};
for (const [id, variants] of Object.entries(VARIANTS)) {
  const file = here(`./out/${id}.png`);
  const darkBase = id !== "shirt";
  manifest[id] = { ...cut[id], scale: 2, colors: [] };
  for (const v of variants) {
    const { data, info } = await recolor(file, v, darkBase);
    const name = `${id}-${v.slug}.webp`;
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .resize({ width: info.width * 2, kernel: "lanczos3" })
      .sharpen({ sigma: 0.6 })
      .webp({ quality: 88, alphaQuality: 90 })
      .toFile(PUBLIC + name);
    manifest[id].colors.push({ slug: v.slug, name: v.name, hex: v.hex, image: `/products/${name}` });
  }
}
await writeFile(DATA, JSON.stringify(manifest, null, 2) + "\n");
console.log(Object.fromEntries(Object.entries(manifest).map(([k, v]) => [k, v.colors.length])));
