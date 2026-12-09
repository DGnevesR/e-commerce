---
tags: [adr, provador]
status: aceita
data: 2026-12-08
---

# ADR-004 — Provador virtual com manequins do Blender + recortes 2D

## Decisão
- **Corpos:** `tools/blender/make_bodies.py` gera manequim feminino e masculino (Skin modifier → remesh → suavização) com *shape keys* `slim` e `heavy`. Exporta GLB + `bodies.json` (ombro, cintura, quadril, gancho, tornozelo de cada forma).
- **No site:** Three.js (React Three Fiber). Altura → escala; IMC → mistura das shape keys (animada).
- **Roupas:** recortes da foto da arara (`tools/garments`), espelhados no eixo do cabide onde havia sobreposição, recoloridos preservando sombra e textura. A limpeza fica em `fixCutout` (`cutout.mjs`), depois do tamanho do recorte fixado (os marcos de `photo_map.json` são frações da foto e não podem mudar): `inside` pinta o avesso onde o cabide aparecia na gola, `hoodFill` fecha a copa do capuz, a calça zera o vão entre os marcos `inner_left`/`inner_right` (o `fillHoles` prendia o fundo ali), a beirada leva a cor do tecido de dentro e os pixels transparentes recebem a cor da peça (sem fio claro ao ampliar 2x). Cada peça tem pontos de encaixe em `frontend/src/data/fit.ts` (gola no pescoço, largura pela costura do ombro/quadril, barra no alvo do corpo).
- **Tamanho:** medidas estimadas por altura/peso → tamanho sugerido; escolher outro tamanho muda a largura no manequim e mostra o caimento (justo/ideal/folgado).

## Limitações conhecidas
- Roupas são fotos 2D de cabide: visual frontal, giro limitado a ±30°.
- Para caimento real (tecido simulado) o próximo passo seria modelar as peças em 3D (Blender/Marvelous) e exportar como GLB.

## Como adicionar uma peça ao provador
1. Foto da peça pendurada, de frente, fundo liso claro.
2. Adicionar em `tools/garments/cutout.mjs` (caixa, eixo do cabide) e as cores em `build.mjs`; `npm run garments`.
3. Pontos de encaixe em `frontend/src/data/fit.ts` e o produto com `tryOn` em `products.ts`.
