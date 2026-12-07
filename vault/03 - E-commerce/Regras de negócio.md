---
tags: [ecommerce, regras]
---

# Regras de negócio

Código: `frontend/src/lib/pricing.ts` e `frontend/src/lib/shipping.ts`.

## Preço e pagamento
- Moeda BRL, formatada com `Intl.NumberFormat('pt-BR')`.
- **Parcelamento**: até **10x sem juros**, parcela mínima **R$ 30**. Parcelas = `min(10, floor(total / 30))`, no mínimo 1.
- **PIX**: **5% de desconto** sobre o total dos produtos.
- **Boleto**: à vista, vence em 3 dias úteis.
- Preço "de/por": `% OFF = 1 - por / de`, arredondado.

## Frete
- **Grátis (PAC) acima de R$ 299** em produtos.
- PAC: R$ 19,90 · 6 a 9 dias úteis. SEDEX: R$ 34,90 · 2 a 4 dias úteis. Retirar na loja: grátis · 1 dia útil.
- CEP precisa ter 8 dígitos (simulado; no backend usar API dos Correios/transportadora).

## Cupons (simulados)
| Código | Regra |
| --- | --- |
| `BEMVINDO10` | 10% em qualquer compra |
| `DROP15` | 15% em compras acima de R$ 400 |
| `FRETEGRATIS` | zera o frete PAC |

## Trocas e devoluções
- Primeira troca grátis em até **30 dias**.
- Direito de arrependimento (CDC, art. 49): **7 dias** após o recebimento.

## Estoque
- Tamanho com estoque 0 → desabilitado. Estoque ≤ 3 → "Últimas unidades".

Relacionados: [[Checklist de funcionalidades]] · [[Catálogo e categorias]]
