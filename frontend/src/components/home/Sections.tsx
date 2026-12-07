import { ArrowUpRight, BadgePercent, CreditCard, RefreshCcw, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/bits";
import { collections, editorial } from "@/data/categories";
import { site } from "@/data/site";

/* Seções estáticas da home (componentes de servidor). */

export function Benefits() {
  const items = [
    { Icon: Truck, title: "Frete grátis", text: "Em compras acima de R$ 299" },
    { Icon: RefreshCcw, title: "Troca grátis", text: "A primeira, em até 30 dias" },
    { Icon: CreditCard, title: "Até 10x sem juros", text: "Parcela mínima de R$ 30" },
    { Icon: BadgePercent, title: "5% OFF no PIX", text: "Aprovação na hora" },
  ];
  return (
    <section aria-label="Vantagens" className="border-b border-line bg-white">
      <ul className="container-site grid grid-cols-2 gap-y-6 py-6 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3 lg:justify-center lg:px-4">
            <Icon aria-hidden className="size-6 shrink-0" strokeWidth={1.5} />
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-ink-soft">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CategoryTiles() {
  const tiles = collections.filter((c) => c.slug !== "novidades" && c.slug !== "promocoes");
  return (
    <section aria-label="Compre por categoria" className="container-site">
      <h2 className="display mb-6 text-3xl sm:text-4xl">Compre por categoria</h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 xl:grid-cols-6">
        {tiles.map((c) => (
          <li key={c.slug}>
            <Link href={`/categoria/${c.slug}`} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-ink">
              <Image src={c.image} alt="" fill sizes="(min-width:1280px) 16vw, (min-width:768px) 31vw, 48vw" className="object-cover opacity-90 grayscale transition-[filter,transform] duration-500 ease-soft group-hover:scale-105 group-hover:grayscale-0" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
              <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white text-ink transition-transform duration-300 group-hover:rotate-45">
                <ArrowUpRight aria-hidden className="size-4" />
              </span>
              <span className="display absolute inset-x-0 bottom-0 p-4 text-base text-white [font-stretch:100%] [overflow-wrap:normal] sm:text-lg md:text-xl md:[font-stretch:125%] xl:text-lg">
                {c.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PromoBanners() {
  return (
    <section aria-label="Destaques da loja" className="container-site">
      <ul className="grid gap-3 md:grid-cols-3 md:gap-5">
        {editorial.banners.map((b) => (
          <li key={b.title}>
            <Link href={b.href} className="on-dark group relative flex aspect-[4/3] items-end overflow-hidden rounded-2xl bg-ink p-6 text-white md:aspect-[4/5] lg:aspect-[4/3]">
              <Image src={b.image} alt="" fill sizes="(min-width:768px) 33vw, 100vw" className="object-cover opacity-75 grayscale transition-transform duration-700 ease-soft group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
              <div className="relative">
                <p className="display text-3xl">{b.title}</p>
                <p className="mt-1 text-white/80">{b.text}</p>
                <span className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-semibold text-ink">{b.cta}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Lookbook() {
  const ig = site.social.find((s) => s.name === "Instagram")?.href ?? "#";
  return (
    <section aria-label="Lookbook" className="container-site">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 font-mono text-xs text-ink-soft">@{site.name.toLowerCase()}</p>
          <h2 className="display text-3xl sm:text-4xl">Nas ruas</h2>
        </div>
        <ButtonLink href={ig} target="_blank" rel="noopener noreferrer" variant="secondary">
          Seguir no Instagram
        </ButtonLink>
      </div>
      <ul className="grid grid-cols-4 gap-2 md:grid-cols-8">
        {editorial.lookbook.map((src, k) => (
          <li key={src} className={`relative aspect-square overflow-hidden rounded-xl bg-studio ${k > 3 ? "hidden md:block" : ""}`}>
            <Image src={src} alt="Look de cliente" fill sizes="(min-width:768px) 12vw, 25vw" className="object-cover grayscale transition-[filter] duration-500 hover:grayscale-0" />
          </li>
        ))}
      </ul>
    </section>
  );
}
