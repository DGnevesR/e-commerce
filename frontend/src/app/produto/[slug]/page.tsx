import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Gallery } from "@/components/product/Gallery";
import { ProductRail } from "@/components/product/ProductRail";
import { PurchasePanel } from "@/components/product/PurchasePanel";
import { RecentlyViewed, TrackView } from "@/components/product/Recent";
import { Breadcrumbs, Stars } from "@/components/ui/bits";
import { collections } from "@/data/categories";
import { getReviews, ratingBreakdown } from "@/data/reviews";
import { site } from "@/data/site";
import { getAllProducts, getCompleteTheLook, getProductBySlug } from "@/lib/catalog";
import { absoluteImage } from "@/lib/image-url";

export function generateStaticParams() {
  return getAllProducts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/produto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = getProductBySlug(slug);
  if (!p) return {};
  return {
    title: p.name,
    description: `${p.description} Em até 10x sem juros ou 5% OFF no PIX.`,
    openGraph: { title: p.name, images: [{ url: absoluteImage(p.images[0]), width: 1200 }] },
  };
}

export default function ProductPage({ params }: PageProps<"/produto/[slug]">) {
  return (
    <Suspense fallback={<div className="container-site min-h-[80vh]" aria-busy="true" />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/produto/[slug]">, "params">) {
  const { slug } = await params;
  const p = getProductBySlug(slug);
  if (!p) notFound();
  const cat = collections.find((c) => c.slug === p.category);
  const reviews = getReviews(p);
  const breakdown = ratingBreakdown(p);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    description: p.description,
    image: p.images.map((i) => absoluteImage(i)),
    brand: { "@type": "Brand", name: site.name },
    aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.toFixed(1), reviewCount: p.reviewCount },
    offers: {
      "@type": "Offer",
      priceCurrency: "BRL",
      price: p.price.toFixed(2),
      availability: p.sizes.some((s) => s.stock > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <TrackView id={p.id} />
      <div className="container-site">
        <Breadcrumbs
          items={[
            { label: "Início", href: "/" },
            ...(cat ? [{ label: cat.name, href: `/categoria/${cat.slug}` }] : []),
            { label: p.type, href: cat ? `/categoria/${cat.slug}?tipo=${encodeURIComponent(p.type)}` : undefined },
            { label: p.name },
          ]}
        />
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <Gallery p={p} />
          </div>
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-36">
              <PurchasePanel p={p} />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-24 flex flex-col gap-24">
        <ProductRail title="Complete o look" kicker="Combina com essa peça" products={getCompleteTheLook(p)} />

        <section id="avaliacoes" aria-label="Avaliações" className="container-site scroll-mt-40">
          <h2 className="display mb-8 text-3xl sm:text-4xl">Avaliações</h2>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="display text-7xl">{p.rating.toFixed(1)}</p>
              <Stars rating={p.rating} size="size-5" />
              <p className="mt-2 text-sm text-ink-soft">{p.reviewCount} avaliações</p>
              <ul className="mt-6 space-y-2">
                {breakdown.map((n, k) => (
                  <li key={k} className="flex items-center gap-3 text-sm">
                    <span className="w-6 font-mono">{5 - k}★</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-studio-deep">
                      <span className="block h-full origin-left bg-ink" style={{ transform: `scaleX(${n / p.reviewCount})` }} />
                    </span>
                    <span className="w-8 text-right font-mono text-xs text-ink-soft">{n}</span>
                  </li>
                ))}
              </ul>
            </div>
            <ul className="divide-y divide-line border-y border-line lg:col-span-8">
              {reviews.map((r) => (
                <li key={r.author} className="py-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Stars rating={r.rating} />
                    <span className="font-mono text-xs text-ink-soft">{r.date}</span>
                  </div>
                  <p className="mt-3 leading-relaxed">{r.text}</p>
                  <p className="mt-3 text-sm text-ink-soft">
                    <strong className="text-ink">{r.author}</strong> — {r.city}. Comprou o tamanho <span className="font-mono">{r.size}</span>: {r.fit.toLowerCase()}.
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <RecentlyViewed exclude={p.id} />
      </div>
    </>
  );
}
