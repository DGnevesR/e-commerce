/**
 * Texturas das roupas 3D do provador (uma por peça e cor).
 *
 * Atlas 2:1 — metade esquerda: a foto recortada da peça (frente, com a estampa), com o
 * fundo transparente preenchido pela cor das bordas (a UV pode passar um pouco do recorte);
 * metade direita: o tecido liso (costas e forro), na cor mediana da peça.
 *
 * Uso (na pasta tools/): node garments/atlas.mjs
 * Lê frontend/src/data/garments.json e frontend/public/products/*.webp;
 * grava frontend/public/models/garments/tex/<peca>-<cor>.webp
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FRONT = path.join(ROOT, "frontend");
const OUT = path.join(FRONT, "public/models/garments/tex");
const garments = JSON.parse(fs.readFileSync(path.join(FRONT, "src/data/garments.json"), "utf8"));
fs.mkdirSync(OUT, { recursive: true });

/** Sobras do fundo claro que ficaram no recorte (ex.: vão entre as pernas da calça). */
const CLEAN = {
  jeans: (r, g, b, x, y, w, h) =>
    y > h * 0.5 && x > w * 0.4 && x < w * 0.58 && Math.min(r, g, b) > 195 && Math.max(r, g, b) - Math.min(r, g, b) < 18,
};

/** Afina a máscara (tira o halo do recorte). */
function erode(alpha, w, h, radius) {
  let cur = alpha;
  for (let pass = 0; pass < radius; pass++) {
    const next = new Float32Array(cur.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let m = cur[y * w + x];
        if (x > 0) m = Math.min(m, cur[y * w + x - 1]);
        if (x < w - 1) m = Math.min(m, cur[y * w + x + 1]);
        if (y > 0) m = Math.min(m, cur[(y - 1) * w + x]);
        if (y < h - 1) m = Math.min(m, cur[(y + 1) * w + x]);
        next[y * w + x] = m;
      }
    cur = next;
  }
  return cur;
}

/** Push-pull: preenche os buracos com a média das cores vizinhas, em várias escalas. */
function pushPull(rgb, alpha, w, h) {
  const levels = [{ w, h, c: new Float32Array(w * h * 3), a: Float32Array.from(alpha) }];
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) levels[0].c[i * 3 + k] = rgb[i * 3 + k] * alpha[i];
  while (levels.at(-1).w > 1 || levels.at(-1).h > 1) {
    const p = levels.at(-1);
    const nw = Math.max(1, Math.ceil(p.w / 2)), nh = Math.max(1, Math.ceil(p.h / 2));
    const c = new Float32Array(nw * nh * 3), a = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        let n = 0;
        for (let dy = 0; dy < 2; dy++)
          for (let dx = 0; dx < 2; dx++) {
            const sx = Math.min(p.w - 1, x * 2 + dx), sy = Math.min(p.h - 1, y * 2 + dy);
            const si = sy * p.w + sx;
            a[y * nw + x] += p.a[si];
            for (let k = 0; k < 3; k++) c[(y * nw + x) * 3 + k] += p.c[si * 3 + k];
            n++;
          }
        a[y * nw + x] /= n;
        for (let k = 0; k < 3; k++) c[(y * nw + x) * 3 + k] /= n;
      }
    levels.push({ w: nw, h: nh, c, a });
  }
  // Volta: cada nível completa o que falta com o nível de baixo já preenchido.
  for (let l = levels.length - 2; l >= 0; l--) {
    const p = levels[l], q = levels[l + 1];
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++) {
        const i = y * p.w + x;
        const qi = Math.min(q.h - 1, y >> 1) * q.w + Math.min(q.w - 1, x >> 1);
        const qa = Math.max(q.a[qi], 1e-6);
        const miss = 1 - p.a[i];
        for (let k = 0; k < 3; k++) p.c[i * 3 + k] += (miss * q.c[qi * 3 + k]) / qa;
        p.a[i] = 1;
      }
  }
  return levels[0].c;
}

for (const [id, g] of Object.entries(garments)) {
  for (const color of g.colors) {
    const src = path.join(FRONT, "public", color.image);
    const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const rgb = new Float32Array(w * h * 3);
    let alpha = new Float32Array(w * h);
    for (let i = 0, y = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const [r, gg, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = gg;
        rgb[i * 3 + 2] = b;
        alpha[i] = CLEAN[id]?.(r, gg, b, x, y, w, h) ? 0 : a / 255;
      }
    alpha = erode(alpha, w, h, 2);
    const front = pushPull(rgb, alpha, w, h);

    // Cor do tecido: mediana dos pixels opacos (a estampa não puxa a cor).
    const ch = [[], [], []];
    for (let i = 0; i < w * h; i += 3) if (alpha[i] > 0.9) for (let k = 0; k < 3; k++) ch[k].push(rgb[i * 3 + k]);
    const median = ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 128);

    const out = Buffer.alloc(w * 2 * h * 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const o = (y * w * 2 + x) * 3;
        const ob = (y * w * 2 + w + x) * 3;
        const grain = 1 + rnd() * 0.05;
        for (let k = 0; k < 3; k++) {
          out[o + k] = Math.max(0, Math.min(255, Math.round(front[i * 3 + k])));
          out[ob + k] = Math.max(0, Math.min(255, Math.round(median[k] * grain)));
        }
      }
    const file = path.join(OUT, `${id}-${color.slug}.webp`);
    await sharp(out, { raw: { width: w * 2, height: h, channels: 3 } }).webp({ quality: 82 }).toFile(file);
    console.log("[ok]", path.relative(ROOT, file), `${w * 2}x${h}`, `rgb(${median.map(Math.round).join(",")})`);
  }
}
