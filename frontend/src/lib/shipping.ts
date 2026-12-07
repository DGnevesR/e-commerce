import type { ShippingOption } from "./types";

export const onlyDigits = (v: string) => v.replace(/\D/g, "");
export const isValidCep = (v: string) => onlyDigits(v).length === 8;

/** Cotação SIMULADA. No backend: API dos Correios/transportadora. */
export function quoteShipping(cep: string): ShippingOption[] {
  const region = Number(onlyDigits(cep)[0] ?? 0);
  const far = region >= 5; // Nordeste/Norte/Centro-Oeste/Sul ficam um pouco mais caros
  return [
    { id: "pac", name: "PAC", price: far ? 24.9 : 19.9, eta: far ? "8 a 12 dias úteis" : "6 a 9 dias úteis" },
    { id: "sedex", name: "SEDEX", price: far ? 44.9 : 34.9, eta: far ? "3 a 6 dias úteis" : "2 a 4 dias úteis" },
    { id: "retirada", name: "Retirar na loja", price: 0, eta: "Pronto em 1 dia útil" },
  ];
}
