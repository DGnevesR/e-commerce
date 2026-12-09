"""
Roupas do provador como moldes 3D (não a partir da foto).

Cada peça é montada como um alfaiate faria, a partir das medidas do manequim:
  - tubos de anéis (tronco, mangas, pélvis, pernas) — em cada anel o raio do corpo é medido em
    64 direções, recebe folga e a silhueta do modelo (oversized, perna larga, cropped) e vira um
    contorno convexo (o tecido passa por cima dos vãos do corpo);
  - os tubos se fundem num volume só (remesh por voxel), o que deixa axila e gancho lisos;
  - aberturas cortadas por planos (barra, punho, gola careca/V, cintura) e alisadas;
  - peças extras: gola da camisa e capuz do moletom;
  - dobras suaves onde o tecido está solto, sem atravessar o corpo.
Depois: UV "Atlas" — a foto da peça vestida no molde, alinhada pelas costuras (gola, ombro, axila,
punho, barra, gancho; marcos em garments/photo_map.json) —, UV "Fabric" (métrica, para o relevo do
tecido) e shape keys slim/heavy transferidas do corpo.

A textura (foto na frente, a mesma foto sem estampa nas costas) sai de tools/garments/atlas.mjs.
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

N = 64  # direções por anel
DT = 0.01  # distância entre anéis (m)
VOXEL = 0.009

# Marcos de costura de cada foto (gola, ombro, axila, punho, barra) — ver garments/photo_map.json.
# Atlas: [frente = foto | costas = foto sem estampa], cada metade com a foto inteira.
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "garments", "photo_map.json"), encoding="utf-8") as fh:
    PHOTO = json.load(fh)

SPECS = {
    # Camiseta oversized: ombro caído, manga larga até perto do cotovelo, barra no alto da coxa.
    "tee": dict(kind="top", loose=0.006, gap=0.005, sleeve=0.30, sleeve_r=0.054, hem=-0.035,
                neck_front=0.035, neck_back=0.015, folds=0.006),
    # Camisa de linho: reta, manga curta, gola camp aberta em V.
    "shirt": dict(kind="top", loose=0.005, gap=0.005, sleeve=0.26, sleeve_r=0.052, hem=-0.015,
                  neck_front=0.01, neck_back=0.025, vneck=0.15, collar=True, folds=0.004),
    # Moletom com zíper: cropped com ribana, manga longa até o punho, capuz caído nas costas.
    "hoodie": dict(kind="top", loose=0.010, gap=0.009, sleeve="wrist", sleeve_r=0.054, hem="cropped",
                   neck_front=0.0, neck_back=0.02, hood=True, rib=True, folds=0.007),
    # Calça wide leg: cós na cintura (linha do umbigo), perna larga até o chão.
    "jeans": dict(kind="bottom", gap=0.006, hem_z=0.022, hem_r=0.098, folds=0.005),
}


def smoothstep(a, b, x):
    if a == b:
        return 1.0 if x >= b else 0.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def interp(pts, x, extrapolate=False):
    """Interpolação linear por partes em [(x, y), ...] ordenados por x."""
    if x <= pts[0][0] or x >= pts[-1][0]:
        if not extrapolate:
            return pts[0][1] if x <= pts[0][0] else pts[-1][1]
        a, c = (pts[0], pts[1]) if x <= pts[0][0] else (pts[-2], pts[-1])
        return a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0])
    for a, c in zip(pts, pts[1:]):
        if x <= c[0]:
            return a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0])
    return pts[-1][1]


# ----------------------------------------------------------------------------
# Geometria 2D
# ----------------------------------------------------------------------------

def hull2d(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def ray_hull(hull, d):
    """Distância da origem até o contorno convexo na direção d."""
    best = 0.0
    n = len(hull)
    for i in range(n):
        a, b = hull[i], hull[(i + 1) % n]
        ex, ey = b[0] - a[0], b[1] - a[1]
        den = d[0] * ey - d[1] * ex
        if abs(den) < 1e-12:
            continue
        t = (a[0] * ey - a[1] * ex) / den
        s = (a[0] * d[1] - a[1] * d[0]) / den
        if -1e-9 <= s <= 1 + 1e-9 and t > best:
            best = t
    return best


ANG = [(math.cos(2 * math.pi * j / N), math.sin(2 * math.pi * j / N)) for j in range(N)]


def convex(ring):
    hull = hull2d([(c * r, s * r) for (c, s), r in zip(ANG, ring)])
    return [ray_hull(hull, d) for d in ANG]


# ----------------------------------------------------------------------------
# Tubos
# ----------------------------------------------------------------------------

class Tube:
    """Anéis ao longo de um eixo. center(t) → ponto; frame(t) → (eixo, e1, e2); param(p) → t."""

    def __init__(self, ts, center, frame, param):
        self.ts, self.param = ts, param
        self.C = [center(t) for t in ts]
        self.F = [frame(t) for t in ts]
        self.R = None

    def k_of(self, t):
        return int(round((t - self.ts[0]) / DT))

    def recenter(self, points, passes=6):
        """Eixo curvo: cada anel vai para o centro dos pontos que caem nele (o braço não é uma reta)."""
        acc = [[Vector(), 0] for _ in self.ts]
        for p in points:
            k = self.k_of(self.param(p))
            if 0 <= k < len(self.ts):
                D = self.F[k][0]
                v = p - self.C[k]
                acc[k][0] += v - D * v.dot(D)
                acc[k][1] += 1
        off = [a / n if n else None for a, n in acc]
        known = [k for k, o in enumerate(off) if o is not None]
        if not known:
            return
        off = [off[k] if off[k] is not None else off[min(known, key=lambda q: abs(q - k))] for k in range(len(off))]
        for _ in range(passes):
            off = [(off[max(0, k - 1)] + 2 * off[k] + off[min(len(off) - 1, k + 1)]) / 4 for k in range(len(off))]
        # Perto do ombro o eixo fica onde está (ali a manga nasce do tronco).
        self.C = [c + o * smoothstep(0.06, 0.2, t) for c, o, t in zip(self.C, off, self.ts)]

    def profile(self, points):
        """Raio do corpo em cada anel/direção (máximo dos vértices que caem ali), com buracos preenchidos."""
        prof = [[0.0] * N for _ in self.ts]
        for p in points:
            k0 = self.k_of(self.param(p))
            # Cada vértice conta no anel dele e nos vizinhos (faixa de 3 cm: menos direções vazias).
            for k in (k0 - 1, k0, k0 + 1):
                if not 0 <= k < len(self.ts):
                    continue
                D, e1, e2 = self.F[k]
                v = p - self.C[k]
                v = v - D * v.dot(D)
                a, b = v.dot(e1), v.dot(e2)
                j = int(round(math.atan2(b, a) / (2 * math.pi) * N)) % N
                r = math.hypot(a, b)
                if r > prof[k][j]:
                    prof[k][j] = r
        for k, ring in enumerate(prof):
            known = [j for j in range(N) if ring[j] > 0]
            if not known:
                continue
            out = ring[:]
            for i, j0 in enumerate(known):
                j1 = known[(i + 1) % len(known)]
                span = (j1 - j0) % N or N
                for s in range(1, span):
                    out[(j0 + s) % N] = lerp(ring[j0], ring[j1], s / span)
            prof[k] = out
        filled = [k for k in range(len(prof)) if any(prof[k])]
        for k in range(len(prof)):
            if not any(prof[k]):
                src = min(filled, key=lambda f: abs(f - k)) if filled else None
                prof[k] = prof[src][:] if src is not None else [0.05] * N
        # Alisa (ângulo e altura) para tirar ruído da amostragem.
        prof = [[(r[(j - 1) % N] + 2 * r[j] + r[(j + 1) % N]) / 4 for j in range(N)] for r in prof]
        return prof

    def point(self, k, j, r):
        D, e1, e2 = self.F[k]
        c, s = ANG[j]
        return self.C[k] + (e1 * c + e2 * s) * r

    def dir(self, k, j):
        D, e1, e2 = self.F[k]
        c, s = ANG[j]
        return e1 * c + e2 * s

    def smooth_rings(self, passes=2):
        R = self.R
        for _ in range(passes):
            R = [[(R[max(0, k - 1)][j] + 2 * R[k][j] + R[min(len(R) - 1, k + 1)][j]) / 4 for j in range(N)] for k in range(len(R))]
        self.R = R

    def add_to(self, bm):
        """Tubo fechado (tampas nas pontas) — o voxel precisa de volume fechado."""
        rows = [[bm.verts.new(self.point(k, j, self.R[k][j])) for j in range(N)] for k in range(len(self.ts))]
        for k in range(len(rows) - 1):
            for j in range(N):
                a, b = rows[k][j], rows[k][(j + 1) % N]
                c, d = rows[k + 1][(j + 1) % N], rows[k + 1][j]
                bm.faces.new((a, b, c, d))
        for row, ctr, flip in ((rows[0], self.C[0], True), (rows[-1], self.C[-1], False)):
            cv = bm.verts.new(ctr)
            for j in range(N):
                tri = (cv, row[(j + 1) % N], row[j]) if flip else (cv, row[j], row[(j + 1) % N])
                bm.faces.new(tri)


def vertical_tube(z0, z1, center_xy):
    ts = [z0 + i * DT for i in range(int(round((z1 - z0) / DT)) + 1)]
    frame = (Vector((0, 0, 1)), Vector((1, 0, 0)), Vector((0, -1, 0)))  # j=N/4 → frente (−y)
    return Tube(ts, lambda z: (lambda c: Vector((c[0], c[1], z)))(center_xy(z)), lambda z: frame, lambda p: p.z)


def axis_tube(origin, axis, t0, t1):
    D = axis.normalized()
    e2 = Vector((0, -1, 0))
    e2 = (e2 - D * e2.dot(D)).normalized()
    e1 = e2.cross(D).normalized()
    ts = [t0 + i * DT for i in range(int(round((t1 - t0) / DT)) + 1)]
    return Tube(ts, lambda t: origin + D * t, lambda t: (D, e1, e2), lambda p: (p - origin).dot(D))


# ----------------------------------------------------------------------------
# Peça
# ----------------------------------------------------------------------------

class GarmentBuilder:
    def __init__(self, gid, body):
        self.id, self.s, self.b = gid, SPECS[gid], body
        self.lm = body.lm
        self.extras = []  # malhas fora do volume (gola, capuz)

    # -- pontos do corpo por região
    def pts(self, regions, cond=lambda p: True):
        b = self.b
        return [p for p, r in zip(b.coords, b.regions) if r in regions and cond(p)]

    def b_side(self, z):
        """Meia-largura do tórax logo abaixo da axila (limite lateral do tronco na faixa do ombro)."""
        if not hasattr(self, "_chest"):
            lm = self.lm
            xs = [abs(p.x) for p, r in zip(self.b.coords, self.b.regions)
                  if r == "torso" and lm["armpit"] - 0.07 < p.z < lm["armpit"] - 0.03]
            self._chest = max(xs) + 0.01 if xs else 0.2
        return self._chest

    # -- comprimento da manga e barra
    def sleeve_len(self):
        s = self.s
        return self.lm["armLen"] + 0.005 if s["sleeve"] == "wrist" else s["sleeve"]

    def jeans_top(self):
        """Cós da calça: ~23 cm acima do gancho (linha do umbigo), nunca acima da cintura natural."""
        lm = self.lm
        return min(lm["waist"], lm["crotch"] + 0.23)

    def hem_z(self):
        s, lm = self.s, self.lm
        if s["kind"] == "bottom":
            return s["hem_z"]
        return lm["waist"] - 0.10 if s["hem"] == "cropped" else lm["crotch"] + s["hem"]

    # ------------------------------------------------------------------ tronco
    def torso(self):
        b, lm, s = self.b, self.lm, self.s
        hem = self.hem_z()
        top = lm["neckBase"] + 0.05
        yc = b.at(b.t_center, lm["armpit"] - 0.08)
        tube = vertical_tube(hem - 0.03, top, lambda z: (0.0, yc))
        # Sem os pontos de axila/deltoide que a classificação deixou no tronco.
        prof = tube.profile(self.pts(("torso", "neck"), lambda p: p.z < top + 0.02
                                     and (p.z > lm["armpit"] + 0.04 or abs(p.x) < b.at(b.arm_in, p.z) - 0.03)
                                     and (p.z > lm["shoulder"] or p.z < lm["armpit"] - 0.02 or abs(p.x) < self.b_side(p.z))))
        # Caimento: abaixo do ombro o tecido desce reto a partir do ponto mais saliente acima dele
        # (busto, omoplatas) — só se afasta do corpo, nunca "abraça" barriga e cintura.
        # Nos lados o caimento começa na axila (o ombro largo não desce como "asa").
        z_hang = [lerp(lm["shoulder"] - 0.02, lm["armpit"] - 0.03, abs(c) ** 1.5) for c, _ in ANG]
        # O tecido não cai como uma caixa: a cada cm abaixo do apoio (peito, omoplatas, axila) ele se
        # aproxima de novo do corpo — devagar na frente (contorna peito e barriga), rápido nas
        # laterais (marca a cintura).
        decay = [lerp(0.0014, 0.0045, abs(c)) for c, _ in ANG]
        loose = s["loose"]
        R, run = [], [0.0] * N
        for k in range(len(tube.ts) - 1, -1, -1):
            z = tube.ts[k]
            base = [r + s["gap"] for r in prof[k]]
            ring = []
            for j in range(N):
                if z <= z_hang[j]:
                    run[j] = max(run[j] - decay[j], base[j])
                w = smoothstep(z_hang[j], z_hang[j] - 0.12, z)
                ring.append(max(base[j], lerp(base[j], run[j] + loose, w)))
            if True:
                if s.get("rib"):
                    pull = 1 - 0.08 * smoothstep(hem + 0.07, hem + 0.015, z)
                    ring = [max(bs, r * pull) for bs, r in zip(base, ring)]
            ring = convex(ring)
            # Abaixo da axila os lados não chegam ao braço.
            arm_in = b.at(b.arm_in, z)
            if arm_in < 5:
                for j, (c, sn) in enumerate(ANG):
                    if abs(c) > 0.3:
                        ring[j] = max(min(ring[j], (arm_in - 0.02) / abs(c)), base[j])
            R.append(ring)
        R.reverse()
        tube.R = R
        tube.smooth_rings(2)
        tube.R = [convex(r) for r in tube.R]
        # Largura do tronco por altura (limite interno da manga).
        self.torso_x = {}
        for k, z in enumerate(tube.ts):
            self.torso_x[int(round(z * 100))] = max(tube.C[k].x + tube.R[k][j] * ANG[j][0] for j in range(N))
        self.neck_r = max(prof[tube.k_of(lm["neckBase"] + 0.02)]) + s["gap"]
        return tube

    def tx(self, z):
        k = int(round(z * 100))
        keys = self.torso_x
        if k in keys:
            return keys[k]
        return keys[min(keys, key=lambda q: abs(q - k))]

    # ------------------------------------------------------------------ mangas
    def sleeve(self, side):
        b, lm, s = self.b, self.lm, self.s
        sj, ad = lm["shoulderJoint"].copy(), lm["armDir"].copy()
        sj.x *= side
        ad.x *= side
        L = self.sleeve_len()
        tube = axis_tube(sj, ad, -0.03, L + 0.03)
        arm = self.pts(("arm",), lambda p: p.x * side > 0)
        tube.recenter(arm)
        prof = tube.profile(arm)
        R = []
        for k, t in enumerate(tube.ts):
            r0 = s["sleeve_r"]
            ring = []
            for j in range(N):
                base = prof[k][j] + s["gap"]
                if s["sleeve"] == "wrist":
                    # Manga longa: afina até o punho de ribana.
                    r = lerp(r0, base + 0.004, smoothstep(L - 0.26, L - 0.05, t))
                else:
                    r = r0 * (1 + 0.04 * smoothstep(0.1, L, t))
                ring.append(max(base, r))
            ring = convex(ring)
            # Lado de dentro não encosta no tronco (senão o voxel cola a manga no corpo da peça).
            for j in range(N):
                d = tube.dir(k, j)
                p = tube.point(k, j, ring[j])
                if p.z < lm["armpit"] - 0.01 and d.x * side < -1e-3:
                    lim = self.tx(p.z) + 0.02
                    cx = tube.C[k].x * side
                    rr = (cx - lim) / (-d.x * side)
                    if rr < ring[j]:
                        ring[j] = max(rr, prof[k][j] * 0.6)
            R.append(ring)
        tube.R = R
        tube.smooth_rings(1)
        return tube

    # ------------------------------------------------------------------ calça
    def pelvis(self):
        b, lm, s = self.b, self.lm, self.s
        z0, z1 = lm["crotch"] - 0.02, lm["waist"] + 0.04
        yc = lambda z: b.at(b.t_center, max(z, lm["crotch"] + 0.03))
        tube = vertical_tube(z0, z1, lambda z: (0.0, yc(z)))
        prof = tube.profile(self.pts(("torso", "leg"), lambda p: lm["crotch"] - 0.06 < p.z < z1 + 0.02))
        tube.R = [convex([r + s["gap"] for r in ring]) for ring in prof]
        tube.smooth_rings(2)
        tube.R = [convex(r) for r in tube.R]
        return tube

    def leg(self, side):
        b, lm, s = self.b, self.lm, self.s
        z1 = lm["crotch"] + 0.01
        # Eixo fixo (perna larga cai reta do quadril; não segue o joelho).
        c0, r0 = b.leg_center(lm["crotch"] - 0.12, side)
        tube = vertical_tube(0.0, z1, lambda z: (c0.x, c0.y))
        prof = tube.profile(self.pts(("leg",), lambda p: p.x * side > 0 and p.z < z1 + 0.02))
        R, run = [], None
        for k in range(len(tube.ts) - 1, -1, -1):
            z = tube.ts[k]
            base = [r + s["gap"] for r in prof[k]]
            run = base[:] if run is None else [max(a, c) for a, c in zip(run, base)]
            kk = smoothstep(lm["crotch"] - 0.05, lm["ankle"], z)
            target = lerp(r0 + s["gap"], s["hem_r"], kk ** 0.9)
            ring = convex([max(bs, d, target) for bs, d in zip(base, run)])
            cx = tube.C[k].x * side
            mid = lerp(0.004, 0.016, smoothstep(lm["crotch"] - 0.04, lm["knee"], z))  # vão entre as pernas
            for j, (c, _) in enumerate(ANG):
                dx = c * side
                if dx < -1e-3:  # não cruza o meio
                    ring[j] = min(ring[j], max((cx - mid) / -dx, 0.02))
            R.append(ring)
        R.reverse()
        tube.R = R
        tube.smooth_rings(2)
        return tube

    # ------------------------------------------------------------------ volume
    def build(self):
        s = self.s
        bm = bmesh.new()
        if s["kind"] == "top":
            self.torso().add_to(bm)
            for side in (1, -1):
                self.sleeve(side).add_to(bm)
        else:
            self.pelvis().add_to(bm)
            for side in (1, -1):
                self.leg(side).add_to(bm)
        raw = bpy.data.meshes.new(f"{self.id}-raw")
        bm.to_mesh(raw)
        bm.free()
        obj = bpy.data.objects.new(f"{self.id}-raw", raw)
        bpy.context.scene.collection.objects.link(obj)
        rm = obj.modifiers.new("remesh", "REMESH")
        rm.mode = "VOXEL"
        rm.voxel_size = VOXEL
        rm.adaptivity = 0.0
        deps = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(raw)

        bm = bmesh.new()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        taubin(bm, list(bm.verts), 16)
        self.cut(bm)
        keep_largest(bm)
        smooth_borders(bm, 10)
        taubin(bm, [v for v in bm.verts if not v.is_boundary], 6)
        self.folds(bm)
        self.fit_to_body(bm)
        if s.get("collar"):
            self.add_collar(bm)
        if s.get("hood"):
            self.add_hood(bm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._n_extra = len(self.extras)
        me = bpy.data.meshes.new(self.id)
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(f"{self.id}-{self.b.sex}", me)
        bpy.context.scene.collection.objects.link(obj)
        self.obj = obj
        # Normais para fora (o volume fechado garante; confere pelo tronco).
        self.uv(me)
        self.shape_keys()
        return obj

    # ------------------------------------------------------------------ aberturas
    def cut(self, bm):
        lm, s, b = self.lm, self.s, self.b

        def bisect(faces, co, no, keep_below=True):
            faces = [f for f in faces if f.is_valid]
            if not faces:
                return
            verts = list({v for f in faces for v in f.verts})
            edges = list({e for f in faces for e in f.edges})
            bmesh.ops.bisect_plane(bm, geom=verts + edges + faces, plane_co=co, plane_no=no,
                                   clear_outer=keep_below, clear_inner=not keep_below)

        hem = self.hem_z()
        if s["kind"] == "bottom":
            bisect(list(bm.faces), Vector((0, 0, self.jeans_top())), Vector((0, 0, 1)))
            bisect(list(bm.faces), Vector((0, 0, hem)), Vector((0, 0, 1)), keep_below=False)
            return
        # Barra: só no corpo da peça (a manga longa desce abaixo da barra do cropped).
        bisect([f for f in bm.faces if abs(f.calc_center_median().x) < self.tx(f.calc_center_median().z) + 0.012
                or f.calc_center_median().z < hem - 0.02 and abs(f.calc_center_median().x) < self.tx(hem) + 0.012],
               Vector((0, 0, hem)), Vector((0, 0, 1)), keep_below=False)
        # Punhos: plano perpendicular ao braço, só nas faces da manga.
        L = self.sleeve_len()
        for side in (1, -1):
            sj, ad = lm["shoulderJoint"].copy(), lm["armDir"].copy()
            sj.x *= side
            ad.x *= side
            def on_sleeve(c):
                if c.x * side < 0.05 or (c - sj).dot(ad) < L - 0.10:
                    return False
                return c.z < hem - 0.01 or c.x * side > self.tx(c.z) + 0.008

            faces = [f for f in bm.faces if on_sleeve(f.calc_center_median())]
            bisect(faces, sj + ad * L, ad)
        # Gola: plano inclinado (frente mais baixa), só perto do pescoço.
        nb = lm["neckBase"]
        yc = b.at(b.t_center, nb)
        ry = b.at(b.t_hy, nb + 0.02) + s["gap"]
        zf, zb = nb - s["neck_front"], nb + s["neck_back"]
        beta = (zb - zf) / (2 * ry)
        co = Vector((0, yc, (zf + zb) / 2))
        no = Vector((0, -beta, 1)).normalized()
        rcut = self.neck_r + 0.02

        def near_neck(f):
            c = f.calc_center_median()
            return c.z > nb - 0.2 and math.hypot(c.x, c.y - yc) < rcut

        bisect([f for f in bm.faces if near_neck(f)], co, no)
        if s.get("vneck"):
            # Decote em V da camisa: dois planos, só na frente.
            zV = nb - s["vneck"]
            half = 0.075
            alpha = (nb + 0.01 - zV) / half
            for side in (1, -1):
                faces = [f for f in bm.faces if f.calc_center_median().x * side >= -0.002
                         and f.calc_center_median().y < yc and f.calc_center_median().z > zV - 0.02]
                bisect(faces, Vector((0, 0, zV)), Vector((-alpha * side, 0, 1)).normalized())

    # ------------------------------------------------------------------ ajuste fino
    def fit_to_body(self, bm, gap=0.006):
        """Nada da roupa fica dentro do corpo (empurra para fora pela normal da pele)."""
        bvh = self.b.bvh
        for v in bm.verts:
            loc, nrm, _, _ = bvh.find_nearest(v.co)
            if loc is None:
                continue
            d = (v.co - loc).dot(nrm)
            if d < gap:
                v.co += nrm * (gap - d)

    def folds(self, bm):
        """Dobras verticais suaves, mais fortes perto da barra (onde o tecido pende)."""
        amp, lm = self.s["folds"], self.lm
        bm.normal_update()
        moved = []
        for v in bm.verts:
            z = v.co.z
            if self.s["kind"] == "top":
                m = 0.15 + 0.85 * smoothstep(lm["armpit"] - 0.05, lm["armpit"] - 0.35, z)
            else:
                m = 0.2 + 0.8 * smoothstep(lm["crotch"], lm["knee"] - 0.1, z)
            if v.is_boundary:
                m *= 0.6
            p = v.co
            f = noise.noise(Vector((p.x * 9.0, p.y * 9.0, p.z * 1.6))) + 0.5 * noise.noise(Vector((p.x * 19, p.y * 19, p.z * 3.1)))
            moved.append((v, v.normal * (f * amp * m)))
        for v, d in moved:
            v.co += d
        taubin(bm, [v for v in bm.verts if not v.is_boundary], 2)

    # ------------------------------------------------------------------ extras
    def boundary_loop_near(self, bm, z_min):
        border = [e for e in bm.edges if e.is_boundary]
        loops, seen = [], set()
        for e in border:
            if e in seen:
                continue
            stack, verts = [e], []
            seen.add(e)
            while stack:
                g = stack.pop()
                for v in g.verts:
                    if v not in verts:
                        verts.append(v)
                    for h in v.link_edges:
                        if h.is_boundary and h not in seen:
                            seen.add(h)
                            stack.append(h)
            loops.append(verts)
        loops = [lp for lp in loops if sum(v.co.z for v in lp) / len(lp) > z_min]
        return max(loops, key=len) if loops else None

    @staticmethod
    def order_loop(loop):
        ls = set(loop)
        start = loop[0]
        out, prev, cur = [start], None, start
        while True:
            nxt = [e.other_vert(cur) for e in cur.link_edges if e.is_boundary and e.other_vert(cur) in ls and e.other_vert(cur) is not prev]
            if not nxt or nxt[0] is start:
                break
            prev, cur = cur, nxt[0]
            out.append(cur)
            if len(out) > len(loop):
                break
        return out

    def add_collar(self, bm):
        """Gola camp: aba que sai da borda do decote e deita sobre ombros e peito."""
        lm = self.lm
        loop = self.boundary_loop_near(bm, lm["armpit"])
        if not loop:
            return
        bm.normal_update()
        loop = self.order_loop(loop)
        h = sum((v.co for v in loop), Vector()) / len(loop)
        rows = []
        for v in loop:
            n = v.normal
            a = v.co - h
            a = (a - n * a.dot(n)).normalized()
            # Atrás a gola sobe um pouco antes de deitar; na frente deita direto.
            back = max(0.0, a.y)
            p0 = v.co + n * 0.002
            p1 = v.co + n * 0.010 + Vector((0, 0, 0.012 * back)) + a * 0.02
            p2 = v.co + n * 0.008 + a * 0.065 - Vector((0, 0, 0.01 * (1 - back)))
            rows.append([p0, p1, p2])
        vs = [[bm.verts.new(p) for p in r] for r in rows]
        for i in range(len(vs)):
            a, b = vs[i], vs[(i + 1) % len(vs)]
            for k in range(2):
                bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
        self.extras += [v for r in vs for v in r]

    def add_hood(self, bm):
        """Capuz abaixado: o tecido dobrado forma um volume macio deitado no trapézio e nas costas.

        Costurado na gola, da lateral do pescoço até a nuca (a frente do zíper fica livre). Atrás ele
        sobe pouco (~1,5 cm), dobra e deita; o contorno visto de costas é um U arredondado (largura de
        um capuz dobrado, ponta no meio das costas) e a borda encosta no moletom — como uma almofada de
        tecido, sem abas soltas. A borda do rosto (colunas da frente) deita reta sobre o ombro."""
        b, lm = self.b, self.lm
        nb = lm["neckBase"]
        loop = self.boundary_loop_near(bm, lm["armpit"])
        if not loop:
            return
        bm.normal_update()
        loop = self.order_loop(loop)
        yc = b.at(b.t_center, nb)
        ang = lambda v: math.atan2(v.co.x, v.co.y - yc)  # 0 = nuca, ±π = frente
        # Gira a lista para começar no ponto mais à frente (o zíper fica fora do capuz).
        k0 = max(range(len(loop)), key=lambda i: abs(ang(loop[i])))
        loop = loop[k0:] + loop[:k0]
        AMAX = math.radians(140)
        cols = [v for v in loop if abs(ang(v)) < AMAX]
        if len(cols) < 8:
            return
        shell = BVHTree.FromBMesh(bm)

        def nearest(p):
            loc, nrm, _, _ = shell.find_nearest(p)
            if loc is None:
                return None, None
            out = Vector((loc.x, loc.y - yc, 0))
            return loc, (nrm if nrm.dot(out) >= 0 or out.length < 1e-6 else -nrm)

        def seat(p, off):
            """Ponto mais próximo na superfície do moletom, afastado off pela normal."""
            loc, n = nearest(p)
            return p if loc is None else loc + n * off

        W = 0.8 * abs(lm["shoulderJoint"].x)  # meia-largura do capuz deitado
        D = 0.115 * lm["headTop"]  # da linha do ombro até a ponta, no meio das costas
        zc = lm["shoulder"]
        R = 18
        grid = []
        for v in cols:
            a = ang(v)
            u = a / AMAX  # -1..1, 0 na nuca
            wb = (1 + math.cos(a)) / 2  # 1 na nuca, ~0 na frente
            out = Vector((math.sin(a), math.cos(a), 0))
            th = math.radians(88) * u
            end = Vector((W * math.sin(th), yc + 0.15, zc - D * abs(math.cos(th)) ** 1.2))
            hs = 0.004 + 0.012 * wb  # pé do capuz: baixo na frente, ~1,6 cm na nuca
            row = [bm.verts.new(v.co + out * 0.003),
                   bm.verts.new(v.co + out * (0.006 + 0.006 * wb) + Vector((0, 0, hs * 0.6)))]
            crest = v.co + out * (0.010 + 0.014 * wb) + Vector((0, 0, hs))
            row.append(bm.verts.new(crest))
            # Espessura do tecido dobrado: maior no meio das costas, nula na borda do rosto.
            T = (0.005 + 0.019 * wb ** 1.3) * smoothstep(1.0, 0.8, abs(u))
            for i in range(1, R + 1):
                t = i / R
                raw = crest.lerp(end, t) + out * (0.04 * math.sin(math.pi * t))
                raw.z += 0.05 * math.sin(math.pi * t) * (1 - wb)  # a borda do rosto passa por cima do ombro
                off = 0.0025 + T * (1 - t ** 2.2) ** 0.8
                row.append(bm.verts.new(seat(raw, off)))
            grid.append(row)
        for c in range(len(grid) - 1):
            for i in range(len(grid[c]) - 1):
                bm.faces.new((grid[c][i], grid[c + 1][i], grid[c + 1][i + 1], grid[c][i + 1]))
        # Tecido liso; a costura na gola fica parada. Depois, nada abaixo da superfície do moletom.
        free = [v for r in grid for v in r[1:]]
        taubin(bm, free, 8)
        for v in free:
            loc, n = nearest(v.co)
            if loc is not None:
                d = (v.co - loc).dot(n)
                if d < 0.002:
                    v.co += n * (0.002 - d)
        self.extras += [v for r in grid for v in r]

    # ------------------------------------------------------------------ UV
    def uv(self, me):
        """UV "Atlas": cada ponto da roupa busca a cor no mesmo lugar da peça na foto.

        Tronco: altura pelos marcos (gola, ombro, axila, barra) e largura de costura lateral a costura
        lateral. Manga: quadrilátero da foto (ombro, axila, punho de fora, punho de dentro), ao longo do
        braço e em volta dele. Calça: cós → gancho → barra; abaixo do gancho, cada perna de dentro para
        fora. Frente na metade esquerda do atlas; costas na direita (a mesma foto, sem a estampa).
        UV "Fabric": métrica, para o relevo do tecido.
        """
        lm, s, b = self.lm, self.s, self.b
        P = PHOTO[self.id]
        cx = P["cx"]
        atlas = me.uv_layers.new(name="Atlas")
        fabric = me.uv_layers.new(name="Fabric")
        co = [v.co for v in me.vertices]
        first_extra = len(co) - getattr(self, "_n_extra", 0)

        def put(li, panel, fx, fy):
            fx = min(0.997, max(0.003, fx))
            fy = min(0.997, max(0.003, fy))
            atlas.data[li].uv = (panel * 0.5 + fx * 0.5, 1 - fy)

        if s["kind"] == "top":
            nb, arm, hem = lm["neckBase"], lm["armpit"], self.hem_z()
            A, B, C, D = (P["sleeve"][k] for k in "ABCD")
            # Altura proporcional da gola à barra (a estampa não estica nem achata).
            vz = [(hem, P["hem"]), (nb, P["neck"])]
            yc = b.at(b.t_center, arm - 0.08)
            L = self.sleeve_len()
            Z = Vector((0, 0, 1))
            frames = {}
            for side in (1, -1):
                sj, ad = lm["shoulderJoint"].copy(), lm["armDir"].copy()
                sj.x *= side
                ad.x *= side
                up = (Z - ad * Z.dot(ad)).normalized()
                fw = Vector((0, -1, 0))
                fw = (fw - ad * fw.dot(ad) - up * fw.dot(up)).normalized()
                frames[side] = (sj, ad, up, fw)

            def arm_coords(p, side):
                """(distância ao longo do braço, ângulo: 0 em cima, +frente, −costas, ±π na axila)."""
                sj, ad, up, fw = frames[side]
                d = p - sj
                t = d.dot(ad)
                r = d - ad * t
                return t, math.atan2(r.dot(fw), r.dot(up))

            def is_sleeve(p):
                return abs(p.x) > self.tx(p.z) + 0.005

            # Costura manga-tronco: menor t da manga por faixa de ângulo (0 = em cima, 1 = axila).
            NB = 12
            t0 = {1: [None] * NB, -1: [None] * NB}
            for p in co[:first_extra]:
                if is_sleeve(p):
                    side = 1 if p.x > 0 else -1
                    t, phi = arm_coords(p, side)
                    k = min(NB - 1, int(abs(phi) / math.pi * NB))
                    if t0[side][k] is None or t < t0[side][k]:
                        t0[side][k] = t
            for side in (1, -1):
                arr = t0[side]
                known = [(k, v) for k, v in enumerate(arr) if v is not None]
                for k in range(NB):
                    if arr[k] is None:
                        arr[k] = min(known, key=lambda kv: abs(kv[0] - k))[1] if known else 0.0
                t0[side] = [sum(arr[max(0, k - 1):k + 2]) / len(arr[max(0, k - 1):k + 2]) for k in range(NB)]

            def sleeve_photo(p, side):
                t, phi = arm_coords(p, side)
                a = abs(phi) / math.pi
                ts = t0[side][min(NB - 1, int(a * NB))]
                tn = max(0.0, min(1.0, (t - ts) / max(0.05, L - ts)))
                top = (lerp(A[0], C[0], tn), lerp(A[1], C[1], tn))
                bot = (lerp(B[0], D[0], tn), lerp(B[1], D[1], tn))
                fx, fy = lerp(top[0], bot[0], a), lerp(top[1], bot[1], a)
                return (2 * cx - fx if side > 0 else fx), fy

            def torso_photo(p):
                fy = interp(vz, p.z, extrapolate=True)
                sx = max(-1.0, min(1.0, p.x / max(0.03, self.tx(p.z))))
                return cx + sx * interp(P["half"], fy), fy

            for poly in me.polygons:
                c = poly.center
                if poly.vertices[0] < first_extra and is_sleeve(c):
                    side = 1 if c.x > 0 else -1
                    panel = 0 if arm_coords(c, side)[1] >= 0 else 1
                    for li in poly.loop_indices:
                        put(li, panel, *sleeve_photo(co[me.loops[li].vertex_index], side))
                else:
                    panel = 0 if c.y < yc else 1
                    for li in poly.loop_indices:
                        put(li, panel, *torso_photo(co[me.loops[li].vertex_index]))
        else:
            waist, crotch, hem = self.jeans_top(), lm["crotch"], self.hem_z()
            vz = [(hem, P["hem"]), (crotch, P["crotch"]), (waist, P["top"])]
            # Larguras da malha por faixa de 1 cm: quadril (acima do gancho) e cada perna (dentro/fora).
            band = {}
            for p in co:
                e = band.setdefault(int(round(p.z * 100)), [0.0, {1: [9.0, 0.0], -1: [9.0, 0.0]}])
                e[0] = max(e[0], abs(p.x))
                lo_hi = e[1][1 if p.x > 0 else -1]
                lo_hi[0] = min(lo_hi[0], abs(p.x))
                lo_hi[1] = max(lo_hi[1], abs(p.x))
            keys = sorted(band)

            def band_at(z):
                k = int(round(z * 100))
                return band[k if k in band else min(keys, key=lambda q: abs(q - k))]

            leg_y = {side: b.leg_center(crotch - 0.12, side)[0].y for side in (1, -1)}

            def jeans_photo(p):
                fy = interp(vz, p.z, extrapolate=True)
                e = band_at(p.z)
                half = interp(P["half"], fy)
                if p.z >= crotch:
                    return cx + max(-1.0, min(1.0, p.x / max(0.03, e[0]))) * half, fy
                side = 1 if p.x > 0 else -1
                lo, hi = e[1][side]
                sl = max(0.0, min(1.0, (abs(p.x) - lo) / max(0.01, hi - lo)))
                if side < 0:
                    return lerp(interp(P["inner_left"], fy), cx - half, sl), fy
                return lerp(interp(P["inner_right"], fy), cx + half, sl), fy

            for poly in me.polygons:
                c = poly.center
                yc = b.at(b.t_center, max(c.z, crotch + 0.03)) if c.z >= crotch else leg_y[1 if c.x > 0 else -1]
                panel = 0 if c.y < yc else 1
                for li in poly.loop_indices:
                    put(li, panel, *jeans_photo(co[me.loops[li].vertex_index]))

        for poly in me.polygons:
            n = poly.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in poly.loop_indices:
                p = co[me.loops[li].vertex_index]
                fabric.data[li].uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)
        me.uv_layers.active = atlas
        atlas.active_render = True

    # ------------------------------------------------------------------ morphs
    def shape_keys(self):
        """Cada ponto da roupa segue o ponto da pele mais próximo (mesmo triângulo, mesmos pesos)."""
        b, obj = self.b, self.obj
        me = obj.data
        verts = [v.co.copy() for v in me.vertices]
        hits = []
        for p in verts:
            loc, _, fi, _ = b.bvh.find_nearest(p)
            poly = b.faces[fi]
            w = poly_3d_calc([b.coords[i] for i in poly], loc)
            hits.append((poly, w))
        adj = [[] for _ in verts]
        for e in me.edges:
            a, c = e.vertices
            adj[a].append(c)
            adj[c].append(a)
        obj.shape_key_add(name="Basis")
        for key in ("slim", "heavy"):
            kc = b.keys[key]
            delta = [sum(((kc[i] - b.coords[i]) * wi for i, wi in zip(poly, w)), Vector()) for poly, w in hits]
            for _ in range(6):
                delta = [(d + sum((delta[j] for j in adj[i]), Vector()) / max(1, len(adj[i]))) / 2 for i, d in enumerate(delta)]
            sk = obj.shape_key_add(name=key, from_mix=False)
            for i, p in enumerate(verts):
                sk.data[i].co = p + delta[i]


# ----------------------------------------------------------------------------
# Utilidades de malha
# ----------------------------------------------------------------------------

def taubin(bm, verts, iters, lam=0.5, mu=-0.53):
    nb = {v: [e.other_vert(v) for e in v.link_edges] for v in verts}
    for it in range(iters):
        k = lam if it % 2 == 0 else mu
        new = {v: v.co + (sum((u.co for u in nb[v]), Vector()) / len(nb[v]) - v.co) * k for v in verts if nb[v]}
        for v, c in new.items():
            v.co = c


def smooth_borders(bm, iters):
    border = [v for v in bm.verts if v.is_boundary]
    nb = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in border}
    for _ in range(iters):
        new = {v: (v.co + sum((u.co for u in nb[v]), Vector()) / len(nb[v])) / 2 for v in border if len(nb[v]) == 2}
        for v, c in new.items():
            v.co = c


def keep_largest(bm):
    bm.faces.ensure_lookup_table()
    seen, comps = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        stack, comp = [f], []
        seen.add(f)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h)
                        stack.append(h)
        comps.append(comp)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        bmesh.ops.delete(bm, geom=[f for c in comps[1:] for f in c], context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")


def body_bvh(body):
    return BVHTree.FromPolygons(body.coords, body.faces)
