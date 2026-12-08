"use client";

import { ChevronRight, Heart, Menu, ShoppingBag, User } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { site } from "@/data/site";
import { getCollectionProducts, getCollections, typesOf } from "@/lib/catalog";
import { spring } from "@/lib/motion";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import { Drawer } from "@/components/ui/Drawer";
import { SearchBox } from "./SearchBox";

const NAV = getCollections().map((c) => ({
  ...c,
  types: c.slug === "novidades" || c.slug === "promocoes" ? [] : typesOf(getCollectionProducts(c.slug)),
}));

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${site.name} — página inicial`} className={`display text-2xl lg:text-[28px] ${className}`}>
      {site.name}
    </Link>
  );
}

/** Contador que "pula" com mola quando o número muda (causa e efeito no mesmo quadro). */
export function Count({ n, className = "absolute -right-0.5 -top-0.5 min-w-[18px] text-[10px] leading-[18px]" }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <motion.span
      key={n}
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      transition={spring.pop}
      className={`grid place-items-center rounded-full bg-ink px-1 font-mono text-white ${className}`}
    >
      {n > 99 ? "99+" : n}
    </motion.span>
  );
}

function IconLink({ href, label, Icon, count = 0, className = "" }: { href: string; label: string; Icon: ComponentType<{ className?: string }>; count?: number; className?: string }) {
  return (
    <Link href={href} aria-label={count ? `${label} (${count})` : label} className={`press relative rounded-full p-2.5 hover:bg-studio ${className}`}>
      <Icon aria-hidden className="size-[22px]" />
      <Count n={count} />
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  const hydrated = useShopHydrated();
  const cartCount = useShop((s) => s.cart.reduce((n, i) => n + i.qty, 0));
  const favCount = useShop((s) => s.favorites.length);
  const openCart = useUi((s) => s.openCart);
  const menuOpen = useUi((s) => s.menuOpen);
  const setMenu = useUi((s) => s.setMenu);
  const bag = hydrated ? cartCount : 0;

  return (
    <header className="material sticky top-0 z-40 border-b border-line">
      <div className="container-site flex flex-wrap items-center gap-x-2 lg:flex-nowrap lg:gap-x-10">
        <button type="button" onClick={() => setMenu(true)} aria-label="Abrir menu" className="press -ml-2 rounded-full p-2.5 hover:bg-studio lg:hidden">
          <Menu aria-hidden className="size-[22px]" />
        </button>
        <div className="flex h-16 items-center lg:h-20">
          <Logo />
        </div>
        <div className="order-last w-full pb-3 lg:order-none lg:max-w-xl lg:flex-1 lg:pb-0">
          <SearchBox />
        </div>
        <nav aria-label="Atalhos" className="ml-auto flex items-center">
          <IconLink href="/favoritos" label="Favoritos" Icon={Heart} count={hydrated ? favCount : 0} className="hidden sm:block" />
          <IconLink href="/conta" label="Minha conta" Icon={User} className="hidden sm:block" />
          <button type="button" data-cart-target onClick={openCart} aria-label={`Abrir sacola${bag ? ` (${bag} itens)` : ""}`} className="press relative rounded-full p-2.5 hover:bg-studio">
            <ShoppingBag aria-hidden className="size-[22px]" />
            <Count n={bag} />
          </button>
        </nav>
      </div>

      {/* Barra de categorias + mega menu */}
      <nav aria-label="Categorias" className="relative border-t border-line">
        <ul className="container-site no-scrollbar flex gap-1 overflow-x-auto lg:justify-center lg:gap-2 lg:overflow-visible">
          {NAV.map((c) => {
            const href = `/categoria/${c.slug}`;
            const active = pathname.startsWith(href);
            return (
              <li key={c.slug} className="group shrink-0">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative block px-3 py-3 text-sm font-semibold uppercase transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-200 hover:after:scale-x-100 ${
                    active ? "after:scale-x-100" : ""
                  } ${c.slug === "promocoes" ? "text-sale" : "text-ink"}`}
                >
                  {c.name}
                </Link>
                {c.types.length ? (
                  <div className="invisible absolute inset-x-0 top-full z-40 hidden border-y border-line bg-paper -translate-y-2 opacity-0 shadow-xl transition-[opacity,visibility,translate] duration-300 ease-soft group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 lg:block">
                    <div className="container-site grid grid-cols-12 gap-8 py-8">
                      <div className="col-span-3">
                        <p className="display text-3xl">{c.name}</p>
                        <p className="mt-3 text-sm text-ink-soft">{c.blurb}</p>
                        <Link href={href} className="mt-5 inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4">
                          Ver tudo <ChevronRight aria-hidden className="size-4" />
                        </Link>
                      </div>
                      <ul className="col-span-5 grid grid-cols-2 content-start gap-x-6 gap-y-1">
                        {c.types.map((t) => (
                          <li key={t.name}>
                            <Link href={`${href}?tipo=${encodeURIComponent(t.name)}`} className="flex items-baseline justify-between rounded-lg px-2 py-2 hover:bg-studio">
                              <span>{t.name}</span>
                              <span className="font-mono text-xs text-ink-soft">{t.count}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <Link href={href} className="col-span-4 flex aspect-[16/10] items-end justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-b from-studio to-studio-deep px-4 pt-4" tabIndex={-1}>
                        {c.images.slice(0, 3).map((src) => (
                          <span key={src} className={`relative h-[85%] flex-1 ${src.startsWith("/") ? "" : "overflow-hidden rounded-xl bg-white"}`}>
                            <Image src={src} alt="" fill sizes="10vw" className={src.startsWith("/") ? "object-contain" : "object-cover mix-blend-multiply"} />
                          </span>
                        ))}
                      </Link>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
          <li className="shrink-0">
            <Link href="/monte-seu-look" className="block px-3 py-3 font-mono text-sm font-semibold text-ink-soft hover:text-ink">
              Monte seu look
            </Link>
          </li>
        </ul>
      </nav>

      <Drawer open={menuOpen} onClose={() => setMenu(false)} title="Menu" side="left">
        <ul className="divide-y divide-line">
          {NAV.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/categoria/${c.slug}`}
                onClick={() => setMenu(false)}
                className={`flex items-center justify-between px-5 py-4 display text-xl ${c.slug === "promocoes" ? "text-sale" : ""}`}
              >
                {c.name}
                <ChevronRight aria-hidden className="size-5" />
              </Link>
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-1 px-5 pb-8 text-[15px]">
          {[
            ["/monte-seu-look", "Monte seu look"],
            ["/favoritos", "Favoritos"],
            ["/conta", "Minha conta"],
            ["/ajuda", "Central de ajuda"],
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} onClick={() => setMenu(false)} className="block py-2 underline-offset-4 hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </Drawer>
    </header>
  );
}
