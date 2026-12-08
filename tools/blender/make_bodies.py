"""
Gera os manequins 3D do provador virtual (feminino e masculino).

- Corpo: esqueleto de vértices + Skin modifier + Subdivision, depois Remesh (voxel)
  para uma malha limpa e uniforme. Visual de manequim de loja (sem rosto).
- Shape keys "slim" e "heavy": deformação procedural por região do corpo
  (barriga, quadril, coxas, braços...). O site mistura as duas conforme o IMC.
- Exporta GLB (com morph targets) + JSON com medidas de cada forma para encaixar roupas.

Uso (Blender 5.x):
  blender -b -P tools/blender/make_bodies.py -- --out frontend/public/models --preview <pasta>
"""

import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
args = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}
OUT = os.path.abspath(args.get("out", "frontend/public/models"))
PREVIEW = args.get("preview")
os.makedirs(OUT, exist_ok=True)

# --------------------------------------------------------------------------
# Esqueletos (metros, Z para cima, frente = -Y). Juntas do lado esquerdo (x>0)
# são espelhadas. raio = (largura/2, profundidade/2).
# --------------------------------------------------------------------------
BODIES = {
    "feminino": {
        "height": 1.68,
        "joints": {
            "pelvis": ((0, 0, 0.92), (0.150, 0.105)),
            "waist": ((0, 0, 1.04), (0.112, 0.085)),
            "ribs": ((0, 0, 1.16), (0.126, 0.090)),
            "chest": ((0, 0, 1.26), (0.132, 0.095)),
            "upperchest": ((0, 0, 1.345), (0.128, 0.080)),
            "neckbase": ((0, 0, 1.405), (0.046, 0.046)),
            "necktop": ((0, 0, 1.47), (0.041, 0.044)),
            "head": ((0, 0.005, 1.555), (0.071, 0.088)),
            "headtop": ((0, 0.01, 1.645), (0.040, 0.046)),
            "shoulder.L": ((0.163, 0, 1.335), (0.046, 0.046)),
            "elbow.L": ((0.212, 0.005, 1.075), (0.034, 0.034)),
            "wrist.L": ((0.242, -0.01, 0.835), (0.024, 0.020)),
            "hand.L": ((0.256, -0.015, 0.735), (0.030, 0.013)),
            "hip.L": ((0.085, 0, 0.865), (0.080, 0.080)),
            "knee.L": ((0.083, 0, 0.48), (0.047, 0.050)),
            "ankle.L": ((0.08, 0.01, 0.09), (0.030, 0.032)),
            "heel.L": ((0.08, 0.03, 0.035), (0.030, 0.030)),
            "toe.L": ((0.088, -0.15, 0.028), (0.034, 0.020)),
        },
        "extras": [  # busto suave (unido pelo remesh)
            ((0.058, -0.072, 1.245), (0.068, 0.05, 0.062)),
        ],
    },
    "masculino": {
        "height": 1.78,
        "joints": {
            "pelvis": ((0, 0, 0.96), (0.140, 0.105)),
            "waist": ((0, 0, 1.08), (0.128, 0.094)),
            "ribs": ((0, 0, 1.21), (0.145, 0.100)),
            "chest": ((0, 0, 1.32), (0.158, 0.104)),
            "upperchest": ((0, 0, 1.415), (0.150, 0.085)),
            "neckbase": ((0, 0, 1.48), (0.058, 0.058)),
            "necktop": ((0, 0, 1.55), (0.052, 0.054)),
            "head": ((0, 0.005, 1.64), (0.077, 0.094)),
            "headtop": ((0, 0.01, 1.735), (0.042, 0.048)),
            "shoulder.L": ((0.198, 0, 1.405), (0.056, 0.056)),
            "elbow.L": ((0.25, 0.005, 1.12), (0.040, 0.040)),
            "wrist.L": ((0.28, -0.01, 0.87), (0.027, 0.023)),
            "hand.L": ((0.295, -0.015, 0.765), (0.034, 0.015)),
            "hip.L": ((0.09, 0, 0.90), (0.084, 0.084)),
            "knee.L": ((0.094, 0, 0.50), (0.052, 0.055)),
            "ankle.L": ((0.09, 0.01, 0.09), (0.033, 0.035)),
            "heel.L": ((0.09, 0.03, 0.035), (0.032, 0.032)),
            "toe.L": ((0.097, -0.17, 0.028), (0.037, 0.021)),
        },
        "extras": [  # peitoral
            ((0.075, -0.07, 1.31), (0.078, 0.04, 0.06)),
        ],
    },
}

CHAIN = [
    ("pelvis", "waist", "torso"), ("waist", "ribs", "torso"), ("ribs", "chest", "torso"),
    ("chest", "upperchest", "torso"), ("upperchest", "neckbase", "neck"), ("neckbase", "necktop", "neck"),
    ("necktop", "head", "head"), ("head", "headtop", "head"),
]
SIDE = [
    ("upperchest", "shoulder", "girdle"), ("shoulder", "elbow", "upperarm"), ("elbow", "wrist", "forearm"),
    ("wrist", "hand", "hand"), ("pelvis", "hip", "hips"), ("hip", "knee", "thigh"), ("knee", "ankle", "calf"),
    ("ankle", "heel", "foot"), ("ankle", "toe", "foot"),
]

# Fator radial por região para cada shape key.
FACTORS = {
    "heavy": {"torso": 1.30, "neck": 1.22, "head": 1.04, "girdle": 1.14, "upperarm": 1.32, "forearm": 1.16,
              "hand": 1.05, "hips": 1.26, "thigh": 1.30, "calf": 1.15, "foot": 1.02},
    "slim": {"torso": 0.82, "neck": 0.88, "head": 1.0, "girdle": 0.93, "upperarm": 0.78, "forearm": 0.86,
             "hand": 0.96, "hips": 0.86, "thigh": 0.79, "calf": 0.85, "foot": 1.0},
}


def mirror(name):
    return name.replace(".L", ".R")


THICK = 1.38  # a subdivisão encolhe a pele do Skin ~30%; compensa aqui.


def expand(body):
    joints = {}
    for name, (co, r) in body["joints"].items():
        k = 1.12 if name.startswith("head") else THICK
        r = (r[0] * k, r[1] * k)
        joints[name] = (Vector(co), r)
        if name.endswith(".L"):
            joints[mirror(name)] = (Vector((-co[0], co[1], co[2])), r)
    segs = []
    for a, b, region in CHAIN:
        segs.append((a, b, region))
    for a, b, region in SIDE:
        for s in (".L", ".R"):
            aa = a if a in ("upperchest", "pelvis") else a + s
            segs.append((aa, b + s, region))
    return joints, segs


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)


def build_skin(name, joints, segs):
    names = list(joints.keys())
    idx = {n: i for i, n in enumerate(names)}
    mesh = bpy.data.meshes.new(name + "_skel")
    mesh.from_pydata([joints[n][0] for n in names], [(idx[a], idx[b]) for a, b, _ in segs], [])
    obj = bpy.data.objects.new(name + "_skel", mesh)
    bpy.context.collection.objects.link(obj)
    skin = obj.modifiers.new("skin", "SKIN")
    skin.use_smooth_shade = True
    for i, n in enumerate(names):
        sv = mesh.skin_vertices[0].data[i]
        sv.radius = joints[n][1]
        sv.use_root = n == "pelvis"
    sub = obj.modifiers.new("sub", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    return obj


def add_extras(body):
    objs = []
    for co, size in body["extras"]:
        for sx in (1, -1):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(co[0] * sx, co[1], co[2]))
            o = bpy.context.active_object
            o.scale = size
            objs.append(o)
    return objs


def bake(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(obj.evaluated_get(deps))


def merge_meshes(name, meshes_and_mats):
    bm = bmesh.new()
    for mesh, mat in meshes_and_mats:
        tmp = bmesh.new()
        tmp.from_mesh(mesh)
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        m2 = bpy.data.meshes.new("tmp")
        tmp.to_mesh(m2)
        tmp.free()
        bm.from_mesh(m2)
        bpy.data.meshes.remove(m2)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    return out


def closest_on_seg(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return a + ab * t, t


def region_weights(p, joints, segs):
    best = []
    for a, b, region in segs:
        c, _ = closest_on_seg(p, joints[a][0], joints[b][0])
        best.append(((p - c).length, c, region))
    dmin = min(d for d, _, _ in best)
    ws = [(math.exp(-(d - dmin) / 0.03), c, r) for d, c, r in best]
    tot = sum(w for w, _, _ in ws)
    return [(w / tot, c, r) for w, c, r in ws], min(best, key=lambda x: x[0])[2]


def make_body(name, body):
    clear_scene()
    joints, segs = expand(body)
    skel = build_skin(name, joints, segs)
    parts = [(bake(skel), skel.matrix_world.copy())]
    for o in add_extras(body):
        parts.append((bake(o), o.matrix_world.copy()))
    merged = merge_meshes(name, parts)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    obj = bpy.data.objects.new(name, merged)
    bpy.context.collection.objects.link(obj)
    rem = obj.modifiers.new("remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.0055
    sm = obj.modifiers.new("smooth", "CORRECTIVE_SMOOTH")
    sm.iterations = 32
    sm.factor = 0.65
    sm.smooth_type = "LENGTH_WEIGHTED"
    sm.use_only_smooth = True
    dec = obj.modifiers.new("decimate", "DECIMATE")
    dec.ratio = 0.22
    final = bake(obj)
    obj.modifiers.clear()
    old = obj.data
    obj.data = final
    bpy.data.meshes.remove(old)

    # Normaliza a altura e apoia os pés no chão (z=0).
    zs = [v.co.z for v in final.vertices]
    zmin, zmax = min(zs), max(zs)
    k = body["height"] / (zmax - zmin)
    for v in final.vertices:
        v.co.z = (v.co.z - zmin) * k
        v.co.x *= k
        v.co.y *= k
    for n in joints:
        co, r = joints[n]
        joints[n] = (Vector((co.x * k, co.y * k, (co.z - zmin) * k)), r)
    for p in final.polygons:
        p.use_smooth = True

    # Shape keys.
    obj.shape_key_add(name="Basis")
    base = [v.co.copy() for v in final.vertices]
    regions = []
    keys = {}
    for key, fac in FACTORS.items():
        sk = obj.shape_key_add(name=key, from_mix=False)
        for i, p in enumerate(base):
            ws, region = region_weights(p, joints, segs)
            if key == "heavy":
                regions.append(region)
            new = Vector((0, 0, 0))
            for w, c, r in ws:
                f = fac[r]
                off = p - c
                # Barriga: projeta para a frente no peso alto, achata no baixo.
                # Transição suave (gaussiana na altura x quanto aponta para a frente).
                if r == "torso" and off.length > 1e-6:
                    zc = (joints["waist"][0].z + joints["pelvis"][0].z) / 2 + 0.03
                    fall = math.exp(-(((p.z - zc) / 0.11) ** 2))
                    front = max(0.0, -off.normalized().y)
                    f *= 1 + (0.24 if key == "heavy" else -0.06) * fall * front
                # Glúteos acompanham o quadril.
                if r in ("hips", "torso") and off.length > 1e-6 and p.z < joints["waist"][0].z:
                    back = max(0.0, off.normalized().y)
                    f *= 1 + (0.07 if key == "heavy" else -0.03) * back
                new += (c + off * f) * w
            sk.data[i].co = new
        keys[key] = [v.co.copy() for v in sk.data]
    keys["base"] = base

    # Medidas (meia-largura em X) por forma, só tronco/pernas (sem braços/mãos).
    def half_width(coords, z, allow):
        xs = [abs(c.x) for c, r in zip(coords, regions) if abs(c.z - z) < 0.012 and r in allow]
        return round(max(xs), 4) if xs else 0

    J = {n: joints[n][0] for n in joints}
    torso = {"torso", "neck", "girdle", "hips", "thigh"}
    anchors = {}
    for key, coords in keys.items():
        anchors[key] = {
            "neckY": round(J["neckbase"].z, 4),
            "shoulderY": round(J["shoulder.L"].z, 4),
            "shoulderHalf": half_width(coords, J["shoulder.L"].z, torso | {"upperarm"}),
            "chestY": round(J["chest"].z, 4),
            "chestHalf": half_width(coords, J["chest"].z, torso),
            "waistY": round(J["waist"].z, 4),
            "waistHalf": half_width(coords, J["waist"].z, torso),
            "hipY": round(J["pelvis"].z - 0.03, 4),
            "hipHalf": half_width(coords, J["pelvis"].z - 0.03, torso),
            "crotchY": round(J["hip.L"].z - 0.07, 4),
            "kneeY": round(J["knee.L"].z, 4),
            "ankleY": round(J["ankle.L"].z, 4),
            "headTopY": round(max(c.z for c in coords), 4),
        }

    path = os.path.join(OUT, f"body-{name}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_morph=True,
        export_morph_normal=True,
        export_materials="NONE",
        export_yup=True,
    )
    print(f"[ok] {path}  verts={len(final.vertices)}")
    return obj, anchors


def preview(name):
    if not PREVIEW:
        return
    os.makedirs(PREVIEW, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "SINGLE"
    scene.display.shading.single_color = (0.82, 0.82, 0.8)
    scene.render.resolution_x = 900
    scene.render.resolution_y = 900
    scene.render.film_transparent = False
    obj = bpy.data.objects[name]
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.0
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    for view, loc, rot in (("front", (0, -4, 0.92), (math.pi / 2, 0, 0)), ("side", (4, 0, 0.92), (math.pi / 2, 0, math.pi / 2))):
        cam.location = loc
        cam.rotation_euler = rot
        for key in ("base", "heavy", "slim"):
            for kb in obj.data.shape_keys.key_blocks:
                kb.value = 1.0 if kb.name == key else 0.0
            scene.render.filepath = os.path.join(PREVIEW, f"{name}-{view}-{key}.png")
            bpy.ops.render.render(write_still=True)
    for kb in obj.data.shape_keys.key_blocks:
        kb.value = 0.0


all_anchors = {}
for body_name, body in BODIES.items():
    obj, anchors = make_body(body_name, body)
    all_anchors[body_name] = {"height": body["height"], "shapes": anchors}
    preview(body_name)

# Medidas: ao lado dos modelos e (com --data) dentro do código do site.
DATA = args.get("data")
for target in [os.path.join(OUT, "bodies.json")] + ([os.path.abspath(DATA)] if DATA else []):
    with open(target, "w", encoding="utf-8") as f:
        json.dump(all_anchors, f, indent=2)
print("[ok] bodies.json")
