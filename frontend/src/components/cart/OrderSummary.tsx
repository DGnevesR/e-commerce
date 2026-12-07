"use client";

import { Tag, X } from "lucide-react";
import { useState } from "react";
import { brl, validateCoupon, type Totals } from "@/lib/pricing";
import { useShop } from "@/lib/store";

export function CouponField({ subtotal }: { subtotal: number }) {
  const coupon = useShop((s) => s.coupon);
  const setCoupon = useShop((s) => s.setCoupon);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  if (coupon) {
    const c = validateCoupon(coupon, subtotal);
    return (
      <div className="flex items-center justify-between rounded-2xl border border-dashed border-ink px-4 py-3">
        <span className="flex items-center gap-2 text-sm">
          <Tag aria-hidden className="size-4" />
          <span className="font-mono font-semibold">{coupon}</span>
          {c.ok ? <span className="text-ok">{c.label}</span> : <span className="text-sale">{c.error}</span>}
        </span>
        <button type="button" onClick={() => setCoupon(null)} aria-label="Remover cupom" className="rounded-full p-1 hover:bg-studio">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    );
  }
  // Sem <form>: este campo também aparece dentro do formulário do checkout.
  const apply = () => {
    const r = validateCoupon(code, subtotal);
    if (!r.ok) return setError(r.error);
    setError("");
    setCoupon(r.code);
  };
  return (
    <div>
      <div className="flex gap-2">
        <label htmlFor="cupom" className="sr-only">
          Cupom de desconto
        </label>
        <input
          id="cupom"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply();
            }
          }}
          placeholder="Cupom de desconto"
          className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 font-mono text-sm uppercase outline-none placeholder:font-sans placeholder:normal-case focus:border-ink"
        />
        <button type="button" onClick={apply} className="h-11 rounded-full border border-ink px-5 text-sm font-semibold hover:bg-ink hover:text-white">
          Aplicar
        </button>
      </div>
      <p className="mt-1.5 text-xs text-ink-soft">Teste: BEMVINDO10, DROP15 ou FRETEGRATIS</p>
      {error ? (
        <p className="mt-1 text-sm text-sale" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TotalsTable({ t }: { t: Totals }) {
  return (
    <dl className="space-y-2.5 text-[15px]">
      <div className="flex justify-between">
        <dt>Subtotal ({t.count} {t.count === 1 ? "item" : "itens"})</dt>
        <dd>{brl(t.subtotal)}</dd>
      </div>
      {t.discount ? (
        <div className="flex justify-between text-ok">
          <dt>Desconto do cupom</dt>
          <dd>−{brl(t.discount)}</dd>
        </div>
      ) : null}
      <div className="flex justify-between">
        <dt>Frete</dt>
        <dd className={t.shipping === 0 ? "text-ok" : ""}>{t.shipping === null ? <span className="text-ink-soft">Calcule pelo CEP</span> : t.shipping === 0 ? "Grátis" : brl(t.shipping)}</dd>
      </div>
      <div className="flex items-baseline justify-between border-t border-line pt-4">
        <dt className="font-semibold">Total</dt>
        <dd className="text-2xl font-semibold">{brl(t.total)}</dd>
      </div>
      <p className="text-right text-sm text-ink-soft">
        ou <strong className="text-ink">{brl(t.pix)}</strong> no PIX · {t.installments.count}x de {brl(t.installments.value)}
      </p>
    </dl>
  );
}
