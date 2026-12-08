// Recorta as 4 peças da foto da arara (source/rack.webp) em PNGs com fundo transparente.
// As peças se sobrepõem na foto; por isso cada uma é recortada do lado "limpo" e
// espelhada no eixo do cabide (as roupas penduradas são quase simétricas).
// Uso: node garments/cutout.mjs [pasta-de-prévia]
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { blurredRGB, fillHoles, foregroundByGrowth, largestComponent, loadRGB, morph } from "./lib.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SRC = here("./source/rack.webp");
const OUT = here("./out/");
const preview = process.argv[2];

/**
 * box: [x0, x1, y0, y1] na foto original. axis: x do gancho do cabide.
 * clean: lado sem sobreposição. mirrorPixels: abaixo/acima deste x usa os pixels espelhados
 * (a parte que está escondida atrás de outra peça). neck: elipse da gola que vira transparente
 * (mostra o pescoço do manequim em vez do cabide).
 */
export const GARMENTS = [
  // A camiseta não pende centrada no gancho: eixo medido pelas bainhas das mangas.
  // A lateral direita fica atrás do moletom (x > ~292): usa o lado esquerdo espelhado (a estampa termina antes).
  { id: "tee", box: [30, 380, 474, 950], axis: 191, clean: "left", method: "dark", mirrorPixels: (x) => x > 292, neck: { cx: 196, cy: 503, rx: 50, ry: 30 } },
  { id: "hoodie", box: [296, 540, 492, 968], axis: 419.5, clean: "right", method: "dark", mirrorPixels: (x) => x < 372, neck: { cx: 419, cy: 512, rx: 22, ry: 18 } },
  // A borda direita da calça encosta na manga da camisa: limita por uma reta da cintura à barra.
  // A manga do moletom passa na frente da perna esquerda: ali usa os pixels espelhados.
  { id: "jeans", box: [466, 806, 503, 1079], axis: 647.5, clean: "right", method: "dark", mirrorPixels: (x, y) => x < 515 || (x < 582 && y > 560 && y < 985), keep: (x, y) => x <= 744 + ((y - 503) * (792 - 744)) / (1072 - 503) },
  { id: "shirt", box: [742, 1046, 455, 1062], axis: 884, clean: "right", method: "scan", mirrorPixels: (x) => x < 798, neck: { cx: 890, cy: 500, rx: 44, ry: 22 } },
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
  const m = new Uint8Array(img.w * img.h);
  sm.forEach((xr, k) => {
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
