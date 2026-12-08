"use client";

import { useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { site } from "@/data/site";

const MODEL = "/models/bag.glb";
const BAG = { w: 0.3, d: 0.13, h: 0.36 }; // medidas da sacola (tools/blender/make_bag.py)
const PAPER = "#efebe3";

/** Logo da marca na frente da sacola, com a fonte do site (Archivo expandida, como no cabeçalho). */
function useLogoTexture() {
  const ref = useRef<THREE.CanvasTexture | null>(null);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = Math.round((1024 * BAG.h) / BAG.w);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; // UV do glTF: topo da imagem = topo da sacola
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => {
    ref.current = tex;
  }, [tex]);
  useEffect(() => {
    const draw = () => {
      const t = ref.current;
      if (!t) return;
      const c = t.image as HTMLCanvasElement;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, c.width, c.height);
      const probe = document.querySelector(".display") ?? document.body;
      const family = getComputedStyle(probe).fontFamily;
      ctx.fillStyle = "#0d0d0d";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fontStretch = "expanded";
      let size = 190;
      ctx.font = `850 ${size}px ${family}`;
      const max = c.width * 0.78;
      const m = ctx.measureText(site.name.toUpperCase()).width;
      if (m > max) size *= max / m;
      ctx.font = `850 ${size}px ${family}`;
      ctx.fillText(site.name.toUpperCase(), c.width / 2, c.height * 0.46);
      t.needsUpdate = true;
    };
    draw();
    document.fonts?.ready.then(draw);
  }, [tex]);
  return tex;
}

/** Mola amortecida simples (estado + velocidade), integrada por quadro. */
type Spring = { x: number; v: number };
/** Boca da sacola na tela (px dentro do canvas): centro, largura e a borda da frente. */
export type Mouth = { x: number; y: number; w: number; front: number };
const stepSpring = (s: Spring, k: number, c: number, dt: number) => {
  s.v += (-k * s.x - c * s.v) * dt;
  s.x += s.v * dt;
};

function Bag({ drop, onMouth }: { drop: boolean; onMouth: (m: Mouth) => void }) {
  const { scene } = useGLTF(MODEL, false);
  const logo = useLogoTexture();
  const { camera, size } = useThree();
  const model = useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      if (name === "Paper") m.material = new THREE.MeshStandardMaterial({ map: logo, roughness: 0.82 });
      else if (name === "Inner") m.material = new THREE.MeshStandardMaterial({ color: "#a59f93", roughness: 0.95 });
      else m.material = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.6 });
    });
    return root;
  }, [scene, logo]);
  const group = useRef<THREE.Group>(null);
  const squash = useRef<Spring>({ x: 0, v: 0 });
  const swing = useRef<Spring>({ x: 0, v: 0 });
  const appear = useRef(0);

  // A peça chegou: a sacola afunda e as alças balançam.
  useEffect(() => {
    if (!drop) return;
    squash.current.v += 7.5;
    swing.current.v += 9;
  }, [drop]);

  const p = useRef(new THREE.Vector3());
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 1 / 30);
    appear.current = THREE.MathUtils.damp(appear.current, 1, 9, dt);
    stepSpring(squash.current, 260, 13, dt);
    stepSpring(swing.current, 90, 5, dt);
    const s = squash.current.x;
    const a = appear.current;
    g.scale.set((1 + 0.07 * s) * (0.7 + 0.3 * a), (1 - 0.13 * s) * (0.7 + 0.3 * a), (1 + 0.07 * s) * (0.7 + 0.3 * a));
    g.rotation.y = -0.42 + Math.sin(state.clock.elapsedTime * 0.9) * 0.08 + 0.06 * swing.current.x;
    g.rotation.z = 0.03 * swing.current.x;
    for (const name of ["HandleFront", "HandleBack"]) {
      const h = g.getObjectByName(name);
      if (h) h.rotation.x = 0.35 * swing.current.x * (name === "HandleFront" ? 1 : -1);
    }

    // Boca da sacola na tela: o voo mira aqui, e a peça some atrás da borda da frente.
    const toPx = (x: number, y: number, z: number) => {
      const v = p.current.set(x, y, z);
      g.localToWorld(v);
      v.project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    };
    const c = toPx(0, BAG.h, 0);
    const l = toPx(-BAG.w / 2, BAG.h, 0);
    const r = toPx(BAG.w / 2, BAG.h, 0);
    const front = toPx(0, BAG.h, BAG.d / 2);
    onMouth({ x: c.x, y: c.y, w: Math.abs(r.x - l.x), front: front.y });
  });

  return (
    <group ref={group} position={[0, -0.17, 0]}>
      <primitive object={model} />
    </group>
  );
}

/** Sacola 3D (modelo do Blender) do aviso de "adicionado à sacola". */
export default function Bag3D({ drop, onMouth }: { drop: boolean; onMouth: (m: Mouth) => void }) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0.2, 0.34, 1.32], fov: 26, near: 0.1, far: 10 }}
      onCreated={({ camera }) => camera.lookAt(0, 0.03, 0)}
      style={{ pointerEvents: "none" }}
    >
      <ambientLight intensity={1.4} />
      <directionalLight position={[1.2, 2, 2]} intensity={2.2} />
      <directionalLight position={[-1.5, 0.5, -1]} intensity={0.6} />
      <Bag drop={drop} onMouth={onMouth} />
    </Canvas>
  );
}

useGLTF.preload(MODEL, false);
