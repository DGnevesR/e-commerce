---
tags: [adr]
status: aceita
data: 2026-12-08
---

# ADR-003 — Backend: Fastify + Drizzle + Postgres (PGlite em dev)

## Contexto
O site precisava de contas, sacola/favoritos na nuvem, pedidos com baixa de estoque e pagamento.

## Decisão
API separada em `backend/` com **Fastify 5**, validação **Zod**, **Drizzle ORM** e **Postgres**. Em desenvolvimento o banco é **PGlite** (Postgres embutido, grava em `backend/data/`), então ninguém precisa instalar banco. Em produção: mesmo schema e migrações com `DATABASE_URL`.

As regras de negócio (preço, parcelas, PIX, frete, cupons, tamanhos, CPF) ficam em `frontend/src/lib` e são **importadas pela API** — uma fonte só.

## Segurança
- Senha com scrypt + sal; sessão em cookie httpOnly/SameSite (30 dias), invalidada no logout.
- Preço, frete e desconto recalculados no servidor; estoque baixado de forma atômica (409 se acabar).
- Rate limit em login, cadastro, pedido e newsletter. CPF validado pelos dígitos.
- Cartão: só bandeira + 4 últimos dígitos chegam à API (no gateway real o navegador tokeniza).

## Simulado (trocar antes de vender)
- Gateway de pagamento (PIX gera BR Code válido com **chave de exemplo** `PIX_KEY`; boleto de exemplo; cartão "aprovado").
- Tabela de frete (CEP real via ViaCEP, preços fixos).
- E-mails transacionais.

## Consequências
Rodar `npm run dev` na raiz sobe API + site. Testes: `npm test` (banco em memória).
