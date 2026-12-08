"use client";

import { Clock, Search, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";
import { getAllProducts } from "@/lib/catalog";
import { brl } from "@/lib/pricing";
import { popularSearches, searchCollections, searchProducts } from "@/lib/search";
import { useShop, useShopHydrated } from "@/lib/store";

type Option = { kind: "product" | "collection" | "query"; label: string; href: string; image?: string; meta?: string };

export function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useShopHydrated();
  const searches = useShop((s) => s.searches);
  const addSearch = useShop((s) => s.addSearch);
  const clearSearches = useShop((s) => s.clearSearches);

  const options: Option[] = useMemo(() => {
    const term = q.trim();
    if (!term) {
      const recent = hydrated ? searches : [];
      return (recent.length ? recent : popularSearches).map((s) => ({
        kind: "query" as const,
        label: s,
        href: `/busca?q=${encodeURIComponent(s)}`,
      }));
    }
    const cols = searchCollections(term).map((c) => ({
      kind: "collection" as const,
      label: c.name,
      href: `/categoria/${c.slug}`,
      meta: "Categoria",
    }));
    const prods = searchProducts(getAllProducts(), term)
      .slice(0, 5)
      .map((p) => ({ kind: "product" as const, label: p.name, href: `/produto/${p.slug}`, image: p.images[0], meta: brl(p.price) }));
    return [...cols, ...prods];
  }, [q, hydrated, searches]);

  const go = (href: string, term?: string) => {
    if (term) addSearch(term);
    setOpen(false);
    setActive(-1);
    router.push(href);
  };

  const submit = () => {
    const term = q.trim();
    if (active >= 0 && options[active]) return go(options[active].href, options[active].kind === "query" ? options[active].label : term);
    if (term) go(`/busca?q=${encodeURIComponent(term)}`, term);
  };

  const showRecentHeader = !q.trim();
  const listId = `${id}-list`;

  return (
    <div className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 transition-[border-color] focus-within:border-ink"
      >
        <Search aria-hidden className="size-4 shrink-0 text-ink-soft" />
        <input
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-label="Buscar produtos"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            blurTimer.current = setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder="Buscar camisetas, tênis, vestidos…"
          className="h-full w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-ink-soft"
          type="search"
          enterKeyHint="search"
        />
        {q ? (
          <button type="button" aria-label="Limpar busca" onClick={() => setQ("")} className="p-1 text-ink-soft hover:text-ink">
            <X className="size-4" />
          </button>
        ) : null}
      </form>

      {open && options.length > 0 ? (
        <div
          className="absolute inset-x-0 top-full z-50 mt-2 origin-top animate-pop-in overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
          onMouseDown={() => blurTimer.current && clearTimeout(blurTimer.current)}
        >
          {showRecentHeader ? (
            <div className="flex items-center justify-between px-4 pt-3 text-xs text-ink-soft">
              <span>{hydrated && searches.length ? "Buscas recentes" : "Mais buscados"}</span>
              {hydrated && searches.length ? (
                <button type="button" onClick={clearSearches} className="underline">
                  Limpar
                </button>
              ) : null}
            </div>
          ) : null}
          <ul id={listId} role="listbox" aria-label="Sugestões" className="py-2">
            {options.map((o, i) => (
              <li
                key={`${o.kind}-${o.href}`}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onClick={() => go(o.href, o.kind === "query" ? o.label : q.trim() || undefined)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-3 px-4 py-2 ${i === active ? "bg-studio" : ""}`}
              >
                {o.image ? (
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-studio">
                    <Image src={o.image} alt="" fill sizes="40px" className="object-cover mix-blend-multiply" />
                  </span>
                ) : o.kind === "query" ? (
                  <Clock aria-hidden className="size-4 text-ink-soft" />
                ) : (
                  <Search aria-hidden className="size-4 text-ink-soft" />
                )}
                <span className="flex-1 truncate text-sm">{o.label}</span>
                {o.meta ? <span className="font-mono text-xs text-ink-soft">{o.meta}</span> : null}
              </li>
            ))}
          </ul>
          {q.trim() ? (
            <button
              type="button"
              onClick={() => go(`/busca?q=${encodeURIComponent(q.trim())}`, q.trim())}
              className="w-full border-t border-line px-4 py-3 text-left text-sm font-semibold hover:bg-studio"
            >
              Ver todos os resultados para “{q.trim()}”
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
