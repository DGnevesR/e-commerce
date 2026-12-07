import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Catalog } from "@/components/catalog/Catalog";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";
import { Breadcrumbs } from "@/components/ui/bits";
import { getCollection, getCollectionProducts, getCollections, typesOf } from "@/lib/catalog";

export function generateStaticParams() {
  return getCollections().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = getCollection(slug);
  return c ? { title: c.name, description: c.blurb } : {};
}

export default function CategoryPage({ params }: PageProps<"/categoria/[slug]">) {
  return (
    <Suspense fallback={<div className="container-site py-16"><CatalogSkeleton /></div>}>
      <CategoryContent params={params} />
    </Suspense>
  );
}

async function CategoryContent({ params }: Pick<PageProps<"/categoria/[slug]">, "params">) {
  const { slug } = await params;
  const c = getCollection(slug);
  if (!c) notFound();
  const products = getCollectionProducts(slug);
  const types = typesOf(products);

  return (
    <div className="container-site">
      <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: c.name }]} />
      <header className="relative mb-10 overflow-hidden rounded-3xl bg-ink text-white on-dark">
        <Image src={c.image} alt="" fill preload sizes="100vw" className="object-cover opacity-50 grayscale" />
        <div className="relative px-6 py-12 sm:px-10 sm:py-16">
          <h1 className="display text-[clamp(2rem,9vw,4.5rem)]">{c.name}</h1>
          <p className="mt-3 max-w-md text-white/85">{c.blurb}</p>
          {types.length > 1 ? (
            <ul className="mt-6 flex flex-wrap gap-2">
              {types.map((t) => (
                <li key={t.name}>
                  <Link href={`/categoria/${c.slug}?tipo=${encodeURIComponent(t.name)}`} className="inline-flex h-9 items-center rounded-full border border-white/50 px-4 text-sm transition-colors hover:bg-white hover:text-ink">
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog products={products} />
      </Suspense>
    </div>
  );
}
