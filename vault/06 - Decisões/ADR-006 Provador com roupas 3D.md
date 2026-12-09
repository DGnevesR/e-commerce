# ADR-006 — Provador com corpo realista e roupas 3D

**Status:** aceito · 2026-12-08 (revisado no mesmo dia: roupas v2, depois ajuste em tempo real e textura da foto) · substitui a parte visual do [[ADR-004 Provador virtual]]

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
  - **UV "Atlas" = a foto vestida pelas costuras** (marcos em `tools/garments/photo_map.json`):
    - tronco: altura proporcional da gola até a barra; largura de costura lateral a costura lateral (a meia-largura da peça na foto em cada altura);
    - manga: quadrilátero da foto (ombro, axila, punho de fora e de dentro), ao longo do braço e em volta dele (em cima → axila);
    - calça: cós → gancho → barra; abaixo do gancho, cada perna da costura de dentro até a de fora;
    - frente na metade esquerda do atlas e costas na direita, com as duas emendas laterais caindo no mesmo ponto da foto.
  - **UV "Fabric":** coordenadas métricas para o relevo do tecido.
- **Texturas** (`tools/garments/atlas.mjs`), um atlas por cor (2 × o tamanho da foto):
  - frente = a própria foto (tecido lavado, dobras, estampa, zíper, botões, bolsos), com o fundo preenchido pelo tecido para as bordas não puxarem fundo;
  - costas = a mesma peça **sem estampa**: um retalho liso da foto, sem a sombra de baixa frequência, repetido em espelho; gola, ribana, punhos e cós vêm da foto;
  - na calça, o vão claro entre as pernas da foto vira transparente;
  - também gera mapas de relevo ladrilháveis por tecido: malha (camiseta), linho (camisa), moletom e sarja (jeans).
- **Ajuste em tempo real** (`frontend/src/lib/garmentFit.ts`), no lugar dos morphs da roupa:
  - `BodyField` recalcula a pele na CPU com a mesma conta do shader (base + slim + heavy), com normais e grade espacial;
  - `GarmentFit` prende cada ponto da roupa aos 6 pontos de pele mais próximos (distância pela normal + resíduo tangencial). A pele da blusa não inclui cabeça nem pernas (a barra não entra no gancho); a da calça não inclui pés nem tronco acima da cintura;
  - **tamanho:** menor que o sugerido encolhe a folga até colar; na blusa, uma segunda amarração "levantada" faz a barra **subir na barriga**. Maior que o sugerido = mais folga;
  - **nunca dentro do corpo:** checagem local a cada quadro e, quando o corpo para, checagem contra a pele inteira; a barra que passa do gancho é alisada e conferida de novo (atravessa reta de coxa a coxa);
  - **camadas:** a peça de fora é empurrada para fora da de baixo onde encostam (camiseta sobre o cós, moletom sobre a camiseta), e refaz isso quando a de baixo muda.
- **Site:** `Stage3D` usa `MeshPhysicalMaterial` fosco com *sheen* (brilho de tecido) e o mapa de relevo na UV 2. O avesso (gola e barra por dentro) é uma segunda malha só com as faces de trás, em tom mais escuro.
  - O manequim gira 360°; o botão "Frente" volta a câmera para a altura do peito.

## Como regenerar
```
cd tools
npm run fitting:tex   # texturas e relevos (depois de npm run garments)
npm run fitting       # corpos + roupas (Blender 5.x no PATH)
```

## Consequências
- Cada GLB de roupa tem de 1,3 a 1,9 MB e só é carregado quando a peça é vestida.
- Peça nova no provador = definir o molde em `SPECS` (garment_builder.py) e os marcos da foto em `photo_map.json` (gola, axila, barra, quadrilátero da manga, retalho liso e faixas mantidas nas costas).
- As costas não têm estampa nem bolsos de trás (a foto só mostra a frente); o retalho repetido pode aparecer de perto em tecidos com desenho.
- A luz da foto vem junto na frente (dobras e sombras do produto), por cima da luz da cena.
- O ajuste roda na CPU: ~20 mil vértices por peça, recalculado só quando corpo ou tamanho mudam.
- A gola camp e o capuz são simplificados: leem bem no tamanho do provador, mas não em close.
