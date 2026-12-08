"use client";

import { Check, CreditCard, RefreshCcw, Ruler } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { QtyStepper } from "@/components/cart/CartLines";
import { Modal } from "@/components/ui/Modal";
import { btn, SizeTable, Stars } from "@/components/ui/bits";
import type { SizeGuideKind } from "@/data/size-guide";
import { recommendedSize } from "@/lib/body";
import { imagesFor, primaryCollection } from "@/lib/catalog";
import { spring } from "@/lib/motion";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import type { Product } from "@/lib/types";
import { FavoriteButton } from "./FavoriteButton";
import { Price } from "./Price";
import { ShippingCalculator } from "./ShippingCalculator";

function guideKind(p: Product): SizeGuideKind | null {
  const first = p.sizes[0]?.label;
  if (first === "U") return null;
  return /^\d+$/.test(first) ? "calcado" : "roupa";
}

/** A peça se solta da foto principal da galeria; se ela não estiver na tela (celular), sai do botão. */
function liftFrom(button: HTMLElement | null) {
  const media = document.querySelector("[data-product-media]");
  const r = media?.getBoundingClientRect();
  if (media && r && r.bottom > 120 && r.top < window.innerHeight - 120) return media;
  if (!button) return null;
  const b = button.getBoundingClientRect();
  return new DOMRect(b.x + b.width / 2 - 48, b.y - 72, 96, 120);
}

export function PurchasePanel({ p, color, onColor }: { p: Product; color: string; onColor: (c: string) => void }) {
  const router = useRouter();
  const add = useShop((s) => s.addToCart);
  const hydrated = useShopHydrated();
  const body = useShop((s) => s.body);
  const addedToBag = useUi((s) => s.addedToBag);
  const single = p.sizes.length === 1 && p.sizes[0].stock > 0;
  const [size, setSize] = useState<string | null>(single ? p.sizes[0].label : null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const kind = guideKind(p);
  const cat = primaryCollection(p);
  const chosen = p.sizes.find((s) => s.label === size);
  const suggestion = kind === "roupa" && hydrated && body ? recommendedSize(body, p.type === "Calças" ? "bottom" : "top") : null;

  const commit = (from?: HTMLElement | null) => {
    if (!size) {
      setError("Escolha um tamanho para continuar.");
      return false;
    }
    add(p.id, color, size, qty);
    if (from !== undefined)
      addedToBag({
        title: "Adicionado à sacola",
        description: `${p.name} · ${color} · ${size}`,
        src: imagesFor(p, color)[0],
        from: liftFrom(from),
      });
    return true;
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
          {cat ? (
            <Link href={`/categoria/${cat.slug}`} className="hover:text-ink hover:underline">
              {cat.name}
            </Link>
          ) : null}
          <span className="font-mono text-xs">{p.sku}</span>
        </p>
        <h1 className="display mt-2 text-3xl sm:text-4xl xl:text-5xl">{p.name}</h1>
        <a href="#avaliacoes" className="mt-3 inline-flex items-center gap-2 text-sm">
          <Stars rating={p.rating} />
          <span className="font-mono">{p.rating.toFixed(1)}</span>
          <span className="text-ink-soft underline underline-offset-2">({p.reviewCount} avaliações)</span>
        </a>
      </div>

      <Price price={p.price} compareAt={p.compareAt} size="lg" />

      <fieldset>
        <legend className="mb-3 text-sm">
          Cor: <strong>{color}</strong>
        </legend>
        <div className="flex flex-wrap gap-2">
          {p.colors.map((c) => (
            <label key={c.name} className="cursor-pointer">
              <input type="radio" name="cor" value={c.name} checked={color === c.name} onChange={() => onColor(c.name)} className="peer sr-only" />
              <span
                title={c.name}
                className="block size-10 rounded-full border border-ink/15 ring-offset-2 transition-shadow peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-ink"
                style={{ background: c.hex }}
              />
              <span className="sr-only">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <div className="mb-3 flex items-center justify-between">
          <legend className="text-sm">
            Tamanho{size ? <>: <strong className="font-mono">{size}</strong></> : null}
          </legend>
          {kind ? (
            <button type="button" onClick={() => setGuideOpen(true)} className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4">
              <Ruler aria-hidden className="size-4" /> Guia de medidas
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {p.sizes.map((s) => (
            <label key={s.label} className={s.stock ? "cursor-pointer" : "cursor-not-allowed"}>
              <input
                type="radio"
                name="tamanho"
                value={s.label}
                disabled={!s.stock}
                checked={size === s.label}
                onChange={() => {
                  setSize(s.label);
                  setError("");
                }}
                className="peer sr-only"
              />
              <span className="press relative grid h-12 min-w-12 place-items-center rounded-full border border-line bg-white px-3 font-mono text-sm hover:border-ink peer-checked:border-ink peer-checked:text-white peer-disabled:bg-transparent peer-disabled:text-ink-soft/60 peer-disabled:line-through peer-disabled:hover:border-line peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
                {/* A seleção desliza de um tamanho para o outro (como um segmented control). */}
                {size === s.label ? <motion.span layoutId={`size-${p.id}`} transition={spring.snappy} className="absolute -inset-px rounded-full bg-ink" /> : null}
                <span className="relative">{s.label}</span>
                {suggestion === s.label ? <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-white bg-ok" aria-label="sugerido para você" /> : null}
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 min-h-5 text-sm" aria-live="polite">
          {error ? <span className="text-sale">{error}</span> : chosen && chosen.stock <= 2 ? <span className="text-sale">Restam só {chosen.stock} unidades neste tamanho</span> : null}
        </p>
        {kind === "roupa" ? (
          suggestion ? (
            <p className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-white p-3 text-sm">
              <span className="size-2 rounded-full bg-ok" aria-hidden />
              Sugerido para você: <strong className="font-mono">{suggestion}</strong>
              <span className="text-ink-soft">
                ({body!.height} cm · {body!.weight} kg)
              </span>
              <Link href="/monte-seu-look" className="ml-auto underline underline-offset-4">
                Ajustar
              </Link>
            </p>
          ) : (
            <Link href="/monte-seu-look" className="flex items-center justify-between rounded-2xl bg-white p-3 text-sm hover:bg-studio">
              <span>
                Não sabe seu tamanho? <strong>Descubra no provador virtual</strong>
              </span>
              <Ruler aria-hidden className="size-4" />
            </Link>
          )
        ) : null}
      </fieldset>

      {p.tryOn ? (
        <Link href="/monte-seu-look" className="group flex items-center gap-4 rounded-2xl bg-ink p-4 text-white on-dark">
          <span className="grid size-10 place-items-center rounded-full bg-white/10 font-mono text-xs">3D</span>
          <span className="flex-1 text-sm">
            <strong className="block">Prove no manequim 3D</strong>
            <span className="text-white/70">Veja essa peça no seu corpo, em todas as cores</span>
          </span>
          <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
        </Link>
      ) : null}

      <div className="flex items-center gap-3">
        <QtyStepper value={qty} onChange={(v) => setQty(Math.max(1, Math.min(10, v)))} label={p.name} />
        <button
          type="button"
          onClick={(e) => {
            commit(e.currentTarget);
          }}
          className={`${btn.primary} flex-1`}
        >
          Adicionar à sacola
        </button>
        <FavoriteButton productId={p.id} name={p.name} variant="outline" />
      </div>
      <button
        type="button"
        onClick={() => {
          if (commit()) router.push("/checkout");
        }}
        className={`${btn.secondary} -mt-3 w-full`}
      >
        Comprar agora
      </button>

      <ShippingCalculator subtotal={p.price * qty} />

      <ul className="space-y-2 text-sm">
        <li className="flex items-center gap-2">
          <RefreshCcw aria-hidden className="size-4" /> Primeira troca grátis em até 30 dias
        </li>
        <li className="flex items-center gap-2">
          <CreditCard aria-hidden className="size-4" /> Até 10x sem juros no cartão
        </li>
        <li className="flex items-center gap-2">
          <Check aria-hidden className="size-4" /> 5% OFF pagando no PIX
        </li>
      </ul>

      <div className="divide-y divide-line border-y border-line">
        <Accordion title="Descrição" open>
          <p>{p.description}</p>
        </Accordion>
        <Accordion title="Composição e cuidados">
          <p>{p.composition}</p>
          <p className="mt-2">{p.care}</p>
        </Accordion>
        <Accordion title="Trocas e devoluções">
          <p>
            A primeira troca é grátis em até 30 dias após o recebimento. Você também pode devolver em até 7 dias (direito de arrependimento). A peça precisa estar sem uso e com etiqueta.{" "}
            <Link href="/ajuda#trocas" className="underline">
              Saiba mais
            </Link>
          </p>
        </Accordion>
      </div>

      {kind ? (
        <Modal open={guideOpen} onClose={() => setGuideOpen(false)} title="Guia de medidas">
          <SizeTable kind={kind} />
          <p className="mt-4 text-sm text-ink-soft">Meça sobre o corpo, com a fita justa mas sem apertar. Entre dois tamanhos, prefira o maior para um caimento mais solto.</p>
        </Modal>
      ) : null}
    </div>
  );
}

function Accordion({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group py-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
        {title}
        <span aria-hidden className="font-mono text-lg text-ink-soft transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="pt-3 text-[15px] leading-relaxed text-ink-soft">{children}</div>
    </details>
  );
}
