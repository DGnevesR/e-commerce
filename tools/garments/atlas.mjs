/**
 * Texturas das roupas 3D do provador.
 *
 * A roupa é um molde 3D (tools/blender/garment_builder.py); a foto só fornece a COR do tecido e a
 * ESTAMPA. Para cada peça e cor sai um atlas 2048² (tex/<peca>-<cor>.webp):
 *   - fundo: o tecido liso, na cor mediana da peça na foto (costas, mangas, forro usam esse tom);
 *   - frente (u 0–0.75): área de 0,9 m × 1,2 m a partir da gola/cós, onde a estampa recortada da foto
 *     é colada em tamanho real, mais detalhes desenhados (zíper, botões).
 * E um mapa de relevo por tipo de tecido (tex/fabric-<tipo>.webp, ladrilhável), lido pela UV métrica.
 *
 * As constantes FRONT precisam bater com TILE em garment_builder.py.
 * Uso (na pasta tools/): node garments/atlas.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FRONT_DIR = path.join(ROOT, "frontend");
const OUT = path.join(FRONT_DIR, "public/models/garments/tex");
const garments = JSON.parse(fs.readFileSync(path.join(FRONT_DIR, "src/data/garments.json"), "utf8"));
fs.mkdirSync(OUT, { recursive: true });

const SIZE = 2048;
// Frente: x ∈ [−0,45; 0,45] m → u ∈ [0; 0,75]; z (em relação à gola/cós) ∈ [+0,10; −1,10] m → v ∈ [0; 1].
const FRONT = { x: 0.45, zTop: 0.1, zBot: -1.1, uMax: 0.75 };
const PX = (FRONT.uMax * SIZE) / (2 * FRONT.x); // px por metro (≈1707)
const toPx = (x, z) => [((x + FRONT.x) / (2 * FRONT.x)) * FRONT.uMax * SIZE, ((FRONT.zTop - z) / (FRONT.zTop - FRONT.zBot)) * SIZE];

/**
 * Estampa de cada peça: recorte da foto (frações da imagem), largura real (m), posição do canto
 * superior (centro x, topo z em relação à gola/cós) e como separar a tinta do tecido.
 */
const PRINTS = {
  tee: [{ crop: [0.2, 0.17, 0.83, 0.6], width: 0.36, x: 0, top: -0.11, key: [38, 95] }],
  shirt: [{ crop: [0.5, 0.24, 0.71, 0.47], width: 0.085, x: 0.1, top: -0.13, key: [26, 70] }],
  hoodie: [{ crop: [0.445, 0.105, 0.57, 0.175], width: 0.05, x: -0.065, top: -0.075, key: null }],
  jeans: [{ crop: [0.19, 0.2, 0.87, 0.57], width: 0.4, x: 0, top: -0.15, key: [36, 90] }],
};

const FABRIC = { tee: "jersey", shirt: "linen", hoodie: "fleece", jeans: "denim" };

const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

function median(values) {
  values.sort((a, b) => a - b);
  return values[values.length >> 1] ?? 128;
}

/** Cor do tecido: mediana dos pixels opacos da peça (a estampa é minoria e não puxa a cor). */
function fabricColor({ data, w, h }) {
  const ch = [[], [], []];
  for (let i = 0; i < w * h; i += 2) if (data[i * 4 + 3] > 230) for (let k = 0; k < 3; k++) ch[k].push(data[i * 4 + k]);
  return ch.map(median);
}

/** Recorta a estampa: alfa pela distância de cor até o tecido ao redor (mediana da borda do recorte). */
function extract(img, p) {
  const { data, w } = img;
  const [x0, y0, x1, y1] = [Math.round(p.crop[0] * img.w), Math.round(p.crop[1] * img.h), Math.round(p.crop[2] * img.w), Math.round(p.crop[3] * img.h)];
  const cw = x1 - x0, chh = y1 - y0;
  const border = [[], [], []];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      if (y > y0 + 3 && y < y1 - 4 && x > x0 + 3 && x < x1 - 4) continue;
      const i = (y * w + x) * 4;
      if (data[i + 3] < 200) continue;
      for (let k = 0; k < 3; k++) border[k].push(data[i + k]);
    }
  const bg = border.map(median);
  const out = Buffer.alloc(cw * chh * 4);
  for (let y = 0; y < chh; y++)
    for (let x = 0; x < cw; x++) {
      const i = ((y + y0) * w + x + x0) * 4, o = (y * cw + x) * 4;
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      let alpha = a / 255;
      if (p.key) {
        const d = Math.hypot((r - bg[0]) * 0.8, (g - bg[1]) * 1.1, (b - bg[2]) * 0.7);
        alpha *= smooth(p.key[0], p.key[1], d);
      } else {
        // Etiqueta: retângulo inteiro, com a borda suavizada.
        const e = Math.min(x, y, cw - 1 - x, chh - 1 - y);
        alpha *= smooth(0, 2, e);
      }
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = Math.round(alpha * 255);
    }
  return { buf: out, w: cw, h: chh };
}

/** Detalhes desenhados (SVG) por peça: zíper do moletom, botões e vista da camisa, pesponto do cós. */
function details(id, rgb) {
  const [r, g, b] = rgb;
  const lum = 0.3 * r + 0.59 * g + 0.11 * b;
  const shade = (k) => `rgb(${rgb.map((c) => Math.round(clamp(c * k))).join(",")})`;
  const parts = [];
  if (id === "hoodie") {
    const [x, y0] = toPx(0, 0.02);
    const [, y1] = toPx(0, -0.62);
    const tw = 0.011 * PX;
    parts.push(`<rect x="${x - tw / 2}" y="${y0}" width="${tw}" height="${y1 - y0}" fill="#2b2b2b"/>`);
    for (let y = y0; y < y1; y += 0.0045 * PX)
      parts.push(`<rect x="${x - tw * 0.38}" y="${y}" width="${tw * 0.76}" height="${0.0022 * PX}" fill="#a8a8a6"/>`);
    const [, ys] = toPx(0, -0.035);
    parts.push(`<rect x="${x - 0.007 * PX}" y="${ys}" width="${0.014 * PX}" height="${0.03 * PX}" rx="${0.003 * PX}" fill="#c9c9c6"/>`);
  }
  if (id === "shirt") {
    const [x, y0] = toPx(0, -0.15);
    const [, y1] = toPx(0, -1.0);
    const pw = 0.03 * PX;
    parts.push(`<rect x="${x - pw / 2}" y="${y0}" width="${pw}" height="${y1 - y0}" fill="none" stroke="${shade(0.86)}" stroke-width="2"/>`);
    for (let z = -0.17; z > -0.8; z -= 0.095) {
      const [bx, by] = toPx(0, z);
      parts.push(`<circle cx="${bx}" cy="${by}" r="${0.0058 * PX}" fill="${shade(lum > 128 ? 0.78 : 1.35)}"/>`);
      parts.push(`<circle cx="${bx}" cy="${by}" r="${0.0058 * PX}" fill="none" stroke="${shade(0.6)}" stroke-width="1.5"/>`);
    }
  }
  if (id === "jeans") {
    // Cós (faixa com pesponto) e braguilha.
    const [xa, ya] = toPx(-FRONT.x, -0.005);
    const [xb, yb] = toPx(FRONT.x, -0.045);
    const stitch = lum > 110 ? shade(0.7) : "#c99a4a";
    parts.push(`<rect x="${xa}" y="${ya}" width="${xb - xa}" height="${yb - ya}" fill="${shade(0.92)}"/>`);
    parts.push(`<line x1="${xa}" y1="${yb - 4}" x2="${xb}" y2="${yb - 4}" stroke="${stitch}" stroke-width="2" stroke-dasharray="7 5"/>`);
    const [fx, fy0] = toPx(0.018, -0.045);
    const [, fy1] = toPx(0, -0.2);
    parts.push(`<path d="M ${fx} ${fy0} L ${fx} ${fy1 - 25} Q ${fx} ${fy1} ${fx - 30} ${fy1}" fill="none" stroke="${stitch}" stroke-width="2" stroke-dasharray="7 5"/>`);
    const [bx, by] = toPx(0, -0.025);
    parts.push(`<circle cx="${bx}" cy="${by}" r="${0.008 * PX}" fill="#8c8478"/>`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${parts.join("")}</svg>`);
}

for (const [id, g] of Object.entries(garments)) {
  for (const color of g.colors) {
    const img = await load(path.join(FRONT_DIR, "public", color.image));
    const rgb = fabricColor(img);
    const layers = [];
    for (const p of PRINTS[id] ?? []) {
      const d = extract(img, p);
      const w = Math.round(p.width * PX);
      const h = Math.round((w * d.h) / d.w);
      const [cx, top] = toPx(p.x, p.top);
      const input = await sharp(d.buf, { raw: { width: d.w, height: d.h, channels: 4 } }).resize(w, h).png().toBuffer();
      layers.push({ input, left: Math.round(cx - w / 2), top: Math.round(top) });
    }
    layers.push({ input: details(id, rgb), left: 0, top: 0 });
    const file = path.join(OUT, `${id}-${color.slug}.webp`);
    await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } })
      .composite(layers)
      .webp({ quality: 86 })
      .toFile(file);
    console.log("[ok]", path.relative(ROOT, file), `rgb(${rgb.join(",")})`);
  }
}

// ---------------------------------------------------------------------------
// Relevo do tecido (mapas de normais ladrilháveis, 512²)
// ---------------------------------------------------------------------------

const N = 512;
function hash(x, y, s) {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}
/** Ruído de valor ladrilhável com período p (em células). */
function vnoise(u, v, p, s) {
  const x = u * p, y = v * p;
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const at = (i, j) => hash(((i % p) + p) % p, ((j % p) + p) % p, s);
  const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const TAU = Math.PI * 2;
const HEIGHT = {
  // Malha (jersey): colunas de pontos em "V" bem finas.
  jersey: (u, v) => {
    const col = u * 96, row = v * 128;
    const side = col % 1 < 0.5 ? 1 : -1;
    const loop = Math.sin(TAU * (row + side * (col % 0.5) * 0.9));
    return 0.5 + 0.32 * Math.abs(Math.sin(Math.PI * col * 2)) * (0.6 + 0.4 * loop) + 0.12 * vnoise(u, v, 32, 1);
  },
  // Moletom: malha mais grossa e felpuda.
  fleece: (u, v) => {
    const col = u * 64;
    return 0.5 + 0.22 * Math.abs(Math.sin(Math.PI * col * 2)) + 0.25 * vnoise(u, v, 64, 2) + 0.12 * vnoise(u, v, 16, 3);
  },
  // Sarja do jeans: diagonais e fios irregulares.
  denim: (u, v) => {
    const t = (u * 80 + v * 80) % 1;
    return 0.5 + 0.3 * Math.sin(TAU * t) + 0.18 * vnoise(u, v * 0.25 + u * 0.0, 96, 4) + 0.1 * vnoise(u, v, 24, 5);
  },
  // Linho: trama aberta com fios grossos (slub).
  linen: (u, v) => {
    const wx = Math.sin(TAU * u * 72) * (0.7 + 0.6 * vnoise(u * 0.5, v, 48, 6));
    const wy = Math.sin(TAU * v * 64) * (0.7 + 0.6 * vnoise(u, v * 0.5, 48, 7));
    return 0.5 + 0.2 * wx * wy + 0.15 * vnoise(u, v, 64, 8) + 0.1 * Math.max(0, vnoise(u, v, 12, 9) - 0.6);
  },
};

for (const [name, fn] of Object.entries(HEIGHT)) {
  const hgt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) hgt[y * N + x] = fn(x / N, y / N);
  const buf = Buffer.alloc(N * N * 3);
  const k = 2.2;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (i, j) => hgt[((j + N) % N) * N + ((i + N) % N)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1);
      const o = (y * N + x) * 3;
      buf[o] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      buf[o + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      buf[o + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
    }
  const file = path.join(OUT, `fabric-${name}.webp`);
  await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 90 }).toFile(file);
  console.log("[ok]", path.relative(ROOT, file));
}

