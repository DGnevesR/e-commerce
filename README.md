# E-commerce de Moda — VESTRA (nome provisório)

Loja de streetwear com **provador virtual 3D**: a pessoa digita altura e peso, o manequim (gerado no Blender) se ajusta ao corpo e as peças do Drop 001 vestem em qualquer cor e tamanho.

## Rodar tudo

Precisa do [Node.js](https://nodejs.org) 22+ (LTS atual recomendado).

```bash
npm run setup   # instala site, API e ferramentas (uma vez)
npm run dev     # API em :4000 + site em http://localhost:3000
npm test        # testes da API
```

O site chama a API pelo próprio domínio (`/api/*` → `localhost:4000`). Sem a API no ar, navegação e provador funcionam; conta, pedidos e newsletter mostram aviso.

## Pastas

| Pasta | Conteúdo |
| --- | --- |
| `frontend/` | Next.js 16 + React 19 + TypeScript + Tailwind v4 + Three.js (provador) + Motion (animações) |
| `backend/` | API Fastify + Drizzle ORM + Postgres (PGlite em dev, sem instalar nada) — contas, sacola, favoritos, frete, CEP, cupons, pedidos, PIX |
| `tools/` | Recorte das roupas + variações de cor (`npm run garments`) e geração dos corpos no Blender (`npm run bodies`) |
| `vault/` | Cofre do **Obsidian**: prompt mestre, design, regras de negócio, decisões (ADRs), roadmap |
| `.claude/` | Plugins, comandos e skills do Claude Code |

## Imagens e modelos

- Fotos de produto **sem pessoas**. As peças do Drop 001 são recortes da foto da arara (`tools/garments/source/rack.webp`) com cores geradas por script.
- Manequins: `frontend/public/models/body-*.glb` (Blender 5.3, shape keys *slim*/*heavy*). Medidas em `frontend/src/data/bodies.json`.

## Branches

`master` (estável, só via PR) · `davi_dev` · `agnes_dev` — fluxo em `vault/04 - Técnico/Fluxo de Git.md`.
