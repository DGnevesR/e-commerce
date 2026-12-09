import * as THREE from "three";

/**
 * Ajuste das roupas ao manequim, em tempo real (CPU).
 *
 * Cada ponto da roupa fica preso aos K pontos da pele mais próximos (pesos fixos, calculados no
 * corpo neutro) e guarda a sua distância até a pele. Quando o corpo muda (IMC), o ponto acompanha
 * a pele e mantém a distância. Quando o tamanho é menor que o sugerido, a distância encolhe até
 * colar na pele, e a barra das blusas sobe um pouco. A distância nunca fica abaixo de uma folga
 * mínima: roupa e corpo nunca se atravessam.
 */

const K = 6;

/** Grade espacial para achar os vértices mais próximos rapidamente. */
class Grid {
  private map = new Map<number, number[]>();
  constructor(private pos: Float32Array, private cell: number, include?: (i: number) => boolean) {
    for (let i = 0; i < pos.length / 3; i++) {
      if (include && !include(i)) continue;
      const k = this.key(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      const list = this.map.get(k);
      if (list) list.push(i);
      else this.map.set(k, [i]);
    }
  }
  private key(x: number, y: number, z: number) {
    const c = this.cell;
    return (Math.floor(x / c) + 512) + (Math.floor(y / c) + 512) * 1024 + (Math.floor(z / c) + 512) * 1048576;
  }
  /** Os k mais próximos de (x,y,z) até maxR células: grava índices e distâncias² (ordem crescente). */
  knn(x: number, y: number, z: number, k: number, idx: Int32Array, d2: Float32Array, maxR = 10) {
    const c = this.cell, p = this.pos;
    idx.fill(-1);
    d2.fill(Infinity);
    for (let r = 1; r <= maxR; r++) {
      const cx = Math.floor(x / c), cy = Math.floor(y / c), cz = Math.floor(z / c);
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++)
          for (let e = -r; e <= r; e++) {
            if (r > 1 && Math.max(Math.abs(a), Math.abs(b), Math.abs(e)) < r) continue; // só a casca nova
            const list = this.map.get(cx + a + 512 + (cy + b + 512) * 1024 + (cz + e + 512) * 1048576);
            if (!list) continue;
            for (const i of list) {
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
      // Achou k vizinhos mais perto que a casca seguinte: pode parar.
      if (idx[k - 1] >= 0 && d2[k - 1] <= (r * c) ** 2) break;
    }
  }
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
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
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
  private index: ArrayLike<number>;
  private w = { slim: NaN, heavy: NaN };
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
    this.baseGrid = new Grid(this.base, 0.03);
    this.arm = splitY === undefined ? new Uint8Array(this.base.length / 3) : findArms(this.base, this.index, splitY);
    this.growth = new Float32Array(this.base.length / 3);
  }

  /** Atualiza a pele para os pesos dados. Devolve true se mudou. */
  set(slim: number, heavy: number) {
    if (Math.abs(slim - this.w.slim) < 1e-4 && Math.abs(heavy - this.w.heavy) < 1e-4) return false;
    this.w = { slim, heavy };
    const { base, pos } = this;
    const s = this.deltas.slim, h = this.deltas.heavy;
    for (let i = 0; i < pos.length; i++) pos[i] = base[i] + (s ? s[i] * slim : 0) + (h ? h[i] * heavy : 0);
    vertexNormals(pos, this.index, this.nrm);
    const g = this.growth, bn = this.baseNrm;
    for (let i = 0; i < g.length; i++)
      g[i] = (pos[i * 3] - base[i * 3]) * bn[i * 3] + (pos[i * 3 + 1] - base[i * 3 + 1]) * bn[i * 3 + 1] + (pos[i * 3 + 2] - base[i * 3 + 2]) * bn[i * 3 + 2];
    this.version++;
    return true;
  }

  /** Grade da pele atual (para a checagem completa, quando o corpo para de mudar). */
  currentGrid(noArms = false) {
    if (noArms) {
      if (this.torsoGridVersion !== this.version) {
        this.torsoGrid = new Grid(this.pos, 0.035, (i) => !this.arm[i]);
        this.torsoGridVersion = this.version;
      }
      return this.torsoGrid!;
    }
    if (this.gridVersion !== this.version) {
      this.grid = new Grid(this.pos, 0.035);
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
  const weld = new Int32Array(n);
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    const f = seen.get(k);
    if (f === undefined) seen.set(k, i);
    weld[i] = f ?? i;
  }
  const arm = new Uint8Array(n);
  for (let y = splitY; y > splitY - 0.12; y -= 0.01) {
    const parent = Int32Array.from({ length: n }, (_, i) => i);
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

function bind(body: BodyField, grid: Grid, pts: Float32Array): Binding {
  const n = pts.length / 3;
  const idx = new Int32Array(n * K), w = new Float32Array(n * K), tan = new Float32Array(n * 3), dist = new Float32Array(n);
  const ki = new Int32Array(K), kd = new Float32Array(K);
  const B = body.base, N = body.baseNrm;
  for (let v = 0; v < n; v++) {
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
    let l = Math.hypot(nx, ny, nz);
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
  return { idx, w, tan, dist };
}

export interface FitOptions {
  /** Quanto da folga original fica (1 = tamanho sugerido; 0 = colado na pele). */
  ease: number;
  /** 0–1: quanto a barra sobe (blusa apertada subindo na barriga). */
  ride: number;
  /** Folga mínima entre roupa e pele (m). */
  gap: number;
}

/** Uma peça vestida: guarda o "molde" neutro e recalcula a malha para o corpo e o tamanho atuais. */
export class GarmentFit {
  private rest: Float32Array;
  private main: Binding;
  private lifted: Binding | null;
  private weld: Int32Array;
  private adj: Int32Array[] = [];
  private key = "";
  /** Muda a cada recálculo da malha (as camadas de fora sabem quando reconferir). */
  version = 0;
  private surface: Grid | null = null;
  private surfaceVersion = -1;
  /** 1 = ponto de manga (preso ao braço); 0 = tronco (preso só ao tronco). */
  private sleeve: Uint8Array;

  /**
   * @param lift  para blusas: a barra sobe até `amount` m, de 0 em `fromY` até o máximo em `toY`,
   *              só no tronco (|x| < maxX).
   */
  constructor(
    private geo: THREE.BufferGeometry,
    private body: BodyField,
    lift?: { fromY: number; toY: number; amount: number; maxX: number },
    /** Só prende a roupa nas partes do corpo que ela cobre (ex.: calça não segue os pés). */
    skin?: (x: number, y: number, z: number) => boolean,
  ) {
    this.rest = readAttr(geo.attributes.position);
    const B = body.base;
    const ok = (i: number) => !skin || skin(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]);
    const grid = skin ? new Grid(B, 0.03, ok) : body.baseGrid;
    // Ponto de manga = a maior parte dos vizinhos de pele é braço. O resto (tronco) se prende só ao
    // tronco: o braço nunca empurra nem puxa o tecido da lateral.
    const torsoGrid = new Grid(B, 0.03, (i) => ok(i) && !body.arm[i]);
    const all = bind(body, grid, this.rest);
    this.sleeve = new Uint8Array(this.rest.length / 3);
    for (let v = 0; v < this.sleeve.length; v++) {
      let a = 0;
      for (let k = 0; k < K; k++) if (body.arm[all.idx[v * K + k]]) a += all.w[v * K + k];
      this.sleeve[v] = a > 0.5 ? 1 : 0;
    }
    const pick = (pts: Float32Array) => {
      const b = bind(body, grid, pts), t = bind(body, torsoGrid, pts);
      for (let v = 0; v < this.sleeve.length; v++) {
        if (this.sleeve[v]) continue;
        for (let k = 0; k < K; k++) {
          b.idx[v * K + k] = t.idx[v * K + k];
          b.w[v * K + k] = t.w[v * K + k];
        }
        b.dist[v] = t.dist[v];
        for (let k = 0; k < 3; k++) b.tan[v * 3 + k] = t.tan[v * 3 + k];
      }
      return b;
    };
    this.main = pick(this.rest);
    if (lift) {
      const up = this.rest.slice();
      for (let v = 0; v < up.length / 3; v++) {
        const x = up[v * 3], y = up[v * 3 + 1];
        if (Math.abs(x) > lift.maxX) continue;
        const t = Math.min(1, Math.max(0, (lift.fromY - y) / (lift.fromY - lift.toY)));
        up[v * 3 + 1] = y + lift.amount * t * t * (3 - 2 * t);
      }
      this.lifted = pick(up);
    } else this.lifted = null;
    // Vértices duplicados na costura da UV recebem a mesma normal (sem "linha" no sombreado).
    const seen = new Map<string, number>();
    this.weld = new Int32Array(this.rest.length / 3);
    for (let v = 0; v < this.weld.length; v++) {
      const k = `${Math.round(this.rest[v * 3] * 1e4)},${Math.round(this.rest[v * 3 + 1] * 1e4)},${Math.round(this.rest[v * 3 + 2] * 1e4)}`;
      const first = seen.get(k);
      if (first === undefined) seen.set(k, v);
      this.weld[v] = first ?? v;
    }
    const sets = new Map<number, Set<number>>();
    const ix = geo.index ? geo.index.array : Array.from({ length: this.weld.length }, (_, i) => i);
    for (let f = 0; f < ix.length; f += 3) {
      const tri = [this.weld[ix[f]], this.weld[ix[f + 1]], this.weld[ix[f + 2]]];
      for (const a of tri) for (const b of tri) if (a !== b) (sets.get(a) ?? sets.set(a, new Set()).get(a)!).add(b);
    }
    this.adj = Array.from({ length: this.weld.length }, (_, v) => Int32Array.from(sets.get(this.weld[v]) ?? []));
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
      const l = Math.hypot(nx, ny, nz) || 1;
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

  private smooth(arr: Float32Array, lam: number, iters: number, only?: Uint8Array) {
    const tmp = new Float32Array(arr.length);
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

  /** Checagem completa contra a pele inteira (braço encostando no tronco etc.) — quando o corpo para. */
  guard(gap: number) {
    // Tronco confere só contra o tronco (o braço ao lado não empurra a lateral para fora).
    const all = this.body.currentGrid(), torso = this.body.currentGrid(true);
    const P = this.body.pos, N = this.body.nrm;
    const arr = (this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const ki = new Int32Array(1), kd = new Float32Array(1);
    let moved = false;
    for (let v = 0; v < arr.length / 3; v++) {
      (this.sleeve[v] ? all : torso).knn(arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2], 1, ki, kd);
      const i = ki[0];
      if (i < 0 || kd[0] > 0.0025) continue;
      const s = (arr[v * 3] - P[i * 3]) * N[i * 3] + (arr[v * 3 + 1] - P[i * 3 + 1]) * N[i * 3 + 1] + (arr[v * 3 + 2] - P[i * 3 + 2]) * N[i * 3 + 2];
      if (s < gap) {
        for (let k = 0; k < 3; k++) arr[v * 3 + k] += N[i * 3 + k] * (gap - s);
        moved = true;
      }
    }
    if (moved) this.finish();
  }

  /**
   * Alisa a parte da peça abaixo de maxY (na pose de repouso), com transição suave: depois de a pele
   * empurrar a barra para fora das coxas, o tecido atravessa reto de uma coxa à outra em vez de
   * formar uma aba no meio. Rode guard() depois.
   */
  relax(maxY: number, iters: number, lam: number) {
    const arr = (this.geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const only = new Uint8Array(arr.length / 3);
    for (let v = 0; v < only.length; v++) only[v] = this.rest[v * 3 + 1] < maxY ? 1 : 0;
    this.smooth(arr, lam, iters, only);
    this.finish();
  }

  /** Recalcula mesmo sem mudança de corpo/tamanho. */
  refresh(o: FitOptions) {
    this.key = "";
    this.update(o);
  }

  /**
   * Camadas: a peça de fora nunca entra na de baixo (barra da camiseta sobre o cós da calça,
   * moletom sobre a camiseta). Empurra pela normal da peça de baixo, só onde as duas se encostam.
   */
  outside(under: GarmentFit[], gap: number) {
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

  private finish() {
    this.version++;
    const g = this.geo;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    g.computeVertexNormals();
    const nrm = g.attributes.normal as THREE.BufferAttribute;
    const na = nrm.array as Float32Array;
    const acc = new Float32Array(na.length);
    for (let v = 0; v < this.weld.length; v++) for (let k = 0; k < 3; k++) acc[this.weld[v] * 3 + k] += na[v * 3 + k];
    for (let v = 0; v < this.weld.length; v++) {
      const r = this.weld[v] * 3;
      const l = Math.hypot(acc[r], acc[r + 1], acc[r + 2]) || 1;
      for (let k = 0; k < 3; k++) na[v * 3 + k] = acc[r + k] / l;
    }
    nrm.needsUpdate = true;
    g.computeBoundingSphere();
  }
}
