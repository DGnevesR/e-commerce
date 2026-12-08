"""
Sacola de compras 3D da animação "adicionar à sacola" (Blender 5.x, sem interface).

Sacola de papel aberta em cima (a peça cai dentro dela), com:
  - laterais com o vinco em "V" das sacolas de papel (sanfona);
  - parede com espessura e borda dobrada;
  - alças de cordão como objetos separados (HandleFront/HandleBack), com a origem no ponto de
    fixação — o site balança as alças quando a peça cai;
  - UV: o painel da frente ocupa a textura inteira (o site desenha ali o logo com a fonte da marca);
    o resto aponta para o canto da textura (papel liso).
Materiais: Paper (por fora), Inner (por dentro, mais escuro) e Rope (alças).

Uso (na pasta tools/):
  blender -b --factory-startup -P blender/make_bag.py -- --out ../frontend/public/models/bag.glb [--preview <png>]
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
args = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(args.get("out", os.path.join(HERE, "../../frontend/public/models/bag.glb")))
PREVIEW = args.get("preview")

W, D, H = 0.30, 0.13, 0.36  # largura, profundidade, altura (m)
GUSSET = 0.026  # quanto o vinco lateral entra no topo
WALL = 0.0035
LEVELS = 12

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def material(name, rgb, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    return m


PAPER = material("Paper", (0.87, 0.85, 0.80), 0.85)
INNER = material("Inner", (0.55, 0.53, 0.49), 0.95)
ROPE = material("Rope", (0.05, 0.05, 0.05), 0.7)


def ring(z):
    """Contorno da sacola na altura z (6 pontos: frente, lateral com vinco, trás)."""
    t = z / H
    g = GUSSET * (0.15 + 0.85 * t)  # o vinco abre mais em cima
    w, d = W / 2, D / 2
    return [Vector(p) for p in (
        (-w, -d, z), (0, -d, z), (w, -d, z), (w - g, 0, z),
        (w, d, z), (0, d, z), (-w, d, z), (-w + g, 0, z),
    )]


def body():
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in ring(H * i / LEVELS)] for i in range(LEVELS + 1)]
    n = len(rows[0])
    for i in range(LEVELS):
        for j in range(n):
            a, b = rows[i][j], rows[i][(j + 1) % n]
            bm.faces.new((a, b, rows[i + 1][(j + 1) % n], rows[i + 1][j]))
    bm.faces.new(list(reversed(rows[0])))  # fundo
    # Borda dobrada: o último anel abaixo do topo sai um pouco (a dobra do papel).
    for v in rows[LEVELS - 1]:
        v.co.x *= 1.006
        v.co.y *= 1.03
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Bag")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("Bag", me)
    bpy.context.scene.collection.objects.link(obj)
    sol = obj.modifiers.new("wall", "SOLIDIFY")
    sol.thickness = WALL
    sol.offset = -1
    sol.use_even_offset = True
    deps = bpy.context.evaluated_depsgraph_get()
    baked = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    obj.modifiers.clear()
    obj.data = baked
    bpy.data.meshes.remove(me)
    me = obj.data
    for m in (PAPER, INNER):
        me.materials.append(m)
    # Material e UV por face: por fora = Paper (frente com o logo), por dentro = Inner.
    uv = me.uv_layers.new(name="UV")
    for p in me.polygons:
        c, n = p.center, p.normal
        if abs(n.z) > 0.9:
            inner = n.z > 0 and c.z < H * 0.5
        else:
            radial = Vector((c.x, c.y * (W / D), 0))
            inner = n.dot(radial) < 0 and c.z < H - WALL * 0.5
        p.material_index = 1 if inner else 0
        front = not inner and n.y < -0.9
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((co.x + W / 2) / W, co.z / H) if front else (0.004, 0.996)
        p.use_smooth = False
    return obj


def handle(name, y):
    """Alça de cordão: arco preso à parede; origem no ponto de fixação (para balançar)."""
    a, z0, rise = 0.062, H - 0.03, 0.13
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.0042
    cu.bevel_resolution = 3
    sp = cu.splines.new("POLY")
    pts = []
    for i in range(33):
        th = math.pi * i / 32
        # Arco um pouco "pontudo" em cima, como cordão segurando peso.
        pts.append((a * math.cos(th), 0.0, rise * math.sin(th) ** 0.85))
    pts = [(pts[0][0], 0.0, -0.025)] + pts + [(pts[-1][0], 0.0, -0.025)]  # pontas entram na parede
    sp.points.add(len(pts) - 1)
    for p, (x, yy, z) in zip(sp.points, pts):
        p.co = (x, yy, z, 1)
    obj = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(obj)
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    bpy.data.objects.remove(obj, do_unlink=True)
    me.materials.append(ROPE)
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    obj.location = (0, y, z0)
    bpy.context.scene.collection.objects.link(obj)
    return obj


bag = body()
hf = handle("HandleFront", -D / 2 - 0.004)
hb = handle("HandleBack", D / 2 + 0.004)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True,
                          export_texcoords=True, export_normals=True, export_materials="EXPORT", export_apply=False)
print("[ok]", OUT, "verts", sum(len(o.data.vertices) for o in (bag, hf, hb)))

if PREVIEW:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.resolution_x = 600
    scene.render.resolution_y = 700
    cd = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cd)
    scene.collection.objects.link(cam)
    cd.lens = 70
    cam.location = (0.55, -1.25, 0.75)
    direction = Vector((0, 0, H * 0.55)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
