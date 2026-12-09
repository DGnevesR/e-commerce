"""
Corpo do provador a partir do "Human Base Meshes" (Blender Studio, CC0).

Funções usadas por make_fitting.py:
- load_body(sex): importa a malha realista, aplica o Multires no nível pedido,
  normaliza a altura e dá o acabamento de manequim (cabeça lisa, sem olhos).
- landmarks(coords): acha pescoço, axila, cintura, quadril, gancho, joelho e tornozelo
  fatiando a malha na altura (independe de nomes de vértice).
- add_shape_keys(obj, lm): "slim" e "heavy" por região do corpo.
"""

import math

import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree

BUNDLE = "vendor/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend"
SOURCES = {"feminino": "GEO-body_female_realistic", "masculino": "GEO-body_male_realistic"}
HEIGHTS = {"feminino": 1.68, "masculino": 1.78}


def bake(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(obj.evaluated_get(deps))


def keep_main_part(mesh):
    """Remove peças soltas (olhos, dentes) e deixa só a pele."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    seen, comps = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index)
                    stack.append(b)
        comps.append(comp)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        bmesh.ops.delete(bm, geom=[v for c in comps[1:] for v in c], context="VERTS")
        print(f"[body] removidas {len(comps) - 1} peças soltas ({sum(len(c) for c in comps[1:])} vértices)")
    bm.to_mesh(mesh)
    bm.free()


def load_body(sex, root, level=1):
    path = f"{root}/{BUNDLE}"
    with bpy.data.libraries.load(path) as (_, dst):
        dst.objects = [SOURCES[sex]]
    src = dst.objects[0]
    bpy.context.scene.collection.objects.link(src)
    src.location = (0, 0, 0)
    mr = next(m for m in src.modifiers if m.type == "MULTIRES")
    mr.levels = level
    mr.render_levels = level
    mesh = bake(src)
    bpy.data.objects.remove(src, do_unlink=True)
    keep_main_part(mesh)

    # Altura alvo, pés em z=0, centrado em x/y.
    zs = [v.co.z for v in mesh.vertices]
    zmin, zmax = min(zs), max(zs)
    k = HEIGHTS[sex] / (zmax - zmin)
    cx = sum(v.co.x for v in mesh.vertices) / len(mesh.vertices)
    for v in mesh.vertices:
        v.co = Vector(((v.co.x - cx) * k, v.co.y * k, (v.co.z - zmin) * k))
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(f"body-{sex}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# ----------------------------------------------------------------------------
# Fatias e pontos anatômicos
# ----------------------------------------------------------------------------

class Slicer:
    """Corta a malha num plano z. Devolve os laços do contorno (cada membro é um laço:
    tronco, braços, pernas), ligando as arestas cortadas que dividem a mesma face."""

    def __init__(self, coords, faces, bucket=0.01):
        self.coords = coords
        self.bucket = bucket
        self.buckets = {}
        for f in faces:
            zs = [coords[i].z for i in f]
            for k in range(int(min(zs) / bucket), int(max(zs) / bucket) + 1):
                self.buckets.setdefault(k, []).append(f)

    def loops(self, z):
        parent = {}

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        point = {}
        for f in self.buckets.get(int(z / self.bucket), ()):
            cut = []
            n = len(f)
            for i in range(n):
                a, b = f[i], f[(i + 1) % n]
                pa, pb = self.coords[a], self.coords[b]
                if (pa.z - z) * (pb.z - z) > 0 or pa.z == pb.z:
                    continue
                key = (a, b) if a < b else (b, a)
                if key not in point:
                    point[key] = pa.lerp(pb, (z - pa.z) / (pb.z - pa.z))
                    parent[key] = key
                cut.append(key)
            for k in cut[1:]:
                ra, rb = find(cut[0]), find(k)
                if ra != rb:
                    parent[ra] = rb
        groups = {}
        for key, p in point.items():
            groups.setdefault(find(key), []).append(p)
        return [g for g in groups.values() if len(g) >= 6]

    def __call__(self, z):
        return [p for loop in self.loops(z) for p in loop]


_SLICER = None


def use_mesh(mesh):
    global _SLICER
    coords = [v.co.copy() for v in mesh.vertices]
    _SLICER = Slicer(coords, [tuple(p.vertices) for p in mesh.polygons])
    return coords


def slice_x(coords, z, band=0.006):
    return _SLICER(z)


def parts(z):
    """Separa os laços de uma fatia em (corpo, braços). Corpo = tronco ou pernas."""
    loops = _SLICER.loops(z)
    center = [lp for lp in loops if min(p.x for p in lp) < 0 < max(p.x for p in lp)]
    sides = [lp for lp in loops if lp not in center]
    if center:
        return center, sides
    body, arms = [], []
    for s in (1, -1):
        mine = sorted([lp for lp in sides if sum(p.x for p in lp) * s > 0], key=lambda lp: abs(sum(p.x for p in lp) / len(lp)))
        body += mine[:1]
        arms += mine[1:]
    return body, arms


def clusters_side(xs, gap=0.018):
    """Agrupa |x| ordenados em intervalos separados por vãos maiores que `gap`."""
    xs = sorted(xs)
    out = []
    for x in xs:
        if out and x - out[-1][1] <= gap:
            out[-1][1] = x
        else:
            out.append([x, x])
    return out


def inner_half(coords, z, band=0.006):
    """Meia-largura do tronco/pernas na altura z, ignorando braços e mãos."""
    body, _ = parts(z)
    return max((abs(p.x) for lp in body for p in lp), default=0.0)


def landmarks(coords, height):
    H = height
    zs = [i * 0.004 for i in range(int(H / 0.004))]

    def has_center(z):
        return any(min(p.x for p in lp) < 0 < max(p.x for p in lp) for lp in _SLICER.loops(z))

    def arm_loop(z):
        """Laço do braço esquerdo (x>0) na altura z, ou None."""
        _, arms = parts(z)
        left = [lp for lp in arms if sum(p.x for p in lp) > 0]
        return max(left, key=lambda lp: sum(p.x for p in lp) / len(lp)) if left else None

    def side_clusters(z):
        lp = arm_loop(z)
        return [[0, 0], [min(p.x for p in lp), max(p.x for p in lp)]] if lp else [[0, 0]]

    # Gancho: ponto mais alto (entre 35% e 60% da altura) em que nenhum laço cruza o meio.
    crotch = max(z for z in zs if 0.35 * H < z < 0.6 * H and not has_center(z))
    # Axila: ponto mais alto em que o braço é um laço separado do tronco.
    armpit = max(z for z in zs if 0.6 * H < z < 0.8 * H and arm_loop(z) is not None and has_center(z))
    # Pescoço: a parte mais estreita entre 80% e 92% da altura.
    neck_zs = [z for z in zs if 0.8 * H < z < 0.92 * H]
    widths = {z: max((abs(c.x) for c in slice_x(coords, z, 0.004)), default=0) for z in neck_zs}
    neck_min = min(neck_zs, key=lambda z: widths[z])
    # Base do pescoço: descendo do ponto mais estreito até a largura crescer 45%.
    neck_base = neck_min
    for z in sorted([z for z in neck_zs if z < neck_min], reverse=True):
        if widths[z] > widths[neck_min] * 1.45:
            break
        neck_base = z
    # Cintura: menor largura do tronco entre a axila e o gancho (parte de cima).
    tz = [z for z in zs if crotch + 0.16 < z < armpit - 0.06]
    waist = min(tz, key=lambda z: inner_half(coords, z))
    # Quadril: maior largura entre o gancho e a cintura (longe das duas pontas).
    hip = max((z for z in zs if crotch + 0.05 < z < waist - 0.06), key=lambda z: inner_half(coords, z))
    # Tornozelo: perna mais fina perto do chão; joelho ~ meio entre gancho e tornozelo.
    def leg_width(z):
        body, _ = parts(z)
        left = [lp for lp in body if sum(p.x for p in lp) > 0]
        return max(p.x for p in left[0]) - min(p.x for p in left[0]) if left else 9

    ankle = min((z for z in zs if 0.035 * H < z < 0.1 * H), key=leg_width)
    knee = ankle + (crotch - ankle) * 0.5
    # Ombro: largura máxima com braço, logo abaixo da linha do ombro.
    shoulder = armpit + (neck_base - armpit) * 0.55
    head_top = max(c.z for c in coords)

    # Eixo do braço (esquerdo, x>0): centróides do grupo externo abaixo da axila.
    def arm_centroid(z):
        arm = arm_loop(z)
        if not arm:
            return None
        n = len(arm)
        return Vector((sum(c.x for c in arm) / n, sum(c.y for c in arm) / n, z))

    a1 = arm_centroid(armpit - 0.04)
    a2 = arm_centroid(armpit - 0.22)
    arm_dir = (a2 - a1).normalized()
    # Junta do ombro: sobe pelo eixo do braço até a altura do ombro.
    t = (shoulder - 0.02 - a1.z) / arm_dir.z
    shoulder_joint = a1 + arm_dir * t

    # Punho: fatia mais fina do braço (largura + profundidade) entre o meio do antebraço e a mão,
    # só onde o braço ainda é um laço único (abaixo disso a fatia corta polegar e dedos separados;
    # um dedo sozinho é estreito e passaria por "punho"). A mão é fina em x, mas larga em y.
    def arm_size(z):
        _, arms = parts(z)
        left = [lp for lp in arms if sum(p.x for p in lp) > 0]
        if len(left) != 1:
            return 9
        lp = left[0]
        return (max(p.x for p in lp) - min(p.x for p in lp)) + (max(p.y for p in lp) - min(p.y for p in lp))
    wz = [z for z in zs if armpit - 0.62 < z < armpit - 0.3]
    single = [z for z in wz if arm_size(z) < 9]
    top_gap = max((z for z in wz if arm_size(z) >= 9), default=min(wz))
    wrist_z = min((z for z in single if z > top_gap), key=arm_size, default=min(wz, key=arm_size))
    wrist = arm_centroid(wrist_z) or a2
    arm_len = (wrist - shoulder_joint).dot(arm_dir)
    # Cotovelo: ~45% do ombro ao punho.
    elbow = shoulder_joint + arm_dir * (arm_len * 0.46)

    return {
        "neckMin": neck_min, "neckBase": neck_base, "armpit": armpit, "shoulder": shoulder,
        "waist": waist, "hip": hip, "crotch": crotch, "knee": knee, "ankle": ankle, "headTop": head_top,
        "shoulderJoint": shoulder_joint, "armDir": arm_dir, "armLen": arm_len, "elbow": elbow, "wristZ": wrist_z,
    }


def classify(coords, lm):
    """Região de cada vértice: torso, neck, head, arm, hand, leg, foot."""
    out = []
    sj, ad = lm["shoulderJoint"], lm["armDir"]
    for c in coords:
        ax = Vector((abs(c.x), c.y, c.z))
        t = (ax - sj).dot(ad)
        radial = ((ax - sj) - ad * t).length
        is_arm = False
        if c.z < lm["armpit"] + 0.01:
            # Abaixo da axila: braço = grupo externo na fatia.
            is_arm = abs(c.x) > inner_limit(lm, c.z) + 0.004
        elif t > 0.02 and radial < 0.11:
            is_arm = abs(c.x) > lm["_neckHalf"] + 0.07
        if is_arm:
            out.append("hand" if t > lm["_armLen"] else "arm")
        elif c.z > lm["neckMin"] + 0.04:
            out.append("head")
        elif c.z > lm["neckBase"]:
            out.append("neck")
        elif c.z > lm["crotch"] + 0.02:
            out.append("torso")
        elif c.z > lm["ankle"] - 0.015:
            out.append("leg")
        else:
            out.append("foot")
    return out


def inner_limit(lm, z):
    """Meia-largura do tronco/perna (sem braço) já medida para a altura z."""
    table = lm["_inner"]
    i = min(len(table) - 1, max(0, int(round(z / 0.01))))
    return table[i]


def prepare(coords, lm, height):
    lm["_inner"] = [inner_half(coords, i * 0.01, 0.007) for i in range(int(height / 0.01) + 2)]
    lm["_neckHalf"] = max((abs(c.x) for c in slice_x(coords, lm["neckBase"], 0.006)), default=0.06)
    lm["_armLen"] = lm["armLen"]
    return lm
