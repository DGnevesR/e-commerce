"use client";

import { Check, Copy, CreditCard, FileText, Lock, QrCode, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { CouponField, TotalsTable } from "@/components/cart/OrderSummary";
import { btn, EmptyState } from "@/components/ui/bits";
import { rules } from "@/data/site";
import { getProductById } from "@/lib/catalog";
import { maskCard, maskCep, maskCpf, maskExpiry, maskPhone } from "@/lib/masks";
import { brl, computeTotals, installments, type Totals } from "@/lib/pricing";
import { isValidCep, onlyDigits, quoteShipping } from "@/lib/shipping";
import { useShop, useShopHydrated, useUi } from "@/lib/store";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
type Pay = "pix" | "cartao" | "boleto";
type Fields = Record<
  "email" | "nome" | "cpf" | "tel" | "cep" | "rua" | "numero" | "compl" | "bairro" | "cidade" | "uf" | "cartao" | "titular" | "validade" | "cvv" | "parcelas",
  string
>;
const EMPTY: Fields = { email: "", nome: "", cpf: "", tel: "", cep: "", rua: "", numero: "", compl: "", bairro: "", cidade: "", uf: "SP", cartao: "", titular: "", validade: "", cvv: "", parcelas: "1" };

const MASKS: Partial<Record<keyof Fields, (v: string) => string>> = { cpf: maskCpf, tel: maskPhone, cep: maskCep, cartao: maskCard, validade: maskExpiry, cvv: (v) => onlyDigits(v).slice(0, 4) };

function validate(f: Fields, pay: Pay, hasShipping: boolean) {
  const e: Partial<Record<keyof Fields | "frete", string>> = {};
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "E-mail inválido";
  if (f.nome.trim().split(" ").length < 2) e.nome = "Digite nome e sobrenome";
  if (onlyDigits(f.cpf).length !== 11) e.cpf = "CPF com 11 números";
  if (onlyDigits(f.tel).length < 10) e.tel = "Telefone com DDD";
  if (!isValidCep(f.cep)) e.cep = "CEP com 8 números";
  for (const k of ["rua", "numero", "bairro", "cidade"] as const) if (!f[k].trim()) e[k] = "Obrigatório";
  if (!hasShipping) e.frete = "Escolha uma forma de entrega";
  if (pay === "cartao") {
    if (onlyDigits(f.cartao).length !== 16) e.cartao = "Número com 16 dígitos";
    if (!f.titular.trim()) e.titular = "Como está no cartão";
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(f.validade)) e.validade = "MM/AA";
    if (f.cvv.length < 3) e.cvv = "3 ou 4 números";
  }
  return e;
}

/** Número do pedido simulado (no backend, vem da API). Só chamado no envio. */
const newOrderNumber = () => `VST-${String(Date.now()).slice(-8)}`;

/** QR "de exemplo" determinístico — não é um PIX real. */
function FakeQr({ seed }: { seed: string }) {
  const n = 25;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const cells: ReactNode[] = [];
  const finder = (x: number, y: number) => [x, y, x + 6, y + 6];
  const inFinder = (x: number, y: number) => [finder(0, 0), finder(n - 7, 0), finder(0, n - 7)].some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (inFinder(x, y)) continue;
      h = (h * 1103515245 + 12345) >>> 0;
      if (h & 0x10000) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  const box = (x: number, y: number) => (
    <g key={`f${x}${y}`}>
      <rect x={x} y={y} width="7" height="7" />
      <rect x={x + 1} y={y + 1} width="5" height="5" className="fill-white" />
      <rect x={x + 2} y={y + 2} width="3" height="3" />
    </g>
  );
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="size-48 fill-ink" role="img" aria-label="QR Code de exemplo">
      <rect x="-1" y="-1" width={n + 2} height={n + 2} className="fill-white" />
      {cells}
      {box(0, 0)}
      {box(n - 7, 0)}
      {box(0, n - 7)}
    </svg>
  );
}

export function CheckoutView() {
  const hydrated = useShopHydrated();
  const cart = useShop((s) => s.cart);
  const coupon = useShop((s) => s.coupon);
  const shipping = useShop((s) => s.shipping);
  const setShipping = useShop((s) => s.setShipping);
  const user = useShop((s) => s.user);
  const clearCart = useShop((s) => s.clearCart);
  const toast = useUi((s) => s.toast);

  const [f, setF] = useState<Fields>(EMPTY);
  const [pay, setPay] = useState<Pay>("pix");
  const [errors, setErrors] = useState<ReturnType<typeof validate>>({});
  const [order, setOrder] = useState<{ number: string; pay: Pay; totals: Totals; count: number } | null>(null);

  const t = computeTotals(cart, getProductById, coupon, shipping?.option ?? null);
  const options = isValidCep(f.cep) ? quoteShipping(f.cep) : shipping ? quoteShipping(shipping.cep) : null;
  const email = f.email || user?.email || "";
  const nome = f.nome || user?.name || "";

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    const v = MASKS[k] ? MASKS[k](e.target.value) : e.target.value;
    setF((prev) => ({ ...prev, [k]: v }));
    if (k === "cep" && isValidCep(v)) setShipping({ cep: v, option: quoteShipping(v)[0] });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = { ...f, email, nome };
    const errs = validate(filled, pay, !!shipping);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    setOrder({ number: newOrderNumber(), pay, totals: t, count: t.count });
    clearCart();
    window.scrollTo({ top: 0 });
  };

  if (!hydrated) return <div className="container-site min-h-[70vh]" aria-busy="true" />;

  if (order) {
    const amount = order.pay === "pix" ? order.totals.pix : order.totals.total;
    const pixCode = `00020126360014BR.GOV.BCB.PIX0114EXEMPLO${order.number}5204000053039865406${amount.toFixed(2)}5802BR`;
    return (
      <div className="container-site py-12">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto mb-6 grid size-16 place-items-center rounded-full bg-ok text-white">
            <Check aria-hidden className="size-8" />
          </div>
          <p className="font-mono text-sm text-ink-soft">Pedido {order.number}</p>
          <h1 className="display mt-2 text-4xl sm:text-6xl">Pedido confirmado</h1>
          <p className="mt-4 text-ink-soft">
            {order.count} {order.count === 1 ? "item" : "itens"} · {brl(amount)}. Enviamos os detalhes para {email}.
          </p>

          {order.pay === "pix" ? (
            <div className="mt-10 rounded-3xl bg-white p-8">
              <p className="font-semibold">Pague com PIX para liberar o envio</p>
              <div className="mt-6 flex justify-center">
                <FakeQr seed={order.number} />
              </div>
              <p className="mt-2 text-xs text-ink-soft">QR Code de exemplo — ambiente de demonstração.</p>
              <div className="mt-6 flex items-center gap-2 rounded-2xl bg-studio p-3">
                <code className="flex-1 truncate text-left font-mono text-xs">{pixCode}</code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(pixCode);
                    toast({ title: "Código PIX copiado" });
                  }}
                  className={btn.small}
                >
                  <Copy aria-hidden className="size-4" /> Copiar
                </button>
              </div>
            </div>
          ) : order.pay === "boleto" ? (
            <div className="mt-10 rounded-3xl bg-white p-8 text-left">
              <p className="font-semibold">Boleto gerado (exemplo)</p>
              <code className="mt-3 block break-all font-mono text-sm">34191.79001 01043.510047 91020.150008 1 {String(Math.round(amount * 100)).padStart(10, "0")}</code>
              <p className="mt-3 text-sm text-ink-soft">Vence em 3 dias úteis. O pedido é enviado após a compensação.</p>
            </div>
          ) : (
            <p className="mt-10 rounded-3xl bg-white p-8 font-semibold">Pagamento aprovado no cartão (simulado).</p>
          )}

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/" className={btn.primary}>
              Voltar para a loja
            </Link>
            <Link href="/conta" className={btn.secondary}>
              Minha conta
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!cart.length) {
    return (
      <div className="container-site">
        <EmptyState
          icon={<ShoppingBag aria-hidden className="size-7" />}
          title="Sua sacola está vazia"
          text="Adicione peças para finalizar a compra."
          action={
            <Link href="/categoria/novidades" className={btn.primary}>
              Ver novidades
            </Link>
          }
        />
      </div>
    );
  }

  const errCount = Object.keys(errors).length;
  const field = (k: keyof Fields, label: string, props: Record<string, unknown> = {}, span = "sm:col-span-6") => (
    <label className={`block ${span}`}>
      <span className="mb-1.5 block text-sm">{label}</span>
      <input
        id={`f-${k}`}
        value={k === "email" ? email : k === "nome" ? nome : f[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `e-${k}` : undefined}
        className={`h-12 w-full rounded-2xl border bg-white px-4 outline-none focus:border-ink ${errors[k] ? "border-sale" : "border-line"}`}
        {...props}
      />
      {errors[k] ? (
        <span id={`e-${k}`} className="mt-1 block text-xs text-sale">
          {errors[k]}
        </span>
      ) : null}
    </label>
  );

  const step = (n: number, title: string, children: ReactNode) => (
    <section className="rounded-3xl bg-white p-6 sm:p-8" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="mb-6 flex items-center gap-3">
        <span className="grid size-8 place-items-center rounded-full bg-ink font-mono text-sm text-white">{n}</span>
        <span className="display text-xl">{title}</span>
      </h2>
      {children}
    </section>
  );

  const inst = installments(t.total);

  return (
    <div className="container-site py-6">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="display text-4xl sm:text-5xl">Checkout</h1>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <Lock aria-hidden className="size-4" /> Ambiente seguro
        </p>
      </div>
      <form onSubmit={submit} noValidate className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {errCount ? (
            <p role="alert" className="rounded-2xl border border-sale bg-white p-4 text-sm text-sale">
              Confira {errCount} {errCount === 1 ? "campo" : "campos"} destacados abaixo.
            </p>
          ) : null}

          {step(
            1,
            "Identificação",
            <div className="grid gap-4 sm:grid-cols-12">
              {field("email", "E-mail", { type: "email", autoComplete: "email" }, "sm:col-span-12")}
              {field("nome", "Nome completo", { autoComplete: "name" }, "sm:col-span-12")}
              {field("cpf", "CPF", { inputMode: "numeric", placeholder: "000.000.000-00" })}
              {field("tel", "Celular", { inputMode: "tel", autoComplete: "tel-national", placeholder: "(00) 00000-0000" })}
            </div>,
          )}

          {step(
            2,
            "Entrega",
            <div className="grid gap-4 sm:grid-cols-12">
              {field("cep", "CEP", { inputMode: "numeric", autoComplete: "postal-code", placeholder: "00000-000" }, "sm:col-span-4")}
              {field("rua", "Endereço", { autoComplete: "address-line1" }, "sm:col-span-8")}
              {field("numero", "Número", { inputMode: "numeric" }, "sm:col-span-3")}
              {field("compl", "Complemento (opcional)", { autoComplete: "address-line2" }, "sm:col-span-9")}
              {field("bairro", "Bairro", {}, "sm:col-span-5")}
              {field("cidade", "Cidade", { autoComplete: "address-level2" }, "sm:col-span-5")}
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm">UF</span>
                <select id="f-uf" value={f.uf} onChange={set("uf")} className="h-12 w-full rounded-2xl border border-line bg-white px-3 outline-none focus:border-ink">
                  {UFS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
              <fieldset className="sm:col-span-12" id="f-frete" tabIndex={-1}>
                <legend className="mb-2 text-sm">Forma de entrega</legend>
                {options ? (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {options.map((o) => {
                      const price = o.id === "pac" && t.subtotal >= rules.freeShippingFrom ? 0 : o.price;
                      return (
                        <label key={o.id} className={`flex cursor-pointer flex-col rounded-2xl border p-4 transition-colors ${shipping?.option.id === o.id ? "border-ink bg-paper" : "border-line hover:border-ink"}`}>
                          <input type="radio" name="frete" className="sr-only" checked={shipping?.option.id === o.id} onChange={() => setShipping({ cep: f.cep || shipping?.cep || "", option: o })} />
                          <span className="font-semibold">{o.name}</span>
                          <span className="text-xs text-ink-soft">{o.eta}</span>
                          <span className={`mt-2 font-mono text-sm ${price === 0 ? "text-ok" : ""}`}>{price === 0 ? "Grátis" : brl(price)}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-ink-soft">Digite o CEP para ver as opções.</p>
                )}
                {errors.frete ? <p className="mt-1 text-xs text-sale">{errors.frete}</p> : null}
              </fieldset>
            </div>,
          )}

          {step(
            3,
            "Pagamento",
            <>
              <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["pix", "PIX", QrCode, "5% OFF"],
                    ["cartao", "Cartão", CreditCard, `até ${inst.count}x`],
                    ["boleto", "Boleto", FileText, "à vista"],
                  ] as const
                ).map(([id, label, Icon, hint]) => (
                  <label key={id} className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border p-4 text-center transition-colors ${pay === id ? "border-ink bg-paper" : "border-line hover:border-ink"}`}>
                    <input type="radio" name="pagamento" className="sr-only" checked={pay === id} onChange={() => setPay(id)} />
                    <Icon aria-hidden className="size-5" />
                    <span className="font-semibold">{label}</span>
                    <span className="font-mono text-[11px] text-ink-soft">{hint}</span>
                  </label>
                ))}
              </div>
              <div className="mt-6">
                {pay === "pix" ? (
                  <p className="text-sm text-ink-soft">
                    O QR Code aparece depois de finalizar. Total no PIX: <strong className="text-ink">{brl(t.pix)}</strong>. Aprovação na hora.
                  </p>
                ) : pay === "boleto" ? (
                  <p className="text-sm text-ink-soft">O boleto vence em 3 dias úteis. O envio acontece após a compensação (até 2 dias úteis).</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-12">
                    <p className="rounded-2xl bg-studio p-3 text-xs text-ink-soft sm:col-span-12">Ambiente de demonstração: não digite dados reais de cartão. Use 4111 1111 1111 1111.</p>
                    {field("cartao", "Número do cartão", { inputMode: "numeric", autoComplete: "off", placeholder: "0000 0000 0000 0000" }, "sm:col-span-12")}
                    {field("titular", "Nome impresso no cartão", { autoComplete: "off" }, "sm:col-span-12")}
                    {field("validade", "Validade", { inputMode: "numeric", autoComplete: "off", placeholder: "MM/AA" }, "sm:col-span-4")}
                    {field("cvv", "CVV", { inputMode: "numeric", autoComplete: "off", placeholder: "123" }, "sm:col-span-3")}
                    <label className="block sm:col-span-5">
                      <span className="mb-1.5 block text-sm">Parcelas</span>
                      <select value={f.parcelas} onChange={set("parcelas")} className="h-12 w-full rounded-2xl border border-line bg-white px-3 outline-none focus:border-ink">
                        {Array.from({ length: inst.count }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n}x de {brl(t.total / n)} sem juros
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            </>,
          )}
        </div>

        <aside className="lg:col-span-5" aria-label="Resumo do pedido">
          <div className="space-y-5 rounded-3xl bg-white p-6 lg:sticky lg:top-36">
            <h2 className="display text-2xl">Resumo</h2>
            <ul className="max-h-72 space-y-3 overflow-y-auto">
              {cart.map((it) => {
                const p = getProductById(it.productId);
                if (!p) return null;
                return (
                  <li key={it.key} className="flex items-center gap-3">
                    <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-studio">
                      <Image src={p.images[0]} alt="" fill sizes="48px" className="object-cover mix-blend-multiply" />
                      <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink font-mono text-[10px] text-white">{it.qty}</span>
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block truncate">{p.name}</span>
                      <span className="text-xs text-ink-soft">
                        {it.color} — {it.size}
                      </span>
                    </span>
                    <span className="text-sm">{brl(p.price * it.qty)}</span>
                  </li>
                );
              })}
            </ul>
            <CouponField subtotal={t.subtotal} />
            <TotalsTable t={t} />
            <button className={`${btn.primary} w-full`}>
              <Lock aria-hidden className="size-4" />
              {pay === "pix" ? `Pagar ${brl(t.pix)} com PIX` : pay === "boleto" ? "Gerar boleto" : "Finalizar compra"}
            </button>
            <p className="text-center text-xs text-ink-soft">Ao finalizar, você concorda com os Termos de uso e a Política de privacidade.</p>
          </div>
        </aside>
      </form>
    </div>
  );
}
