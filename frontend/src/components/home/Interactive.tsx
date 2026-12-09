"use client";

import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { isEmail } from "@/lib/validators";
import { ProductRail } from "@/components/product/ProductRail";
import { btn } from "@/components/ui/bits";
import { editorial } from "@/data/categories";
import { getAllProducts, getBestSellers, getFlashSale } from "@/lib/catalog";
import { useNow } from "@/lib/hooks";
import { recommend } from "@/lib/recommend";
import { useShop, useShopHydrated, useUi } from "@/lib/store";

/* Seções interativas da home (componentes de cliente). */

export function ForYou() {
  const hydrated = useShopHydrated();
  const favorites = useShop((s) => s.favorites);
  const recent = useShop((s) => s.recent);
  const cart = useShop((s) => s.cart);
  const recs = hydrated ? recommend(getAllProducts(), { favorites, recent, cart: cart.map((c) => c.productId) }) : [];
  const personal = recs.length >= 4;
  return (
    <ProductRail
      title="Baseado no seu gosto"
      kicker={personal ? "Pelo que você curtiu e visitou" : "Favorite peças e a gente aprende seu estilo"}
      products={personal ? recs : getBestSellers(12).slice(4)}
    />
  );
}

function endOfDay(now: number) {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function FlashSale() {
  const now = useNow();
  const left = now ? Math.max(0, endOfDay(now) - now) : 0;
  const parts = [Math.floor(left / 3.6e6), Math.floor((left % 3.6e6) / 6e4), Math.floor((left % 6e4) / 1000)];
  const clock = now ? parts.map((n) => String(n).padStart(2, "0")) : ["--", "--", "--"];

  return (
    <section aria-label="Promoção relâmpago" className="on-dark bg-ink py-16 text-white">
      <ProductRail
        dark
        title="Promoção relâmpago"
        kicker="Preços especiais só hoje"
        products={getFlashSale(10)}
        href="/categoria/promocoes"
        extra={
          <p className="mr-2 flex items-center gap-1 font-mono text-lg" aria-label={`Termina em ${clock.join(":")}`}>
            {clock.map((c, k) => (
              <span key={k} className="flex items-center gap-1">
                {k > 0 ? <span className="text-white/50">:</span> : null}
                <span className="rounded-md bg-white/10 px-2 py-1 tabular-nums">{c}</span>
              </span>
            ))}
          </p>
        }
      />
    </section>
  );
}

/** Inscrição na lista (API /newsletter). */
function useEmailForm(onDone: () => void) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) return setError("Digite um e-mail válido.");
    setError("");
    setBusy(true);
    try {
      await api("/newsletter", { body: { email } });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível inscrever.");
    } finally {
      setBusy(false);
    }
  };
  return { email, setEmail, error, submit, busy };
}

export function DropTeaser() {
  const toast = useUi((s) => s.toast);
  const [done, setDone] = useState(false);
  const f = useEmailForm(() => {
    setDone(true);
    toast({ title: "Pronto! Vamos te avisar.", description: `${editorial.drop.code} chega em ${editorial.drop.date}` });
  });

  return (
    <section aria-label="Próximo drop" className="container-site">
      <div className="relative grid overflow-hidden rounded-3xl bg-gradient-to-b from-studio to-studio-deep lg:grid-cols-2">
        <div className="relative z-10 p-8 sm:p-12 lg:p-16">
          <p className="font-mono text-sm">{editorial.drop.code}</p>
          <h2 className="display mt-4 text-[clamp(3.5rem,9vw,7rem)] text-white lg:text-[clamp(4rem,6.5vw,6.5rem)] [text-shadow:0_1px_0_rgb(0_0_0/0.06)]">
            Em <br />
            breve
          </h2>
          <p className="mt-5 max-w-sm text-lg">Peças limitadas, sem reposição. Seja avisado antes de todo mundo.</p>
          <p className="mt-2 font-mono text-sm text-ink-soft">{editorial.drop.date}</p>
          {done ? (
            <p className="mt-8 inline-flex items-center gap-2 font-semibold">
              <Check aria-hidden className="size-5 text-ok" /> Você está na lista.
            </p>
          ) : (
            <form onSubmit={f.submit} className="mt-8 flex max-w-md flex-col gap-2 sm:flex-row" noValidate>
              <label htmlFor="drop-email" className="sr-only">
                Seu e-mail
              </label>
              <input
                id="drop-email"
                type="email"
                autoComplete="email"
                value={f.email}
                onChange={(e) => f.setEmail(e.target.value)}
                placeholder="seu@email.com"
                aria-invalid={!!f.error}
                aria-describedby="drop-err"
                className="h-12 rounded-full border border-line bg-white px-5 outline-none focus:border-ink sm:flex-1"
              />
              <button className={`${btn.primary} shrink-0 whitespace-nowrap`} disabled={f.busy}>{f.busy ? "Enviando…" : "Avise-me"}</button>
            </form>
          )}
          <p id="drop-err" className="mt-2 text-sm text-sale" aria-live="polite">
            {f.error}
          </p>
        </div>
        {/* Silhueta "em breve": a peça ainda coberta — sombra escura da camiseta com um brilho
            passando de tempos em tempos, como um tecido sob a luz antes da revelação. */}
        <div className="relative grid min-h-80 place-items-center p-10 lg:min-h-full">
          <div aria-hidden className="relative aspect-[293/429] w-[min(70%,22rem)] animate-float">
            <div
              className="absolute inset-0 animate-sheen"
              style={{
                maskImage: "url(/products/tee-off-white.webp)",
                WebkitMaskImage: "url(/products/tee-off-white.webp)",
                maskSize: "contain",
                WebkitMaskSize: "contain",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
                maskPosition: "center",
                WebkitMaskPosition: "center",
                backgroundImage:
                  "linear-gradient(110deg, transparent 38%, color-mix(in srgb, var(--color-white) 26%, transparent) 50%, transparent 62%), linear-gradient(170deg, var(--color-ink-soft), var(--color-ink) 70%)",
                backgroundSize: "250% 100%, 100% 100%",
                backgroundRepeat: "no-repeat",
              }}
            />
            <span className="absolute inset-x-0 top-[44%] text-center font-mono text-xs tracking-[0.3em] text-white/70">{editorial.drop.code}</span>
          </div>
          <span aria-hidden className="absolute bottom-10 h-5 w-[40%] rounded-[50%] bg-ink/20 blur-md" />
        </div>
      </div>
    </section>
  );
}

export function Newsletter() {
  const toast = useUi((s) => s.toast);
  const [done, setDone] = useState(false);
  const f = useEmailForm(() => {
    setDone(true);
    toast({ title: "Cupom liberado: BEMVINDO10", description: "10% OFF na primeira compra" });
  });

  return (
    <section aria-label="Newsletter" className="container-site">
      <div className="flex flex-col items-start gap-8 border-y border-ink py-12 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="display text-4xl sm:text-5xl">10% OFF na primeira compra</h2>
          <p className="mt-3 max-w-md text-ink-soft">Receba lançamentos e drops antes. Sem spam: no máximo um e-mail por semana.</p>
        </div>
        {done ? (
          <div className="rounded-2xl bg-white p-5">
            <p className="text-sm text-ink-soft">Seu cupom</p>
            <p className="font-mono text-2xl font-semibold">BEMVINDO10</p>
          </div>
        ) : (
          <form onSubmit={f.submit} className="w-full max-w-md" noValidate>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="nl-email" className="sr-only">
                Seu e-mail
              </label>
              <input
                id="nl-email"
                type="email"
                autoComplete="email"
                value={f.email}
                onChange={(e) => f.setEmail(e.target.value)}
                placeholder="seu@email.com"
                aria-invalid={!!f.error}
                aria-describedby="nl-err nl-legal"
                className="h-12 rounded-full border border-line bg-white px-5 outline-none focus:border-ink sm:flex-1"
              />
              <button className={btn.primary} disabled={f.busy}>{f.busy ? "Enviando…" : "Quero o cupom"}</button>
            </div>
            <p id="nl-err" className="mt-2 text-sm text-sale" aria-live="polite">
              {f.error}
            </p>
            <p id="nl-legal" className="mt-1 text-xs text-ink-soft">
              Ao se inscrever, você concorda com a nossa Política de Privacidade (LGPD).
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
