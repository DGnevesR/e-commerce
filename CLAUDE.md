# CLAUDE.md

E-commerce de roupas (pt-BR, R$). Dupla: Davi (`davi_dev`) e Agnes (`agnes_dev`). `master` só recebe merge via PR.

**Idioma:** sempre responda em português — inclusive resumos, perguntas, planos de tarefa e mensagens de commit.

## Antes de qualquer tarefa
1. Leia `vault/00 - Início.md` — é o mapa do projeto (Obsidian).
2. O briefing completo do frontend está em `vault/01 - Projeto/Prompt mestre.md`.
3. Regras de negócio: `vault/03 - E-commerce/Regras de negócio.md`. Design: `vault/02 - Design/Design system.md`.

## Frontend (`frontend/`)
- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind v4 + Zustand + lucide-react.
- **Next 16 mudou bastante**: leia `frontend/AGENTS.md` e os guias em `frontend/node_modules/next/dist/docs/` antes de usar APIs que você não tem certeza (ex.: `params` é Promise, `middleware` virou `proxy`).
- Rodar: `cd frontend && npm run dev` → http://localhost:3000. Checar: `npm run lint` e `npm run build`.
- Dados mockados em `src/data/`, tipos em `src/lib/types.ts`. Para o backend, troque as funções de `src/lib/catalog.ts` por chamadas à API — os componentes não leem `src/data` direto.
- Cores e fontes só via tokens (`@theme` em `src/app/globals.css`). Acento vermelho só para promoção/alerta.
- Componentes de servidor por padrão; `"use client"` só onde há interação. Contadores do carrinho/favoritos só depois de montar (`useHydrated`).
- Código em inglês, textos da interface em português.

## Ao terminar uma tarefa
- Rode lint + build e confira a página no navegador (desktop e 375px).
- Atualize `vault/03 - E-commerce/Checklist de funcionalidades.md` e, se decidiu algo importante, crie um ADR em `vault/06 - Decisões/`.
- Nunca faça commit/push sem pedir; nunca direto na `master`.

## Working with Claude Code (elephant/goldfish)

Use these workflows when explicitly requested. Don't start another workflow for
follow-ups inside work already in progress. Trivial questions and edits need no
multi-agent ceremony. Skills live in `.claude/commands`.

| Workflow | Use it for |
|---|---|
| `/eg-question` | A short answer grounded in code or sources. Read-only. |
| `/eg-brainstorm` | Different approaches to a rough idea. |
| `/eg-prd` | Requirements, open questions and optional session-sized tasks. |
| `/eg-new-feature` | Design, fresh reviews, implementation and checks. |
| `/eg-fix-bug` | Independent diagnosis, a failing regression test and a fix. |
| `/eg-precommit-review` | An independent review of staged, unstaged and untracked changes. |

The main session keeps context. Fresh reviewers receive only the evidence for
their task, with no implementation conversation. Missing dispatch or evidence
means incomplete, not a clean review. Check actual host capabilities before use.
Ask concise questions only for missing information or consequential choices.
Respect existing authorization; never stage, commit or push without it.
