---
tags: [tecnico, frontend]
---

# Arquitetura do frontend

## Rodar
```bash
cd frontend
npm install
npm run dev     # http://localhost:3000
npm run lint
npm run build
```
Precisa do Node.js 20+ (recomendado: LTS atual).

## Pastas (`frontend/src`)
| Pasta | O que tem |
| --- | --- |
| `app/` | Rotas (App Router): `/`, `/categoria/[slug]`, `/busca`, `/produto/[slug]`, `/carrinho`, `/checkout`, `/favoritos`, `/conta`, `/monte-seu-look` |
| `components/layout` | Anúncios, header, busca, categorias, rodapé, barra mobile |
| `components/home` | Seções da home |
| `components/product` | Cartão, trilho, preço, favoritar, galeria, info do produto |
| `components/catalog` | Catálogo com filtros e ordenação |
| `components/cart` | Gaveta e conteúdo da sacola |
| `components/ui` | Gaveta, modal, toast, acordeão |
| `data/` | **Mock**: produtos, categorias, configurações da loja |
| `lib/` | Tipos, catálogo (consulta), preço, frete, busca, recomendação, store (Zustand) |

## Fluxo de dados
`data/*.ts` → `lib/catalog.ts` (funções `getProducts`, `getProductBySlug`, …) → páginas.
Quando o backend existir, só `lib/catalog.ts` muda (passa a chamar a API).

## Estado do cliente (`lib/store.ts`)
Zustand com `persist` (localStorage, chave `vestra-store`): `cart`, `favorites`, `recent`, `looks`, `user`.
Contadores aparecem só após montar (`useHydrated`) para não quebrar a hidratação.

## Imagens
`next/image` com loader do Unsplash (`lib/image-loader.ts`). Ao trocar pelas fotos reais, ajuste o loader ou coloque as fotos em `public/`.

Relacionados: [[ADR-001 Stack do frontend]] · [[Plano do backend]]
