/**
 * Compacta os GLB do provador (corpos e roupas) com EXT_meshopt_compression.
 *
 * - Reordena triângulos e vértices (meshopt) — a ordem não importa ao provador, que monta tudo na CPU.
 * - Atributos em float passam pelo filtro EXPONENTIAL com expoente único por eixo (decodifica de volta
 *   para float32, sem KHR_mesh_quantization): erro máximo ~0,06 mm nas posições e ~0,2 mm nos morphs.
 *   Vértices iguais continuam iguais (a solda da costura da UV segue funcionando).
 * - Roupas: tira os morphs e as normais (o provador recalcula a malha e as normais na CPU).
 * - Morphs "sparse" viram densos (comprimem melhor).
 * - Já compactado: pula.
 *
 * Uso: node pack-models.mjs ../frontend/public/models
 * O decodificador vem no useGLTF do drei (three-stdlib), sem nada a configurar no site.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

// O meshoptimizer já vem no frontend (dependência do @types/three).
const require = createRequire(new URL("../frontend/package.json", import.meta.url));
let MeshoptEncoder;
try {
  ({ MeshoptEncoder } = await import(pathToFileURL(require.resolve("meshoptimizer")).href));
} catch {
  console.error("meshoptimizer não encontrado: rode `npm install` em frontend/.");
  process.exit(1);
}
await MeshoptEncoder.ready;

const EXT = "EXT_meshopt_compression";
const FLOAT = 5126;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGlb(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: não é GLB`);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen;
  const bin = binStart < b.length ? b.subarray(binStart + 8, binStart + 8 + b.readUInt32LE(binStart)) : Buffer.alloc(0);
  return { json, bin };
}

function writeGlb(file, json, bin) {
  const pad = (buf, fill) => (buf.length % 4 ? Buffer.concat([buf, Buffer.alloc(4 - (buf.length % 4), fill)]) : buf);
  const j = pad(Buffer.from(JSON.stringify(json), "utf8"), 0x20);
  const b = pad(bin, 0);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const chunk = (len, type) => {
    const c = Buffer.alloc(8);
    c.writeUInt32LE(len, 0);
    c.writeUInt32LE(type, 4);
    return c;
  };
  writeFileSync(file, Buffer.concat([head, chunk(j.length, 0x4e4f534a), j, chunk(b.length, 0x004e4942), b]));
}

/** Roupas: sem morphs nem normais (a malha é refeita na CPU). Depois tira o que ficou sem uso. */
function stripGarment(json) {
  for (const mesh of json.meshes) {
    delete mesh.weights;
    if (mesh.extras) delete mesh.extras.targetNames;
    for (const p of mesh.primitives) {
      delete p.targets;
      delete p.attributes.NORMAL;
    }
  }
  prune(json);
}

/** Remove acessores e bufferViews que nada mais usa (e renumera). */
function prune(json) {
  const used = new Set();
  for (const mesh of json.meshes)
    for (const p of mesh.primitives) {
      Object.values(p.attributes).forEach((a) => used.add(a));
      if (p.indices !== undefined) used.add(p.indices);
      (p.targets ?? []).forEach((t) => Object.values(t).forEach((a) => used.add(a)));
    }
  const accMap = new Map();
  json.accessors = json.accessors.filter((_, i) => used.has(i));
  [...used].sort((a, b) => a - b).forEach((old, i) => accMap.set(old, i));
  for (const mesh of json.meshes)
    for (const p of mesh.primitives) {
      for (const k of Object.keys(p.attributes)) p.attributes[k] = accMap.get(p.attributes[k]);
      if (p.indices !== undefined) p.indices = accMap.get(p.indices);
      for (const t of p.targets ?? []) for (const k of Object.keys(t)) t[k] = accMap.get(t[k]);
    }
  const views = new Set();
  for (const a of json.accessors) {
    if (a.bufferView !== undefined) views.add(a.bufferView);
    if (a.sparse) {
      views.add(a.sparse.indices.bufferView);
      views.add(a.sparse.values.bufferView);
    }
  }
  (json.images ?? []).forEach((img) => img.bufferView !== undefined && views.add(img.bufferView));
  const viewMap = new Map();
  [...views].sort((a, b) => a - b).forEach((old, i) => viewMap.set(old, i));
  json.bufferViews = json.bufferViews.filter((_, i) => views.has(i));
  for (const a of json.accessors) {
    if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
    if (a.sparse) {
      a.sparse.indices.bufferView = viewMap.get(a.sparse.indices.bufferView);
      a.sparse.values.bufferView = viewMap.get(a.sparse.values.bufferView);
    }
  }
  (json.images ?? []).forEach((img) => img.bufferView !== undefined && (img.bufferView = viewMap.get(img.bufferView)));
}

const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** Cópia densa dos valores de um acessor (resolve "sparse"). */
function readAccessor(json, bin, a) {
  const T = ARRAY[a.componentType], comps = COMPS[a.type], n = a.count * comps;
  const view = (vi, off, TT, count) => {
    const v = json.bufferViews[vi];
    if (v.byteStride && v.byteStride !== TT.BYTES_PER_ELEMENT * comps) throw new Error("bufferView intercalada não suportada");
    const start = (v.byteOffset ?? 0) + (off ?? 0);
    return new TT(bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + count * TT.BYTES_PER_ELEMENT));
  };
  const out = a.bufferView !== undefined ? view(a.bufferView, a.byteOffset, T, n) : new T(n);
  if (a.sparse) {
    const sp = a.sparse;
    const idx = view(sp.indices.bufferView, sp.indices.byteOffset, ARRAY[sp.indices.componentType], sp.count);
    const val = view(sp.values.bufferView, sp.values.byteOffset, T, sp.count * comps);
    for (let k = 0; k < sp.count; k++) for (let c = 0; c < comps; c++) out[idx[k] * comps + c] = val[k * comps + c];
  }
  return out;
}

/** Filtro de cada atributo (SharedComponent = expoente único por eixo: quase uma quantização). */
function filterFor(role) {
  if (role === "POSITION") return { bits: 15, mode: "SharedComponent" };
  if (role === "TARGET_POSITION") return { bits: 13, mode: "SharedComponent" };
  if (role === "NORMAL") return { bits: 11, mode: "SharedComponent" };
  if (role === "TARGET_NORMAL") return { bits: 10, mode: "SharedComponent" };
  if (role.startsWith("TEXCOORD")) return { bits: 14, mode: "SharedComponent" };
  return { bits: 16, mode: "Separate" };
}

function pack(file, garment) {
  const { json, bin } = readGlb(file);
  if ((json.extensionsUsed ?? []).includes(EXT)) return null;
  if (json.buffers.length !== 1 || json.images?.length) throw new Error(`${file}: formato inesperado`);
  if (garment) stripGarment(json);
  // Acessores da malha, densos, com o papel de cada um.
  const role = new Map();
  for (const mesh of json.meshes)
    for (const p of mesh.primitives) {
      for (const [name, i] of Object.entries(p.attributes)) role.set(i, name);
      if (p.indices !== undefined) role.set(p.indices, "INDICES");
      for (const t of p.targets ?? []) for (const [name, i] of Object.entries(t)) role.set(i, `TARGET_${name}`);
    }
  const data = json.accessors.map((a) => readAccessor(json, bin, a));

  // Uma malha só: reordena triângulos (cache de vértices) e vértices (ordem de uso) — comprime bem mais.
  const prims = json.meshes.flatMap((m) => m.primitives);
  if (prims.length === 1 && prims[0].indices !== undefined && (prims[0].mode ?? 4) === 4) {
    const p = prims[0];
    const idx = Uint32Array.from(data[p.indices]);
    const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, false);
    const per = [...Object.values(p.attributes), ...(p.targets ?? []).flatMap((t) => Object.values(t))];
    for (const i of new Set(per)) {
      const a = json.accessors[i], comps = COMPS[a.type], src = data[i];
      const dst = new src.constructor(unique * comps);
      for (let v = 0; v < remap.length; v++) {
        const r = remap[v];
        if (r === 0xffffffff) continue;
        for (let c = 0; c < comps; c++) dst[r * comps + c] = src[v * comps + c];
      }
      data[i] = dst;
      a.count = unique;
    }
    const ia = json.accessors[p.indices];
    data[p.indices] = unique <= 65535 ? Uint16Array.from(idx) : idx;
    ia.componentType = unique <= 65535 ? 5123 : 5125;
  }

  // Um bufferView por acessor, comprimido.
  const parts = [];
  let binLen = 0, fallbackLen = 0;
  const push = (buf) => {
    const at = binLen;
    parts.push(buf);
    binLen += buf.length;
    const pad = (4 - (binLen % 4)) % 4;
    if (pad) {
      parts.push(Buffer.alloc(pad));
      binLen += pad;
    }
    return at;
  };
  json.bufferViews = json.accessors.map((a, i) => {
    delete a.sparse;
    delete a.byteOffset;
    a.bufferView = i;
    const r = role.get(i) ?? "OTHER";
    const arr = data[i];
    const elem = SIZE[a.componentType] * COMPS[a.type];
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const isIndex = r === "INDICES";
    const ok = isIndex ? elem === 2 || elem === 4 : elem % 4 === 0 && elem <= 256;
    if (!ok) return { buffer: 0, byteOffset: push(Buffer.from(bytes)), byteLength: bytes.length };
    let src = bytes, filter;
    if (!isIndex && a.componentType === FLOAT) {
      const f = filterFor(r);
      src = MeshoptEncoder.encodeFilterExp(arr, a.count, elem, f.bits, f.mode);
      filter = "EXPONENTIAL";
    }
    const mode = isIndex ? "TRIANGLES" : "ATTRIBUTES";
    const enc = MeshoptEncoder.encodeGltfBuffer(src, a.count, elem, mode);
    const at = push(Buffer.from(enc.buffer, enc.byteOffset, enc.byteLength));
    // A view aponta para o buffer "reserva" (sem dados); os dados de verdade estão na extensão.
    const view = {
      buffer: 1,
      byteOffset: fallbackLen,
      byteLength: bytes.length,
      ...(isIndex ? { target: 34963 } : { byteStride: elem, target: 34962 }),
      extensions: { [EXT]: { buffer: 0, byteOffset: at, byteLength: enc.byteLength, byteStride: elem, count: a.count, mode, ...(filter ? { filter } : {}) } },
    };
    fallbackLen += Math.ceil(bytes.length / 4) * 4;
    return view;
  });
  json.buffers = [{ byteLength: binLen }, { byteLength: fallbackLen, extensions: { [EXT]: { fallback: true } } }];
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), EXT])];
  json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), EXT])];
  const out = Buffer.concat(parts);
  writeGlb(file, json, out);
  return out.length;
}

const root = process.argv[2];
if (!root) {
  console.error("Uso: node pack-models.mjs <pasta dos modelos>");
  process.exit(1);
}
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/^(body-.*|(tee|shirt|hoodie|jeans)-.*)\.glb$/.test(name)) files.push(p);
  }
};
walk(root);
for (const f of files) {
  const before = statSync(f).size;
  const garment = /[\\/]garments[\\/]/.test(f);
  const res = pack(f, garment);
  const name = relative(root, f);
  if (res === null) console.log(`${name}: já compactado`);
  else console.log(`${name}: ${(before / 1e6).toFixed(2)} MB → ${(statSync(f).size / 1e6).toFixed(2)} MB`);
}
