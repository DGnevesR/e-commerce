"use client";

import { ContactShadows, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { forwardRef, Suspense, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { LAYER_ORDER } from "@/data/fit";
import { anchorsFor, baseHeight, morphWeights } from "@/lib/body";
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

/** Malha 3D da peça (Blender) — mesmos morphs do corpo, então acompanha o IMC. */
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

function Garment({ item, sex, live, order }: { item: WornGarment; sex: BodyProfile["sex"]; live: React.RefObject<Live>; order: number }) {
  const { scene } = useGLTF(garmentModel(item.garment, sex), false);
  const fabric = FABRIC[item.garment];
  const [loaded, loadedNormal] = useTexture([garmentTexture(item.image), `/models/garments/tex/fabric-${fabric.map}.webp`]);
  const tex = useMemo(() => {
    const t = loaded.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; // UV do glTF
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }, [loaded]);
  const normal = useMemo(() => {
    const t = loadedNormal.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / fabric.tile); // UV "Fabric" está em metros
    t.channel = 1;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }, [loadedNormal, fabric.tile]);
  const mesh = useMemo(() => {
    let src: THREE.Mesh | undefined;
    scene.traverse((o) => {
      if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh;
    });
    const m = src!.clone();
    m.material = new THREE.MeshPhysicalMaterial({
      map: tex,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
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
      polygonOffsetFactor: -order,
      polygonOffsetUnits: -order * 2,
    });
    m.castShadow = true;
    // Avesso (gola, barra, punho por dentro): mesma malha, só as faces de trás, em tom mais escuro.
    const inner = new THREE.Mesh(
      m.geometry,
      new THREE.MeshStandardMaterial({ map: tex, color: "#8a8a8a", roughness: 1, side: THREE.BackSide, transparent: true, opacity: 0 }),
    );
    inner.morphTargetInfluences = m.morphTargetInfluences;
    inner.morphTargetDictionary = m.morphTargetDictionary;
    m.add(inner);
    return m;
  }, [scene, tex, normal, fabric, order]);
  const iSlim = mesh.morphTargetDictionary?.slim ?? 0;
  const iHeavy = mesh.morphTargetDictionary?.heavy ?? 1;
  const ref = useRef<THREE.Mesh>(null);
  const appear = useRef(0);

  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const inf = m.morphTargetInfluences;
    if (inf) {
      inf[iSlim] = live.current.slim;
      inf[iHeavy] = live.current.heavy;
    }
    // Tamanho escolhido − sugerido: cada passo alarga/aperta ~4% (só na horizontal);
    // a camada de fora fica um fio maior para não atravessar a de dentro.
    const wide = 1 + 0.04 * item.sizeDelta + 0.008 * order;
    m.scale.set(wide, 1, wide);
    appear.current = THREE.MathUtils.damp(appear.current, 1, 6, dt);
    m.position.y = (1 - appear.current) * 0.06;
    const opaque = appear.current > 0.995;
    for (const mat of [m.material, (m.children[0] as THREE.Mesh | undefined)?.material] as THREE.Material[]) {
      if (!mat) continue;
      mat.opacity = appear.current;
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
  const group = useRef<THREE.Group>(null);
  const target = morphWeights(body);
  const scale = body.height / 100 / baseHeight(body.sex);

  useFrame((state, dt) => {
    const l = live.current;
    l.slim = THREE.MathUtils.damp(l.slim, target.slim, 6, dt);
    l.heavy = THREE.MathUtils.damp(l.heavy, target.heavy, 6, dt);
    l.scale = THREE.MathUtils.damp(l.scale, scale, 6, dt);
    const g = group.current;
    if (!g) return;
    g.scale.setScalar(l.scale);
    // Respiração bem sutil.
    g.position.y = Math.sin(state.clock.elapsedTime * 1.6) * 0.0015;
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
        <Suspense key={`${w.layer}-${w.image}`} fallback={null}>
          <Garment item={w} sex={body.sex} live={live} order={i} />
        </Suspense>
      ))}
      {mLine(A.headTopY + 0.01, 0.12, "altura")}
      {showMeasures ? [mLine(A.shoulderY, A.shoulderHalf, "ombros"), mLine(A.waistY, A.waistHalf, "cintura"), mLine(A.hipY, A.hipHalf, "quadril")] : null}
    </group>
  );
}

function Snapshotter({ handle }: { handle: React.Ref<StageHandle> }) {
  const { gl, camera, scene } = useThree();
  const controls = useThree((s) => s.controls) as unknown as { reset?: () => void } | null;
  useImperativeHandle(handle, () => ({
    snapshot: () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL("image/png");
    },
    resetView: () => controls?.reset?.(),
  }));
  return null;
}

export const Stage3D = forwardRef<StageHandle, { body: BodyProfile; worn: WornGarment[]; showMeasures: boolean }>(function Stage3D(
  { body, worn, showMeasures },
  ref,
) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, CAM.y, CAM.dist], fov: CAM.fov }}
      gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true }}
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

useGLTF.preload(MODELS.feminino, false);
useGLTF.preload(MODELS.masculino, false);
