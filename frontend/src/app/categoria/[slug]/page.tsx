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
      <header className="relative mb-10 grid overflow-hidden rounded-3xl bg-gradient-to-br from-studio to-studio-deep md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="relative z-10 px-6 py-10 sm:px-10 sm:py-14">
          <p className="font-mono text-xs text-ink-soft">{products.length} peças</p>
          <h1 className="display mt-2 animate-rise text-[clamp(2rem,9vw,4.5rem)]">{c.name}</h1>
          <p className="mt-3 max-w-md text-ink-soft">{c.blurb}</p>
          {c.slug === "drop-001" ? (
            <Link href="/monte-seu-look" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5">
              Provar no provador virtual
            </Link>
          ) : null}
          {types.length > 1 ? (
            <ul className="mt-6 flex flex-wrap gap-2">
              {types.map((t) => (
                <li key={t.name}>
                  <Link href={`/categoria/${c.slug}?tipo=${encodeURIComponent(t.name)}`} className="inline-flex h-9 items-center rounded-full border border-ink/25 bg-white/50 px-4 text-sm backdrop-blur transition-colors hover:bg-ink hover:text-white">
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <ul className="relative hidden items-end justify-center gap-3 px-6 pt-8 md:flex" aria-hidden>
          {c.images.slice(0, 3).map((src, i) => (
            <li key={src} className="animate-float" style={{ animationDelay: `${i * 0.6}s` }}>
              <div className={`relative h-64 w-44 lg:h-72 lg:w-52 ${src.startsWith("/") ? "" : "overflow-hidden rounded-2xl bg-white"}`}>
                <Image src={src} alt="" fill preload={i === 0} sizes="220px" className={src.startsWith("/") ? "object-contain drop-shadow-[0_18px_18px_rgb(0_0_0/0.18)]" : "object-cover mix-blend-multiply"} />
              </div>
            </li>
          ))}
        </ul>
      </header>
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog products={products} />
      </Suspense>
    </div>
  );
}
