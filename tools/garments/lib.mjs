// Utilitários de imagem para recortar roupas de uma foto com fundo de estúdio.
import sharp from "sharp";

export async function loadRGB(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** Fundo estimado por linha: média das bordas esquerda/direita, interpolada em x. */
export function backgroundModel(img, margin = 40) {
  const { data, w, h } = img;
  const left = new Float32Array(h * 3);
  const right = new Float32Array(h * 3);
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let l = 0;
      let r = 0;
      for (let x = 5; x < 5 + margin; x++) {
        l += data[(y * w + x) * 3 + c];
        r += data[(y * w + (w - 1 - x)) * 3 + c];
      }
      left[y * 3 + c] = l / margin;
      right[y * 3 + c] = r / margin;
    }
  }
  return (x, y, c) => {
    const t = x / (w - 1);
    return left[y * 3 + c] * (1 - t) + right[y * 3 + c] * t;
  };
}

/** Distância de cor de cada pixel ao fundo estimado (0–441). */
export function diffMap(img, bg) {
  const { data, w, h } = img;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let c = 0; c < 3; c++) {
        const d = data[(y * w + x) * 3 + c] - bg(x, y, c);
        s += d * d;
      }
      out[y * w + x] = Math.sqrt(s);
    }
  return out;
}

/** Preenche buracos: tudo que não é alcançável a partir da borda da caixa vira máscara. */
export function fillHoles(mask, w, box) {
  const { x0, x1, y0, y1 } = box;
  const bw = x1 - x0;
  const bh = y1 - y0;
  const seen = new Uint8Array(bw * bh);
  const stack = [];
  const push = (x, y) => {
    if (x < x0 || x >= x1 || y < y0 || y >= y1) return;
    const i = (y - y0) * bw + (x - x0);
    if (seen[i] || mask[y * w + x]) return;
    seen[i] = 1;
    stack.push(x, y);
  };
  for (let x = x0; x < x1; x++) {
    push(x, y0);
    push(x, y1 - 1);
  }
  for (let y = y0; y < y1; y++) {
    push(x0, y);
    push(x1 - 1, y);
  }
  while (stack.length) {
    const y = stack.pop();
    const x = stack.pop();
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) if (!seen[(y - y0) * bw + (x - x0)]) mask[y * w + x] = 1;
}

/** Mantém só o maior componente conectado dentro da caixa. */
export function largestComponent(mask, w, box) {
  const { x0, x1, y0, y1 } = box;
  const label = new Int32Array(mask.length);
  let best = 0;
  let bestSize = 0;
  let next = 1;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      if (!mask[i] || label[i]) continue;
      const id = next++;
      let size = 0;
      const stack = [i];
      label[i] = id;
      while (stack.length) {
        const j = stack.pop();
        size++;
        const jx = j % w;
        const jy = (j - jx) / w;
        for (const [nx, ny] of [[jx + 1, jy], [jx - 1, jy], [jx, jy + 1], [jx, jy - 1]]) {
          if (nx < x0 || nx >= x1 || ny < y0 || ny >= y1) continue;
          const k = ny * w + nx;
          if (mask[k] && !label[k]) {
            label[k] = id;
            stack.push(k);
          }
        }
      }
      if (size > bestSize) {
        bestSize = size;
        best = id;
      }
    }
  for (let i = 0; i < mask.length; i++) mask[i] = label[i] === best ? 1 : 0;
}

/** Erosão/dilatação simples (raio em px) para limpar o contorno. */
export function morph(mask, w, h, r, op) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = op === "erode" ? 1 : 0;
      for (let dy = -r; dy <= r && (op === "erode" ? v : !v); dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const nx = x + dx;
          const ny = y + dy;
          const m = nx >= 0 && nx < w && ny >= 0 && ny < h ? mask[ny * w + nx] : 0;
          if (op === "erode" && !m) {
            v = 0;
            break;
          }
          if (op === "dilate" && m) {
            v = 1;
            break;
          }
        }
      out[y * w + x] = v;
    }
  return out;
}

/**
 * Fundo por crescimento de região a partir das bordas: só atravessa passos
 * pequenos de cor (o fundo de estúdio é um degradê suave; a borda da roupa é um salto).
 * Devolve máscara 1 = roupa (tudo que o fundo não alcançou).
 */
export function foregroundByGrowth(img, { step = 7, rows } = {}) {
  const { data, w, h } = img;
  const bg = new Uint8Array(w * h);
  const stack = [];
  const y0 = rows?.[0] ?? 0;
  const y1 = rows?.[1] ?? h;
  const seed = (x, y) => {
    const i = y * w + x;
    if (!bg[i]) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  // Sementes só nas laterais: em cima há cabides, embaixo a franja da calça.
  for (let y = y0; y < y1; y++) {
    seed(0, y);
    seed(w - 1, y);
  }
  const dist = (a, b) => {
    let s = 0;
    for (let c = 0; c < 3; c++) {
      const d = data[a * 3 + c] - data[b * 3 + c];
      s += d * d;
    }
    return Math.sqrt(s);
  };
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    const y = (i - x) / w;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || nx >= w || ny < y0 || ny >= y1) continue;
      const j = ny * w + nx;
      if (bg[j]) continue;
      if (dist(i, j) <= step) {
        bg[j] = 1;
        stack.push(j);
      }
    }
  }
  const fg = new Uint8Array(w * h);
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) fg[y * w + x] = bg[y * w + x] ? 0 : 1;
  return fg;
}

export async function blurredRGB(file, sigma = 1.2) {
  const { data, info } = await sharp(file).removeAlpha().blur(sigma).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

export async function saveMaskPreview(mask, w, h, file, scale = 0.5) {
  const buf = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) buf[i] = mask[i] ? 255 : 0;
  await sharp(buf, { raw: { width: w, height: h, channels: 1 } })
    .resize({ width: Math.round(w * scale) })
    .png()
    .toFile(file);
}
