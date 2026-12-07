"use client";

import { Heart, House, Search, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useShop, useShopHydrated, useUi } from "@/lib/store";

/** Navegação inferior estilo app (só no celular). */
export function MobileBottomNav() {
  const pathname = usePathname();
  const hydrated = useShopHydrated();
  const bag = useShop((s) => s.cart.reduce((n, i) => n + i.qty, 0));
  const favs = useShop((s) => s.favorites.length);
  const openCart = useUi((s) => s.openCart);

  const item = "relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]";
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const dot = (n: number) =>
    hydrated && n ? (
      <span className="absolute right-[calc(50%-18px)] top-1 grid min-w-4 place-items-center rounded-full bg-ink px-1 font-mono text-[9px] leading-4 text-white">{n}</span>
    ) : null;

  return (
    <nav aria-label="Navegação rápida" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <ul className="flex">
        {[
          { href: "/", label: "Início", Icon: House },
          { href: "/busca", label: "Buscar", Icon: Search },
          { href: "/favoritos", label: "Favoritos", Icon: Heart, n: favs },
        ].map(({ href, label, Icon, n }) => (
          <li key={href} className="flex flex-1">
            <Link href={href} aria-current={isActive(href) ? "page" : undefined} className={`${item} ${isActive(href) ? "font-semibold text-ink" : "text-ink-soft"}`}>
              <Icon aria-hidden className={`size-5 ${isActive(href) ? "fill-ink/10" : ""}`} />
              {label}
              {dot(n ?? 0)}
            </Link>
          </li>
        ))}
        <li className="flex flex-1">
          <button type="button" onClick={openCart} className={`${item} text-ink-soft`}>
            <ShoppingBag aria-hidden className="size-5" />
            Sacola
            {dot(bag)}
          </button>
        </li>
        <li className="flex flex-1">
          <Link href="/conta" aria-current={isActive("/conta") ? "page" : undefined} className={`${item} ${isActive("/conta") ? "font-semibold text-ink" : "text-ink-soft"}`}>
            <User aria-hidden className="size-5" />
            Conta
          </Link>
        </li>
      </ul>
    </nav>
  );
}
