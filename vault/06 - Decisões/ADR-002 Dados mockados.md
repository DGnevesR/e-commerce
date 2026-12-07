---
tags: [adr]
status: aceita
data: 2026-12-07
---

# ADR-002 — Dados mockados atrás de uma camada de consulta

## Contexto
O backend ainda não existe, mas o frontend precisa de produtos, categorias, frete e cupons.

## Decisão
Dados em `frontend/src/data/*.ts`, tipados em `lib/types.ts`, e **lidos apenas** por `lib/catalog.ts`. Carrinho, favoritos e conta ficam no localStorage (Zustand).

## Consequências
- Trocar para a API real = reescrever `lib/catalog.ts` (+ store do carrinho), sem tocar nas páginas.
- Fotos são do Unsplash (substitutas) até termos as fotos reais.
