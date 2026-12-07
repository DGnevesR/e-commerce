---
tags: [tecnico, backend]
---

# Plano do backend (fase 2)

## Opções de stack (decidir em um ADR)
| Opção | Prós | Contras |
| --- | --- | --- |
| Next.js (Route Handlers + Server Actions) + Postgres (Prisma/Drizzle) | Um repositório, mesma linguagem | Acopla front e back |
| Node (NestJS/Fastify) separado em `backend/` | Separação clara, escala o time | Mais infraestrutura |
| Plataforma pronta (Shopify headless, Medusa) | Pagamento, estoque e admin prontos | Menos controle, custo |

## Entidades
`Product`, `Variant` (cor + tamanho + estoque + SKU), `Category`, `User`, `Address`, `Cart`, `Order`, `OrderItem`, `Payment`, `Coupon`, `Review`, `Wishlist`.

## Endpoints mínimos (contrato espelha `frontend/src/lib/types.ts`)
- `GET /products?category=&q=&size=&color=&min=&max=&sort=&page=`
- `GET /products/:slug`
- `GET /categories`
- `POST /auth/register` · `POST /auth/login` · `GET /me`
- `GET/POST/PATCH/DELETE /cart/items`
- `POST /shipping/quote` (CEP)
- `POST /coupons/validate`
- `POST /orders` · `GET /orders` · `GET /orders/:id`
- `POST /payments/pix` · `POST /payments/card` · `POST /payments/boleto`
- Webhook do gateway de pagamento

## Integrações
Gateway de pagamento brasileiro (PIX + cartão + boleto), Correios/transportadora, e-mail transacional, armazenamento de imagens (CDN).

Relacionados: [[Arquitetura do frontend]] · [[Roadmap]]
