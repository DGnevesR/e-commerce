"use client";

import { Lock, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { CartLines, FreeShippingBar } from "@/components/cart/CartLines";
import { CouponField, TotalsTable } from "@/components/cart/OrderSummary";
import { ProductRail } from "@/components/product/ProductRail";
import { ShippingCalculator } from "@/components/product/ShippingCalculator";
import { btn, Breadcrumbs, EmptyState } from "@/components/ui/bits";
import { site } from "@/data/site";
import { getAllProducts, getBestSellers, getProductById } from "@/lib/catalog";
import { computeTotals } from "@/lib/pricing";
import { recommend } from "@/lib/recommend";
import { useShop, useShopHydrated } from "@/lib/store";

export function CartView() {
  const hydrated = useShopHydrated();
  const cart = useShop((s) => s.cart);
  const coupon = useShop((s) => s.coupon);
  const shipping = useShop((s) => s.shipping);
  const favorites = useShop((s) => s.favorites);
  const t = computeTotals(cart, getProductById, coupon, shipping?.option ?? null);
  const recs = recommend(getAllProducts(), { favorites, recent: [], cart: cart.map((c) => c.productId) });

  if (!hydrated) return <div className="container-site min-h-[60vh] py-10" aria-busy="true" />;

  return (
    <div className="flex flex-col gap-24">
      <div className="container-site">
        <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Sacola" }]} />
        <h1 className="display mb-8 text-4xl sm:text-6xl">Sua sacola</h1>
        {cart.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag aria-hidden className="size-7" />}
            title="Sacola vazia"
            text="Você ainda não adicionou nenhuma peça."
            action={
              <Link href="/categoria/novidades" className={btn.primary}>
                Ver novidades
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 xl:col-span-8">
              <div className="mb-2 rounded-2xl bg-white p-4">
                <FreeShippingBar missing={t.missingForFreeShipping} />
              </div>
              <CartLines />
            </div>
            <aside className="lg:col-span-5 xl:col-span-4" aria-label="Resumo do pedido">
              <div className="space-y-5 rounded-3xl bg-white p-6 lg:sticky lg:top-36">
                <h2 className="display text-2xl">Resumo</h2>
                <ShippingCalculator subtotal={t.subtotal} selectable />
                <CouponField subtotal={t.subtotal} />
                <TotalsTable t={t} />
                <Link href="/checkout" className={`${btn.primary} w-full`}>
                  <Lock aria-hidden className="size-4" /> Finalizar compra
                </Link>
                <Link href="/" className="block text-center text-sm underline underline-offset-4">
                  Continuar comprando
                </Link>
                <ul className="flex flex-wrap justify-center gap-1.5 pt-2">
                  {site.payments.map((p) => (
                    <li key={p} className="rounded-md border border-line px-2 py-0.5 font-mono text-[11px] text-ink-soft">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        )}
      </div>
      <ProductRail title="Você também pode gostar" products={recs.length >= 4 ? recs : getBestSellers(10)} />
    </div>
  );
}
