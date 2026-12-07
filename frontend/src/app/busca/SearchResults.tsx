"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Catalog } from "@/components/catalog/Catalog";
import { SearchBox } from "@/components/layout/SearchBox";
import { EmptyState } from "@/components/ui/bits";
import { getAllProducts, getCollections } from "@/lib/catalog";
import { popularSearches, searchProducts } from "@/lib/search";

export function SearchResults() {
  const q = useSearchParams().get("q")?.trim() ?? "";
  const results = q ? searchProducts(getAllProducts(), q) : [];

  if (!q) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <h1 className="display mb-6 text-4xl">O que você procura?</h1>
        <SearchBox autoFocus />
        <h2 className="mb-3 mt-10 font-semibold">Mais buscados</h2>
        <ul className="flex flex-wrap gap-2">
          {popularSearches.map((s) => (
            <li key={s}>
              <Link href={`/busca?q=${encodeURIComponent(s)}`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-sm hover:border-ink">
                {s}
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="mb-3 mt-8 font-semibold">Categorias</h2>
        <ul className="flex flex-wrap gap-2">
          {getCollections().map((c) => (
            <li key={c.slug}>
              <Link href={`/categoria/${c.slug}`} className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-sm text-white">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <>
      <h1 className="display mb-8 text-3xl sm:text-5xl">
        Resultados para <span className="break-all">“{q}”</span>
      </h1>
      {results.length ? (
        <Catalog products={results} />
      ) : (
        <EmptyState
          icon={<Search aria-hidden className="size-7" />}
          title="Nenhum resultado"
          text={`Não encontramos nada para “${q}”. Confira a ortografia ou tente termos mais gerais, como “camiseta” ou “tênis”.`}
          action={
            <ul className="flex flex-wrap justify-center gap-2">
              {popularSearches.slice(0, 4).map((s) => (
                <li key={s}>
                  <Link href={`/busca?q=${encodeURIComponent(s)}`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-sm hover:border-ink">
                    {s}
                  </Link>
                </li>
              ))}
            </ul>
          }
        />
      )}
    </>
  );
}
