import { rules } from "@/data/site";
import type { CartItem, Product, ShippingOption } from "./types";

const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (v: number) => fmt.format(v);

const round2 = (v: number) => Math.round(v * 100) / 100;

export function installments(total: number) {
  const count = Math.max(1, Math.min(rules.maxInstallments, Math.floor(total / rules.minInstallment)));
  return { count, value: round2(total / count) };
}

export const pixPrice = (v: number) => round2(v * (1 - rules.pixDiscount));

export type CouponResult =
  | { ok: true; code: string; label: string; percent: number; freeShipping: boolean }
  | { ok: false; error: string };

export function validateCoupon(raw: string, subtotal: number): CouponResult {
  const code = raw.trim().toUpperCase();
  if (!code) return { ok: false, error: "Digite um cupom." };
  if (code === "BEMVINDO10") return { ok: true, code, label: "10% OFF", percent: 10, freeShipping: false };
  if (code === "DROP15") {
    return subtotal >= 400
      ? { ok: true, code, label: "15% OFF", percent: 15, freeShipping: false }
      : { ok: false, error: "DROP15 vale para compras acima de R$ 400." };
  }
  if (code === "FRETEGRATIS") return { ok: true, code, label: "Frete grátis", percent: 0, freeShipping: true };
  return { ok: false, error: "Cupom inválido ou expirado." };
}

export interface Totals {
  count: number;
  subtotal: number;
  discount: number;
  shipping: number | null;
  total: number;
  pix: number;
  installments: { count: number; value: number };
  missingForFreeShipping: number;
}

export function computeTotals(
  items: CartItem[],
  find: (id: string) => Product | undefined,
  coupon: string | null,
  shipping: ShippingOption | null,
): Totals {
  let subtotal = 0;
  let count = 0;
  for (const it of items) {
    const p = find(it.productId);
    if (!p) continue;
    subtotal += p.price * it.qty;
    count += it.qty;
  }
  subtotal = round2(subtotal);
  const c = coupon ? validateCoupon(coupon, subtotal) : null;
  const discount = c?.ok ? round2((subtotal * c.percent) / 100) : 0;
  const freeByCoupon = c?.ok && c.freeShipping;
  const ship =
    shipping === null ? null : shipping.id === "pac" && (freeByCoupon || subtotal >= rules.freeShippingFrom) ? 0 : shipping.price;
  const goods = subtotal - discount;
  const total = round2(goods + (ship ?? 0));
  return {
    count,
    subtotal,
    discount,
    shipping: ship,
    total,
    pix: round2(pixPrice(goods) + (ship ?? 0)),
    installments: installments(total),
    missingForFreeShipping: Math.max(0, round2(rules.freeShippingFrom - subtotal)),
  };
}
