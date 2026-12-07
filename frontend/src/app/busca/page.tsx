import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/ui/bits";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";
import { SearchResults } from "./SearchResults";

export const metadata: Metadata = { title: "Busca", robots: { index: false } };

export default function SearchPage() {
  return (
    <div className="container-site">
      <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Busca" }]} />
      <Suspense fallback={<CatalogSkeleton />}>
        <SearchResults />
      </Suspense>
    </div>
  );
}
