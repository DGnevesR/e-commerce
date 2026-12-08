"use client";

import { useEffect } from "react";
import { api, type ApiUser } from "@/lib/api";
import { useShop } from "@/lib/store";
import type { CartItem } from "@/lib/types";

/**
 * Liga o navegador à conta: confere a sessão (cookie httpOnly), junta sacola e
 * favoritos com os do servidor e, logado, salva as mudanças com um pequeno atraso.
 */
export function AccountSync() {
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const push = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const s = useShop.getState();
        if (!s.user) return;
        const items = s.cart.map(({ productId, color, size, qty }) => ({ productId, color, size, qty }));
        void api("/cart", { method: "PUT", body: { items } }).catch(() => {});
        void api("/favorites", { method: "PUT", body: { ids: s.favorites } }).catch(() => {});
      }, 700);
    };

    const start = async () => {
      if (!useShop.persist.hasHydrated()) await new Promise<void>((r) => useShop.persist.onFinishHydration(() => r()));
      try {
        const { user } = await api<{ user: ApiUser | null }>("/auth/me");
        if (!alive) return;
        const s = useShop.getState();
        if (!user) {
          if (s.user) s.signOut(); // sessão expirou no servidor
          return;
        }
        s.signIn({ name: user.name, email: user.email });
        if (user.body && !s.body) s.setBody(user.body);
        const [cart, favs] = await Promise.all([
          api<{ items: Omit<CartItem, "key">[] }>("/cart"),
          api<{ ids: string[] }>("/favorites"),
        ]);
        if (!alive) return;
        useShop.getState().mergeAccount(cart.items, favs.ids);
        push();
      } catch {
        // API fora do ar: o site segue funcionando só com o navegador.
      }
    };
    void start();

    const unsub = useShop.subscribe((s, prev) => {
      if (s.user && (s.cart !== prev.cart || s.favorites !== prev.favorites)) push();
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      unsub();
    };
  }, []);
  return null;
}
