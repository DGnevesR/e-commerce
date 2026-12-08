"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { animate, AnimatePresence, motion, useMotionValue, type PanInfo } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { rules } from "@/data/site";
import { getProductById } from "@/lib/catalog";
import { project, spring } from "@/lib/motion";
import { brl } from "@/lib/pricing";
import { useShop, useUi } from "@/lib/store";

export function QtyStepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  // O número rola para cima ao aumentar e para baixo ao diminuir (dica da direção).
  const [prev, setPrev] = useState(value);
  const [dir, setDir] = useState(1);
  if (value !== prev) {
    setDir(value > prev ? 1 : -1);
    setPrev(value);
  }
  return (
    <div className="inline-flex h-9 items-center rounded-full border border-line" role="group" aria-label={`Quantidade de ${label}`}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Diminuir" className="press grid size-9 place-items-center rounded-full hover:bg-studio">
        <Minus aria-hidden className="size-3.5" />
      </button>
      <span className="relative grid h-5 w-6 place-items-center overflow-hidden font-mono text-sm" aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout" custom={dir}>
          <motion.span
            key={value}
            custom={dir}
            variants={{ from: (d: number) => ({ y: d * 14, opacity: 0 }), at: { y: 0, opacity: 1 }, to: (d: number) => ({ y: d * -14, opacity: 0 }) }}
            initial="from"
            animate="at"
            exit="to"
            transition={spring.snappy}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= 10} aria-label="Aumentar" className="press grid size-9 place-items-center rounded-full hover:bg-studio">
        <Plus aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}

export function CartLines({ compact = false }: { compact?: boolean }) {
  const cart = useShop((s) => s.cart);
  const setQty = useShop((s) => s.setQty);
  const remove = useShop((s) => s.removeFromCart);
  const toggleFavorite = useShop((s) => s.toggleFavorite);
  const favorites = useShop((s) => s.favorites);
  const closeCart = useUi((s) => s.closeCart);
  const toast = useUi((s) => s.toast);

  return (
    <ul className="divide-y divide-line">
      <AnimatePresence initial={false}>
      {cart.map((it) => {
        const p = getProductById(it.productId);
        if (!p) return null;
        return (
          <motion.li
            key={it.key}
            layout="position"
            exit={{ height: 0, opacity: 0, transition: spring.ui }}
            className="relative overflow-hidden"
          >
            <SwipeToDelete onDelete={() => remove(it.key)} className={`flex gap-4 ${compact ? "px-5 py-4" : "py-6"}`}>
            <Link href={`/produto/${p.slug}`} onClick={closeCart} className={`relative shrink-0 overflow-hidden rounded-xl bg-studio ${compact ? "h-28 w-21" : "h-36 w-27 sm:h-44 sm:w-33"}`}>
              <Image src={p.images[0]} alt={p.name} fill sizes="140px" className="object-cover mix-blend-multiply" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/produto/${p.slug}`} onClick={closeCart} className="font-semibold leading-snug hover:underline">
                  {p.name}
                </Link>
                <p className="shrink-0 font-semibold">{brl(p.price * it.qty)}</p>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {it.color} — Tam. <span className="font-mono">{it.size}</span>
              </p>
              {it.qty > 1 ? <p className="text-xs text-ink-soft">{brl(p.price)} cada</p> : null}
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
                <QtyStepper value={it.qty} onChange={(v) => setQty(it.key, v)} label={p.name} />
                {!compact && !favorites.includes(p.id) ? (
                  <button
                    type="button"
                    onClick={() => {
                      toggleFavorite(p.id);
                      remove(it.key);
                      toast({ title: "Movido para os favoritos" });
                    }}
                    className="text-sm underline underline-offset-4"
                  >
                    Mover para favoritos
                  </button>
                ) : null}
                <button type="button" onClick={() => remove(it.key)} className="ml-auto inline-flex items-center gap-1 text-sm text-ink-soft hover:text-sale" aria-label={`Remover ${p.name}`}>
                  <Trash2 aria-hidden className="size-4" />
                  {compact ? null : "Remover"}
                </button>
              </div>
            </div>
            </SwipeToDelete>
          </motion.li>
        );
      })}
      </AnimatePresence>
    </ul>
  );
}

/**
 * Deslizar para a esquerda remove (como no Mail do iPhone). Segue o dedo 1:1, decide pelo
 * impulso projetado e continua com a velocidade do gesto — sem "costura" entre arrasto e animação.
 */
function SwipeToDelete({ onDelete, className, children }: { onDelete: () => void; className: string; children: ReactNode }) {
  const x = useMotionValue(0);
  const onDragEnd = (e: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
    const width = (e.target as HTMLElement).closest("li")?.offsetWidth ?? 320;
    if (x.get() + project(info.velocity.x) < -width * 0.45) {
      void animate(x, -width, { ...spring.snappy, velocity: info.velocity.x }).then(onDelete);
    } else {
      void animate(x, 0, { ...spring.sheet, velocity: info.velocity.x });
    }
  };
  return (
    <>
      <div aria-hidden className="absolute inset-0 flex items-center justify-end bg-sale pr-6 text-white">
        <Trash2 className="size-5" />
      </div>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ right: 0 }}
        dragElastic={{ right: 0.05 }}
        dragMomentum={false}
        onDragEnd={onDragEnd}
        style={{ x, touchAction: "pan-y" }}
        className={`relative bg-paper ${className}`}
      >
        {children}
      </motion.div>
    </>
  );
}

export function FreeShippingBar({ missing }: { missing: number }) {
  const goal = rules.freeShippingFrom;
  const pct = Math.min(100, Math.round(((goal - missing) / goal) * 100));
  return (
    <div>
      <p className="mb-2 text-sm">
        {missing > 0 ? (
          <>
            Faltam <strong>{brl(missing)}</strong> para o <strong>frete grátis</strong>
          </>
        ) : (
          <strong className="text-ok">Você ganhou frete grátis (PAC)</strong>
        )}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-studio-deep" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso para frete grátis">
        <div className={`h-full origin-left rounded-full transition-transform duration-500 ease-soft ${missing > 0 ? "bg-ink" : "bg-ok"}`} style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}
