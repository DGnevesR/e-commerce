---
tags: [tecnico, git]
---

# Fluxo de Git

## Branches
- `master` — estável. **Ninguém faz commit direto.** Só entra via Pull Request revisado pela outra pessoa.
- `davi_dev` — trabalho do Davi.
- `agnes_dev` — trabalho da Agnes.

## Dia a dia
```bash
git checkout davi_dev            # ou agnes_dev
git pull origin master           # traz o que já foi aprovado
# ... trabalho ...
git add -A
git commit -m "feat: filtro por cor no catálogo"
git push origin davi_dev
```
Depois abra um PR `davi_dev → master` no GitHub e peça revisão.

## Mensagens de commit
`feat:` nova funcionalidade · `fix:` correção · `style:` visual · `refactor:` · `docs:` (vault/README) · `chore:` configuração

## Evitar conflitos
- Combine no [[Quadro de tarefas]] quem mexe em quais arquivos.
- Arquivos compartilhados (`globals.css`, `lib/types.ts`, `data/products.ts`): avise antes de mudar.
- Faça PRs pequenos e frequentes.

## Backup do histórico antigo
O histórico anterior ao recomeço (3 commits) está em `Documents/e-commerce-backup-2026-12-07.bundle`. Para ver: `git clone e-commerce-backup-2026-12-07.bundle antigo`.
