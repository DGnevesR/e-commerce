"use client";

import { Heart, Loader2, LogOut, Package, Ruler } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { btn, Breadcrumbs } from "@/components/ui/bits";
import { api, type ApiOrder, type ApiUser } from "@/lib/api";
import { recommendedSize } from "@/lib/body";
import { brl } from "@/lib/pricing";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import { isEmail } from "@/lib/validators";

const input = "h-12 w-full rounded-2xl border border-line bg-white px-4 outline-none transition-colors focus:border-ink aria-[invalid=true]:border-sale";
const STATUS: Record<string, string> = { pago: "Pago", "aguardando pagamento": "Aguardando pagamento", enviado: "Enviado", entregue: "Entregue" };

export function AccountView() {
  const hydrated = useShopHydrated();
  const user = useShop((s) => s.user);
  const body = useShop((s) => s.body);
  const signIn = useShop((s) => s.signIn);
  const signOut = useShop((s) => s.signOut);
  const favCount = useShop((s) => s.favorites.length);
  const toast = useUi((s) => s.toast);
  const [tab, setTab] = useState<"entrar" | "criar">("entrar");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    api<{ orders: ApiOrder[] }>("/orders")
      .then((r) => alive && setOrders(r.orders))
      .catch(() => alive && setOrders([]));
    return () => {
      alive = false;
    };
  }, [user]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (!isEmail(email)) return setError("Digite um e-mail válido.");
    if (tab === "criar" && name.length < 2) return setError("Digite seu nome.");
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    setError("");
    setBusy(true);
    try {
      const res = await api<{ user: ApiUser }>(tab === "criar" ? "/auth/register" : "/auth/login", { body: tab === "criar" ? { name, email, password } : { email, password } });
      signIn({ name: res.user.name, email: res.user.email });
      toast({ title: tab === "criar" ? "Conta criada" : `Olá, ${res.user.name.split(" ")[0]}!` });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    signOut();
    setOrders(null);
  };

  if (!hydrated) return <div className="container-site min-h-[60vh]" aria-busy="true" />;

  if (user) {
    return (
      <div className="container-site">
        <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Minha conta" }]} />
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-ink-soft">{user.email}</p>
            <h1 className="display mt-2 text-4xl sm:text-6xl">Olá, {user.name.split(" ")[0]}</h1>
          </div>
          <button type="button" onClick={logout} className={btn.secondary}>
            <LogOut aria-hidden className="size-4" /> Sair
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <section aria-labelledby="pedidos" className="lg:col-span-8">
            <h2 id="pedidos" className="display mb-4 flex items-center gap-2 text-2xl">
              <Package aria-hidden className="size-5" /> Meus pedidos
            </h2>
            {orders === null ? (
              <ul className="space-y-3" aria-busy="true">
                {[0, 1].map((i) => (
                  <li key={i} className="skeleton h-28 rounded-3xl" />
                ))}
              </ul>
            ) : orders.length ? (
              <ul className="space-y-3">
                {orders.map((o, i) => (
                  <motion.li key={o.number} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-3xl bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-sm font-semibold">{o.number}</p>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${o.status === "pago" ? "bg-ok/10 text-ok" : "bg-studio"}`}>{STATUS[o.status] ?? o.status}</span>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {new Date(o.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })} · {o.payment.method === "pix" ? "PIX" : o.payment.method === "boleto" ? "Boleto" : "Cartão"} · <strong className="text-ink">{brl(o.total)}</strong>
                    </p>
                    <ul className="mt-3 flex gap-2">
                      {o.items.map((it) => (
                        <li key={`${it.productId}-${it.size}-${it.color}`} className="relative size-16 overflow-hidden rounded-xl bg-studio" title={`${it.name} · ${it.color} · ${it.size}`}>
                          <Image src={it.image} alt={it.name} fill sizes="64px" className={it.image.startsWith("/") ? "object-contain p-1" : "object-cover mix-blend-multiply"} />
                          {it.qty > 1 ? <span className="absolute bottom-0.5 right-0.5 rounded-full bg-ink px-1.5 font-mono text-[10px] text-white">{it.qty}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </motion.li>
                ))}
              </ul>
            ) : (
              <div className="rounded-3xl bg-white p-8 text-center">
                <p className="text-ink-soft">Você ainda não fez pedidos.</p>
                <Link href="/categoria/drop-001" className={`${btn.primary} mt-4`}>
                  Conhecer o Drop 001
                </Link>
              </div>
            )}
          </section>

          <aside className="space-y-4 lg:col-span-4">
            <Link href="/favoritos" className="flex items-center gap-4 rounded-3xl bg-white p-5 transition-colors hover:bg-studio">
              <Heart aria-hidden className="size-6" strokeWidth={1.5} />
              <span className="flex-1">
                <strong className="block">Favoritos</strong>
                <span className="text-sm text-ink-soft">
                  {favCount} {favCount === 1 ? "peça salva" : "peças salvas"} na conta
                </span>
              </span>
            </Link>
            <Link href="/monte-seu-look" className="flex items-center gap-4 rounded-3xl bg-ink p-5 text-white on-dark">
              <Ruler aria-hidden className="size-6" strokeWidth={1.5} />
              <span className="flex-1">
                <strong className="block">Suas medidas</strong>
                <span className="text-sm text-white/70">
                  {body ? `${body.height} cm · ${body.weight} kg · sugerido ${recommendedSize(body, "top")}/${recommendedSize(body, "bottom")}` : "Descubra seu tamanho no provador 3D"}
                </span>
              </span>
            </Link>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="container-site">
      <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Minha conta" }]} />
      <div className="mx-auto max-w-md py-6">
        <AnimatePresence mode="wait">
          <motion.h1 key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="display mb-8 text-4xl">
            {tab === "entrar" ? "Entrar" : "Criar conta"}
          </motion.h1>
        </AnimatePresence>
        <div role="tablist" aria-label="Acesso" className="mb-6 grid grid-cols-2 rounded-full bg-studio p-1">
          {(["entrar", "criar"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => {
                setTab(t);
                setError("");
              }}
              className="relative h-10 rounded-full text-sm font-semibold"
            >
              {tab === t ? <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-full bg-white shadow-sm" /> : null}
              <span className={`relative ${tab === t ? "" : "text-ink-soft"}`}>{t === "entrar" ? "Já tenho conta" : "Sou novo aqui"}</span>
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <AnimatePresence initial={false}>
            {tab === "criar" ? (
              <motion.label key="name" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="block overflow-hidden">
                <span className="mb-1.5 block text-sm">Nome completo</span>
                <input name="name" autoComplete="name" className={input} />
              </motion.label>
            ) : null}
          </AnimatePresence>
          <label className="block">
            <span className="mb-1.5 block text-sm">E-mail</span>
            <input name="email" type="email" autoComplete="email" aria-invalid={!!error && error.includes("mail")} className={input} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm">Senha</span>
            <input name="password" type="password" autoComplete={tab === "criar" ? "new-password" : "current-password"} minLength={8} className={input} />
            {tab === "criar" ? <span className="mt-1 block text-xs text-ink-soft">Mínimo de 8 caracteres.</span> : null}
          </label>
          <p className="min-h-5 text-sm text-sale" aria-live="polite">
            {error}
          </p>
          <button className={`${btn.primary} w-full`} disabled={busy}>
            {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {tab === "entrar" ? "Entrar" : "Criar conta"}
          </button>
          <p className="text-center text-xs text-ink-soft">Senha guardada com hash (scrypt) e sessão em cookie seguro. Sacola e favoritos ficam salvos na conta.</p>
        </form>
      </div>
    </div>
  );
}
