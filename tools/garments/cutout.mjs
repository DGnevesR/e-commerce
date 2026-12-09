// Recorta as 4 peças da foto da arara (source/rack.webp) em PNGs com fundo transparente.
// As peças se sobrepõem na foto; por isso cada uma é recortada do lado "limpo" e
// espelhada no eixo do cabide (as roupas penduradas são quase simétricas).
// Uso: node garments/cutout.mjs [pasta-de-prévia]
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { blurredRGB, fillHoles, foregroundByGrowth, largestComponent, loadRGB, morph } from "./lib.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SRC = here("./source/rack.webp");
const OUT = here("./out/");
const preview = process.argv[2];
// Marcos das peças (os mesmos das texturas 3D): frações do recorte = frações da foto do produto.
const PHOTO = JSON.parse(readFileSync(here("./photo_map.json"), "utf8"));

/**
 * box: [x0, x1, y0, y1] na foto original. axis: x do gancho do cabide.
 * clean: lado sem sobreposição. mirrorPixels: abaixo/acima deste x usa os pixels espelhados
 * (a parte que está escondida atrás de outra peça). neck: elipse da gola que vira transparente
 * (mostra o pescoço do manequim em vez do cabide).
 * inside: onde o cabide aparecia por dentro da gola. Caixa [x0, x1, y0, y1] na foto original; os
 * pixels opacos que passam no teste viram o avesso da peça (cor média de "from", vezes "shade"; com
 * "texture", a trama vem do pixel "texture" linhas abaixo).
 * hoodFill: a "mordida" da elipse do pescoço no capuz vira capuz (copa em cima, avesso escuro embaixo).
 */
export const GARMENTS = [
  // A camiseta não pende centrada no gancho: eixo medido pelas bainhas das mangas.
  // A lateral direita fica atrás do moletom (x > ~292): usa o lado esquerdo espelhado (a estampa termina antes).
  { id: "tee", box: [30, 380, 474, 950], axis: 191, clean: "left", method: "dark", mirrorPixels: (x) => x > 292, neck: { cx: 196, cy: 503, rx: 50, ry: 30 },
    // Barra cinza-clara do cabide atrás da gola: vira o avesso escuro das costas.
    inside: { box: [168, 248, 525, 546], test: (L) => L > 72, from: [150, 250, 548, 556], shade: 0.62 } },
  { id: "hoodie", box: [296, 540, 492, 968], axis: 419.5, clean: "right", method: "dark", mirrorPixels: (x) => x < 372, neck: { cx: 419, cy: 512, rx: 22, ry: 18 }, hoodFill: true },
  // A borda direita da calça encosta na manga da camisa: limita por uma reta da cintura à barra.
  // A manga do moletom passa na frente da perna esquerda: ali usa os pixels espelhados.
  { id: "jeans", box: [466, 806, 503, 1079], axis: 647.5, clean: "right", method: "dark", mirrorPixels: (x, y) => x < 515 || (x < 582 && y > 560 && y < 985), keep: (x, y) => x <= 744 + ((y - 503) * (792 - 744)) / (1072 - 503) },
  { id: "shirt", box: [742, 1046, 455, 1062], axis: 884, clean: "right", method: "scan", mirrorPixels: (x) => x < 798, neck: { cx: 890, cy: 500, rx: 44, ry: 22 },
    // Cunha preta do cabide acima da etiqueta: vira o avesso claro da pala das costas.
    inside: { box: [842, 920, 511, 534], test: (L) => L < 135, from: [855, 905, 530, 540], shade: 0.95, texture: 24 } },
];

/** Borda direita por linha: varre da direita até a cor sair do fundo de forma sustentada. */
function scanMask(g, img) {
  const { data, w } = img;
  const [, x1, y0, y1] = g.box;
  const lum = (x, y) => {
    const i = (y * w + x) * 3;
    return (data[i] + data[i + 1] + data[i + 2]) / 3;
  };
  const edges = [];
  for (let y = y0; y < y1; y++) {
    let ref = 0;
    for (let x = 1060; x < 1076; x++) ref += lum(x, y);
    ref /= 16;
    let found = -1;
    for (let x = x1; x > g.axis + 4; x--) {
      let ok = true;
      for (let k = 0; k < 4; k++) if (Math.abs(lum(x - k, y) - ref) < 9) ok = false;
      if (ok) {
        found = x;
        break;
      }
    }
    edges.push(found);
  }
  const median = (arr) => {
    const v = arr.filter((e) => e > 0).sort((a, b) => a - b);
    return v.length ? v[v.length >> 1] : -1;
  };
  // Linhas fora da curva (barras do fundo) viram a mediana de 31 linhas vizinhas.
  const sm = edges.map((e, i) => {
    const local = median(edges.slice(Math.max(0, i - 3), i + 4));
    const wide = median(edges.slice(Math.max(0, i - 15), i + 16));
    if (local < 0 || wide < 0) return -1;
    return Math.abs(local - wide) > 10 ? wide : local;
  });
  // A mediana deixa platôs (degraus de vários px): média triangular de ±6 linhas vira rampa.
  const smooth = sm.map((e, i) => {
    if (e < 0) return -1;
    let s = 0;
    let n = 0;
    for (let k = -6; k <= 6; k++) {
      const v = sm[i + k];
      if (v === undefined || v < 0) continue;
      const wt = 7 - Math.abs(k);
      s += v * wt;
      n += wt;
    }
    return Math.round(s / n);
  });
  const m = new Uint8Array(img.w * img.h);
  smooth.forEach((xr, k) => {
    if (xr < 0) return;
    const y = y0 + k;
    for (let x = Math.floor(g.axis); x <= xr; x++) m[y * w + x] = 1;
  });
  return m;
}

function baseMask(g, sharpImg, blurImg, fine) {
  if (g.method === "scan") return scanMask(g, blurImg);
  const { w } = sharpImg;
  const [x0, x1, y0, y1] = g.box;
  const box = { x0, x1, y0, y1 };
  const m = new Uint8Array(sharpImg.w * sharpImg.h);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      if (g.method === "dark") {
        const lum = (sharpImg.data[i * 3] + sharpImg.data[i * 3 + 1] + sharpImg.data[i * 3 + 2]) / 3;
        m[i] = blurImg.fg[i] && lum < 175 ? 1 : 0;
      } else {
        m[i] = fine[i];
      }
    }
  fillHoles(m, w, box);
  largestComponent(m, w, box);
  return m;
}

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const satOf = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b);
const interp = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};
/** Ruído fixo por pixel (±1): o preenchimento não fica chapado. */
const grain = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

/** Cor média (RGB) dos pixels opacos de uma caixa do recorte que passam no teste de luminância. */
function meanColor(rgba, alpha, cw, ch, [x0, x1, y0, y1], test = () => true) {
  const m = [0, 0, 0];
  let n = 0;
  for (let y = Math.max(0, y0); y < Math.min(ch, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(cw, x1); x++) {
      const i = y * cw + x;
      const o = i * 4;
      if (!alpha[i] || !test(lumOf(rgba[o], rgba[o + 1], rgba[o + 2]))) continue;
      for (let c = 0; c < 3; c++) m[c] += rgba[o + c];
      n++;
    }
  return n ? m.map((v) => v / n) : null;
}

/**
 * Pixels transparentes levam a cor da peça (não a do fundo da arara): ao ampliar 2x e dar nitidez,
 * o fundo claro vazaria como um fio na borda. Até 4 px: média dos vizinhos já coloridos; além: a média.
 */
function bleed(rgba, cw, ch) {
  const known = new Uint8Array(cw * ch);
  const mean = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < cw * ch; i++)
    if (rgba[i * 4 + 3] > 0) {
      known[i] = 1;
      for (let c = 0; c < 3; c++) mean[c] += rgba[i * 4 + c];
      n++;
    }
  for (let ring = 0; ring < 4; ring++) {
    const add = [];
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x;
        if (known[i]) continue;
        const m = [0, 0, 0];
        let k = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= cw || yy >= ch || !known[yy * cw + xx]) continue;
            for (let c = 0; c < 3; c++) m[c] += rgba[(yy * cw + xx) * 4 + c];
            k++;
          }
        if (k) add.push([i, m.map((v) => v / k)]);
      }
    for (const [i, m] of add) {
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(m[c]);
      known[i] = 1;
    }
  }
  for (let i = 0; i < cw * ch; i++) if (!known[i]) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(mean[c] / n);
}

/** Suaviza a emenda de uma área repintada: 2 passadas de média 3x3 nela e no anel de 2 px em volta. */
function blend(rgba, alpha, cw, ch, idx) {
  const zone = new Set();
  for (const i of idx)
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const j = i + dy * cw + dx;
        if (j >= 0 && j < cw * ch && alpha[j]) zone.add(j);
      }
  for (let pass = 0; pass < 2; pass++) {
    const out = [];
    for (const i of zone) {
      const m = [0, 0, 0];
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = i + dy * cw + dx;
          if (j < 0 || j >= cw * ch || !alpha[j]) continue;
          for (let c = 0; c < 3; c++) m[c] += rgba[j * 4 + c];
          n++;
        }
      out.push([i, m.map((v) => v / n)]);
    }
    for (const [i, m] of out) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(m[c]);
  }
}

/**
 * Limpa o recorte (canvas cw×ch; bx0/by0 = canto na foto original):
 *  - avesso onde o cabide aparecia por dentro da gola (inside) e capuz inteiro (hoodFill);
 *  - calça: o vão entre as pernas (fundo branco da arara preso pelo fillHoles) fica transparente,
 *    e o fio claro na borda esquerda do quadril (lado sem espelho) sai;
 *  - borda: os pixels da beirada levam a cor do tecido logo para dentro (sem halo claro do fundo).
 */
function fixCutout(g, rgba, alpha, cw, ch, bx0, by0) {
  const L = (i) => lumOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  const S = (i) => satOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  const toBox = ([x0, x1, y0, y1]) => [x0 - bx0, x1 - bx0, y0 - by0, y1 - by0];
  const dark = g.id !== "shirt";

  if (g.inside) {
    const box = toBox(g.inside.box);
    const base = meanColor(rgba, alpha, cw, ch, toBox(g.inside.from), (l) => (dark ? l < 95 : l > 150));
    if (base) {
      const col = base.map((c) => c * g.inside.shade);
      const baseL = lumOf(base[0], base[1], base[2]);
      const dy = g.inside.texture;
      const painted = [];
      for (let y = Math.max(0, box[2]); y < Math.min(ch, box[3]); y++)
        for (let x = Math.max(0, box[0]); x < Math.min(cw, box[1]); x++) {
          const i = y * cw + x;
          if (!alpha[i] || !g.inside.test(L(i))) continue;
          let k = 1 + 0.05 * grain(x, y);
          const j = dy ? i + dy * cw : -1;
          if (j >= 0 && j < cw * ch && alpha[j]) k = Math.min(1.12, Math.max(0.88, L(j) / baseL));
          painted.push([i, col.map((c) => Math.min(255, c * k))]);
        }
      for (const [i, c3] of painted) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(c3[c]);
      blend(rgba, alpha, cw, ch, painted.map(([i]) => i));
    }
  }

  if (g.hoodFill && g.neck) {
    const { cx, cy, rx, ry } = g.neck;
    const [ccx, ccy] = [cx - bx0, cy - by0];
    const xl = Math.floor(ccx - rx) - 1;
    const xr = Math.ceil(ccx + rx) + 1;
    const top = (x) => {
      for (let y = 0; y < ch; y++) if (alpha[y * cw + x]) return y;
      return ch;
    };
    const [tl, tr] = [top(xl), top(xr)];
    // Tecido do capuz dos dois lados da mordida e avesso (escuro) da abertura.
    const crown = meanColor(rgba, alpha, cw, ch, [xl - 40, xl, tl, tl + 30], (l) => l < 120) ?? [30, 30, 30];
    const inner = crown.map((c) => c * 0.72);
    const filled = [];
    for (let x = xl + 1; x < xr; x++) {
      const t = (x - xl) / (xr - xl);
      // Copa do capuz: liga as duas bordas de cima com um arco suave.
      const yTop = Math.round(tl + (tr - tl) * t - 3 * Math.sin(Math.PI * t));
      for (let y = Math.max(0, yTop); y < ch; y++) {
        const i = y * cw + x;
        if (alpha[i]) break;
        const d = y - yTop;
        const w = Math.min(1, Math.max(0, (d - 6) / 10)); // 0 = copa, 1 = avesso
        const k = 1 + 0.06 * grain(x, y);
        for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round((crown[c] * (1 - w) + inner[c] * w) * k);
        alpha[i] = 255;
        filled.push(i);
      }
    }
    blend(rgba, alpha, cw, ch, filled);
  }

  if (g.id === "jeans" && PHOTO.jeans) {
    const m = PHOTO.jeans;
    for (let y = 0; y < ch; y++) {
      const fy = y / ch;
      if (fy < m.crotch - 0.03) continue;
      const xa = Math.floor((interp(m.inner_left, fy) - 0.008) * cw);
      const xb = Math.ceil((interp(m.inner_right, fy) + 0.008) * cw);
      for (let x = Math.max(0, xa); x <= Math.min(cw - 1, xb); x++) {
        const i = y * cw + x;
        if (alpha[i] && L(i) > 150 && S(i) < 40) alpha[i] = 0;
      }
    }
    // Fio claro do fundo na borda do quadril (até ~15% da altura, onde não há espelho): 3 camadas.
    const lim = Math.round(0.15 * ch);
    for (let pass = 0; pass < 3; pass++) {
      const drop = [];
      for (let y = 1; y < lim; y++)
        for (let x = 1; x < cw - 1; x++) {
          const i = y * cw + x;
          if (!alpha[i] || L(i) < 140 || S(i) > 40) continue;
          if (!alpha[i - 1] || !alpha[i + 1] || !alpha[i - cw] || !alpha[i + cw]) drop.push(i);
        }
      for (const i of drop) alpha[i] = 0;
    }
  }

  // Halo: pixel da beirada clareado pelo fundo leva a cor média do tecido logo para dentro.
  // (Na calça a barra desfiada fica como está: os fios claros são da peça.)
  const edge = (i) => alpha[i] && (!alpha[i - 1] || !alpha[i + 1] || !alpha[i - cw] || !alpha[i + cw]);
  const keepBelow = g.id === "jeans" ? Math.round(0.94 * ch) : ch;
  const fixes = [];
  for (let y = 2; y < Math.min(ch - 2, keepBelow); y++)
    for (let x = 2; x < cw - 2; x++) {
      const i = y * cw + x;
      if (!edge(i)) continue;
      const m = [0, 0, 0];
      let n = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = i + dy * cw + dx;
          if (!alpha[j] || edge(j)) continue;
          for (let c = 0; c < 3; c++) m[c] += rgba[j * 4 + c];
          n++;
        }
      if (n < 3) continue;
      const avg = m.map((v) => v / n);
      const lumAvg = lumOf(avg[0], avg[1], avg[2]);
      // Só corrige o que destoa na direção do fundo claro (peças escuras) ou de sombra (peças claras).
      const diff = L(i) - lumAvg;
      if (dark ? diff > 18 : diff < -18) fixes.push([i, avg]);
    }
  for (const [i, avg] of fixes) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(avg[c]);
}

export async function cutAll() {
  const img = await loadRGB(SRC);
  const { w, h, data } = img;
  const blur = await blurredRGB(SRC, 1.2);
  blur.fg = foregroundByGrowth(blur, { step: 6, rows: [452, 1080] });
  const blur2 = await blurredRGB(SRC, 2);
  const fine = foregroundByGrowth(blur2, { step: 2.6, rows: [452, 1080] });

  await mkdir(OUT, { recursive: true });
  const meta = {};
  for (const g of GARMENTS) {
    let m = baseMask(g, img, blur, fine);
    if (g.method === "fine") m = morph(morph(m, w, h, 2, "dilate"), w, h, 2, "erode");
    const [x0, x1, y0, y1] = g.box;
    const ax = g.axis;
    // Lado limpo + espelho.
    const full = new Uint8Array(w * h);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const onClean = g.clean === "left" ? x <= ax : x >= ax;
        const mx = Math.round(2 * ax - x);
        const src = onClean ? x : mx;
        if (src < 0 || src >= w) continue;
        // Regras de corte valem no lado limpo; o espelho herda.
        if (g.keep && !g.keep(src, y)) continue;
        full[y * w + x] = m[y * w + src];
      }
    // Gola transparente.
    if (g.neck) {
      const { cx, cy, rx, ry } = g.neck;
      for (let y = cy - ry; y <= cy + ry; y++)
        for (let x = cx - rx; x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) full[y * w + x] = 0;
      // Tudo acima da gola também sai (gancho/cabide).
      for (let y = y0; y < cy; y++) for (let x = cx - rx; x <= cx + rx; x++) full[y * w + x] = 0;
    }
    // Só a peça: descarta pontos soltos.
    largestComponent(full, w, { x0, x1, y0, y1 });
    // Caixa do recorte.
    let bx0 = w, bx1 = 0, by0 = h, by1 = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        if (full[y * w + x]) {
          if (x < bx0) bx0 = x;
          if (x > bx1) bx1 = x;
          if (y < by0) by0 = y;
          if (y > by1) by1 = y;
        }
    const pad = 6;
    bx0 -= pad; by0 -= pad; bx1 += pad; by1 += pad;
    const cw = bx1 - bx0 + 1;
    const ch = by1 - by0 + 1;
    const rgba = Buffer.alloc(cw * ch * 4);
    const alpha = Buffer.alloc(cw * ch);
    const px3 = (sx, sy) => (sy * w + Math.min(w - 1, Math.max(0, sx))) * 3;
    const lumAt = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Emenda do espelho: peso 1 dentro da área espelhada e rampa suave para fora
    // (FEATHER px), senão aparece um "corte" reto onde a troca acontece.
    const FEATHER = 14;
    const mirrorW = new Float32Array(cw * ch);
    if (g.mirrorPixels) {
      const hard = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) hard[y * cw + x] = g.mirrorPixels(x + bx0, y + by0) ? 1 : 0;
      // Distância (em px, aproximada por caixas) até a área espelhada.
      const dist = new Float32Array(cw * ch).fill(Infinity);
      for (let i = 0; i < hard.length; i++) if (hard[i]) dist[i] = 0;
      for (let pass = 0; pass < 2; pass++)
        for (let y = 0; y < ch; y++)
          for (let x = 0; x < cw; x++) {
            const yy = pass ? ch - 1 - y : y;
            const xx = pass ? cw - 1 - x : x;
            const i = yy * cw + xx;
            const d = pass ? 1 : -1;
            const nx = xx + d;
            const ny = yy + d;
            if (nx >= 0 && nx < cw) dist[i] = Math.min(dist[i], dist[yy * cw + nx] + 1);
            if (ny >= 0 && ny < ch) dist[i] = Math.min(dist[i], dist[ny * cw + xx] + 1);
          }
      for (let i = 0; i < dist.length; i++) mirrorW[i] = dist[i] === 0 ? 1 : Math.max(0, 1 - dist[i] / FEATHER) ** 2;
    }
    // Mesmo brilho dos dois lados da emenda: compara original × espelho na faixa de transição.
    let gain = 1;
    if (g.mirrorPixels) {
      let a = 0;
      let b = 0;
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const k = mirrorW[y * cw + x];
          if (k <= 0 || k >= 1 || !full[(y + by0) * w + x + bx0]) continue;
          a += lumAt(px3(x + bx0, y + by0));
          b += lumAt(px3(Math.round(2 * ax - (x + bx0)), y + by0));
        }
      if (a > 0 && b > 0) gain = Math.min(1.35, Math.max(0.75, a / b));
    }
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const sx = x + bx0;
        const sy = y + by0;
        const k = mirrorW[y * cw + x];
        const so = px3(sx, sy);
        const sm = px3(Math.round(2 * ax - sx), sy);
        const o = (y * cw + x) * 4;
        for (let c = 0; c < 3; c++) rgba[o + c] = Math.round(Math.min(255, data[so + c] * (1 - k) + data[sm + c] * gain * k));
        alpha[y * cw + x] = full[sy * w + sx] ? 255 : 0;
      }
    fixCutout(g, rgba, alpha, cw, ch, bx0, by0);
    // Borda suave: média 3x3 só no alfa.
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy;
            const xx = x + dx;
            if (yy < 0 || yy >= ch || xx < 0 || xx >= cw) continue;
            s += alpha[yy * cw + xx];
            n++;
          }
        rgba[(y * cw + x) * 4 + 3] = Math.round(s / n);
      }
    bleed(rgba, cw, ch);
    const file = `${OUT}${g.id}.png`;
    await sharp(rgba, { raw: { width: cw, height: ch, channels: 4 } }).png().toFile(file);
    meta[g.id] = { width: cw, height: ch, source: { x: bx0, y: by0 }, axis: ax - bx0 };
    if (preview) {
      await sharp({ create: { width: cw, height: ch, channels: 3, background: "#c9c9c6" } })
        .composite([{ input: file }])
        .png()
        .toFile(`${preview}/cut-${g.id}.png`);
    }
  }
  await writeFile(`${OUT}cutouts.json`, JSON.stringify(meta, null, 2));
  return meta;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(await cutAll());
}
