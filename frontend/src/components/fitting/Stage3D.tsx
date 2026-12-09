"use client";

import { ContactShadows, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { forwardRef, Suspense, use, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GARMENT_FIT, LAYER_ORDER } from "@/data/fit";
import { anchorsFor, baseHeight, morphWeights } from "@/lib/body";
import { BodyField, GarmentFit, type FitOptions } from "@/lib/garmentFit";
import type { BodyProfile, GarmentId, LookLayer } from "@/lib/types";

export interface WornGarment {
  layer: LookLayer;
  garment: GarmentId;
  image: string;
  /** Tamanho escolhido − sugerido (cada passo = ±5% de largura). */
  sizeDelta: number;
}

export interface StageHandle {
  snapshot: () => string | null;
  resetView: () => void;
}

const CAM = { y: 0.98, dist: 5.4, fov: 24 };
const MODELS = { feminino: "/models/body-feminino.glb", masculino: "/models/body-masculino.glb" } as const;

/** Estado animado compartilhado entre manequim e roupas (sem re-render). */
type Live = { slim: number; heavy: number; scale: number };

function Mannequin({ body, live }: { body: BodyProfile; live: React.RefObject<Live> }) {
  const { scene } = useGLTF(MODELS[body.sex], false);
  const mesh = useMemo(() => {
    let src: THREE.Mesh | undefined;
    scene.traverse((o) => {
      if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh;
    });
    const m = src!.clone();
    m.material = new THREE.MeshStandardMaterial({ color: "#dedcd7", roughness: 0.78, metalness: 0 });
    m.castShadow = true;
    return m;
  }, [scene]);
  const iSlim = mesh.morphTargetDictionary?.slim ?? 0;
  const iHeavy = mesh.morphTargetDictionary?.heavy ?? 1;
  const ref = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const inf = ref.current?.morphTargetInfluences;
    if (!inf) return;
    inf[iSlim] = live.current.slim;
    inf[iHeavy] = live.current.heavy;
  });
  return <primitive ref={ref} object={mesh} />;
}

/** Malha 3D da peça (Blender), recalculada na CPU para o corpo e o tamanho atuais. */
const garmentModel = (id: GarmentId, sex: BodyProfile["sex"]) => `/models/garments/${id}-${sex}.glb`;
/** Textura da cor: /products/tee-off-white.webp → /models/garments/tex/tee-off-white.webp */
const garmentTexture = (image: string) => image.replace(/^\/products\//, "/models/garments/tex/");

/** Tecido de cada peça: relevo (mapa de normais ladrilhável, na UV métrica) e brilho. */
const FABRIC: Record<GarmentId, { map: string; tile: number; sheen: number; roughness: number }> = {
  tee: { map: "jersey", tile: 0.06, sheen: 0.5, roughness: 0.92 },
  shirt: { map: "linen", tile: 0.07, sheen: 0.25, roughness: 0.95 },
  hoodie: { map: "fleece", tile: 0.09, sheen: 0.7, roughness: 0.97 },
  jeans: { map: "denim", tile: 0.05, sheen: 0.2, roughness: 0.85 },
};
const fabricTexture = (id: GarmentId) => `/models/garments/tex/fabric-${FABRIC[id].map}.webp`;

const firstMesh = (scene: THREE.Object3D) => {
  let src: THREE.Mesh | undefined;
  scene.traverse((o) => {
    if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh;
  });
  return src!;
};

/*
 * Caches do provador (valem a visita inteira): a pele na CPU por corpo, o ajuste de cada peça por
 * corpo e as texturas por arquivo. Trocar a cor, tirar e vestir de novo ou voltar ao outro corpo não
 * refaz nada pesado.
 */
const fields = new WeakMap<THREE.BufferGeometry, BodyField>();
function bodyField(scene: THREE.Object3D, sex: BodyProfile["sex"]) {
  const src = firstMesh(scene);
  let f = fields.get(src.geometry);
  if (!f) {
    // Abaixo da axila (um pouco acima do peito) o braço já é separado do tronco.
    f = new BodyField(src.geometry, src.morphTargetDictionary, anchorsFor(sex, 0, 0).chestY + 0.06);
    fields.set(src.geometry, f);
  }
  return f;
}

const fits = new Map<string, { field: BodyField; fit: Promise<GarmentFit> }>();
function garmentFit(id: GarmentId, sex: BodyProfile["sex"], scene: THREE.Object3D, field: BodyField) {
  const key = `${id}-${sex}`;
  let hit = fits.get(key);
  if (!hit || hit.field !== field) {
    // Malha própria (sem morph no shader: a forma vem da CPU).
    const geo = firstMesh(scene).geometry.clone();
    geo.morphAttributes = {};
    const A = anchorsFor(sex, 0, 0);
    const top = GARMENT_FIT[id].layer !== "bottom";
    hit = {
      field,
      fit: GarmentFit.create(geo, field, {
        lift: top ? { fromY: A.chestY - 0.05, toY: A.crotchY - 0.04, amount: 0.12, maxX: A.hipHalf + 0.09 } : undefined,
        // Blusa: sem cabeça e sem pernas (a barra não entra no gancho); calça: sem pés e sem tronco
        // acima da cintura. A checagem completa ainda usa a pele inteira.
        skin: top ? (_x, y) => y < A.neckY + 0.04 && y > A.crotchY + 0.03 : (_x, y) => y > A.ankleY - 0.01 && y < A.waistY + 0.12,
        arms: top,
      }),
    };
    fits.set(key, hit);
  }
  return hit.fit;
}

/** Texturas decodificadas fora da thread principal (ImageBitmap): trocar a cor não engasga a página. */
const textures = new Map<string, Promise<THREE.Texture>>();
function loadTexture(url: string, kind: "color" | "normal", tile = 1) {
  const key = `${kind}:${url}`;
  let p = textures.get(key);
  if (!p) {
    const loader = new THREE.ImageBitmapLoader();
    // A cor usa a UV do glTF (sem inverter); o relevo segue como antes (invertido, padrão do TextureLoader).
    loader.setOptions({ imageOrientation: kind === "color" ? "none" : "flipY", premultiplyAlpha: "none" });
    p = loader.loadAsync(url).then((bitmap) => {
      const t = new THREE.Texture(bitmap as ImageBitmap);
      t.flipY = false;
      if (kind === "color") {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
      } else {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.setScalar(1 / tile); // UV "Fabric" está em metros
        t.channel = 1;
        t.anisotropy = 4;
      }
      t.needsUpdate = true;
      return t;
    });
    // Falhou (rede): tenta de novo na próxima vez.
    p.catch(() => textures.delete(key));
    textures.set(key, p);
  }
  return p;
}

/** Começa a baixar tudo de uma peça (malha e texturas) sem esperar o corpo. */
function preloadGarment(id: GarmentId, sex: BodyProfile["sex"], image: string) {
  useGLTF.preload(garmentModel(id, sex), false);
  loadTexture(garmentTexture(image), "color").catch(() => {});
  loadTexture(fabricTexture(id), "normal", FABRIC[id].tile).catch(() => {});
}

/**
 * Tamanho escolhido − sugerido: menor = folga encolhe até colar (e a blusa sobe na barriga);
 * maior = mais folga. A camada de fora fica sempre um pouco mais longe da pele.
 */
const fitOptions = (sizeDelta: number, order: number, top: boolean): FitOptions => ({
  ease: Math.min(1.6, Math.max(0.05, 1 + 0.32 * sizeDelta)),
  ride: top ? Math.min(1, Math.max(0, -0.3 * sizeDelta)) : 0,
  gap: 0.004 + 0.0045 * order,
});

/** Peça vestida, registrada para a checagem completa (feita pelo Rig, de dentro para fora). */
type Dressed = { fit: GarmentFit; sizeDelta: number; top: boolean; hemY: number | null };
type Layers = React.RefObject<Map<number, Dressed>>;

function Garment({ item, sex, field, order, layers }: { item: WornGarment; sex: BodyProfile["sex"]; field: BodyField; order: number; layers: Layers }) {
  const { scene } = useGLTF(garmentModel(item.garment, sex), false);
  const fabric = FABRIC[item.garment];
  // A primeira cor entra junto com a peça; as trocas seguintes só trocam a textura (sem sumir).
  const [firstImage] = useState(item.image);
  const fitP = garmentFit(item.garment, sex, scene, field);
  const normalP = loadTexture(fabricTexture(item.garment), "normal", fabric.tile);
  const firstP = loadTexture(garmentTexture(firstImage), "color");
  const fit = use(fitP);
  const normal = use(normalP);
  const firstTex = use(firstP);
  const top = item.layer !== "bottom";
  const hemY = top ? anchorsFor(sex, 0, 0).crotchY + 0.1 : null;

  const mesh = useMemo(() => {
    const m = new THREE.Mesh(fit.geo);
    m.material = new THREE.MeshPhysicalMaterial({
      map: firstTex,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughness: fabric.roughness,
      metalness: 0,
      sheen: fabric.sheen,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color("#ffffff"),
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0,
      // Camadas de fora ganham prioridade de profundidade onde encostam na de dentro.
      polygonOffset: true,
    });
    m.castShadow = true;
    // Avesso (gola, barra, punho por dentro): mesma malha, só as faces de trás, em tom mais escuro.
    const inner = new THREE.Mesh(
      m.geometry,
      new THREE.MeshStandardMaterial({ map: firstTex, color: "#8a8a8a", roughness: 1, side: THREE.BackSide, transparent: true, opacity: 0 }),
    );
    m.add(inner);
    return m;
  }, [fit, firstTex, normal, fabric]);
  // Malha e texturas ficam no cache; só os materiais são desta montagem.
  useEffect(
    () => () => {
      (mesh.material as THREE.Material).dispose();
      ((mesh.children[0] as THREE.Mesh).material as THREE.Material).dispose();
    },
    [mesh],
  );

  // Cor nova: baixa (ou pega do cache) e troca a textura no próximo quadro.
  const color = useRef<THREE.Texture | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let alive = true;
    loadTexture(garmentTexture(item.image), "color")
      .then((t) => {
        if (!alive) return;
        color.current = t;
        invalidate();
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [item.image, invalidate]);

  useEffect(() => {
    const map = layers.current;
    const entry: Dressed = { fit, sizeDelta: item.sizeDelta, top, hemY };
    map.set(order, entry);
    invalidate();
    return () => {
      if (map.get(order) === entry) map.delete(order);
    };
  }, [layers, order, fit, item.sizeDelta, top, hemY, invalidate]);

  const ref = useRef<THREE.Mesh>(null);
  // Entrada suave (sobe e aparece), refeita quando a malha muda (ex.: outro corpo).
  const appear = useRef<{ mesh: THREE.Object3D | null; t: number }>({ mesh: null, t: 0 });

  useFrame((state, dt) => {
    const m = ref.current;
    if (!m) return;
    fit.update(fitOptions(item.sizeDelta, order, top));
    const mats = [m.material, (m.children[0] as THREE.Mesh | undefined)?.material] as THREE.Material[];
    const outer = mats[0] as THREE.MeshPhysicalMaterial;
    if (outer.polygonOffsetFactor !== -order) {
      outer.polygonOffsetFactor = -order;
      outer.polygonOffsetUnits = -order * 2;
    }
    const want = color.current;
    if (want && outer.map !== want) {
      outer.map = want;
      (mats[1] as THREE.MeshStandardMaterial).map = want;
    }
    const a = appear.current;
    if (a.mesh !== m) {
      a.mesh = m;
      a.t = 0;
    }
    if (a.t >= 1) return;
    a.t = THREE.MathUtils.damp(a.t, 1, 6, dt);
    if (a.t > 0.995) a.t = 1;
    else state.invalidate();
    m.position.y = (1 - a.t) * 0.06;
    const opaque = a.t === 1;
    for (const mat of mats) {
      if (!mat) continue;
      mat.opacity = a.t;
      if (mat.transparent === opaque) {
        mat.transparent = !opaque;
        mat.needsUpdate = true;
      }
    }
  });
  return <primitive ref={ref} object={mesh} />;
}

function Rig({ body, worn, showMeasures }: { body: BodyProfile; worn: WornGarment[]; showMeasures: boolean }) {
  const live = useRef<Live>({ ...morphWeights(body), scale: body.height / 100 / baseHeight(body.sex) });
  // Pele do manequim na CPU (as roupas se ajustam a ela).
  const { scene: bodyScene } = useGLTF(MODELS[body.sex], false);
  const field = useMemo(() => bodyField(bodyScene, body.sex), [bodyScene, body.sex]);
  const group = useRef<THREE.Group>(null);
  const layers = useRef(new Map<number, Dressed>());
  const settle = useRef({ version: -1, at: 0, busy: false });
  const target = morphWeights(body);
  const scale = body.height / 100 / baseHeight(body.sex);
  // Quadros só quando algo muda (frameloop "demand"): mudou o corpo, desenha de novo.
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [target.slim, target.heavy, scale, invalidate]);

  useFrame((state, dt) => {
    const l = live.current;
    // Mola até o alvo; perto dele, encaixa (a pele e as roupas param de ser recalculadas).
    const ease = (v: number, to: number) => (Math.abs(v - to) < 0.002 ? to : THREE.MathUtils.damp(v, to, 7, dt));
    l.slim = ease(l.slim, target.slim);
    l.heavy = ease(l.heavy, target.heavy);
    l.scale = ease(l.scale, scale);
    const moving = l.slim !== target.slim || l.heavy !== target.heavy || l.scale !== scale;
    // As roupas leem a pele no quadro seguinte: pede mais um.
    if (field.set(l.slim, l.heavy, !moving) || moving) state.invalidate();
    group.current?.scale.setScalar(l.scale);

    // Corpo parado: checagem completa, uma peça por vez, de dentro para fora (cada uma passa por fora
    // das de baixo já conferidas). Em fatias, fora do quadro: a página segue respondendo.
    const st = settle.current, now = state.clock.elapsedTime;
    if (st.version !== field.version) {
      st.version = field.version;
      st.at = now;
    }
    if (st.busy) return;
    if (now - st.at < 0.12) {
      state.invalidate();
      return;
    }
    const dressed = [...layers.current].sort((x, y) => x[0] - y[0]);
    for (let j = 0; j < dressed.length; j++) {
      const [order, d] = dressed[j];
      const under = dressed.slice(0, j).map(([, u]) => u.fit);
      const o = fitOptions(d.sizeDelta, order, d.top);
      const key = `${field.version}|${o.ease}|${o.ride}|${o.gap}|${under.map((u) => u.version).join(",")}`;
      if (d.fit.settled === key) continue;
      st.busy = true;
      const v0 = field.version;
      d.fit
        .settle(o, d.hemY, under, () => field.version !== v0 || layers.current.get(order) !== d)
        .then((ok) => {
          if (ok) d.fit.settled = key;
        })
        .finally(() => {
          st.busy = false;
          invalidate();
        });
      return;
    }
  });

  const ordered = [...worn].sort((a, b) => LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer));
  const A = anchorsFor(body.sex, target.slim, target.heavy);
  // Linhas de medida (sem texto no 3D; os valores ficam na camada HTML do provador).
  const mLine = (y: number, half: number, key: string) => (
    <mesh key={key} position={[0, y, 0.32]} renderOrder={50}>
      <planeGeometry args={[half * 2 + 0.16, 0.005]} />
      <meshBasicMaterial color="#0d0d0d" transparent opacity={0.6} depthTest={false} toneMapped={false} />
    </mesh>
  );

  return (
    <group ref={group}>
      <Mannequin body={body} live={live} />
      {ordered.map((w, i) => (
        // Chave pela peça (não pela cor): trocar a cor só troca a textura.
        <Suspense key={`${w.layer}-${w.garment}`} fallback={null}>
          <Garment item={w} sex={body.sex} field={field} order={i} layers={layers} />
        </Suspense>
      ))}
      {mLine(A.headTopY + 0.01, 0.12, "altura")}
      {showMeasures ? [mLine(A.shoulderY, A.shoulderHalf, "ombros"), mLine(A.waistY, A.waistHalf, "cintura"), mLine(A.hipY, A.hipHalf, "quadril")] : null}
    </group>
  );
}

function Snapshotter({ handle }: { handle: React.Ref<StageHandle> }) {
  const { gl, camera, scene } = useThree();
  const controls = useThree((s) => s.controls) as unknown as { reset: () => void; target: THREE.Vector3; update: () => void } | null;
  useImperativeHandle(handle, () => ({
    snapshot: () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL("image/png");
    },
    // reset() volta ao alvo salvo na criação (a origem); o alvo do provador é a altura do peito.
    resetView: () => {
      if (!controls) return;
      controls.reset();
      controls.target.set(0, CAM.y, 0);
      controls.update();
    },
  }));
  return null;
}

export const Stage3D = forwardRef<StageHandle, { body: BodyProfile; worn: WornGarment[]; showMeasures: boolean }>(function Stage3D(
  { body, worn, showMeasures },
  ref,
) {
  // Baixa o corpo e as peças vestidas em paralelo (as peças não esperam o corpo chegar).
  const wanted = worn.map((w) => `${w.garment}|${w.image}`).join(",");
  useEffect(() => {
    useGLTF.preload(MODELS[body.sex], false);
    for (const w of wanted.split(",").filter(Boolean)) {
      const [id, image] = w.split("|");
      preloadGarment(id as GarmentId, body.sex, image);
    }
  }, [body.sex, wanted]);
  // O outro corpo vem depois, com a página parada (trocar de corpo fica instantâneo).
  useEffect(() => {
    const other = body.sex === "feminino" ? MODELS.masculino : MODELS.feminino;
    const load = () => useGLTF.preload(other, false);
    const t = window.setTimeout(() => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(load) : load()), 4000);
    return () => window.clearTimeout(t);
  }, [body.sex]);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.75]}
      camera={{ position: [0, CAM.y, CAM.dist], fov: CAM.fov }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      shadows
      aria-label="Manequim 3D com o look escolhido"
    >
      <ambientLight intensity={0.85} />
      <hemisphereLight args={["#ffffff", "#bdbcb6", 0.6]} />
      <directionalLight position={[2.5, 4, 5]} intensity={1.6} castShadow />
      <directionalLight position={[-3, 2.5, -2]} intensity={0.7} />
      <Suspense fallback={null}>
        <Rig body={body} worn={worn} showMeasures={showMeasures} />
      </Suspense>
      <mesh position={[0, -0.018, 0]} receiveShadow>
        <cylinderGeometry args={[0.46, 0.48, 0.036, 64]} />
        <meshStandardMaterial color="#f2f1ee" roughness={0.9} />
      </mesh>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.45} blur={2.4} scale={1.6} far={1.2} />
      <OrbitControls
        makeDefault
        target={[0, CAM.y, 0]}
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI / 2 - 0.08}
        maxPolarAngle={Math.PI / 2 + 0.02}
        rotateSpeed={0.6}
        enableDamping
      />
      <Snapshotter handle={ref} />
    </Canvas>
  );
});
