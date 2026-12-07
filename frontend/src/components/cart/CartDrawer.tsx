"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Drawer } from "@/components/ui/Drawer";
import { btn } from "@/components/ui/bits";
import { getProductById } from "@/lib/catalog";
import { brl, computeTotals } from "@/lib/pricing";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import { CartLines, FreeShippingBar } from "./CartLines";

export function CartDrawer() {
  const open = useUi((s) => s.cartOpen);
  const close = useUi((s) => s.closeCart);
  const hydrated = useShopHydrated();
  const cart = useShop((s) => s.cart);
  const coupon = useShop((s) => s.coupon);
  const t = computeTotals(cart, getProductById, coupon, null);
  const empty = !hydrated || cart.length === 0;

  return (
    <Drawer
      open={open}
      onClose={close}
      title={`Sacola${!empty ? ` (${t.count})` : ""}`}
      footer={
        empty ? null : (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span>Subtotal</span>
              <span className="text-xl font-semibold">{brl(t.subtotal - t.discount)}</span>
            </div>
            <p className="text-sm text-ink-soft">
              ou {brl(t.pix)} no PIX · {t.installments.count}x de {brl(t.installments.value)} sem juros
            </p>
            <Link href="/checkout" onClick={close} className={`${btn.primary} w-full`}>
              Finalizar compra
            </Link>
            <Link href="/carrinho" onClick={close} className={`${btn.secondary} w-full`}>
              Ver sacola completa
            </Link>
          </div>
        )
      }
    >
      {empty ? (
        <div className="flex flex-col items-center px-8 py-20 text-center">
          <div className="mb-5 grid size-16 place-items-center rounded-full bg-studio">
            <ShoppingBag aria-hidden className="size-7" />
          </div>
          <p className="display text-2xl">Sua sacola está vazia</p>
          <p className="mt-2 text-ink-soft">Que tal começar pelos lançamentos?</p>
          <Link href="/categoria/novidades" onClick={close} className={`${btn.primary} mt-6`}>
            Ver novidades
          </Link>
        </div>
      ) : (
        <>
          <div className="border-b border-line px-5 py-4">
            <FreeShippingBar missing={t.missingForFreeShipping} />
          </div>
          <CartLines compact />
        </>
      )}
    </Drawer>
  );
}
