---
tags: [adr]
status: aceita
data: 2026-12-08
---

# ADR-005 — Movimento estilo iOS

## Contexto
O site já tinha animações, mas cada uma com duração e curva próprias (0,45–0,8 s), e a troca de página esperava um fade de 0,45 s, o que dava sensação de lentidão. Queremos o "toque" de app do iPhone: resposta imediata, gestos que seguem o dedo e movimento que pode ser interrompido.

## Decisão
Seguir a skill **apple-design** (`.claude/skills/apple-design`, baseada no WWDC *Designing Fluid Interfaces*):
- **Molas em vez de duração fixa**, centralizadas em `frontend/src/lib/motion.ts` (`spring.ui`, `snappy`, `sheet`, `pop`). Padrão sem quique; quique só em confirmações (favoritar, contador) e no que vem de um gesto.
- `MotionProvider` (no `layout.tsx`) aplica a mola padrão e `reducedMotion="user"`.
- **Toque**: utilitário `press` (afunda no `:active`, sem esperar o clique) e `touch-action: manipulation`.
- **Gestos com impulso projetado** (`project()`): gaveta fecha arrastando; aviso dispensa arrastando; item da sacola remove deslizando para a esquerda.
- **Material translúcido** (`material`) no cabeçalho e na barra inferior, com fallback sólido para `prefers-reduced-transparency` e `prefers-contrast: more`.
- Curva CSS `--ease-soft` virou a curva das sheets do iOS `cubic-bezier(0.32, 0.72, 0, 1)`.
- Transição de página curta (mola de 0,3 s, já começando visível).

## Alternativas
- Manter tweens com duração fixa — simples, mas não dá para interromper nem herdar velocidade do gesto.
- Biblioteca de sheet pronta (Vaul) — boa, mas outra dependência; `motion` já estava no projeto.

## Consequências
- Novas animações devem usar `spring.*` de `lib/motion.ts`, não `duration`/`ease` soltos.
- A `Drawer` agora renderiza num portal no `<body>` (dentro do cabeçalho translúcido, um `fixed` ficava preso à altura do cabeçalho).
- As oscilações decorativas lentas (`float`, `sway`) continuam; a skill desaconselha loops de ~5 s para quem é sensível a movimento — com "reduzir movimento" elas já param.

Relacionados: [[Design system]] · [[ADR-001 Stack do frontend]]
