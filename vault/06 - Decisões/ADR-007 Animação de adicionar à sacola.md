# ADR-007 — Animação de "adicionar à sacola" com sacola 3D

**Status:** aceito · 2026-12-08

## Contexto
Ao adicionar uma peça, uma miniatura voava até o ícone do cabeçalho e um aviso preto só com texto aparecia. O pedido foi ter uma sacola 3D com o logo da marca dentro do aviso, e a roupa se destacar da página e cair nessa sacola, em no máximo 3 s.

## Decisão
- **Modelo:** `tools/blender/make_bag.py` gera `frontend/public/models/bag.glb` (~55 KB).
  - Sacola de papel aberta em cima, com vinco lateral em "V", parede com espessura e borda dobrada.
  - As alças de cordão são objetos separados (`HandleFront`/`HandleBack`) com a origem no ponto de fixação, para poderem balançar.
  - A UV do painel da frente ocupa a textura inteira.
- **Logo:** desenhado no navegador (CanvasTexture) com a fonte do site (Archivo expandida 850, a mesma do cabeçalho). Assim sai idêntico ao logo e muda sozinho se `site.name` mudar.
- **Sequência** (≈1,6 s no total; nada passa de 3 s):
  1. 0–0,2 s: a peça se destaca da foto do card ou da galeria. Ela cresce um pouco, sobe e a sombra aumenta.
  2. 0,2–0,96 s: faz um arco até a boca da sacola, encolhendo. O alvo é relido a cada quadro, porque o aviso ainda está subindo com mola.
  3. 0,96–1,28 s: a peça cai pela boca e some atrás da borda da frente. O recorte segue a boca projetada da sacola 3D, quadro a quadro.
  4. A sacola afunda e volta com mola, as alças balançam e aparece o selo ✓.
- **Onde vale:**
  - tamanho rápido no card;
  - "Adicionar à sacola" na página do produto (no celular, quando a foto está fora da tela, a peça sai do botão);
  - "Comprar look" no provador (só a queda, e depois abre a sacola).
- **Desempenho:**
  - three.js do aviso é carregado sob demanda e aquecido no ócio da página.
  - Só a sacola do aviso mais recente é 3D (um contexto WebGL); as anteriores viram ícone.
- **Movimento reduzido:** sem voo; a peça entra direto e só o aviso aparece.

## Consequências
- `useUi.addedToBag()` substitui `flyToCart()` + `toast()` para adições à sacola. `FlyToCart` virou `FlyToBag`.
- Para trocar a sacola, rode `blender -b --factory-startup -P blender/make_bag.py` (pasta `tools/`).
