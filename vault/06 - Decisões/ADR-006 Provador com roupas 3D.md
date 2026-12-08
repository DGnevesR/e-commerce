# ADR-006 — Provador com corpo realista e roupas 3D

**Status:** aceito · 2026-12-08 (revisado no mesmo dia: roupas v2) · substitui a parte visual do [[ADR-004 Provador virtual]]

## Contexto
O manequim feito com Skin modifier parecia um boneco de palitos, e as roupas eram fotos em planos na frente do corpo. Quando o corpo mudava, a roupa "não encaixava".

A primeira versão das roupas 3D (v1) nascia da superfície do corpo e era modelada a partir da foto, com simulação de tecido. Ela ficava "bugada": tinha buracos no ombro, gola bagunçada, tecido brilhante e textura manchada, porque a foto esticada não batia com a malha.

## Decisão
- **Corpo:** usamos o "Human Base Meshes" do Blender Studio (CC0). Ele é baixado em `tools/blender/vendor/` e fica fora do git.
  - Multires nível 1 (~42 mil vértices), altura normalizada, rosto suavizado com acabamento de manequim.
  - Shape keys `slim`/`heavy`: a pele anda ao longo da normal, com quantidade por região, e o campo é suavizado para não deixar emendas.
- **Roupas v2 = molde 3D próprio + estampa + tecido** (`tools/blender/garment_builder.py`). A foto não define mais a forma.
  - A peça é montada com tubos de anéis: tronco, mangas, pélvis e pernas.
    - Em cada anel, o corpo é medido em 64 direções e recebe folga.
    - Cada anel vira um contorno convexo, então o tecido passa por cima dos vãos do corpo.
    - Abaixo do ombro, o tecido **cai reto** a partir do ponto mais saliente acima dele (busto, omoplatas, quadril) e não abraça barriga nem cintura.
    - As mangas seguem o eixo real do braço.
  - Os tubos se fundem num volume só (remesh por voxel de 9 mm), sem buracos e com axila e gancho lisos.
  - As aberturas são cortadas por planos: barra, punho, gola careca, decote em V e cintura.
  - Peças extras:
    - camisa: gola camp;
    - moletom: capuz caído, colado nas costas, e ribana;
    - todas: dobras suaves perto da barra.
  - Nada fica dentro do corpo: cada ponto é empurrado para fora pela normal da pele.
  - **Morphs:** cada ponto da roupa segue o ponto da pele mais próximo (mesmo triângulo, mesmos pesos), então a roupa acompanha o IMC sem atravessar o corpo.
  - **UV "Atlas":** a frente recebe uma área métrica (0,9 m × 1,2 m a partir da gola ou do cós) e o resto aponta para o tecido liso.
  - **UV "Fabric":** coordenadas métricas para o relevo do tecido.
- **Texturas** (`tools/garments/atlas.mjs`), um atlas 2048² por cor:
  - fundo = cor mediana da peça na foto;
  - **estampa recortada** da foto (alfa pela diferença de cor do tecido), colada em tamanho real;
  - detalhes desenhados: zíper do moletom, vista e botões da camisa, cós, braguilha e rebite da calça.
  - Também gera mapas de relevo ladrilháveis por tecido: malha (camiseta), linho (camisa), moletom e sarja (jeans).
- **Site:** `Stage3D` usa `MeshPhysicalMaterial` fosco com *sheen* (brilho de tecido) e o mapa de relevo na UV 2. O avesso (gola e barra por dentro) é uma segunda malha só com as faces de trás, em tom mais escuro.
  - O tamanho escolhido alarga ou aperta a peça em ~4% por número.
  - O manequim gira 360°.

## Como regenerar
```
cd tools
npm run fitting:tex   # texturas e relevos (depois de npm run garments)
npm run fitting       # corpos + roupas (Blender 5.x no PATH)
```

## Consequências
- Cada GLB de roupa tem de 1,3 a 1,9 MB e só é carregado quando a peça é vestida.
- Peça nova no provador = definir o molde em `SPECS` (garment_builder.py) e a estampa em `PRINTS` (atlas.mjs): recorte, largura real e posição.
- As costas são lisas (a foto só mostra a frente).
- A gola camp e o capuz são simplificados: leem bem no tamanho do provador, mas não em close.
