"use client";

import { ContactShadows, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { forwardRef, Suspense, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { GARMENT_FIT, LAYER_ORDER } from "@/data/fit";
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

function Garment({ item, sex, live, order }: { item: WornGarment; sex: BodyProfile["sex"]; live: React.RefObject<Live>; order: number }) {
  const fit = GARMENT_FIT[item.garment];
  const loaded = useTexture(item.image);
  // Cópia própria: o recorte do topo (capuz) não pode vazar para outras instâncias.
  const tex = useMemo(() => {
    const t = loaded.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const clip = fit.clipTop ?? 0;
    t.repeat.set(1, 1 - clip);
    t.offset.set(0, 0);
    t.needsUpdate = true;
    return t;
  }, [loaded, fit.clipTop]);
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const appear = useRef(0);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m || !mat.current) return;
    const { slim, heavy, scale: s } = live.current;
    const A = anchorsFor(sex, slim, heavy);
    // Largura pelo corpo (ombros ou quadril) + folga + tamanho escolhido.
    const half = (fit.bodyLine === "shoulder" ? A.shoulderHalf : A.hipHalf) * fit.ease * (1 + 0.05 * item.sizeDelta);
    const w = half / fit.lineHalf;
    // Gola no pescoço (ou cós na cintura) e barra no alvo do corpo.
    const anchor = A[fit.topTo] + fit.topOffset;
    let h = (anchor - (A[fit.hemTo] + fit.hemOffset)) / (fit.hemY - fit.topY);
    // A foto é de cabide: permite achatar até 0,68 sem deformar demais a estampa.
    const native = fit.height / fit.width;
    const ratio = THREE.MathUtils.clamp(h / w / native, 0.68, 1.15);
    h = w * native * ratio;
    const clip = fit.clipTop ?? 0;
    const top = anchor + fit.topY * h - clip * h; // topo visível
    const visible = (1 - clip) * h;
    const cy = top - visible / 2;
    const cx = (0.5 - fit.axis / fit.width) * w;
    // Plano fica na frente do corpo: corrige a perspectiva para casar com a silhueta.
    const z = 0.26 + order * 0.004;
    const k = (CAM.dist - z * s) / CAM.dist;
    const camLocal = CAM.y / s;
    appear.current = THREE.MathUtils.damp(appear.current, 1, 5, dt);
    const drop = (1 - appear.current) * 0.08;
    m.position.set(cx * k, camLocal + (cy + drop - camLocal) * k, z);
    m.scale.set(w * k, visible * k, 1);
    mat.current.opacity = appear.current;
  });

  return (
    <mesh ref={mesh} renderOrder={10 + order}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial ref={mat} map={tex} transparent toneMapped={false} depthWrite={false} opacity={0} />
    </mesh>
  );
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
        minAzimuthAngle={-0.55}
        maxAzimuthAngle={0.55}
        rotateSpeed={0.6}
        enableDamping
      />
      <Snapshotter handle={ref} />
    </Canvas>
  );
});

useGLTF.preload(MODELS.feminino, false);
useGLTF.preload(MODELS.masculino, false);
