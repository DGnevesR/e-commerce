"use client";

import { Truck } from "lucide-react";
import { useState } from "react";
import { rules } from "@/data/site";
import { ApiError, api } from "@/lib/api";
import { maskCep } from "@/lib/masks";
import { brl } from "@/lib/pricing";
import { isValidCep, onlyDigits, quoteShipping } from "@/lib/shipping";
import { useShop } from "@/lib/store";
import type { ShippingOption } from "@/lib/types";

/** Calculadora de frete (simulada). `selectable` permite escolher a opção (sacola). */
export function ShippingCalculator({ subtotal, selectable = false }: { subtotal: number; selectable?: boolean }) {
  const saved = useShop((s) => s.shipping);
  const setShipping = useShop((s) => s.setShipping);
  const [typed, setCep] = useState<string | null>(null);
  const [quoted, setOptions] = useState<ShippingOption[] | null>(null);
  const [error, setError] = useState("");
  const [location, setLocation] = useState<{ street: string; district: string; city: string; uf: string } | null>(null);
  // Antes de digitar, mostra o CEP salvo (o store hidrata depois do 1º render).
  const cep = typed ?? saved?.cep ?? "";
  const options = quoted ?? (saved ? quoteShipping(saved.cep) : null);

  const calc = async () => {
    if (!isValidCep(cep)) return setError("Digite um CEP com 8 números.");
    setError("");
    setLocation(null);
    let opts = quoteShipping(cep);
    try {
      // O servidor confere o CEP no ViaCEP e devolve a cidade/UF de entrega.
      const res = await api<{ location: { street: string; district: string; city: string; uf: string } | null; options: ShippingOption[] }>("/shipping/quote", {
        body: { cep: onlyDigits(cep), subtotal },
      });
      opts = res.options;
      setLocation(res.location);
    } catch (e) {
      // CEP inexistente: avisa. Servidor/rede fora do ar: segue com a cotação local.
      if (e instanceof ApiError && e.status === 404) {
        setOptions(null);
        return setError(e.message);
      }
    }
    setOptions(opts);
    if (selectable) setShipping({ cep, option: opts[0] });
  };

  const priceOf = (o: ShippingOption) => (o.id === "pac" && subtotal >= rules.freeShippingFrom ? 0 : o.price);

  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void calc();
        }}
        className="flex items-center gap-2"
      >
        <Truck aria-hidden className="size-5 shrink-0" />
        <label htmlFor={`cep-${selectable}`} className="sr-only">
          CEP
        </label>
        <input
          id={`cep-${selectable}`}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Calcular frete: 00000-000"
          value={cep}
          onChange={(e) => setCep(maskCep(e.target.value))}
          aria-invalid={!!error}
          className="h-10 min-w-0 flex-1 bg-transparent font-mono text-sm outline-none placeholder:font-sans placeholder:text-ink-soft"
        />
        <button className="h-9 rounded-full bg-ink px-4 text-sm font-semibold text-white">OK</button>
      </form>
      {error ? (
        <p className="mt-2 text-sm text-sale" role="alert">
          {error}
        </p>
      ) : null}
      {location ? (
        <p className="mt-2 text-sm text-ink-soft">
          Entrega para {[location.street, location.district].filter(Boolean).join(", ")}
          {location.street || location.district ? " — " : ""}
          {location.city}/{location.uf}
        </p>
      ) : null}
      {options ? (
        <ul className="mt-3 divide-y divide-line border-t border-line text-sm">
          {options.map((o) => {
            const price = priceOf(o);
            const chosen = saved?.option.id === o.id;
            const row = (
              <>
                <span className="flex-1">
                  <span className="font-semibold">{o.name}</span>
                  <span className="block text-xs text-ink-soft">{o.eta}</span>
                </span>
                <span className={`font-mono ${price === 0 ? "text-ok" : ""}`}>{price === 0 ? "Grátis" : brl(price)}</span>
              </>
            );
            return (
              <li key={o.id}>
                {selectable ? (
                  <label className="flex cursor-pointer items-center gap-3 py-2.5">
                    <input type="radio" name="frete" checked={chosen} onChange={() => setShipping({ cep, option: o })} className="size-4 accent-ink" />
                    {row}
                  </label>
                ) : (
                  <div className="flex items-center gap-3 py-2.5">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-ink-soft underline underline-offset-2">
        Não sei meu CEP
      </a>
    </div>
  );
}
