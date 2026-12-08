# ADR-006 — Provador com corpo realista e roupas 3D

**Status:** aceito · 2026-12-08 · substitui a parte visual do [[ADR-004 Provador virtual]]

## Contexto
O manequim feito com Skin modifier parecia um boneco de palitos, e as roupas eram fotos em planos na frente do corpo. Quando o corpo mudava, a roupa "não encaixava".

## Decisão
- **Corpo:** usamos o "Human Base Meshes" do Blender Studio (CC0). Ele é baixado em `tools/blender/vendor/` e fica fora do git.
  - Multires nível 1 (~42 mil vértices), altura normalizada, rosto suavizado com acabamento de manequim.
  - Shape keys `slim`/`heavy`: a pele anda ao longo da normal, com quantidade por região (barriga, flancos, glúteos, coxas, braços), e o campo é suavizado para não deixar emendas.
- **Roupas** (camiseta, camisa, moletom, calça × feminino/masculino):
  - Cada peça nasce da superfície do corpo que ela cobre e ganha o volume do modelo (oversized, perna larga, cropped).
  - Recebe barra, gola e capuz, e cai por **simulação de tecido** do Blender colidindo com o corpo.
  - Depois ganha espessura e UV: a frente usa a foto com a estampa, alinhada por pontos medidos na foto, e as mangas são giradas para seguir a manga da foto.
  - Também recebe as mesmas shape keys do corpo, então a roupa acompanha o IMC.
- **Texturas:** `tools/garments/atlas.mjs` gera um atlas 2:1 por cor. A metade da frente é a foto com o fundo preenchido; a metade das costas é o tecido liso na cor mediana da peça.
- **Site:** `Stage3D` carrega `/models/garments/<peça>-<sexo>.glb` com a textura da cor escolhida e sincroniza os morphs com o corpo.
  - O tamanho escolhido alarga ou aperta a peça em ~4% por número.
  - O manequim agora gira 360°.

## Como regenerar
```
cd tools
npm run fitting:tex   # texturas (depois de npm run garments)
npm run fitting       # corpos + roupas (Blender 5.x no PATH)
```

## Consequências
- Cada GLB de roupa tem de 1 a 3 MB e só é carregado quando a peça é vestida.
- Peça nova no provador = definir o modelo em `SPECS` e os pontos da foto em `PHOTO_FIT` (make_fitting.py).
- As costas são lisas (a foto só mostra a frente).
