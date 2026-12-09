"""
Provador virtual — corpos e roupas 3D (Blender 5.x, sem interface).

Corpo: "Human Base Meshes" (Blender Studio, CC0) com acabamento de manequim de loja,
       altura normalizada e shape keys "slim"/"heavy" (o site mistura pelo IMC).
Roupas: moldes 3D montados a partir das medidas do corpo (garment_builder.py) — tubos com
        folga e caimento, fundidos por voxel, aberturas cortadas por planos, UV da frente para
        a estampa e shape keys presas à pele (a roupa acompanha o IMC). A textura (cor + estampa
        recortada da foto) sai de tools/garments/atlas.mjs.

Saída:
  <out>/body-<sexo>.glb                  corpo com morphs
  <out>/garments/<peca>-<sexo>.glb       roupa com morphs e UV
  <out>/bodies.json (+ --data)           medidas usadas no site

Uso (na pasta tools/):
  blender -b --factory-startup -P blender/make_fitting.py -- --out ../frontend/public/models \
      --data ../frontend/src/data/bodies.json [--only tee,jeans] [--sex feminino] [--preview <pasta>]
Depois: `npm run fitting:pack` (compacta os GLB com meshopt; `npm run fitting` já faz os dois).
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


def export_glb(obj, path, morph_normals=True):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_morph=True, export_morph_normal=morph_normals,
        export_materials="NONE", export_yup=True, export_texcoords=True, export_normals=True,
        export_apply=False,
    )
    print(f"[ok] {os.path.relpath(path, OUT)}  verts={len(obj.data.vertices)}")


# ============================================================================
# Roupas
# ============================================================================

with open(GARMENTS_JSON, encoding="utf-8") as f:
    PHOTOS = json.load(f)

import garment_builder as gb  # noqa: E402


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
    body.bvh = gb.body_bvh(body)
    for gid in gb.SPECS:
        if ONLY and gid not in ONLY:
            continue
        obj = gb.GarmentBuilder(gid, body).build()
        obj.color = COLORS[gid]
        export_glb(obj, os.path.join(OUT, "garments", f"{gid}-{sex}.glb"), morph_normals=False)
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
