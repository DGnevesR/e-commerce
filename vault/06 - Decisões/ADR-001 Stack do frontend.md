---
tags: [adr]
status: aceita
data: 2026-12-07
---

# ADR-001 — Stack do frontend

## Contexto
Precisamos de um frontend de e-commerce rápido, bom para SEO, fácil de ligar a um backend depois e que o Claude Code conheça bem.

## Decisão
Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Zustand + lucide-react, na pasta `frontend/`.

## Alternativas
- HTML/CSS/JS puro (como o projeto antigo): simples, mas sem componentes, rotas nem SEO dinâmico.
- Vite + React (SPA): ótimo DX, mas pior SEO para páginas de produto.

## Consequências
- Páginas de produto/categoria renderizadas no servidor (SEO).
- Precisa de Node.js para rodar.
- Next 16 tem mudanças grandes: consultar `node_modules/next/dist/docs/`.
