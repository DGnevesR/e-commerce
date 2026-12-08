"use client";

import { Heart, House, Search, ShoppingBag, User } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { spring } from "@/lib/motion";
import { useShop, useShopHydrated, useUi } from "@/lib/store";
import { Count } from "./Header";

/** Navegação inferior estilo tab bar do iOS (só no celular): material translúcido e
 *  um indicador que desliza até a aba ativa. */
export function MobileBottomNav() {
  const pathname = usePathname();
  const hydrated = useShopHydrated();
  const bag = useShop((s) => s.cart.reduce((n, i) => n + i.qty, 0));
  const favs = useShop((s) => s.favorites.length);
  const openCart = useUi((s) => s.openCart);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const tabs = [
    { href: "/", label: "Início", Icon: House },
    { href: "/busca", label: "Buscar", Icon: Search },
    { href: "/favoritos", label: "Favoritos", Icon: Heart, n: favs },
    { label: "Sacola", Icon: ShoppingBag, n: bag },
    { href: "/conta", label: "Conta", Icon: User },
  ];

  return (
    <nav aria-label="Navegação rápida" className="material fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="flex">
        {tabs.map(({ href, label, Icon, n }) => {
          const active = href ? isActive(href) : false;
          const inner = <Tab label={label} Icon={Icon} active={active} badge={hydrated ? (n ?? 0) : 0} />;
          const cls = `press relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "font-semibold text-ink" : "text-ink-soft"}`;
          return (
            <li key={label} className="flex flex-1">
              {href ? (
                <Link href={href} aria-current={active ? "page" : undefined} className={cls}>
                  {inner}
                </Link>
              ) : (
                <button type="button" onClick={openCart} className={cls}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Tab({ label, Icon, active, badge }: { label: string; Icon: ComponentType<{ className?: string }>; active: boolean; badge: number }): ReactNode {
  return (
    <>
      <span className="relative grid h-7 w-12 place-items-center">
        {active ? <motion.span layoutId="tab-pill" transition={spring.snappy} className="absolute inset-0 rounded-full bg-ink/[0.08]" /> : null}
        <Icon className="relative size-5" />
        <Count n={badge} className="absolute -right-1 -top-1 min-w-4 text-[9px] leading-4" />
      </span>
      {label}
    </>
  );
}
