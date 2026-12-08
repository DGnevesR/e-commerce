"use client";

import { Check, Copy, CreditCard, FileText, Loader2, Lock, QrCode, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CouponField, TotalsTable } from "@/components/cart/OrderSummary";
import { btn, EmptyState } from "@/components/ui/bits";
import { rules } from "@/data/site";
import { api, type ApiOrder } from "@/lib/api";
import { getProductById, imagesFor } from "@/lib/catalog";
import { maskCard, maskCep, maskCpf, maskExpiry, maskPhone } from "@/lib/masks";
import { brl, computeTotals, installments } from "@/lib/pricing";
import { isValidCep, onlyDigits, quoteShipping } from "@/lib/shipping";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import { isEmail, isValidCpf } from "@/lib/validators";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
type Pay = "pix" | "cartao" | "boleto";
type Key = "email" | "nome" | "cpf" | "tel" | "cep" | "rua" | "numero" | "compl" | "bairro" | "cidade" | "uf" | "cartao" | "titular" | "validade" | "cvv" | "parcelas";
type Fields = Record<Key, string>;
const EMPTY: Fields = { email: "", nome: "", cpf: "", tel: "", cep: "", rua: "", numero: "", compl: "", bairro: "", cidade: "", uf: "SP", cartao: "", titular: "", validade: "", cvv: "", parcelas: "1" };
const MASKS: Partial<Record<Key, (v: string) => string>> = { cpf: maskCpf, tel: maskPhone, cep: maskCep, cartao: maskCard, validade: maskExpiry, cvv: (v) => onlyDigits(v).slice(0, 4) };

/** Bandeira pelo início do número (só para exibir; nada de cartão vai ao servidor). */
function cardBrand(num: string) {
  const d = onlyDigits(num);
  if (/^4/.test(d)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(d)) return "Mastercard";
  if (/^3[47]/.test(d)) return "Amex";
  if (/^(4011|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(d)) return "Elo";
  return d.length ? "Cartão" : "";
}

/** Luhn: confere se o número do cartão é plausível. */
function luhn(num: string) {
  const d = onlyDigits(num);
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return d.length >= 13 && sum % 10 === 0;
}

function validate(f: Fields, pay: Pay, hasShipping: boolean) {
  const e: Partial<Record<Key | "frete", string>> = {};
  if (!isEmail(f.email)) e.email = "E-mail inválido";
  if (f.nome.trim().split(/\s+/).length < 2) e.nome = "Digite nome e sobrenome";
  if (!isValidCpf(f.cpf)) e.cpf = "CPF inválido";
  if (onlyDigits(f.tel).length < 10) e.tel = "Telefone com DDD";
  if (!isValidCep(f.cep)) e.cep = "CEP com 8 números";
  for (const k of ["rua", "numero", "bairro", "cidade"] as const) if (!f[k].trim()) e[k] = "Obrigatório";
  if (!hasShipping) e.frete = "Escolha uma forma de entrega";
  if (pay === "cartao") {
    if (!luhn(f.cartao)) e.cartao = "Número de cartão inválido";
    if (!f.titular.trim()) e.titular = "Como está no cartão";
    const [mm, yy] = f.validade.split("/").map(Number);
    const now = new Date();
    if (!mm || mm > 12 || !yy || 2000 + yy < now.getFullYear() || (2000 + yy === now.getFullYear() && mm < now.getMonth() + 1)) e.validade = "Validade inválida";
    if (f.cvv.length < 3) e.cvv = "3 ou 4 números";
  }
  return e;
}

function PixQr({ payload }: { payload: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    void QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0d0d0d", light: "#ffffff" } }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
    };
  }, [payload]);
  return <div role="img" aria-label="QR Code PIX" className="size-56 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(until).getTime() - Date.now()));
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [until]);
  if (left === null) return null;
  const m = Math.floor(left / 6e4);
  const s = Math.floor((left % 6e4) / 1000);
  return <span className="font-mono">{left ? `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : "expirado"}</span>;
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
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cepState, setCepState] = useState<"idle" | "loading" | "ok" | "fail">("idle");
  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [cepAsked, setCepAsked] = useState("");

  const t = computeTotals(cart, getProductById, coupon, shipping?.option ?? null);
  const options = isValidCep(f.cep) ? quoteShipping(f.cep) : shipping ? quoteShipping(shipping.cep) : null;
  const email = f.email || user?.email || "";
  const nome = f.nome || user?.name || "";
  const inst = installments(t.total);

  const lookupCep = async (cep: string) => {
    if (cepAsked === cep) return;
    setCepAsked(cep);
    setCepState("loading");
    try {
      const a = await api<{ street: string; district: string; city: string; uf: string }>(`/cep/${onlyDigits(cep)}`);
      setF((prev) => ({ ...prev, rua: prev.rua || a.street, bairro: prev.bairro || a.district, cidade: prev.cidade || a.city, uf: a.uf || prev.uf }));
      setCepState("ok");
    } catch {
      setCepState("fail");
    }
  };

  const set = (k: Key) => (e: { target: { value: string } }) => {
    const v = MASKS[k] ? MASKS[k](e.target.value) : e.target.value;
    setF((prev) => ({ ...prev, [k]: v }));
    if (k === "cep" && isValidCep(v)) {
      setShipping({ cep: v, option: shipping?.option ?? quoteShipping(v)[0] });
      void lookupCep(v);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const filled = { ...f, email, nome };
    const errs = validate(filled, pay, !!shipping);
    setErrors(errs);
    setServerError("");
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const created = await api<ApiOrder>("/orders", {
        body: {
          items: cart.map(({ productId, color, size, qty }) => ({ productId, color, size, qty })),
          customer: { name: nome, email, cpf: f.cpf, phone: f.tel },
          address: { cep: f.cep, street: f.rua, number: f.numero, complement: f.compl || undefined, district: f.bairro, city: f.cidade, uf: f.uf },
          shippingId: shipping!.option.id,
          coupon,
          payment: pay === "cartao" ? { method: "cartao", installments: Number(f.parcelas), last4: onlyDigits(f.cartao).slice(-4), brand: cardBrand(f.cartao) } : { method: pay },
        },
      });
      setOrder(created);
      clearCart();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Não foi possível finalizar.");
    } finally {
      setBusy(false);
    }
  };

  if (!hydrated) return <div className="container-site min-h-[70vh]" aria-busy="true" />;

  if (order) {
    const pm = order.payment;
    return (
      <div className="container-site py-12">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", bounce: 0, duration: 0.5 }} className="mx-auto max-w-2xl text-center">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.15 }} className="mx-auto mb-6 grid size-16 place-items-center rounded-full bg-ok text-white">
            <Check aria-hidden className="size-8" />
          </motion.div>
          <p className="font-mono text-sm text-ink-soft">Pedido {order.number}</p>
          <h1 className="display mt-2 text-4xl sm:text-6xl">{pm.method === "cartao" ? "Pagamento aprovado" : "Pedido recebido"}</h1>
          <p className="mt-4 text-ink-soft">
            {order.items.reduce((n, i) => n + i.qty, 0)} itens · {brl(order.total)}. Acompanhe em <Link href="/conta" className="underline">Minha conta</Link>.
          </p>

          {pm.method === "pix" ? (
            <div className="mt-10 rounded-3xl bg-white p-8">
              <p className="font-semibold">Pague com PIX para liberar o envio</p>
              <p className="mt-1 text-sm text-ink-soft">
                O código expira em <Countdown until={pm.expiresAt} />
              </p>
              <div className="mt-6 flex justify-center">
                <PixQr payload={pm.payload} />
              </div>
              <div className="mt-6 flex items-center gap-2 rounded-2xl bg-studio p-3">
                <code className="flex-1 truncate text-left font-mono text-xs">{pm.payload}</code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(pm.payload);
                    toast({ title: "Código PIX copiado" });
                  }}
                  className={btn.small}
                >
                  <Copy aria-hidden className="size-4" /> Copiar
                </button>
              </div>
              <p className="mt-3 text-xs text-ink-soft">BR Code válido com chave de exemplo — troque pela chave da loja/gateway antes de vender.</p>
            </div>
          ) : pm.method === "boleto" ? (
            <div className="mt-10 rounded-3xl bg-white p-8 text-left">
              <p className="font-semibold">Boleto gerado (exemplo)</p>
              <code className="mt-3 block break-all font-mono text-sm">{pm.line}</code>
              <p className="mt-3 text-sm text-ink-soft">Vence em {pm.dueDays} dias úteis. O pedido é enviado após a compensação.</p>
            </div>
          ) : (
            <p className="mt-10 rounded-3xl bg-white p-8">
              {pm.brand} final <span className="font-mono">{pm.last4}</span> · {pm.installments}x de {brl(order.total / pm.installments)} sem juros
            </p>
          )}

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/" className={btn.primary}>
              Voltar para a loja
            </Link>
            <Link href="/conta" className={btn.secondary}>
              Ver meus pedidos
            </Link>
          </div>
        </motion.div>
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
            <Link href="/categoria/drop-001" className={btn.primary}>
              Ver o Drop 001
            </Link>
          }
        />
      </div>
    );
  }

  const errCount = Object.keys(errors).length;
  const field = (k: Key, label: string, props: Record<string, unknown> = {}, span = "sm:col-span-6", hint?: ReactNode) => (
    <label className={`block ${span}`}>
      <span className="mb-1.5 flex items-center justify-between text-sm">
        {label}
        {hint}
      </span>
      <input
        id={`f-${k}`}
        value={k === "email" ? email : k === "nome" ? nome : f[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `e-${k}` : undefined}
        className={`h-12 w-full rounded-2xl border bg-white px-4 outline-none transition-colors focus:border-ink ${errors[k] ? "border-sale" : "border-line"}`}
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
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", bounce: 0, duration: 0.45, delay: n * 0.05 }} className="rounded-3xl bg-white p-6 sm:p-8" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="mb-6 flex items-center gap-3">
        <span className="grid size-8 place-items-center rounded-full bg-ink font-mono text-sm text-white">{n}</span>
        <span className="display text-xl">{title}</span>
      </h2>
      {children}
    </motion.section>
  );

  const cepHint =
    cepState === "loading" ? (
      <span className="flex items-center gap-1 text-xs text-ink-soft">
        <Loader2 aria-hidden className="size-3 animate-spin" /> buscando…
      </span>
    ) : cepState === "ok" ? (
      <span className="text-xs text-ok">endereço encontrado</span>
    ) : cepState === "fail" ? (
      <span className="text-xs text-ink-soft">preencha à mão</span>
    ) : null;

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
          <AnimatePresence>
            {errCount || serverError ? (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} role="alert" className="rounded-2xl border border-sale bg-white p-4 text-sm text-sale">
                {serverError || `Confira ${errCount} ${errCount === 1 ? "campo" : "campos"} destacados abaixo.`}
              </motion.p>
            ) : null}
          </AnimatePresence>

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
              {field("cep", "CEP", { inputMode: "numeric", autoComplete: "postal-code", placeholder: "00000-000" }, "sm:col-span-4", cepHint)}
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
                      const on = shipping?.option.id === o.id;
                      return (
                        <label key={o.id} className={`relative flex cursor-pointer flex-col rounded-2xl border p-4 transition-colors ${on ? "border-ink bg-paper" : "border-line hover:border-ink"}`}>
                          <input type="radio" name="frete" className="sr-only" checked={on} onChange={() => setShipping({ cep: f.cep || shipping?.cep || "", option: o })} />
                          {on ? <Check aria-hidden className="absolute right-3 top-3 size-4" /> : null}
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
                  <label key={id} className={`relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl border p-4 text-center transition-colors ${pay === id ? "border-ink bg-paper" : "border-line hover:border-ink"}`}>
                    <input type="radio" name="pagamento" className="sr-only" checked={pay === id} onChange={() => setPay(id)} />
                    <Icon aria-hidden className="size-5" />
                    <span className="font-semibold">{label}</span>
                    <span className="font-mono text-[11px] text-ink-soft">{hint}</span>
                  </label>
                ))}
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={pay} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="mt-6">
                  {pay === "pix" ? (
                    <p className="text-sm text-ink-soft">
                      O QR Code aparece ao finalizar e vale por 30 minutos. Total no PIX: <strong className="text-ink">{brl(t.pix)}</strong>.
                    </p>
                  ) : pay === "boleto" ? (
                    <p className="text-sm text-ink-soft">O boleto vence em 3 dias úteis. O envio acontece após a compensação (até 2 dias úteis).</p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-12">
                      <p className="rounded-2xl bg-studio p-3 text-xs text-ink-soft sm:col-span-12">Ambiente de demonstração: use o cartão de teste 4111 1111 1111 1111. Só a bandeira e os 4 últimos dígitos são enviados.</p>
                      {field("cartao", "Número do cartão", { inputMode: "numeric", autoComplete: "off", placeholder: "0000 0000 0000 0000" }, "sm:col-span-12", <span className="font-mono text-xs text-ink-soft">{cardBrand(f.cartao)}</span>)}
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
                </motion.div>
              </AnimatePresence>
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
                const img = imagesFor(p, it.color)[0];
                return (
                  <li key={it.key} className="flex items-center gap-3">
                    <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-studio">
                      <Image src={img} alt="" fill sizes="48px" className={img.startsWith("/") ? "object-contain p-0.5" : "object-cover mix-blend-multiply"} />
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
            <button className={`${btn.primary} w-full`} disabled={busy}>
              {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Lock aria-hidden className="size-4" />}
              {busy ? "Processando…" : pay === "pix" ? `Pagar ${brl(t.pix)} com PIX` : pay === "boleto" ? "Gerar boleto" : "Finalizar compra"}
            </button>
            <p className="text-center text-xs text-ink-soft">Ao finalizar, você concorda com os Termos de uso e a Política de privacidade.</p>
          </div>
        </aside>
      </form>
    </div>
  );
}
