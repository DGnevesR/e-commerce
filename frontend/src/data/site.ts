/** Configurações da loja. O nome é provisório — troque aqui. */
export const site = {
  name: "VESTRA",
  tagline: "Streetwear e essenciais",
  description:
    "Moda masculina, feminina, esportiva e infantil. Frete grátis acima de R$ 299, 10x sem juros e 5% OFF no PIX.",
  email: "contato@vestra.com.br",
  hours: "Seg a sex, 9h às 18h",
  legal: "VESTRA Comércio de Roupas LTDA · CNPJ 00.000.000/0001-00 (exemplo)",
  address: "Rua Exemplo, 123 · São Paulo, SP",
  announcements: [
    "Frete grátis acima de R$ 299",
    "Até 10x sem juros",
    "5% OFF pagando no PIX",
    "Primeira troca grátis em 30 dias",
  ],
  social: [
    { name: "Instagram", href: "https://instagram.com" },
    { name: "TikTok", href: "https://tiktok.com" },
    { name: "Pinterest", href: "https://pinterest.com" },
  ],
  payments: ["PIX", "Visa", "Mastercard", "Elo", "Amex", "Boleto"],
} as const;

export const rules = {
  freeShippingFrom: 299,
  pixDiscount: 0.05,
  maxInstallments: 10,
  minInstallment: 30,
} as const;
