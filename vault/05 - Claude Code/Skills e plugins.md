---
tags: [claude-code, skills]
---

# Skills e plugins

## Já configurados no projeto (`.claude/settings.json`)
Ao abrir o projeto no Claude Code e confiar na pasta, ele pergunta se pode instalar estes plugins. Aceite.

| Plugin | Para que serve | Como usar |
| --- | --- | --- |
| **Hallmark** (Nutlope/hallmark) | Design sem "cara de IA": regras de tipografia, cor, layout e um linter de "slop" | `/hallmark audit frontend/src/app/page.tsx` ou "use o Hallmark para…" |
| **frontend-design** (Anthropic oficial) | Interfaces com direção estética forte | Automático em tarefas de UI |
| **Ponytail** (DietrichGebert/ponytail) | Força a solução mais simples (YAGNI). Mostra custo/tokens por tarefa | `/ponytail`, `/ponytail-review`, `/ponytail-audit` |
| **Astryx** (meta/astryx) | Design system da Meta (CLI + MCP). Só usar se decidirmos adotar | `npm i -g @astryxdesign/cli` |
| **Obsidian skills** (kepano/obsidian-skills) | Claude escreve notas no formato certo do Obsidian (links, callouts, Bases, Canvas) | "atualize o vault com…" |

## Copiados para o projeto
| Item | Onde | Como usar |
| --- | --- | --- |
| **Elephant/Goldfish** (vshvedov/elephant-goldfish) | `.claude/commands/eg-*.md` | `/eg-new-feature`, `/eg-fix-bug`, `/eg-precommit-review`, `/eg-prd`, `/eg-brainstorm`, `/eg-question` |
| **Hairline** (lucasmarkes/hairline) | `.claude/skills/hairline-*` | `/hairline-create <ideia>` — ilustrações isométricas em linha (ex.: estados vazios, páginas institucionais) |
| **apple-design** (emilkowalski/skills) | `.claude/skills/apple-design` | Movimento e gestos estilo iOS na web — base do [[ADR-005 Movimento estilo iOS]] |

## Do catálogo do claude.ai (instale pelo cartão no app)
| Plugin | Para que serve |
| --- | --- |
| **claude-code-setup** (Anthropic) | Analisa o projeto e recomenda hooks, skills, MCPs e subagentes |
| **21st** (21st.dev) | Busca componentes de UI prontos e o código deles (MCP) |
| **unslop** | Revisa textos contra "escrita de IA" (só alemão e inglês — pouco útil em pt-BR) |

## Não instalado (e por quê)
- **Agent Reach** (Panniantong/Agent-Reach): dá ao agente acesso a Twitter, Reddit, YouTube, Instagram etc. Precisa de **Python** (não instalado nesta máquina) e de cookies das suas contas. Útil para pesquisar tendências, não para construir o site. Instalar quando precisar: `pip install agent-reach` e depois `agent-reach skill --install`.

## Dicas
- Uma skill por vez na mesma tarefa evita instruções conflitantes (ex.: Hallmark **ou** Astryx, não os dois).
- Ponytail + `/eg-precommit-review` antes de abrir PR = código menor e revisado.

Relacionados: [[Como pedir tarefas]]
