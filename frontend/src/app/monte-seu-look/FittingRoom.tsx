"use client";

import { Check, Download, Info, Plus, RotateCcw, Ruler, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import type { StageHandle, WornGarment } from "@/components/fitting/Stage3D";
import { btn } from "@/components/ui/bits";
import { GARMENT_FIT } from "@/data/fit";
import { imagesFor } from "@/data/products";
import { bmi, DEFAULT_BODY, fitOf, LIMITS, measurements, recommendedSize, silhouette, SIZES } from "@/lib/body";
import { getAllProducts } from "@/lib/catalog";
import { brl } from "@/lib/pricing";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import type { BodyProfile, LookLayer, Product } from "@/lib/types";

const Stage3D = dynamic(() => import("@/components/fitting/Stage3D").then((m) => m.Stage3D), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center font-mono text-xs text-ink-soft">Preparando o provador…</div>,
});

const DROP = getAllProducts().filter((p) => p.tryOn);
const byGarment = (id: string) => DROP.find((p) => p.tryOn === id)!;

interface Worn {
  productId: string;
  color: string;
  /** null = segue o tamanho sugerido. */
  size: string | null;
}

const initialLook: Partial<Record<LookLayer, Worn>> = {
  top: { productId: byGarment("tee").id, color: byGarment("tee").colors[0].name, size: null },
  bottom: { productId: byGarment("jeans").id, color: byGarment("jeans").colors[0].name, size: null },
};

const ease = [0.32, 0.72, 0, 1] as const; // curva das sheets do iOS

export function FittingRoom() {
  const hydrated = useShopHydrated();
  const saved = useShop((s) => s.body);
  const setBody = useShop((s) => s.setBody);
  const add = useShop((s) => s.addToCart);
  const looks = useShop((s) => s.looks);
  const saveLook = useShop((s) => s.saveLook);
  const removeLook = useShop((s) => s.removeLook);
  const openCart = useUi((s) => s.openCart);
  const toast = useUi((s) => s.toast);
  const addedToBag = useUi((s) => s.addedToBag);
  const stage = useRef<StageHandle>(null);
  const [look, setLook] = useState(initialLook);
  const [measures, setMeasures] = useState(false);

  const body: BodyProfile = (hydrated && saved) || DEFAULT_BODY;
  const update = (patch: Partial<BodyProfile>) => setBody({ ...body, ...patch });
  const rec = { top: recommendedSize(body, "top"), bottom: recommendedSize(body, "bottom") };
  const partOf = (layer: LookLayer) => (layer === "bottom" ? "bottom" : "top");

  const entries = (Object.entries(look) as [LookLayer, Worn][]).filter(([, w]) => w);
  const items = entries.map(([layer, w]) => {
    const p = getAllProducts().find((x) => x.id === w.productId)!;
    const size = w.size ?? rec[partOf(layer)];
    return { layer, w, p, size, fit: fitOf(size, rec[partOf(layer)]) };
  });
  const total = items.reduce((s, i) => s + i.p.price, 0);
  const worn: WornGarment[] = items.map(({ layer, w, p, fit }) => ({
    layer,
    garment: p.tryOn!,
    image: imagesFor(p, w.color)[0],
    sizeDelta: fit.delta,
  }));

  const wear = (p: Product, color: string) => {
    const layer = GARMENT_FIT[p.tryOn!].layer;
    setLook((cur) => ({ ...cur, [layer]: { productId: p.id, color, size: cur[layer]?.productId === p.id ? cur[layer]!.size : null } }));
  };
  const takeOff = (layer: LookLayer) =>
    setLook((cur) => {
      const next = { ...cur };
      delete next[layer];
      return next;
    });

  const buyAll = () => {
    items.forEach((i) => add(i.p.id, i.w.color, i.size));
    addedToBag({
      title: `${items.length} ${items.length === 1 ? "peça" : "peças"} na sacola`,
      description: `Look completo por ${brl(total)}`,
      src: worn[0].image,
    });
    // Abre a sacola depois que a peça cai nela.
    setTimeout(openCart, 1500);
  };

  const download = () => {
    const url = stage.current?.snapshot();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = "meu-look-vestra.png";
    a.click();
  };

  const m = measurements(body);
  const imc = bmi(body);

  return (
    <div className="container-site py-6 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-ink-soft">PROVADOR VIRTUAL · DROP 001</p>
          <h1 className="display mt-2 text-[clamp(2.5rem,7vw,5.5rem)]">Monte seu look</h1>
        </div>
        <p className="max-w-sm text-ink-soft">Informe sua altura e peso. O manequim se ajusta ao seu corpo e as peças vestem no tamanho que você escolher.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)_360px] lg:gap-8">
        {/* Palco 3D */}
        <section aria-label="Manequim" className="order-1 lg:order-2">
          <div className="relative h-[68svh] min-h-[480px] overflow-hidden rounded-3xl bg-[radial-gradient(ellipse_at_50%_35%,var(--color-white),var(--color-studio)_60%,var(--color-studio-deep))] lg:sticky lg:top-36 lg:h-[calc(100dvh-11rem)] lg:min-h-[600px]">
            <Stage3D ref={stage} body={body} worn={worn} showMeasures={measures} />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
              <div className="space-y-1.5">
                <p className="rounded-full bg-white/70 px-3 py-1 font-mono text-[11px] backdrop-blur">
                  {body.height} cm · {body.weight} kg
                </p>
                {measures ? (
                  <ul className="rounded-2xl bg-white/70 px-3 py-2 font-mono text-[11px] backdrop-blur">
                    <li>{body.sex === "feminino" ? "busto" : "tórax"} ~{m.chest} cm</li>
                    <li>cintura ~{m.waist} cm</li>
                    <li>quadril ~{m.hip} cm</li>
                  </ul>
                ) : null}
              </div>
              <div className="pointer-events-auto flex gap-2">
                <button type="button" onClick={() => setMeasures((v) => !v)} aria-pressed={measures} className={`grid size-10 place-items-center rounded-full backdrop-blur transition-colors ${measures ? "bg-ink text-white" : "bg-white/80 hover:bg-white"}`} aria-label="Mostrar medidas">
                  <Ruler aria-hidden className="size-4" />
                </button>
                <button type="button" onClick={download} className="grid size-10 place-items-center rounded-full bg-white/80 backdrop-blur hover:bg-white" aria-label="Baixar imagem do look">
                  <Download aria-hidden className="size-4" />
                </button>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between p-4">
              <p className="font-mono text-[11px] text-ink-soft">Arraste para girar</p>
              <button type="button" onClick={() => stage.current?.resetView()} className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-white/80 px-3 text-xs font-semibold backdrop-blur hover:bg-white">
                <RotateCcw aria-hidden className="size-3.5" /> Frente
              </button>
            </div>
          </div>
        </section>

        {/* Corpo */}
        <section aria-label="Seu corpo" className="order-2 lg:order-1">
          <div className="space-y-6 rounded-3xl bg-white p-5 lg:sticky lg:top-36">
            <h2 className="display text-xl">Seu corpo</h2>
            <div role="radiogroup" aria-label="Manequim" className="grid grid-cols-2 rounded-full bg-studio p-1">
              {(["feminino", "masculino"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={body.sex === s}
                  aria-label={`Manequim ${s}`}
                  onClick={() => update({ sex: s })}
                  className="relative h-10 rounded-full text-sm font-semibold capitalize"
                >
                  {body.sex === s ? <motion.span layoutId="sex-pill" className="absolute inset-0 rounded-full bg-white shadow-sm" transition={{ duration: 0.3, ease }} /> : null}
                  <span className="relative">{s}</span>
                </button>
              ))}
            </div>
            <Slider label="Altura" unit="cm" value={body.height} min={LIMITS.height[0]} max={LIMITS.height[1]} onChange={(height) => update({ height })} />
            <Slider label="Peso" unit="kg" value={body.weight} min={LIMITS.weight[0]} max={LIMITS.weight[1]} onChange={(weight) => update({ weight })} />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-paper p-3">
                <dt className="text-xs text-ink-soft">IMC</dt>
                <dd className="font-mono text-lg">{imc.toFixed(1).replace(".", ",")}</dd>
              </div>
              <div className="rounded-2xl bg-paper p-3">
                <dt className="text-xs text-ink-soft">Silhueta</dt>
                <dd className="text-lg font-semibold">{silhouette(body)}</dd>
              </div>
              {[
                [body.sex === "feminino" ? "Busto" : "Tórax", m.chest],
                ["Cintura", m.waist],
                ["Quadril", m.hip],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between border-b border-line py-1.5 last:col-span-2 [&:nth-child(3)]:col-span-2 [&:nth-child(4)]:col-span-2">
                  <dt className="text-ink-soft">{k}</dt>
                  <dd className="font-mono">~{v} cm</dd>
                </div>
              ))}
            </dl>
            <p className="flex gap-2 text-xs text-ink-soft">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /> Medidas estimadas pela altura e peso. Seus dados ficam só neste navegador.
            </p>
            <p className="rounded-2xl bg-ink p-4 text-sm text-white on-dark">
              Tamanho sugerido: <strong className="font-mono">{rec.top}</strong> em cima e <strong className="font-mono">{rec.bottom}</strong> embaixo.
            </p>
          </div>
        </section>

        {/* Peças + look */}
        <section aria-label="Peças" className="order-3 space-y-4">
          <h2 className="display text-xl">Peças do Drop 001</h2>
          <ul className="space-y-3">
            {DROP.map((p) => {
              const layer = GARMENT_FIT[p.tryOn!].layer;
              const current = look[layer];
              const on = current?.productId === p.id;
              const color = on ? current!.color : p.colors[0].name;
              const part = partOf(layer);
              const size = (on && current!.size) || rec[part];
              const fit = fitOf(size, rec[part]);
              return (
                <motion.li key={p.id} layout transition={{ duration: 0.3, ease }} className={`rounded-3xl border bg-white p-4 transition-colors ${on ? "border-ink" : "border-transparent"}`}>
                  <div className="flex gap-4">
                    <button type="button" onClick={() => (on ? takeOff(layer) : wear(p, color))} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-studio" aria-label={on ? `Tirar ${p.name}` : `Vestir ${p.name}`}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={color} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease }} className="absolute inset-1.5">
                          <Image src={imagesFor(p, color)[0]} alt="" fill sizes="96px" className="object-contain" />
                        </motion.span>
                      </AnimatePresence>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/produto/${p.slug}`} className="text-sm font-semibold leading-snug hover:underline">
                          {p.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => (on ? takeOff(layer) : wear(p, color))}
                          className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${on ? "bg-ink text-white" : "border border-line hover:border-ink"}`}
                          aria-label={on ? `Tirar ${p.name}` : `Vestir ${p.name}`}
                        >
                          {on ? <Check aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
                        </button>
                      </div>
                      <p className="mt-0.5 text-sm">{brl(p.price)}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-soft">{GARMENT_FIT[p.tryOn!].label}</p>
                      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Cores">
                        {p.colors.map((c) => (
                          <li key={c.name}>
                            <button
                              type="button"
                              title={c.name}
                              aria-label={`${p.name} na cor ${c.name}`}
                              aria-pressed={on && color === c.name}
                              onClick={() => wear(p, c.name)}
                              className={`block size-6 rounded-full border border-ink/15 ring-offset-2 transition-shadow ${on && color === c.name ? "ring-2 ring-ink" : "hover:ring-1 hover:ring-line"}`}
                              style={{ background: c.hex }}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {on ? (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                          {SIZES.map((s) => {
                            const stock = p.sizes.find((x) => x.label === s)?.stock ?? 0;
                            return (
                              <button
                                key={s}
                                type="button"
                                disabled={!stock}
                                aria-pressed={size === s}
                                onClick={() => setLook((cur) => ({ ...cur, [layer]: { ...cur[layer]!, size: s } }))}
                                className={`relative h-9 min-w-9 rounded-full border px-2 font-mono text-xs transition-colors disabled:line-through disabled:opacity-40 ${size === s ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
                              >
                                {s}
                                {s === rec[part] ? <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-ok" aria-label="sugerido" /> : null}
                              </button>
                            );
                          })}
                          <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-semibold ${fit.tone === "ok" ? "bg-ok/10 text-ok" : fit.tone === "sale" ? "bg-sale/10 text-sale" : "bg-studio text-ink"}`}>{fit.label}</span>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </ul>

          <div className="space-y-3 rounded-3xl bg-ink p-5 text-white on-dark">
            <div className="flex items-baseline justify-between">
              <h2 className="display text-xl">Seu look</h2>
              <motion.p key={total} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-xl font-semibold">
                {brl(total)}
              </motion.p>
            </div>
            <ul className="space-y-1 text-sm text-white/80">
              {items.map((i) => (
                <li key={i.layer} className="flex justify-between gap-2">
                  <span className="truncate">
                    {i.p.name} · {i.w.color}
                  </span>
                  <span className="font-mono">{i.size}</span>
                </li>
              ))}
              {!items.length ? <li>Escolha as peças acima.</li> : null}
            </ul>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!items.length}
                onClick={() => {
                  saveLook({ id: String(looks.length + 1) + "-" + items.map((i) => i.p.id).join(""), name: `Look ${looks.length + 1}`, items: items.map((i) => ({ productId: i.p.id, color: i.w.color, size: i.size })) });
                  toast({ title: "Look salvo" });
                }}
                className={`${btn.ghostLight} flex-1`}
              >
                Salvar
              </button>
              <button type="button" disabled={!items.length} onClick={buyAll} className={`${btn.light} flex-[2]`}>
                Levar o look
              </button>
            </div>
          </div>

          {hydrated && looks.length ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Looks salvos</h3>
              <ul className="flex flex-wrap gap-2">
                {looks.map((l) => (
                  <li key={l.id} className="flex h-9 items-center rounded-full border border-line bg-white pl-4 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        const next: Partial<Record<LookLayer, Worn>> = {};
                        for (const it of l.items) {
                          const p = getAllProducts().find((x) => x.id === it.productId);
                          if (p?.tryOn) next[GARMENT_FIT[p.tryOn].layer] = { productId: p.id, color: it.color, size: it.size };
                        }
                        setLook(next);
                      }}
                      className="hover:underline"
                    >
                      {l.name} <span className="font-mono text-xs text-ink-soft">({l.items.length})</span>
                    </button>
                    <button type="button" onClick={() => removeLook(l.id)} aria-label={`Apagar ${l.name}`} className="ml-1 rounded-full p-2 hover:bg-studio">
                      <X aria-hidden className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Slider({ label, unit, value, min, max, onChange }: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = `s-${label}`;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <span className="flex items-baseline gap-1">
          <input
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={value}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= min && v <= max) onChange(v);
            }}
            aria-label={`${label} em ${unit}`}
            className="w-16 rounded-lg border border-line bg-paper px-2 py-1 text-right font-mono text-sm outline-none focus:border-ink"
          />
          <span className="text-xs text-ink-soft">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-ink"
        style={{ background: `linear-gradient(to right, var(--color-ink) ${pct}%, var(--color-studio-deep) ${pct}%)` }}
      />
      <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-soft">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}
