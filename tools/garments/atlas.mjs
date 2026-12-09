/**
 * Texturas das roupas 3D do provador.
 *
 * A roupa é um molde 3D (tools/blender/garment_builder.py) e veste a FOTO da peça: a UV leva cada
 * ponto ao mesmo lugar da foto, pelas costuras (marcos em garments/photo_map.json). Para cada peça e
 * cor sai um atlas (tex/<peca>-<cor>.webp) com duas metades do tamanho da foto:
 *   - esquerda (frente): a foto, com o fundo preenchido pelo tecido (a máscara é encolhida alguns
 *     pixels para o contorno claro do recorte não virar uma linha na barra e nos punhos);
 *   - direita (costas): a mesma foto sem a estampa — o tecido liso, repetido em espelho a partir de
 *     um retalho sem estampa —, mantendo gola, ribana, punhos e cós da foto.
 * E um mapa de relevo por tipo de tecido (tex/fabric-<tipo>.webp, ladrilhável), lido pela UV métrica.
 *
 * Uso (na pasta tools/): node garments/atlas.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const FRONT_DIR = path.join(ROOT, "frontend");
const OUT = path.join(FRONT_DIR, "public/models/garments/tex");
const garments = JSON.parse(fs.readFileSync(path.join(FRONT_DIR, "src/data/garments.json"), "utf8"));
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, "photo_map.json"), "utf8"));
fs.mkdirSync(OUT, { recursive: true });

const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const interp = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};

async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/**
 * Tecido liso: o retalho, sem a sombra de baixa frequência (cada pixel dividido pela média local e
 * multiplicado pela média geral), repetido em espelho no tamanho da foto.
 */
function fabricFill({ data, w, h }, rect) {
  const [x0, y0] = [Math.round(rect[0] * w), Math.round(rect[1] * h)];
  const pw = Math.round((rect[2] - rect[0]) * w), ph = Math.round((rect[3] - rect[1]) * h);
  const lum = new Float64Array((pw + 1) * (ph + 1)); // imagem integral da luminância
  let total = 0;
  for (let y = 0; y < ph; y++) {
    let row = 0;
    for (let x = 0; x < pw; x++) {
      const i = ((y0 + y) * w + x0 + x) * 4;
      const l = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2] + 1;
      row += l;
      total += l;
      lum[(y + 1) * (pw + 1) + x + 1] = lum[y * (pw + 1) + x + 1] + row;
    }
  }
  const mean = total / (pw * ph);
  const r = Math.max(4, Math.round(Math.min(pw, ph) / 8));
  const patch = Buffer.alloc(pw * ph * 3);
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const xa = Math.max(0, x - r), xb = Math.min(pw, x + r + 1), ya = Math.max(0, y - r), yb = Math.min(ph, y + r + 1);
      const s = lum[yb * (pw + 1) + xb] - lum[ya * (pw + 1) + xb] - lum[yb * (pw + 1) + xa] + lum[ya * (pw + 1) + xa];
      const gain = clamp(mean / (s / ((xb - xa) * (yb - ya))), 0.6, 1.7);
      const i = ((y0 + y) * w + x0 + x) * 4, o = (y * pw + x) * 3;
      for (let c = 0; c < 3; c++) patch[o + c] = clamp(Math.round(data[i + c] * gain));
    }
  // Cor lisa (média do retalho já sem sombra): repetir o retalho criava quadrados visíveis.
  const mean3 = [0, 0, 0];
  for (let i = 0; i < pw * ph; i++) for (let c = 0; c < 3; c++) mean3[c] += patch[i * 3 + c] / (pw * ph);
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(mean3[c]);
  return out;
}

/** Alfa da foto; na calça, o vão claro entre as pernas (fundo branco da foto) vira transparente. */
function alphaOf(img, id, m) {
  const { data, w, h } = img;
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let al = data[i + 3] / 255;
      if (id === "jeans" && y / h > m.crotch) {
        const fx = x / w, fy = y / h;
        const l = interp(m.inner_left, fy) - 0.006, r = interp(m.inner_right, fy) + 0.006;
        if (fx > l && fx < r) {
          const mn = Math.min(data[i], data[i + 1], data[i + 2]), mx = Math.max(data[i], data[i + 1], data[i + 2]);
          if (mn > 150 && mx - mn < 40) al = 0;
        }
      }
      a[y * w + x] = al;
    }
  return a;
}

/**
 * Encolhe a máscara da peça alguns pixels (mínimo numa janela, em duas passadas). A borda recortada da
 * foto tem um contorno claro (resto do fundo branco); sem isso ele aparece como uma linha clara
 * pontilhada na barra, nos punhos e nas laterais da roupa 3D. A faixa removida recebe o tecido liso.
 */
function erode(a, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.min(m, a[y * w + k]);
      tmp[y * w + x] = m;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.min(m, tmp[k * w + x]);
      out[y * w + x] = m;
    }
  return out;
}

/** Peso de uma área mantida da foto (borda suavizada). */
function keepWeight(fx, fy, rects, feather) {
  let k = 0;
  for (const [x0, y0, x1, y1] of rects) {
    const e = Math.min(fx - x0, x1 - fx, fy - y0, y1 - fy);
    k = Math.max(k, smooth(0, feather, e));
  }
  return k;
}

for (const [id, g] of Object.entries(garments)) {
  const m = MAP[id];
  for (const color of g.colors) {
    const img = await load(path.join(FRONT_DIR, "public", color.image));
    const { data, w, h } = img;
    const fill = fabricFill(img, m.patch);
    const alpha = erode(alphaOf(img, id, m), w, h, Math.max(2, Math.round(w * 0.007)));
    const out = Buffer.alloc(w * 2 * h * 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, f = (y * w + x) * 3;
        const a = alpha[y * w + x];
        const k = a * keepWeight(x / w, y / h, m.keep, 0.012);
        const o1 = (y * 2 * w + x) * 3, o2 = (y * 2 * w + w + x) * 3;
        for (let c = 0; c < 3; c++) {
          out[o1 + c] = Math.round(data[i + c] * a + fill[f + c] * (1 - a));
          out[o2 + c] = Math.round(data[i + c] * k + fill[f + c] * (1 - k));
        }
      }
    const file = path.join(OUT, `${id}-${color.slug}.webp`);
    await sharp(out, { raw: { width: w * 2, height: h, channels: 3 } }).webp({ quality: 88 }).toFile(file);
    console.log("[ok]", path.relative(ROOT, file), `${w * 2}×${h}`);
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

