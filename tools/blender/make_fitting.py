"""
Provador virtual — corpos e roupas 3D (Blender 5.x, sem interface).

Corpo: "Human Base Meshes" (Blender Studio, CC0) com acabamento de manequim de loja,
       altura normalizada e shape keys "slim"/"heavy" (o site mistura pelo IMC).
Roupas: cada peça nasce da própria superfície do corpo (mesma região que ela cobre),
        ganha o volume do modelo (oversized, perna larga, cropped), tem as bordas
        acertadas (barra, punho, gola) e cai por simulação de tecido do Blender,
        colidindo com o corpo. Depois: espessura, UV (frente com a estampa da foto,
        costas lisas) e as mesmas shape keys do corpo — a roupa acompanha o IMC.

Saída:
  <out>/body-<sexo>.glb                  corpo com morphs
  <out>/garments/<peca>-<sexo>.glb       roupa com morphs e UV
  <out>/bodies.json (+ --data)           medidas usadas no site

Uso (na pasta tools/):
  blender -b --factory-startup -P blender/make_fitting.py -- --out ../frontend/public/models \
      --data ../frontend/src/data/bodies.json [--only tee,jeans] [--sex feminino] [--preview <pasta>]
O pacote base fica em tools/blender/vendor (baixe em download.blender.org/demo/asset-bundles/human-base-meshes/).
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fitting_body as fb  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
args = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}
OUT = os.path.abspath(args.get("out", os.path.join(HERE, "../../frontend/public/models")))
DATA = args.get("data")
PREVIEW = args.get("preview")
ONLY = set(args["only"].split(",")) if "only" in args else None
SEXES = args["sex"].split(",") if "sex" in args else ["feminino", "masculino"]
GARMENTS_JSON = os.path.join(HERE, "../../frontend/src/data/garments.json")
os.makedirs(os.path.join(OUT, "garments"), exist_ok=True)


def smoothstep(a, b, x):
    if a == b:
        return 1.0 if x >= b else 0.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)


# ============================================================================
# Corpo
# ============================================================================

# Quanto a pele sai (+) ou entra (−) ao longo da normal, em metros, em cada shape key.
# "heavy" = IMC ~30 e "slim" = IMC ~18 (o site usa peso 0–1.7 / 0–1.15; ver src/lib/body.ts).
AMOUNT = {
    "heavy": dict(torso=0.018, belly=0.034, flank=0.012, chest=0.006, glute=0.014, upper_back=0.006,
                  shoulder=0.010, neck=0.012, chin=0.010, head=0.002,
                  arm_up=0.019, arm_low=0.007, wrist=0.003, hand=0.0015,
                  thigh=0.024, knee=0.011, calf=0.010, ankle=0.003, foot=0.001),
    "slim": dict(torso=-0.009, belly=-0.010, flank=-0.004, chest=-0.002, glute=-0.006, upper_back=-0.002,
                 shoulder=-0.004, neck=-0.004, chin=-0.002, head=0.0,
                 arm_up=-0.008, arm_low=-0.004, wrist=-0.001, hand=0.0,
                 thigh=-0.011, knee=-0.004, calf=-0.005, ankle=-0.001, foot=0.0),
}


def bump(x, c, w):
    return math.exp(-(((x - c) / w) ** 2))


class Body:
    def __init__(self, sex):
        self.sex = sex
        self.H = fb.HEIGHTS[sex]
        self.obj = fb.load_body(sex, HERE, level=1)
        me = self.obj.data
        self.coords = fb.use_mesh(me)
        self.faces = [tuple(p.vertices) for p in me.polygons]
        lm = fb.landmarks(self.coords, self.H)
        self.lm = fb.prepare(self.coords, lm, self.H)
        self.regions = fb.classify(self.coords, self.lm)
        self.adj = [[] for _ in self.coords]
        for e in me.edges:
            a, b = e.vertices
            self.adj[a].append(b)
            self.adj[b].append(a)
        self._tables()

    # -- tabelas por altura (1 cm): centro e meias-larguras do tronco; centro/raio das pernas;
    #    borda interna do braço (para a roupa não atravessar o braço).
    def _tables(self):
        n = int(self.H / 0.01) + 2
        self.t_center, self.t_hx, self.t_hy = [0.0] * n, [0.0] * n, [0.0] * n
        self.leg_c, self.leg_r = [None] * n, [0.0] * n
        self.arm_in = [9.0] * n
        for i in range(n):
            z = i * 0.01
            body, arms = fb.parts(z)
            center = [lp for lp in body if min(p.x for p in lp) < 0 < max(p.x for p in lp)]
            if center:
                lp = max(center, key=len)
                ys = [p.y for p in lp]
                self.t_center[i] = (min(ys) + max(ys)) / 2
                self.t_hx[i] = max(abs(p.x) for p in lp)
                self.t_hy[i] = (max(ys) - min(ys)) / 2
            left = [lp for lp in body if sum(p.x for p in lp) > 0 and lp not in center]
            if left:
                lp = left[0]
                c = Vector((sum(p.x for p in lp) / len(lp), sum(p.y for p in lp) / len(lp)))
                self.leg_c[i] = c
                self.leg_r[i] = sum((Vector((p.x, p.y)) - c).length for p in lp) / len(lp)
            la = [lp for lp in arms if sum(p.x for p in lp) > 0]
            if la:
                self.arm_in[i] = min(min(p.x for p in lp) for lp in la)
        # Preenche buracos (alturas sem tronco/perna) com o vizinho mais próximo.
        for arr in (self.t_center, self.t_hx, self.t_hy):
            last = 0.0
            for i in range(n):
                if arr[i]:
                    last = arr[i]
                else:
                    arr[i] = last

    def at(self, arr, z):
        i = min(len(arr) - 1, max(0, int(round(z / 0.01))))
        return arr[i]

    def leg_center(self, z, side):
        i = min(len(self.leg_c) - 1, max(0, int(round(z / 0.01))))
        j = i
        while j > 0 and self.leg_c[j] is None:
            j -= 1
        c = self.leg_c[j] or Vector((0.09, 0.0))
        return Vector((c.x * side, c.y)), self.leg_r[j]

    def arm_axis(self, p):
        """(ponto no eixo, t, lado) do braço mais próximo do ponto."""
        side = 1 if p.x >= 0 else -1
        sj = self.lm["shoulderJoint"].copy()
        ad = self.lm["armDir"].copy()
        sj.x *= side
        ad.x *= side
        t = (p - sj).dot(ad)
        return sj + ad * t, t, side, ad

    # -- acabamento de manequim: rosto suavizado (traços só insinuados, sem olhos), orelhas discretas.
    def mannequin_finish(self):
        me = self.obj.data
        co = [c.copy() for c in self.coords]
        z0 = self.lm["neckMin"]
        # Peso: 0 no pescoço, 1 na cabeça; o rosto (frente) recebe mais.
        w = [smoothstep(z0 - 0.01, z0 + 0.05, c.z) for c in co]
        # Taubin (λ/μ): alisa sem encolher a cabeça.
        for it in range(160):
            k = 0.5 if it % 2 == 0 else -0.53
            nxt = []
            for i, c in enumerate(co):
                if w[i] <= 0 or not self.adj[i]:
                    nxt.append(c)
                    continue
                avg = sum((co[j] for j in self.adj[i]), Vector()) / len(self.adj[i])
                nxt.append(c + (avg - c) * (k * w[i]))
            co = nxt
        for v, c in zip(me.vertices, co):
            v.co = c
        self.coords = fb.use_mesh(me)

    # -- shape keys slim/heavy: a pele anda ao longo da normal; quanto anda depende da região
    #    (barriga, flancos, glúteos, coxas, braços...). O campo é suavizado pela malha, então
    #    não há emenda entre regiões (ombro, queixo, gancho).
    def amount(self, A, i, p, n):
        lm, r = self.lm, self.regions[i]
        nh = Vector((n.x, n.y))
        nh = nh.normalized() if nh.length > 1e-6 else Vector((0.0, 0.0))
        front, back, side = max(0.0, -nh.y), max(0.0, nh.y), abs(nh.x)
        z = p.z
        if r == "torso":
            a = lerp(A["torso"], A["shoulder"], smoothstep(lm["armpit"] - 0.04, lm["armpit"] + 0.06, z))
            a += A["belly"] * bump(z, lerp(lm["hip"], lm["waist"], 0.45), 0.12) * front ** 1.5
            a += A["flank"] * bump(z, lm["waist"] - 0.03, 0.10) * side
            a += A["chest"] * bump(z, lm["armpit"] - 0.06, 0.08) * front
            a += A["glute"] * bump(z, lm["hip"] - 0.02, 0.09) * back
            a += A["upper_back"] * bump(z, lm["armpit"] + 0.02, 0.08) * back
            return a
        if r == "neck":
            return A["neck"]
        if r == "head":
            return A["head"] + A["chin"] * bump(z, lm["neckMin"] + 0.015, 0.03) * max(0.0, -n.z) * 1.5
        if r in ("arm", "hand"):
            if r == "hand":
                return A["hand"]
            _, t, _, _ = self.arm_axis(p)
            L = lm["armLen"]
            a = lerp(A["arm_up"], A["arm_low"], smoothstep(0.3 * L, 0.6 * L, t))
            a = lerp(a, A["wrist"], smoothstep(0.75 * L, 0.97 * L, t))
            return a * (1 + 0.4 * back * (1 - smoothstep(0.3 * L, 0.5 * L, t)))
        if r == "leg":
            sgn = 1 if p.x >= 0 else -1
            inner = max(0.0, -nh.x * sgn)
            if z >= lm["knee"]:
                a = lerp(A["knee"], A["thigh"], smoothstep(lm["knee"], lm["knee"] + 0.6 * (lm["crotch"] - lm["knee"]), z))
            else:
                a = lerp(A["ankle"], A["calf"], smoothstep(lm["ankle"], lm["ankle"] + 0.5 * (lm["knee"] - lm["ankle"]), z))
                a = lerp(a, A["knee"], smoothstep(lm["knee"] - 0.08, lm["knee"], z))
            return a * (1 - 0.35 * inner)
        return A["foot"]

    def smooth_field(self, vals, iters):
        adj = self.adj
        for _ in range(iters):
            vals = [(v + sum(vals[j] for j in adj[i]) / len(adj[i])) / 2 if adj[i] else v for i, v in enumerate(vals)]
        return vals

    def add_shape_keys(self):
        obj = self.obj
        me = obj.data
        me.update()
        normals = [v.normal.copy() for v in me.vertices]
        obj.shape_key_add(name="Basis")
        base = self.coords
        self.keys = {"base": base}
        for key in ("slim", "heavy"):
            A = AMOUNT[key]
            amt = [self.amount(A, i, p, normals[i]) for i, p in enumerate(base)]
            amt = self.smooth_field(amt, 30)
            delta = [n * a for n, a in zip(normals, amt)]
            for _ in range(3):
                delta = [(d + sum((delta[j] for j in self.adj[i]), Vector()) / max(1, len(self.adj[i]))) / 2
                         for i, d in enumerate(delta)]
            sk = obj.shape_key_add(name=key, from_mix=False)
            pts = [p + d for p, d in zip(base, delta)]
            for i, q in enumerate(pts):
                sk.data[i].co = q
            self.keys[key] = pts

    # -- medidas para o site (mesmo formato de antes)
    def anchors(self):
        out = {}
        lm = self.lm
        for key, coords in self.keys.items():
            fb._SLICER = fb.Slicer(coords, self.faces)

            def half(z, arms=False):
                body, arm = fb.parts(z)
                loops = body + (arm if arms else [])
                return round(max((abs(p.x) for lp in loops for p in lp), default=0.0), 4)

            out[key] = {
                "neckY": round(lm["neckBase"], 4),
                "shoulderY": round(lm["shoulder"], 4),
                "shoulderHalf": half(lm["shoulder"], True),
                "chestY": round(lm["armpit"] - 0.03, 4),
                "chestHalf": half(lm["armpit"] - 0.03),
                "waistY": round(lm["waist"], 4),
                "waistHalf": half(lm["waist"]),
                "hipY": round(lm["hip"], 4),
                "hipHalf": half(lm["hip"]),
                "crotchY": round(lm["crotch"], 4),
                "kneeY": round(lm["knee"], 4),
                "ankleY": round(lm["ankle"], 4),
                "headTopY": round(max(c.z for c in coords), 4),
            }
        fb._SLICER = fb.Slicer(self.coords, self.faces)
        return out


def export_glb(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_morph=True, export_morph_normal=True,
        export_materials="NONE", export_yup=True, export_texcoords=True, export_normals=True,
        export_apply=False,
    )
    print(f"[ok] {os.path.relpath(path, OUT)}  verts={len(obj.data.vertices)}")


# ============================================================================
# Roupas
# ============================================================================

with open(GARMENTS_JSON, encoding="utf-8") as f:
    PHOTOS = json.load(f)

# Pontos de referência medidos em cada foto recortada (fração da imagem, y para baixo; lado direito
# da imagem = lado esquerdo de quem veste = +x). top/hem: gola (ou cós) e barra; bodyHalf: meia-largura
# do corpo da peça perto da barra; shoulder/cuff: início da manga e centro do punho.
PHOTO_FIT = {
    "tee": {"top": 0.03, "hem": 0.985, "bodyHalf": 0.364, "shoulder": (0.79, 0.10), "cuff": (0.90, 0.54)},
    "shirt": {"top": 0.02, "hem": 0.975, "bodyHalf": 0.435, "shoulder": (0.80, 0.115), "cuff": (0.875, 0.44)},
    "hoodie": {"top": 0.14, "hem": 0.725, "bodyHalf": 0.325, "shoulder": (0.85, 0.16), "cuff": (0.93, 0.985)},
    "jeans": {"top": 0.015, "hem": 0.985, "hipHalf": 0.33, "hemHalf": 0.479},
}

SPECS = {
    # Camiseta oversized: ombro caído, manga larga até perto do cotovelo, barra no alto da coxa.
    "tee": dict(kind="top", ease=(1.30, 1.34), gap=0.012, sleeve=0.30, sleeve_r=0.072, hem=-0.03,
                neck_drop=0.03, bend=0.6),
    # Camisa de linho: caimento reto, manga curta, gola aberta (V).
    "shirt": dict(kind="top", ease=(1.20, 1.24), gap=0.010, sleeve=0.26, sleeve_r=0.064, hem=-0.01,
                  neck_drop=0.0, vneck=0.13, collar=True, bend=0.9),
    # Moletom com zíper: cropped (barra na cintura com punho de ribana), manga longa até o punho, capuz nas costas.
    "hoodie": dict(kind="top", ease=(1.40, 1.44), gap=0.018, sleeve="wrist", sleeve_r=0.078, hem="cropped",
                   neck_drop=0.0, hood=True, rib=True, bend=1.5),
    # Calça wide leg: cintura alta, perna larga até o chão.
    "jeans": dict(kind="bottom", gap=0.007, hem_z=0.022, hem_r=0.105, bend=2.5),
}


class Garment:
    def __init__(self, gid, body):
        self.id = gid
        self.s = SPECS[gid]
        self.b = body

    # -------- 1. região do corpo que a peça cobre
    def keep(self, i, p):
        b, lm, s = self.b, self.b.lm, self.s
        r = b.regions[i]
        if s["kind"] == "top":
            if r == "arm":
                _, t, _, _ = b.arm_axis(p)
                return t <= self.sleeve_len()
            if r not in ("torso",):
                return False
            if p.z < self.hem_cut():
                return False
            # Decote: frente mais baixa que as costas (gola careca); V aberto na camisa.
            yc = b.at(b.t_center, p.z)
            front = p.y < yc
            top = lm["neckBase"] + 0.004
            if front and s.get("neck_drop"):
                top -= s["neck_drop"] * max(0.0, 1 - (p.x / 0.08) ** 2)
            if front and s.get("vneck"):
                depth = s["vneck"]
                wv = 0.075 * (p.z - (lm["neckBase"] - depth)) / depth
                if p.z > lm["neckBase"] - depth and abs(p.x) < max(0.0, wv):
                    return False
            return p.z <= top
        # calça
        if r == "leg":
            return p.z >= lm["ankle"] - 0.005
        if r == "torso":
            return p.z <= self.rise_top()
        return False

    def sleeve_len(self):
        s, lm = self.s, self.b.lm
        return lm["armLen"] - 0.05 if s["sleeve"] == "wrist" else s["sleeve"]

    def hem_cut(self):
        s, lm = self.s, self.b.lm
        if s["hem"] == "cropped":
            return lm["waist"] - 0.11
        return lm["crotch"] + 0.025  # o resto da barra é estendido depois

    def rise_top(self):
        lm = self.b.lm
        return lm["waist"] + 0.005  # cintura alta

    # -------- 2. volume da peça
    def shape(self, i, p):
        b, lm, s = self.b, self.b.lm, self.s
        r = b.regions[i]
        if s["kind"] == "top":
            # Tronco e manga se misturam no ombro pelo mesmo peso contínuo (sem degrau na costura).
            if p.z < lm["armpit"] + 0.01:
                return self.shape_sleeve(p) if r == "arm" else self.shape_torso(p)
            _, t, _, _ = b.arm_axis(p)
            w = smoothstep(-0.02, 0.07, t) * smoothstep(lm["armpit"] + 0.01, lm["armpit"] + 0.05, p.z)
            if r == "arm":
                w = max(w, 1 - smoothstep(lm["armpit"] + 0.01, lm["armpit"] + 0.05, p.z))
            return self.shape_torso(p).lerp(self.shape_sleeve(p), w)
        if r == "leg":
            return self.shape_leg(p)
        # quadril da calça: justo
        c = Vector((0.0, b.at(b.t_center, p.z)))
        v = Vector((p.x, p.y)) - c
        rr = v.length + s["gap"]
        q = c + v.normalized() * rr
        return Vector((q.x, q.y, p.z))

    def box_extents(self):
        if hasattr(self, "_box"):
            return self._box
        b, lm, s = self.b, self.b.lm, self.s
        lo = max(self.hem_cut(), lm["crotch"] + 0.03)
        zs = [z * 0.01 for z in range(int(lo * 100), int((lm["armpit"] - 0.02) * 100))]
        hx = max(b.at(b.t_hx, z) for z in zs) * s["ease"][0]
        hy = max(b.at(b.t_hy, z) for z in zs) * s["ease"][1]
        self._box = (hx, hy)
        return self._box

    def shape_torso(self, p):
        b, lm, s = self.b, self.b.lm, self.s
        yc = b.at(b.t_center, p.z)
        c = Vector((0.0, yc))
        v = Vector((p.x, p.y)) - c
        r = v.length
        if r < 1e-6:
            return p.copy()
        d = v / r
        hx, hy = self.box_extents()
        # Não deixa o tronco da roupa atravessar o braço (A-pose): limita a largura onde o braço está perto.
        arm_in = b.at(b.arm_in, p.z)
        hx = min(hx, arm_in - 0.02) if arm_in < 5 else hx
        n = 2.6
        R = 1.0 / ((abs(d.x) / hx) ** n + (abs(d.y) / hy) ** n) ** (1 / n)
        # Acima da axila a peça segue o ombro; abaixo, vira a caixa (oversized).
        w = smoothstep(lm["armpit"] + 0.05, lm["armpit"] - 0.06, p.z)
        # Ribana do moletom: aperta perto da barra.
        if s.get("rib"):
            w *= 1 - 0.2 * smoothstep(self.hem_cut() + 0.07, self.hem_cut(), p.z)
        rr = max(r + s["gap"], lerp(r + s["gap"], R, w))
        q = c + d * rr
        return Vector((q.x, q.y, p.z))

    def shape_sleeve(self, p):
        b, s = self.b, self.s
        a, t, side, ad = b.arm_axis(p)
        v = p - a
        r = v.length
        if r < 1e-6:
            return p.copy()
        d = v / r
        R = s["sleeve_r"]
        L = self.sleeve_len()
        if s["sleeve"] == "wrist":
            # Manga longa afunila até o punho de ribana.
            R = lerp(R, 0.042, smoothstep(L - 0.22, L - 0.03, t))
        w = smoothstep(0.0, 0.1, t)
        # Lado de dentro (virado para o tronco) fica rente: a manga não entra no corpo.
        inward = max(0.0, -d.x * side)
        w *= 1 - 0.85 * inward
        rr = max(r + s["gap"], lerp(r + s["gap"], R, w))
        return a + d * rr

    def shape_leg(self, p):
        b, lm, s = self.b, self.b.lm, self.s
        side = 1 if p.x >= 0 else -1
        c, r0 = b.leg_center(p.z, side)
        v = Vector((p.x, p.y)) - c
        r = v.length
        if r < 1e-6:
            return p.copy()
        d = v / r
        # Perna larga: do raio da coxa no gancho até hem_r na barra.
        top_r = b.leg_center(lm["crotch"] - 0.03, side)[1] * 1.08 + 0.012
        k = smoothstep(lm["crotch"], lm["ankle"], p.z)
        R = lerp(top_r, s["hem_r"], k ** 0.8)
        rr = max(r + s["gap"], R)
        # Entre as pernas: não cruza o meio.
        if d.x * side < 0:
            lim = (abs(c.x) - 0.006) / max(1e-3, abs(d.x))
            rr = min(rr, max(r + s["gap"], lim))
        q = c + d * rr
        # Estica a perna até o chão (barra cobrindo o peito do pé).
        z = p.z
        if z < lm["knee"]:
            z = lerp(s["hem_z"], lm["knee"], (z - lm["ankle"]) / (lm["knee"] - lm["ankle"]))
        return Vector((q.x, q.y, z))

    # -------- 3. malha
    def build(self):
        b = self.b
        keep = [self.keep(i, p) for i, p in enumerate(b.coords)]
        bm = bmesh.new()
        dl = bm.verts.layers.deform.verify()
        vmap = {}
        for i, p in enumerate(b.coords):
            if keep[i]:
                v = vmap[i] = bm.verts.new(self.shape(i, p))
                if b.regions[i] == "arm":
                    v[dl][0] = 1.0  # grupo "sleeve" (UV da manga)
        for f in b.faces:
            if all(keep[i] for i in f):
                try:
                    bm.faces.new([vmap[i] for i in f])
                except ValueError:
                    pass
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
        # Só a maior peça conectada (descarta ilhas soltas).
        self.keep_largest(bm)
        # Alisa detalhes do corpo que não aparecem no tecido (umbigo, clavícula, vão dos seios)
        # e a transição corpo→caixa da peça. Bordas (gola, barra, punho) alisadas ao longo do laço.
        self.taubin(bm, [v for v in bm.verts if not v.is_boundary], 40)
        self.smooth_borders(bm, 8)
        self.fix_openings(bm)
        if self.s.get("hood"):
            self.add_hood(bm)
        if self.s.get("collar"):
            self.add_collar(bm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(self.id)
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(f"{self.id}-{b.sex}", me)
        bpy.context.scene.collection.objects.link(obj)
        obj.vertex_groups.new(name="sleeve")
        self.obj = obj
        return obj

    @staticmethod
    def taubin(bm, verts, iters, lam=0.5, mu=-0.53):
        nb = {v: [e.other_vert(v) for e in v.link_edges] for v in verts}
        for it in range(iters):
            k = lam if it % 2 == 0 else mu
            new = {v: v.co + (sum((u.co for u in nb[v]), Vector()) / len(nb[v]) - v.co) * k for v in verts if nb[v]}
            for v, c in new.items():
                v.co = c

    @staticmethod
    def smooth_borders(bm, iters):
        """Alisa cada borda aberta ao longo dela mesma (tira o serrilhado do recorte por altura)."""
        border = [v for v in bm.verts if v.is_boundary]
        nb = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in border}
        for _ in range(iters):
            new = {v: (v.co + sum((u.co for u in nb[v]), Vector()) / len(nb[v])) / 2 for v in border if len(nb[v]) == 2}
            for v, c in new.items():
                v.co = c

    @staticmethod
    def keep_largest(bm):
        seen = set()
        comps = []
        for f in bm.faces:
            if f.index in seen:
                continue
            stack, comp = [f], []
            seen.add(f.index)
            while stack:
                g = stack.pop()
                comp.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in seen:
                            seen.add(h.index)
                            stack.append(h)
            comps.append(comp)
        bm.faces.index_update()
        if len(comps) > 1:
            comps.sort(key=len, reverse=True)
            drop = [f for c in comps[1:] for f in c]
            bmesh.ops.delete(bm, geom=drop, context="FACES")

    def boundary_loops(self, bm):
        edges = [e for e in bm.edges if e.is_boundary]
        seen, loops = set(), []
        for e in edges:
            if e in seen:
                continue
            stack, verts = [e], set()
            seen.add(e)
            while stack:
                g = stack.pop()
                for v in g.verts:
                    verts.add(v)
                    for h in v.link_edges:
                        if h.is_boundary and h not in seen:
                            seen.add(h)
                            stack.append(h)
            loops.append(list(verts))
        return loops

    def fix_openings(self, bm):
        """Barra, punhos e cintura retos (no plano), e barra estendida quando a peça é longa."""
        b, lm, s = self.b, self.b.lm, self.s
        loops = self.boundary_loops(bm)
        for loop in loops:
            cx = sum(v.co.x for v in loop) / len(loop)
            cz = sum(v.co.z for v in loop) / len(loop)
            if s["kind"] == "top":
                if abs(cx) > 0.08:  # manga
                    a, t, side, ad = b.arm_axis(Vector((cx, 0, cz)))
                    tt = sum((v.co - (b.arm_axis(v.co)[0] - ad * b.arm_axis(v.co)[1])).dot(ad) for v in loop) / len(loop)
                    for v in loop:
                        _, tv, _, _ = b.arm_axis(v.co)
                        v.co += ad * (tt - tv)
                elif cz < lm["armpit"]:  # barra
                    for v in loop:
                        v.co.z = cz
                    if s["hem"] != "cropped":
                        self.extend(bm, loop, (lm["crotch"] + s["hem"]) - cz)
            else:
                if cz > lm["hip"]:  # cintura
                    for v in loop:
                        v.co.z = cz
                else:  # barras
                    for v in loop:
                        v.co.z = s["hem_z"]

    def extend(self, bm, loop, dz, steps=4):
        """Estende a barra para baixo (dz < 0) mantendo a largura."""
        if dz >= -0.002:
            return
        loopset = set(loop)
        edges = [e for e in bm.edges if e.is_boundary and e.verts[0] in loopset and e.verts[1] in loopset]
        for _ in range(steps):
            res = bmesh.ops.extrude_edge_only(bm, edges=edges)
            new_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
            for v in new_verts:
                v.co.z += dz / steps
            edges = [g for g in res["geom"] if isinstance(g, bmesh.types.BMEdge) and g.is_boundary]

    def add_hood(self, bm):
        """Capuz caído nas costas + gola alta: volume atrás do pescoço."""
        b, lm = self.b, self.b.lm
        hood_c = Vector((0.0, b.at(b.t_center, lm["neckBase"]) + 0.07, lm["neckBase"] - 0.05))
        for v in bm.verts:
            yc = b.at(b.t_center, v.co.z)
            if v.co.y <= yc:
                continue
            d = Vector((v.co.x / 0.13, (v.co.y - hood_c.y) / 0.2, (v.co.z - hood_c.z) / 0.11)).length
            w = math.exp(-d * d * 1.6)
            v.co.y += 0.055 * w
            v.co.z += 0.012 * w
        # Gola: sobe a borda do pescoço formando a borda do capuz.
        for loop in self.boundary_loops(bm):
            cz = sum(v.co.z for v in loop) / len(loop)
            if cz > lm["armpit"] + 0.08:
                self.raise_collar(bm, loop, up=0.04, out=0.016)

    def add_collar(self, bm):
        """Gola da camisa: aba que sai da borda do decote e deita sobre o peito/ombro."""
        lm = self.b.lm
        for loop in self.boundary_loops(bm):
            cz = sum(v.co.z for v in loop) / len(loop)
            if cz > lm["armpit"] + 0.02:
                self.raise_collar(bm, loop, up=0.012, out=0.04, down_after=True)

    def raise_collar(self, bm, loop, up, out, down_after=False):
        b = self.b
        loopset = set(loop)
        edges = [e for e in bm.edges if e.is_boundary and e.verts[0] in loopset and e.verts[1] in loopset]
        res = bmesh.ops.extrude_edge_only(bm, edges=edges)
        nv = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
        for v in nv:
            c = Vector((0.0, b.at(b.t_center, v.co.z)))
            d = Vector((v.co.x, v.co.y)) - c
            d = d.normalized() if d.length > 1e-6 else Vector((0, 1))
            v.co.x += d.x * out
            v.co.y += d.y * out
            v.co.z += up if not down_after else -up

    # -------- 4. caimento (simulação de tecido)
    def simulate(self, collider, frames=45):
        b, lm, s = self.b, self.b.lm, self.s
        obj = self.obj
        vg = obj.vertex_groups.new(name="pin")
        for v in obj.data.vertices:
            p = v.co
            if s["kind"] == "top":
                w = smoothstep(lm["armpit"] + 0.02, lm["armpit"] + 0.08, p.z)
                _, t, _, _ = b.arm_axis(p)
                if abs(p.x) > b.lm["_neckHalf"] + 0.05 and t > 0.06:
                    w *= 1 - smoothstep(0.06, 0.12, t)
            else:
                w = smoothstep(lm["hip"] - 0.01, lm["hip"] + 0.04, p.z)
            if w > 0:
                vg.add([v.index], w, "REPLACE")
        cl = obj.modifiers.new("cloth", "CLOTH")
        st = cl.settings
        st.quality = 8
        st.mass = 0.25
        st.air_damping = 2.0
        st.tension_stiffness = 12
        st.compression_stiffness = 12
        st.shear_stiffness = 6
        st.bending_stiffness = s["bend"]
        st.vertex_group_mass = "pin"
        st.pin_stiffness = 1.0
        cs = cl.collision_settings
        cs.distance_min = 0.004
        cs.use_self_collision = False
        cs.collision_quality = 3
        cl.point_cache.frame_start = 1
        cl.point_cache.frame_end = frames
        scene = bpy.context.scene
        scene.frame_start = 1
        scene.frame_end = frames
        for f in range(1, frames + 1):
            scene.frame_set(f)
        me = fb.bake(obj)
        obj.modifiers.clear()
        old = obj.data
        obj.data = me
        bpy.data.meshes.remove(old)
        scene.frame_set(1)

    # -------- 5. espessura + UV + shape keys
    def finish(self):
        b, lm, s = self.b, self.b.lm, self.s
        obj = self.obj
        sol = obj.modifiers.new("solid", "SOLIDIFY")
        sol.thickness = 0.0035
        sol.offset = 1.0
        sol.use_rim = True
        me = fb.bake(obj)
        obj.modifiers.clear()
        old = obj.data
        obj.data = me
        bpy.data.meshes.remove(old)
        for p in me.polygons:
            p.use_smooth = True
        self.uv(me)
        self.shape_keys()

    def uv(self, me):
        """Frente: a foto da peça (com a estampa) projetada de frente. Costas: tecido liso.
        Atlas 2:1 — metade esquerda = frente, metade direita = costas."""
        b, lm, s = self.b, self.b.lm, self.s
        photo = PHOTOS[self.id]
        pf = PHOTO_FIT[self.id]
        Wp, Hp = photo["width"], photo["height"]  # só a proporção importa
        ax = photo["axis"] / photo["width"]
        coords = [v.co.copy() for v in me.vertices]
        gi = self.obj.vertex_groups["sleeve"].index
        sleeve = [any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in me.vertices]
        body = [c for c, sl in zip(coords, sleeve) if not sl]
        print(f"[uv] {self.id}: {sum(sleeve)} vértices de manga de {len(coords)}")
        if s["kind"] == "top":
            z_top = lm["neckBase"] + 0.005
        else:
            z_top = max(c.z for c in body)
        z_hem = min(c.z for c in body)
        sv = (pf["hem"] - pf["top"]) / (z_top - z_hem)  # fração da altura da foto por metro

        def half_at(z0, z1):
            xs = [abs(c.x) for c in body if z0 <= c.z <= z1]
            return max(xs) if xs else 0.2

        if s["kind"] == "top":
            su_top = su_low = pf["bodyHalf"] / half_at(z_hem + 0.03, z_hem + 0.12)
        else:
            su_top = pf["hipHalf"] / half_at(lm["hip"] - 0.02, lm["hip"] + 0.02)
            su_low = pf["hemHalf"] / half_at(z_hem, z_hem + 0.05)

        def flat(co):
            x = abs(co.x)
            k = smoothstep(lm["crotch"], z_hem, co.z) if s["kind"] == "bottom" else 0.0
            return ax + x * lerp(su_top, su_low, k), pf["top"] + (z_top - co.z) * sv

        if s["kind"] == "top":
            # Manga: mesma projeção de frente, girada no ombro para seguir a manga da foto.
            sj, ad = lm["shoulderJoint"], lm["armDir"]
            S = Vector((sj.x, -sj.z))
            D = Vector((ad.x, -ad.z)).normalized()
            N = Vector((-D.y, D.x))
            Sp = Vector((pf["shoulder"][0] * Wp, pf["shoulder"][1] * Hp))
            Cp = Vector((pf["cuff"][0] * Wp, pf["cuff"][1] * Hp))
            Dp = (Cp - Sp).normalized()
            Np = Vector((-Dp.y, Dp.x))
            kp = (Cp - Sp).length / self.sleeve_len()

        def project(co, is_sleeve):
            u, v = flat(co)
            if is_sleeve and s["kind"] == "top":
                P = Vector((abs(co.x), -co.z)) - S
                a, c = P.dot(D), P.dot(N)
                Q = Sp + Dp * (a * kp) + Np * (c * kp)
                w = smoothstep(0.0, 0.08, a)
                u, v = lerp(u, Q.x / Wp, w), lerp(v, Q.y / Hp, w)
            if co.x < 0:
                u = 2 * ax - u
            return min(0.995, max(0.005, u)), min(0.995, max(0.005, v))

        uvl = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
        for poly in me.polygons:
            back = poly.normal.y > 0  # face virada para trás (inclui o forro por dentro)
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index
                u, v = project(coords[vi], sleeve[vi])
                uvl.data[li].uv = (u * 0.5 + (0.5 if back else 0.0), 1.0 - v)

    def shape_keys(self):
        """A roupa acompanha o corpo: desloca cada vértice como o ponto do corpo mais próximo."""
        b = self.b
        obj = self.obj
        kd = KDTree(len(b.coords))
        for i, c in enumerate(b.coords):
            kd.insert(c, i)
        kd.balance()
        verts = [v.co.copy() for v in obj.data.vertices]
        near = [kd.find(c) for c in verts]
        adj = [[] for _ in verts]
        for e in obj.data.edges:
            a, c = e.vertices
            adj[a].append(c)
            adj[c].append(a)
        obj.shape_key_add(name="Basis")
        for key in ("slim", "heavy"):
            kc = b.keys[key]
            delta = []
            for (co, idx, dist) in near:
                d = kc[idx] - b.coords[idx]
                # Tecido rente acompanha 100%; o que está solto acompanha menos.
                f = max(0.55, min(1.0, 1.25 - dist / 0.05))
                delta.append(d * f)
            for _ in range(4):
                delta = [(d * 2 + sum((delta[j] for j in adj[i]), Vector()) / max(1, len(adj[i]))) / 3
                         for i, d in enumerate(delta)]
            sk = obj.shape_key_add(name=key, from_mix=False)
            for i, q in enumerate(verts):
                sk.data[i].co = q + delta[i]


def make_collider(body, inflate):
    """Cópia do corpo, um pouco mais grossa: a roupa de cima pousa por fora da de baixo."""
    me = body.obj.data.copy()
    me.shape_keys and None
    obj = bpy.data.objects.new("collider", me)
    bpy.context.scene.collection.objects.link(obj)
    if obj.data.shape_keys:
        obj.shape_key_clear()
    me.update()
    normals = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, normals):
        v.co += n * inflate
    col = obj.modifiers.new("col", "COLLISION")
    obj.collision.thickness_outer = 0.003
    obj.collision.cloth_friction = 8
    obj.collision.damping = 0.6
    obj.hide_render = True
    return obj


# ============================================================================
# Prévia
# ============================================================================

def preview_texture(obj, gid):
    """Só para a prévia: aplica a textura da primeira cor (gerada por tools/garments/atlas.mjs)."""
    slug = PHOTOS[gid]["colors"][0]["slug"]
    path = os.path.join(HERE, "../../frontend/public/models/garments/tex", f"{gid}-{slug}.webp")
    if not os.path.exists(path):
        return
    mat = bpy.data.materials.new(f"prev-{gid}")
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(path)
    mat.node_tree.links.new(tex.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    mat.node_tree.nodes.active = tex
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def preview(objs, name, views=("front", "side", "back")):
    if not PREVIEW:
        return
    os.makedirs(PREVIEW, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 700
    scene.render.resolution_y = 1000
    cam = bpy.data.objects.get("cam")
    if not cam:
        cd = bpy.data.cameras.new("cam")
        cd.type = "ORTHO"
        cd.ortho_scale = 1.95
        cam = bpy.data.objects.new("cam", cd)
        scene.collection.objects.link(cam)
    scene.camera = cam
    vis = set(o.name for o in objs)
    for o in scene.objects:
        if o.type == "MESH":
            o.hide_render = o.name not in vis
    for view, loc, rot in (("front", (0, -4, 0.9), (math.pi / 2, 0, 0)), ("side", (4, 0, 0.9), (math.pi / 2, 0, math.pi / 2)),
                           ("back", (0, 4, 0.9), (math.pi / 2, 0, math.pi))):
        if view not in views:
            continue
        cam.location = loc
        cam.rotation_euler = rot
        scene.render.filepath = os.path.join(PREVIEW, f"{name}-{view}.png")
        bpy.ops.render.render(write_still=True)


# ============================================================================
# Execução
# ============================================================================

COLORS = {"tee": (0.16, 0.16, 0.16, 1), "jeans": (0.22, 0.22, 0.24, 1), "hoodie": (0.1, 0.1, 0.1, 1), "shirt": (0.93, 0.91, 0.86, 1)}
INFLATE = {"jeans": 0.0, "tee": 0.012, "shirt": 0.012, "hoodie": 0.03}

all_anchors = {}
if os.path.exists(os.path.join(OUT, "bodies.json")):
    with open(os.path.join(OUT, "bodies.json"), encoding="utf-8") as f:
        all_anchors = json.load(f)

for sex in SEXES:
    clear_scene()
    body = Body(sex)
    body.mannequin_finish()
    body.add_shape_keys()
    all_anchors[sex] = {"height": body.H, "shapes": body.anchors()}
    body.obj.color = (0.87, 0.86, 0.84, 1)
    export_glb(body.obj, os.path.join(OUT, f"body-{sex}.glb"))
    print("[lm]", sex, {k: (round(v, 3) if isinstance(v, float) else None) for k, v in body.lm.items() if not k.startswith("_")})
    for o in body.obj.data.shape_keys.key_blocks:
        o.value = 0
    made = []
    for gid in SPECS:
        if ONLY and gid not in ONLY:
            continue
        g = Garment(gid, body)
        obj = g.build()
        col = make_collider(body, INFLATE[gid])
        body.obj.hide_set(True)
        g.simulate(col)
        bpy.data.objects.remove(col, do_unlink=True)
        g.finish()
        obj.color = COLORS[gid]
        export_glb(obj, os.path.join(OUT, "garments", f"{gid}-{sex}.glb"))
        if PREVIEW:
            preview_texture(obj, gid)
        made.append(obj)
        preview([body.obj, obj], f"{sex}-{gid}")
    preview([body.obj], f"{sex}-body")
    for key in ("slim", "heavy"):
        kb = body.obj.data.shape_keys.key_blocks
        kb[key].value = 1
        for o in made:
            if o.data.shape_keys:
                o.data.shape_keys.key_blocks[key].value = 1
        preview([body.obj] + made[:1], f"{sex}-{key}", views=("front", "side"))
        kb[key].value = 0
        for o in made:
            if o.data.shape_keys:
                o.data.shape_keys.key_blocks[key].value = 0
    if made:
        preview([body.obj] + [o for o in made if o.name.startswith(("tee", "jeans"))], f"{sex}-look")

for target in [os.path.join(OUT, "bodies.json")] + ([os.path.abspath(DATA)] if DATA else []):
    with open(target, "w", encoding="utf-8") as f:
        json.dump(all_anchors, f, indent=2)
print("[ok] bodies.json")
