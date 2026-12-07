"use client";

import { Heart, MapPin, Package, User } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { btn, Breadcrumbs } from "@/components/ui/bits";
import { useShop, useShopHydrated, useUi } from "@/lib/store";

const input = "h-12 w-full rounded-2xl border border-line bg-white px-4 outline-none focus:border-ink";

export function AccountView() {
  const hydrated = useShopHydrated();
  const user = useShop((s) => s.user);
  const signIn = useShop((s) => s.signIn);
  const signOut = useShop((s) => s.signOut);
  const favCount = useShop((s) => s.favorites.length);
  const toast = useUi((s) => s.toast);
  const [tab, setTab] = useState<"entrar" | "criar">("entrar");
  const [error, setError] = useState("");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim() || email.split("@")[0];
    const pass = String(data.get("password") ?? "");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Digite um e-mail válido.");
    if (pass.length < 6) return setError("A senha precisa ter pelo menos 6 caracteres.");
    setError("");
    signIn({ name, email }); // a senha NÃO é guardada: login simulado
    toast({ title: tab === "criar" ? "Conta criada" : `Olá, ${name}!` });
  };

  if (!hydrated) return <div className="container-site min-h-[60vh]" aria-busy="true" />;

  if (user) {
    const cards = [
      { Icon: Package, title: "Meus pedidos", text: "Você ainda não fez pedidos.", href: "/categoria/novidades", cta: "Começar a comprar" },
      { Icon: Heart, title: "Favoritos", text: `${favCount} ${favCount === 1 ? "peça salva" : "peças salvas"}.`, href: "/favoritos", cta: "Ver favoritos" },
      { Icon: MapPin, title: "Endereços", text: "Nenhum endereço salvo.", href: "/checkout", cta: "Adicionar no checkout" },
      { Icon: User, title: "Dados pessoais", text: user.email, href: "/conta", cta: "Editar (em breve)" },
    ];
    return (
      <div className="container-site">
        <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Minha conta" }]} />
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <h1 className="display text-4xl sm:text-6xl">Olá, {user.name}</h1>
          <button type="button" onClick={signOut} className={btn.secondary}>
            Sair
          </button>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ Icon, title, text, href, cta }) => (
            <li key={title} className="flex flex-col rounded-3xl bg-white p-6">
              <Icon aria-hidden className="size-6" strokeWidth={1.5} />
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-1 flex-1 text-sm text-ink-soft">{text}</p>
              <Link href={href} className="mt-4 text-sm font-semibold underline underline-offset-4">
                {cta}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="container-site">
      <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Minha conta" }]} />
      <div className="mx-auto max-w-md py-6">
        <h1 className="display mb-8 text-4xl">{tab === "entrar" ? "Entrar" : "Criar conta"}</h1>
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
              className={`h-10 rounded-full text-sm font-semibold transition-colors ${tab === t ? "bg-white shadow-sm" : "text-ink-soft"}`}
            >
              {t === "entrar" ? "Já tenho conta" : "Sou novo aqui"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {tab === "criar" ? (
            <label className="block">
              <span className="mb-1.5 block text-sm">Nome</span>
              <input name="name" autoComplete="name" className={input} />
            </label>
          ) : null}
          <label className="block">
            <span className="mb-1.5 block text-sm">E-mail</span>
            <input name="email" type="email" autoComplete="email" className={input} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm">Senha</span>
            <input name="password" type="password" autoComplete={tab === "criar" ? "new-password" : "current-password"} className={input} />
          </label>
          <p className="min-h-5 text-sm text-sale" aria-live="polite">
            {error}
          </p>
          <button className={`${btn.primary} w-full`}>{tab === "entrar" ? "Entrar" : "Criar conta"}</button>
          <p className="rounded-2xl bg-studio p-4 text-sm text-ink-soft">Login simulado: nada sai do seu navegador e a senha não é guardada. A autenticação real chega com o backend.</p>
        </form>
      </div>
    </div>
  );
}
