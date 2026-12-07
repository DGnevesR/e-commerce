# E-commerce de Moda — VESTRA (nome provisório)

Loja virtual de roupas: streetwear, moda feminina, masculina, esportiva, infantil, calçados e acessórios.

## Rodar o frontend

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo (recomendado: LTS atual).

```bash
cd frontend
npm install
npm run dev
```

Abra http://localhost:3000. Antes de abrir um PR: `npm run lint` e `npm run build`.

## O que tem aqui

| Pasta | Conteúdo |
| --- | --- |
| `frontend/` | Next.js 16 + React 19 + TypeScript + Tailwind v4 (dados mockados) |
| `vault/` | Cofre do **Obsidian** com o prompt mestre, design system, regras de negócio, roadmap e decisões. Abra a pasta `vault` no Obsidian. |
| `.claude/` | Configuração do Claude Code: plugins (Hallmark, Ponytail, frontend-design, Obsidian, Astryx), comandos Elephant/Goldfish e skills Hairline |
| `CLAUDE.md` | Instruções que o Claude Code lê em toda sessão |

## Branches

| Branch | Uso |
| --- | --- |
| `master` | Código estável (só recebe merge via PR) |
| `davi_dev` | Desenvolvimento do Davi |
| `agnes_dev` | Desenvolvimento da Agnes |

Fluxo completo em `vault/04 - Técnico/Fluxo de Git.md`.

## Roadmap

1. **Frontend** com dados mockados ✅ (primeira versão)
2. **Backend**: API, banco, login, pagamentos (PIX/cartão/boleto), frete real — ver `vault/04 - Técnico/Plano do backend.md`
