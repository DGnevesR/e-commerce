---
tags: [design]
---

# Design system

Fonte da verdade no código: `frontend/src/app/globals.css` (bloco `@theme`).

## Cores (tokens)
| Token | Uso | Valor |
| --- | --- | --- |
| `paper` | fundo da página | `#F3F3F1` |
| `studio` | fundo dos cartões de produto | `#E7E7E4` |
| `studio-deep` | blocos de destaque, pedestal | `#D9D9D5` |
| `ink` | texto principal, botões | `#0D0D0D` |
| `ink-soft` | texto secundário | `#5E5E5B` |
| `line` | bordas 1px | `#D2D2CE` |
| `white` | cartões, inputs | `#FFFFFF` |
| `sale` | **só** promoção, desconto, alerta | `#E10600` |
| `ok` | confirmação, estoque | `#1E7A3C` |

Regra: um único acento (vermelho). Fotos editoriais em P&B, fotos de produto em cor.

## Tipografia
- **Display**: Archivo expandido (largura 125), peso 800–900, CAIXA ALTA, entrelinha apertada. Ex.: títulos de seção, hero.
- **Texto**: Archivo normal, 400–600, mínimo 16px no corpo.
- **Mono**: JetBrains Mono — "DROP 001", SKU, contagem regressiva, cupons.

## Componentes base
- Botão primário: pílula preta, texto branco. Secundário: pílula com borda.
- Cartão de produto: fundo `studio`, foto com `mix-blend-multiply` (fundo branco some), selo no canto, coração no canto oposto, cores em bolinhas, preço + "10x" + PIX.
- Gavetas (sacola, filtros, menu) entram pela lateral com mola; fecham com Esc, clique fora ou arrastando de volta.
- Foco visível em tudo (`outline` 2px `ink`).

## Movimento
Estilo iOS (ver [[ADR-005 Movimento estilo iOS]]): molas de `src/lib/motion.ts` em vez de duração fixa, `press` em tudo que se toca, gestos com impulso. Só `transform` e `opacity`. Com `prefers-reduced-motion`, só fade.

## Evitar
Gradiente roxo-azul, emoji como ícone, cartão dentro de cartão, números de marketing inventados, `transition: all`.

Relacionados: [[Referências visuais]] · [[Prompt mestre]]
