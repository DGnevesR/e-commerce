---
tags: [claude-code, prompts]
---

# Como pedir tarefas ao Claude Code

## Regra de ouro
**Contexto + objetivo + critério de pronto.** Diga *onde*, *o quê*, *como saber que ficou bom* e *o que não mexer*.

## Modelo — nova funcionalidade
```
/eg-new-feature
Contexto: leia CLAUDE.md e vault/03 - E-commerce/Regras de negócio.md.
Objetivo: <o que a pessoa usuária consegue fazer>.
Onde: <página/rota/componente>.
Pronto quando: <comportamento verificável>, lint e build passam, funciona em 375px.
Não mexa em: <arquivos/áreas>.
```

## Modelo — ajuste visual
```
Na <página>, <o que está ruim>. Quero <como deve ficar>, seguindo
vault/02 - Design/Design system.md. Mostre no navegador antes/depois.
```

## Modelo — bug
```
/eg-fix-bug
O que acontece: <passos> → <resultado errado>.
O que deveria acontecer: <resultado certo>.
Onde vi: <URL, tamanho de tela, navegador>.
```

## Modelo — revisão antes do PR
```
/eg-precommit-review
```

## Exemplos bons
- "No catálogo, adicione filtro por **faixa de desconto** (10%, 30%, 50%+). Deve aparecer na URL e nos chips. Não mude o cartão de produto."
- "A gaveta da sacola não fecha com Esc no celular. Corrija e confira em 375px."

## Exemplos ruins (e por quê)
- "Melhora o site" → sem objetivo nem critério.
- "Faz o backend" → grande demais; quebre com `/eg-prd` primeiro.

Relacionados: [[Skills e plugins]] · [[Prompt mestre]]
