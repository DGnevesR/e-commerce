import { ArrowUpRight, BadgePercent, CreditCard, RefreshCcw, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/bits";
import { collections } from "@/data/categories";
import garments from "@/data/garments.json";
import { Reveal } from "./Reveal";

/* Seções estáticas da home (componentes de servidor). Só imagens de produto. */

const cut = (id: keyof typeof garments, i = 0) => garments[id].colors[i].image;

function Shot({ src, className = "", sizes }: { src: string; className?: string; sizes: string }) {
  const cutout = src.startsWith("/");
  return (
    <span className={`relative block ${cutout ? "" : "overflow-hidden rounded-xl bg-white"} ${className}`}>
      <Image src={src} alt="" fill sizes={sizes} className={cutout ? "object-contain drop-shadow-[0_16px_14px_rgb(0_0_0/0.2)]" : "object-cover mix-blend-multiply"} />
    </span>
  );
}

export function Benefits() {
  const items = [
    { Icon: Truck, title: "Frete grátis", text: "Em compras acima de R$ 299" },
    { Icon: RefreshCcw, title: "Troca grátis", text: "A primeira, em até 30 dias" },
    { Icon: CreditCard, title: "Até 10x sem juros", text: "Parcela mínima de R$ 30" },
    { Icon: BadgePercent, title: "5% OFF no PIX", text: "Aprovação na hora" },
  ];
  return (
    <section aria-label="Vantagens" className="border-y border-line bg-white">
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
  const tiles = collections.filter((c) => !["novidades", "promocoes"].includes(c.slug));
  return (
    <section aria-label="Compre por categoria" className="container-site">
      <Reveal>
        <h2 className="display mb-6 text-3xl sm:text-4xl">Compre por categoria</h2>
      </Reveal>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 xl:grid-cols-6">
        {tiles.map((c, i) => (
          <Reveal as="li" key={c.slug} delay={i * 0.06}>
            <Link href={`/categoria/${c.slug}`} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-gradient-to-b from-studio to-studio-deep">
              <span className="absolute inset-x-[12%] top-[10%] bottom-[22%] transition-transform duration-500 ease-soft group-hover:-translate-y-2 group-hover:scale-105">
                <Shot src={c.images[0]} sizes="(min-width:1280px) 14vw, 40vw" className="h-full w-full" />
              </span>
              <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white text-ink transition-transform duration-300 group-hover:rotate-45">
                <ArrowUpRight aria-hidden className="size-4" />
              </span>
              <span className="display absolute inset-x-0 bottom-0 p-4 text-base [font-stretch:100%] [overflow-wrap:normal] sm:text-lg md:text-xl md:[font-stretch:125%] xl:text-lg">
                {c.name}
              </span>
            </Link>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

/** Banners com composições de recortes (sem fotos de pessoas). */
export function PromoBanners() {
  const banners = [
    { title: "Novos drops", text: "Toda semana", cta: "Explorar", href: "/categoria/novidades", imgs: [cut("hoodie", 2), cut("hoodie", 3)], tone: "dark" },
    { title: "Essenciais", text: "A camiseta em 5 cores", cta: "Ver cores", href: "/produto/camiseta-oversized-memento", imgs: [cut("tee", 1), cut("tee", 2), cut("tee", 4)], tone: "light" },
    { title: "Até 25% OFF", text: "Por tempo limitado", cta: "Ver promoções", href: "/categoria/promocoes", imgs: [cut("jeans", 1), cut("shirt", 2)], tone: "dark" },
  ];
  return (
    <section aria-label="Destaques da loja" className="container-site">
      <ul className="grid gap-3 md:grid-cols-3 md:gap-5">
        {banners.map((b, i) => (
          <Reveal as="li" key={b.title} delay={i * 0.08}>
            <Link
              href={b.href}
              className={`group relative flex aspect-[4/3] items-end overflow-hidden rounded-2xl p-6 md:aspect-[4/5] lg:aspect-[4/3] ${b.tone === "dark" ? "on-dark bg-ink text-white" : "bg-gradient-to-br from-studio to-studio-deep"}`}
            >
              <span className="absolute inset-y-6 right-4 flex w-[62%] items-center justify-end">
                {b.imgs.map((src, k) => (
                  <span key={src} className="relative -ml-[18%] h-full w-1/2 transition-transform duration-500 ease-soft first:ml-0 group-hover:-translate-y-2" style={{ transitionDelay: `${k * 60}ms`, rotate: `${(k - 1) * 4}deg` }}>
                    <Shot src={src} sizes="18vw" className="h-full w-full" />
                  </span>
                ))}
              </span>
              <div className="relative">
                <p className="display text-3xl">{b.title}</p>
                <p className={b.tone === "dark" ? "mt-1 text-white/75" : "mt-1 text-ink-soft"}>{b.text}</p>
                <span className={`mt-4 inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold transition-transform group-hover:translate-x-1 ${b.tone === "dark" ? "bg-white text-ink" : "bg-ink text-white"}`}>{b.cta}</span>
              </div>
            </Link>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

/** Chamada do provador 3D. */
export function FittingPromo() {
  const steps = [
    ["01", "Seu corpo", "Altura e peso. O manequim 3D se ajusta na hora."],
    ["02", "As peças", "Vista o drop em qualquer cor e tamanho."],
    ["03", "O look", "Veja o caimento e leve tudo de uma vez."],
  ];
  return (
    <section aria-labelledby="provador" className="on-dark bg-ink py-20 text-white">
      <div className="container-site grid items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <p className="font-mono text-xs text-white/60">Provador virtual · Blender + 3D</p>
          <h2 id="provador" className="display mt-3 text-4xl sm:text-6xl">
            Prove antes
            <br />
            de comprar
          </h2>
          <ol className="mt-8 space-y-5">
            {steps.map(([n, t, d]) => (
              <li key={n} className="flex gap-4 border-t border-white/15 pt-4">
                <span className="font-mono text-sm text-white/50">{n}</span>
                <span>
                  <strong className="block">{t}</strong>
                  <span className="text-white/70">{d}</span>
                </span>
              </li>
            ))}
          </ol>
          <ButtonLink href="/monte-seu-look" variant="light" className="mt-8">
            Abrir o provador
          </ButtonLink>
        </Reveal>
        <Reveal delay={0.15} className="relative mx-auto aspect-[4/5] w-full max-w-md">
          <span className="absolute inset-0 rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_35%,#3a3a38,#121212_70%)]" />
          <span className="absolute left-1/2 top-[8%] h-[52%] w-[62%] -translate-x-1/2 animate-float">
            <Shot src={cut("hoodie")} sizes="30vw" className="h-full w-full" />
          </span>
          <span className="absolute bottom-[6%] left-1/2 h-[50%] w-[44%] -translate-x-1/2 animate-float" style={{ animationDelay: "-2s" }}>
            <Shot src={cut("jeans", 1)} sizes="24vw" className="h-full w-full" />
          </span>
        </Reveal>
      </div>
    </section>
  );
}
