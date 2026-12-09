import * as THREE from "three";

/**
 * Ajuste das roupas ao manequim, em tempo real (CPU).
 *
 * Cada ponto da roupa fica preso aos K pontos da pele mais próximos (pesos fixos, calculados no
 * corpo neutro) e guarda a sua distância até a pele. Quando o corpo muda (IMC), o ponto acompanha
 * a pele e mantém a distância. Quando o tamanho é menor que o sugerido, a distância encolhe até
 * colar na pele, e a barra das blusas sobe um pouco. A distância nunca fica abaixo de uma folga
 * mínima: roupa e corpo nunca se atravessam.
 *
 * Desempenho: a amarração (achar os K vizinhos de cada ponto) é a conta mais cara; roda uma vez por
 * peça e corpo, em fatias de ~8 ms (a página continua respondendo), e quem usa guarda o resultado
 * (trocar a cor não refaz nada). A grade de busca é contígua (arrays) e só visita a casca nova.
 */

const K = 6;

/** Devolve a vez ao navegador (cliques e quadros seguem fluindo durante contas longas). */
export const yieldToMain = () =>
  new Promise<void>((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(0);
  });

/** Roda step(0..n-1) em fatias de ~8 ms, cedendo a vez entre elas. */
async function sliced(n: number, step: (v: number) => void) {
  let t = performance.now();
  for (let v = 0; v < n; v++) {
    step(v);
    if ((v & 127) === 127 && performance.now() - t > 8) {
      await yieldToMain();
      t = performance.now();
    }
  }
}

/** Grade espacial contígua (células em arrays) para achar os vértices mais próximos rapidamente. */
class Grid {
  private start: Int32Array;
  private items: Int32Array;
  private nx: number;
  private ny: number;
  private nz: number;
  private ox: number;
  private oy: number;
  private oz: number;
  constructor(private pos: Float32Array, private cell: number, include?: (i: number) => boolean) {
    const n = pos.length / 3;
    const use = new Uint8Array(n);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, m = 0;
    for (let i = 0; i < n; i++) {
      if (include && !include(i)) continue;
      use[i] = 1;
      m++;
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    if (!m) x0 = y0 = z0 = x1 = y1 = z1 = 0;
    this.ox = x0;
    this.oy = y0;
    this.oz = z0;
    this.nx = Math.floor((x1 - x0) / cell) + 1;
    this.ny = Math.floor((y1 - y0) / cell) + 1;
    this.nz = Math.floor((z1 - z0) / cell) + 1;
    const cells = this.nx * this.ny * this.nz;
    const start = new Int32Array(cells + 1);
    const cellOf = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (!use[i]) continue;
      const c =
        Math.floor((pos[i * 3] - x0) / cell) + this.nx * (Math.floor((pos[i * 3 + 1] - y0) / cell) + this.ny * Math.floor((pos[i * 3 + 2] - z0) / cell));
      cellOf[i] = c;
      start[c + 1]++;
    }
    for (let c = 0; c < cells; c++) start[c + 1] += start[c];
    const items = new Int32Array(m), fill = start.slice(0, cells);
    for (let i = 0; i < n; i++) if (cellOf[i] >= 0) items[fill[cellOf[i]]++] = i;
    this.start = start;
    this.items = items;
  }
  /** Os k mais próximos de (x,y,z) até maxR células: grava índices e distâncias² (ordem crescente). */
  knn(x: number, y: number, z: number, k: number, idx: Int32Array, d2: Float32Array, maxR = 10) {
    const c = this.cell, p = this.pos, st = this.start, it = this.items, nx = this.nx, ny = this.ny, nz = this.nz;
    idx.fill(-1);
    d2.fill(Infinity);
    const cx = Math.floor((x - this.ox) / c), cy = Math.floor((y - this.oy) / c), cz = Math.floor((z - this.oz) / c);
    for (let r = 0; r <= maxR; r++) {
      // Só a casca de raio r (por dentro já foi visitado).
      for (let a = -r; a <= r; a++) {
        const X = cx + a;
        if (X < 0 || X >= nx) continue;
        for (let b = -r; b <= r; b++) {
          const Y = cy + b;
          if (Y < 0 || Y >= ny) continue;
          const edge = a === -r || a === r || b === -r || b === r;
          for (let e = -r; e <= r; e += edge ? 1 : 2 * r) {
            const Z = cz + e;
            if (Z < 0 || Z >= nz) continue;
            const cell = X + nx * (Y + ny * Z);
            for (let q = st[cell], q1 = st[cell + 1]; q < q1; q++) {
              const i = it[q];
              const dx = p[i * 3] - x, dy = p[i * 3 + 1] - y, dz = p[i * 3 + 2] - z;
              const d = dx * dx + dy * dy + dz * dz;
              if (d >= d2[k - 1]) continue;
              let j = k - 1;
              while (j > 0 && d2[j - 1] > d) {
                d2[j] = d2[j - 1];
                idx[j] = idx[j - 1];
                j--;
              }
              d2[j] = d;
              idx[j] = i;
            }
          }
        }
      }
      // Achou k vizinhos mais perto que a casca seguinte: pode parar.
      if (idx[k - 1] >= 0 && d2[k - 1] <= (r * c) ** 2) break;
    }
  }
}

/** Índice do primeiro vértice na mesma posição (costuras da UV duplicam vértices). */
function weldIndex(pos: Float32Array) {
  const n = pos.length / 3;
  const weld = new Int32Array(n);
  const seen = new Map<number, number>();
  const Q = 40001;
  for (let i = 0; i < n; i++) {
    const k = Math.round(pos[i * 3] * 1e4) + 20000 + (Math.round(pos[i * 3 + 1] * 1e4) + 20000) * Q + (Math.round(pos[i * 3 + 2] * 1e4) + 20000) * Q * Q;
    const f = seen.get(k);
    if (f === undefined) seen.set(k, i);
    weld[i] = f ?? i;
  }
  return weld;
}

/** Vizinhos de cada vértice (pelos vértices soldados), sem repetição. */
function adjacency(weld: Int32Array, index: ArrayLike<number>): Int32Array[] {
  const n = weld.length;
  const start = new Int32Array(n + 1);
  for (let f = 0; f < index.length; f++) start[weld[index[f]] + 1] += 2;
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const nb = new Int32Array(start[n]), fill = start.slice(0, n);
  for (let f = 0; f < index.length; f += 3) {
    const a = weld[index[f]], b = weld[index[f + 1]], c = weld[index[f + 2]];
    nb[fill[a]++] = b;
    nb[fill[a]++] = c;
    nb[fill[b]++] = a;
    nb[fill[b]++] = c;
    nb[fill[c]++] = a;
    nb[fill[c]++] = b;
  }
  const lists: Int32Array[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const l = nb.subarray(start[i], start[i + 1]).sort();
    let m = 0;
    for (let q = 0; q < l.length; q++) if (l[q] !== i && (m === 0 || l[q] !== l[m - 1])) l[m++] = l[q];
    lists[i] = l.subarray(0, m);
  }
  return Array.from({ length: n }, (_, v) => lists[weld[v]]);
}

function readAttr(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    out[i * 3] = a.getX(i);
    out[i * 3 + 1] = a.getY(i);
    out[i * 3 + 2] = a.getZ(i);
  }
  return out;
}

function vertexNormals(pos: Float32Array, index: ArrayLike<number>, out: Float32Array) {
  out.fill(0);
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f] * 3, b = index[f + 1] * 3, c = index[f + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) {
      out[i] += nx;
      out[i + 1] += ny;
      out[i + 2] += nz;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]) || 1;
    out[i] /= l;
    out[i + 1] /= l;
    out[i + 2] /= l;
  }
}

/** Pele do manequim na CPU: posição e normal de cada vértice para o IMC atual (mesma conta do shader de morph). */
export class BodyField {
  readonly base: Float32Array;
  readonly pos: Float32Array;
  readonly nrm: Float32Array;
  readonly baseNrm: Float32Array;
  readonly baseGrid: Grid;
  /** 1 = pele do braço (abaixo da axila o braço é uma peça separada do tronco). */
  readonly arm: Uint8Array;
  /** Quanto cada ponto da pele saiu para fora (m, pela normal neutra) com o peso atual. */
  readonly growth: Float32Array;
  version = 0;
  private deltas: { slim: Float32Array | null; heavy: Float32Array | null };
  /** Normal de cada forma (magro, pesado) menos a normal neutra. */
  private nDeltas: { slim: Float32Array | null; heavy: Float32Array | null };
  private index: ArrayLike<number>;
  private w = { slim: NaN, heavy: NaN };
  private exact = false;
  private grid: Grid | null = null;
  private gridVersion = -1;
  private torsoGrid: Grid | null = null;
  private torsoGridVersion = -1;

  /** @param splitY altura logo abaixo da axila (onde o braço já se separa do tronco). */
  constructor(geo: THREE.BufferGeometry, dict: Record<string, number> | undefined, splitY?: number) {
    this.base = readAttr(geo.attributes.position);
    this.pos = this.base.slice();
    this.index = geo.index ? geo.index.array : Array.from({ length: this.base.length / 3 }, (_, i) => i);
    const morph = geo.morphAttributes.position ?? [];
    const pick = (name: string) => (dict && dict[name] !== undefined && morph[dict[name]] ? readAttr(morph[dict[name]]) : null);
    this.deltas = { slim: pick("slim"), heavy: pick("heavy") };
    this.nrm = new Float32Array(this.base.length);
    this.baseNrm = new Float32Array(this.base.length);
    vertexNormals(this.base, this.index, this.baseNrm);
    const shapeNormals = (d: Float32Array | null) => {
      if (!d) return null;
      const p = new Float32Array(this.base.length), out = new Float32Array(this.base.length);
      for (let i = 0; i < p.length; i++) p[i] = this.base[i] + d[i];
      vertexNormals(p, this.index, out);
      for (let i = 0; i < out.length; i++) out[i] -= this.baseNrm[i];
      return out;
    };
    this.nDeltas = { slim: shapeNormals(this.deltas.slim), heavy: shapeNormals(this.deltas.heavy) };
    this.baseGrid = new Grid(this.base, 0.03);
    this.arm = splitY === undefined ? new Uint8Array(this.base.length / 3) : findArms(this.base, this.index, splitY);
    this.growth = new Float32Array(this.base.length / 3);
  }

  /**
   * Atualiza a pele para os pesos dados. Devolve true se mudou. `exact` = normais da malha deformada
   * (corpo parado); sem ele, a mistura das normais de cada forma (bem mais barata, para a animação).
   */
  set(slim: number, heavy: number, exact = true) {
    const same = Math.abs(slim - this.w.slim) < 1e-4 && Math.abs(heavy - this.w.heavy) < 1e-4;
    if (same && (this.exact || !exact)) return false;
    this.w = { slim, heavy };
    this.exact = exact;
    const { base, pos } = this;
    const s = this.deltas.slim, h = this.deltas.heavy;
    for (let i = 0; i < pos.length; i++) pos[i] = base[i] + (s ? s[i] * slim : 0) + (h ? h[i] * heavy : 0);
    if (exact) vertexNormals(pos, this.index, this.nrm);
    // Animação: mistura das normais de cada forma, normalizada (a mesma conta do shader de morph).
    else this.blendNormals(slim, heavy);
    const g = this.growth, bn = this.baseNrm;
    for (let i = 0; i < g.length; i++)
      g[i] = (pos[i * 3] - base[i * 3]) * bn[i * 3] + (pos[i * 3 + 1] - base[i * 3 + 1]) * bn[i * 3 + 1] + (pos[i * 3 + 2] - base[i * 3 + 2]) * bn[i * 3 + 2];
    this.version++;
    return true;
  }

  private blendNormals(slim: number, heavy: number) {
    const ns = this.nDeltas.slim, nh = this.nDeltas.heavy, bn0 = this.baseNrm, nrm = this.nrm;
    for (let i = 0; i < nrm.length; i += 3) {
      const x = bn0[i] + (ns ? ns[i] * slim : 0) + (nh ? nh[i] * heavy : 0);
      const y = bn0[i + 1] + (ns ? ns[i + 1] * slim : 0) + (nh ? nh[i + 1] * heavy : 0);
      const z = bn0[i + 2] + (ns ? ns[i + 2] * slim : 0) + (nh ? nh[i + 2] * heavy : 0);
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      nrm[i] = x / l;
      nrm[i + 1] = y / l;
      nrm[i + 2] = z / l;
    }
  }

  /** Grade da pele atual (para a checagem completa, quando o corpo para de mudar). */
  currentGrid(noArms = false) {
    if (noArms) {
      if (this.torsoGridVersion !== this.version) {
        this.torsoGrid = new Grid(this.pos, 0.02, (i) => !this.arm[i]);
        this.torsoGridVersion = this.version;
      }
      return this.torsoGrid!;
    }
    if (this.gridVersion !== this.version) {
      this.grid = new Grid(this.pos, 0.02);
      this.gridVersion = this.version;
    }
    return this.grid!;
  }
}

/**
 * Pele dos braços: abaixo da axila, braço e tronco são pedaços separados da malha. Junta os vértices
 * duplicados (costuras da UV), separa as partes conexas abaixo de splitY e marca as que não são a
 * maior (tronco + pernas). Se o braço ainda encosta no tronco nessa altura, desce até separar.
 */
function findArms(pos: Float32Array, index: ArrayLike<number>, splitY: number) {
  const n = pos.length / 3;
  const weld = weldIndex(pos);
  const arm = new Uint8Array(n);
  const parent = new Int32Array(n);
  for (let y = splitY; y > splitY - 0.12; y -= 0.01) {
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (a: number): number => {
      while (parent[a] !== a) a = parent[a] = parent[parent[a]];
      return a;
    };
    const below = (i: number) => pos[i * 3 + 1] < y;
    for (let t = 0; t < index.length; t += 3) {
      const a = weld[index[t]], b = weld[index[t + 1]], c = weld[index[t + 2]];
      if (!below(a) || !below(b) || !below(c)) continue;
      parent[find(a)] = find(b);
      parent[find(b)] = find(c);
    }
    const size = new Map<number, number>(), sx = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      if (!below(weld[i])) continue;
      const r = find(weld[i]);
      size.set(r, (size.get(r) ?? 0) + 1);
      sx.set(r, (sx.get(r) ?? 0) + pos[i * 3]);
    }
    const comps = [...size.entries()].sort((p, q) => q[1] - p[1]);
    const arms = comps.slice(1).filter(([r, c]) => c > 300 && Math.abs((sx.get(r) ?? 0) / c) > 0.12).map(([r]) => r);
    if (arms.length >= 2) {
      const set = new Set(arms);
      for (let i = 0; i < n; i++) if (below(weld[i]) && set.has(find(weld[i]))) arm[i] = 1;
      return arm;
    }
  }
  return arm;
}

type Binding = { idx: Int32Array; w: Float32Array; tan: Float32Array; dist: Float32Array };

const newBinding = (n: number): Binding => ({ idx: new Int32Array(n * K), w: new Float32Array(n * K), tan: new Float32Array(n * 3), dist: new Float32Array(n) });
const copyBinding = (b: Binding): Binding => ({ idx: b.idx.slice(), w: b.w.slice(), tan: b.tan.slice(), dist: b.dist.slice() });

/** Prende o ponto v de pts aos K vizinhos de pele (pesos 1/d², normal média, distância e sobra tangencial). */
function bindOne(body: BodyField, grid: Grid, pts: Float32Array, v: number, out: Binding, ki: Int32Array, kd: Float32Array) {
  const { idx, w, tan, dist } = out;
  const B = body.base, N = body.baseNrm;
  const x = pts[v * 3], y = pts[v * 3 + 1], z = pts[v * 3 + 2];
  grid.knn(x, y, z, K, ki, kd);
  let sw = 0;
  for (let k = 0; k < K; k++) {
    const i = Math.max(0, ki[k] < 0 ? ki[0] : ki[k]);
    const ww = ki[k] < 0 ? (k === 0 ? 1 : 0) : 1 / (kd[k] + 1e-6);
    idx[v * K + k] = i;
    w[v * K + k] = ww;
    sw += ww;
  }
  let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < K; k++) {
    const i = idx[v * K + k], ww = (w[v * K + k] /= sw);
    px += B[i * 3] * ww;
    py += B[i * 3 + 1] * ww;
    pz += B[i * 3 + 2] * ww;
    nx += N[i * 3] * ww;
    ny += N[i * 3 + 1] * ww;
    nz += N[i * 3 + 2] * ww;
  }
  let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (l < 0.3) {
    const i = idx[v * K];
    nx = N[i * 3];
    ny = N[i * 3 + 1];
    nz = N[i * 3 + 2];
    l = 1;
  }
  nx /= l;
  ny /= l;
  nz /= l;
  const ox = x - px, oy = y - py, oz = z - pz;
  const d = ox * nx + oy * ny + oz * nz;
  dist[v] = d;
  tan[v * 3] = ox - nx * d;
  tan[v * 3 + 1] = oy - ny * d;
  tan[v * 3 + 2] = oz - nz * d;
}

export interface FitOptions {
  /** Quanto da folga original fica (1 = tamanho sugerido; 0 = colado na pele). */
  ease: number;
  /** 0–1: quanto a barra sobe (blusa apertada subindo na barriga). */
  ride: number;
  /** Folga mínima entre roupa e pele (m). */
  gap: number;
}

export interface FitSetup {
  /** Blusas: a barra sobe até `amount` m, de 0 em `fromY` até o máximo em `toY`, só no tronco (|x| < maxX). */
  lift?: { fromY: number; toY: number; amount: number; maxX: number };
  /** Só prende a roupa nas partes do corpo que ela cobre (ex.: calça não segue os pés). */
  skin?: (x: number, y: number, z: number) => boolean;
  /** Peça com mangas: a manga se prende ao braço. Sem mangas (calça), nada se prende ao braço nem à mão. */
  arms: boolean;
}

/** Uma peça vestida: guarda o "molde" neutro e recalcula a malha para o corpo e o tamanho atuais. */
export class GarmentFit {
  private rest: Float32Array;
  private main: Binding;
  private lifted: Binding | null = null;
  private weld: Int32Array;
  private adj: Int32Array[];
  private key = "";
  /** Muda a cada recálculo da malha (as camadas de fora sabem quando reconferir). */
  version = 0;
  /** Último estado conferido por inteiro (corpo, tamanho, camadas): não refaz a checagem à toa. */
  settled = "";
  private surface: Grid | null = null;
  private surfaceVersion = -1;
  /** 1 = ponto de manga (preso ao braço); 0 = tronco (preso só ao tronco). */
  private sleeve: Uint8Array;
  private index: ArrayLike<number>;
  private acc: Float32Array;

  private constructor(
    /** Malha da peça (recalculada na CPU; o mesh do provador desenha esta geometria). */
    readonly geo: THREE.BufferGeometry,
    private body: BodyField,
  ) {
    this.rest = readAttr(geo.attributes.position);
    const n = this.rest.length / 3;
    this.sleeve = new Uint8Array(n);
    this.main = newBinding(n);
    // Vértices duplicados na costura da UV recebem a mesma normal (sem "linha" no sombreado).
    this.weld = weldIndex(this.rest);
    this.index = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
    this.adj = adjacency(this.weld, this.index);
    this.acc = new Float32Array(n * 3);
    if (!geo.attributes.normal) geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    // Esfera de recorte fixa (com folga para o corpo mais pesado): não é refeita a cada quadro.
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius *= 1.35;
  }

  /** Monta o ajuste da peça em fatias (a página continua respondendo enquanto isso). */
  static async create(geo: THREE.BufferGeometry, body: BodyField, setup: FitSetup) {
    const fit = new GarmentFit(geo, body);
    await fit.bindAll(setup);
    return fit;
  }

  private async bindAll({ lift, skin, arms }: FitSetup) {
    const body = this.body, B = body.base, rest = this.rest, n = rest.length / 3, main = this.main;
    const ok = (i: number) => !skin || skin(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]);
    // O tronco se prende só ao tronco: o braço nunca empurra nem puxa o tecido da lateral.
    const torso = new Grid(B, 0.03, (i) => ok(i) && !body.arm[i]);
    const ki = new Int32Array(K), kd = new Float32Array(K);
    if (!arms) {
      await sliced(n, (v) => bindOne(body, torso, rest, v, main, ki, kd));
      return;
    }
    // Ponto de manga = a maior parte dos vizinhos de pele é braço; o resto se prende ao tronco.
    const all = skin ? new Grid(B, 0.03, ok) : body.baseGrid;
    await sliced(n, (v) => {
      bindOne(body, all, rest, v, main, ki, kd);
      let a = 0;
      for (let k = 0; k < K; k++) if (body.arm[main.idx[v * K + k]]) a += main.w[v * K + k];
      if (a > 0.5) this.sleeve[v] = 1;
      else bindOne(body, torso, rest, v, main, ki, kd);
    });
    if (!lift) return;
    // Barra "levantada" (blusa apertada subindo na barriga): só os pontos que sobem mudam.
    const up = rest.slice(), moved = new Uint8Array(n);
    for (let v = 0; v < n; v++) {
      const x = up[v * 3], y = up[v * 3 + 1];
      if (Math.abs(x) > lift.maxX) continue;
      const t = Math.min(1, Math.max(0, (lift.fromY - y) / (lift.fromY - lift.toY)));
      if (t <= 0) continue;
      up[v * 3 + 1] = y + lift.amount * t * t * (3 - 2 * t);
      moved[v] = 1;
    }
    const lifted = copyBinding(main);
    await sliced(n, (v) => {
      if (moved[v]) bindOne(body, this.sleeve[v] ? all : torso, up, v, lifted, ki, kd);
    });
    this.lifted = lifted;
  }

  /** Recalcula se o corpo ou o tamanho mudaram. Devolve true se a malha mudou. */
  update(o: FitOptions) {
    const key = `${this.body.version}|${o.ease.toFixed(3)}|${o.ride.toFixed(3)}|${o.gap}`;
    if (key === this.key) return false;
    this.key = key;
    const P = this.body.pos, N = this.body.nrm, G = this.body.growth;
    const out = this.geo.attributes.position as THREE.BufferAttribute;
    const arr = out.array as Float32Array;
    const n = this.rest.length / 3;
    const eval1 = (b: Binding, v: number, res: number[]) => {
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0, grow = 0;
      for (let k = 0; k < K; k++) {
        const i = b.idx[v * K + k], ww = b.w[v * K + k];
        grow += G[i] * ww;
        px += P[i * 3] * ww;
        py += P[i * 3 + 1] * ww;
        pz += P[i * 3 + 2] * ww;
        nx += N[i * 3] * ww;
        ny += N[i * 3 + 1] * ww;
        nz += N[i * 3 + 2] * ww;
      }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      // O corpo que cresce (barriga, quadril) ocupa a folga embaixo do tecido: o tecido só sai do
      // lugar quando a pele encosta nele. Corpo mais magro: o tecido acompanha a pele.
      const d0 = Math.max(o.gap, b.dist[v] - 0.9 * Math.max(0, grow));
      const d = d0 <= o.gap ? o.gap : o.gap + (d0 - o.gap) * o.ease;
      // Perto da pele a sobra tangencial também encolhe (o tecido "puxa" para o corpo).
      const t = 0.4 + 0.6 * Math.min(1, o.ease);
      res[0] = px + b.tan[v * 3] * t + (nx / l) * d;
      res[1] = py + b.tan[v * 3 + 1] * t + (ny / l) * d;
      res[2] = pz + b.tan[v * 3 + 2] * t + (nz / l) * d;
    };
    const a = [0, 0, 0], c = [0, 0, 0];
    const lim = o.gap * 0.8;
    for (let v = 0; v < n; v++) {
      eval1(this.main, v, a);
      if (this.lifted && o.ride > 0) {
        eval1(this.lifted, v, c);
        for (let k = 0; k < 3; k++) a[k] += (c[k] - a[k]) * o.ride;
      }
      arr[v * 3] = a[0];
      arr[v * 3 + 1] = a[1];
      arr[v * 3 + 2] = a[2];
    }
    // Roupa apertada: suaviza o tecido (sem amassados onde a folga sumiu).
    const tight = Math.max(0, Math.min(1, (1 - o.ease) * 1.4)) + o.ride * 0.5;
    if (tight > 0.05) this.smooth(arr, Math.min(0.6, tight * 0.5), 3);
    for (let v = 0; v < n; v++) {
      a[0] = arr[v * 3];
      a[1] = arr[v * 3 + 1];
      a[2] = arr[v * 3 + 2];
      // Garantia local: fora de cada vértice de pele a que o ponto está preso.
      const b = this.lifted && o.ride > 0.5 ? this.lifted : this.main;
      for (let k = 0; k < K; k++) {
        const i = b.idx[v * K + k];
        const s = (a[0] - P[i * 3]) * N[i * 3] + (a[1] - P[i * 3 + 1]) * N[i * 3 + 1] + (a[2] - P[i * 3 + 2]) * N[i * 3 + 2];
        if (s < lim && b.w[v * K + k] > 0.05) {
          a[0] += N[i * 3] * (lim - s);
          a[1] += N[i * 3 + 1] * (lim - s);
          a[2] += N[i * 3 + 2] * (lim - s);
        }
      }
      arr[v * 3] = a[0];
      arr[v * 3 + 1] = a[1];
      arr[v * 3 + 2] = a[2];
    }
    this.finish();
    return true;
  }

  private tmp: Float32Array | null = null;
  private smooth(arr: Float32Array, lam: number, iters: number, only?: Uint8Array) {
    const tmp = (this.tmp ??= new Float32Array(arr.length));
    for (let it = 0; it < iters; it++) {
      for (let v = 0; v < this.adj.length; v++) {
        const nb = this.adj[v];
        if (nb.length < 3 || (only && !only[v])) {
          for (let k = 0; k < 3; k++) tmp[v * 3 + k] = arr[v * 3 + k];
          continue;
        }
        let x = 0, y = 0, z = 0;
        for (const u of nb) {
          x += arr[u * 3];
          y += arr[u * 3 + 1];
          z += arr[u * 3 + 2];
        }
        tmp[v * 3] = arr[v * 3] + (x / nb.length - arr[v * 3]) * lam;
        tmp[v * 3 + 1] = arr[v * 3 + 1] + (y / nb.length - arr[v * 3 + 1]) * lam;
        tmp[v * 3 + 2] = arr[v * 3 + 2] + (z / nb.length - arr[v * 3 + 2]) * lam;
      }
      arr.set(tmp);
    }
  }

  /**
   * Checagem completa contra a pele inteira (braço encostando no tronco etc.), em fatias. Devolve
   * false (sem terminar) se `gone()` disser que o estado mudou no meio.
   */
  private async guard(gap: number, gone: () => boolean) {
    // Tronco confere só contra o tronco (o braço ao lado não empurra a lateral para fora).
    const all = this.body.currentGrid(), torso = this.body.currentGrid(true);
    const P = this.body.pos, N = this.body.nrm;
    const arr = (this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const ki = new Int32Array(1), kd = new Float32Array(1);
    let moved = false, t = performance.now();
    for (let v = 0; v < arr.length / 3; v++) {
      if ((v & 255) === 255 && performance.now() - t > 6) {
        await yieldToMain();
        if (gone()) return false;
        t = performance.now();
      }
      (this.sleeve[v] ? all : torso).knn(arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2], 1, ki, kd, 3);
      const i = ki[0];
      if (i < 0 || kd[0] > 0.0025) continue;
      const s = (arr[v * 3] - P[i * 3]) * N[i * 3] + (arr[v * 3 + 1] - P[i * 3 + 1]) * N[i * 3 + 1] + (arr[v * 3 + 2] - P[i * 3 + 2]) * N[i * 3 + 2];
      if (s < gap) {
        for (let k = 0; k < 3; k++) arr[v * 3 + k] += N[i * 3 + k] * (gap - s);
        moved = true;
      }
    }
    if (moved) this.finish();
    return true;
  }

  /**
   * Corpo parado: refaz o ajuste limpo, confere contra a pele inteira, alisa a barra (blusas, abaixo
   * de `hemY`) e passa por fora das peças de baixo. Roda em fatias (a página segue respondendo) e só
   * mostra o resultado no fim (sem "piscar" no meio). Devolve false se o estado mudou no meio.
   */
  async settle(o: FitOptions, hemY: number | null, under: GarmentFit[], stale: () => boolean) {
    this.hold = true;
    try {
      this.refresh(o);
      const key = this.key;
      const gone = () => stale() || this.key !== key;
      if (!(await this.guard(o.gap, gone))) return false;
      if (hemY !== null) {
        // Barra que passa do gancho: alisa e confere de novo (atravessa reto de coxa a coxa).
        this.relax(hemY, 10, 0.5);
        if (!(await this.guard(o.gap, gone))) return false;
      }
      if (under.length) {
        await yieldToMain();
        if (gone()) return false;
        this.outside(under, 0.0035);
      }
      return true;
    } finally {
      this.hold = false;
      this.finish();
    }
  }

  /**
   * Alisa a parte da peça abaixo de maxY (na pose de repouso), com transição suave: depois de a pele
   * empurrar a barra para fora das coxas, o tecido atravessa reto de uma coxa à outra em vez de
   * formar uma aba no meio. Confira contra a pele depois.
   */
  private relax(maxY: number, iters: number, lam: number) {
    const arr = (this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const only = new Uint8Array(arr.length / 3);
    for (let v = 0; v < only.length; v++) only[v] = this.rest[v * 3 + 1] < maxY ? 1 : 0;
    this.smooth(arr, lam, iters, only);
    this.finish();
  }

  /** Recalcula mesmo sem mudança de corpo/tamanho. */
  private refresh(o: FitOptions) {
    this.key = "";
    this.update(o);
  }

  /**
   * Camadas: a peça de fora nunca entra na de baixo (barra da camiseta sobre o cós da calça,
   * moletom sobre a camiseta). Empurra pela normal da peça de baixo, só onde as duas se encostam.
   */
  private outside(under: GarmentFit[], gap: number) {
    const arr = (this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const ki = new Int32Array(1), kd = new Float32Array(1);
    let moved = false;
    for (const u of under) {
      const P = (u.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const N = (u.geo.attributes.normal as THREE.BufferAttribute).array as Float32Array;
      if (!u.surface || u.surfaceVersion !== u.version) {
        u.surface = new Grid(P, 0.015);
        u.surfaceVersion = u.version;
      }
      for (let v = 0; v < arr.length / 3; v++) {
        u.surface.knn(arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2], 1, ki, kd, 2);
        const i = ki[0];
        if (i < 0 || kd[0] > 0.0009) continue;
        const s = (arr[v * 3] - P[i * 3]) * N[i * 3] + (arr[v * 3 + 1] - P[i * 3 + 1]) * N[i * 3 + 1] + (arr[v * 3 + 2] - P[i * 3 + 2]) * N[i * 3 + 2];
        if (s < gap) {
          for (let k = 0; k < 3; k++) arr[v * 3 + k] += N[i * 3 + k] * (gap - s);
          moved = true;
        }
      }
    }
    if (moved) this.finish();
  }

  /** Durante a checagem completa a malha só é mostrada no fim. */
  private hold = false;
  private finish() {
    this.version++;
    if (this.hold) return;
    const g = this.geo;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    const pos = (g.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const nrm = g.attributes.normal as THREE.BufferAttribute;
    const na = nrm.array as Float32Array;
    // Soma as normais das faces direto no vértice soldado (costura da UV sem "linha"), depois copia.
    const acc = this.acc, weld = this.weld, idx = this.index;
    acc.fill(0);
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const wa = weld[idx[f]] * 3, wb = weld[idx[f + 1]] * 3, wc = weld[idx[f + 2]] * 3;
      acc[wa] += nx;
      acc[wa + 1] += ny;
      acc[wa + 2] += nz;
      acc[wb] += nx;
      acc[wb + 1] += ny;
      acc[wb + 2] += nz;
      acc[wc] += nx;
      acc[wc + 1] += ny;
      acc[wc + 2] += nz;
    }
    for (let v = 0; v < weld.length; v++) {
      const r = weld[v] * 3;
      const x = acc[r], y = acc[r + 1], z = acc[r + 2];
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      na[v * 3] = x / l;
      na[v * 3 + 1] = y / l;
      na[v * 3 + 2] = z / l;
    }
    nrm.needsUpdate = true;
  }
}
