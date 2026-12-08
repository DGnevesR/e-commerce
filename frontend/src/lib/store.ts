"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BodyProfile, CartItem, SavedLook, ShippingOption } from "./types";

interface ShopState {
  cart: CartItem[];
  favorites: string[];
  recent: string[];
  looks: SavedLook[];
  searches: string[];
  user: { name: string; email: string } | null;
  coupon: string | null;
  shipping: { cep: string; option: ShippingOption } | null;
  /** Altura/peso do provador (também sugere tamanho na página de produto). */
  body: BodyProfile | null;
  setBody: (b: BodyProfile) => void;

  addToCart: (productId: string, color: string, size: string, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  toggleFavorite: (id: string) => boolean;
  addRecent: (id: string) => void;
  addSearch: (q: string) => void;
  clearSearches: () => void;
  setCoupon: (code: string | null) => void;
  setShipping: (s: ShopState["shipping"]) => void;
  saveLook: (look: SavedLook) => void;
  removeLook: (id: string) => void;
  signIn: (user: { name: string; email: string }) => void;
  signOut: () => void;
  /** Junta a sacola/favoritos da conta (servidor) com os deste navegador. */
  mergeAccount: (cart: Omit<CartItem, "key">[], favorites: string[]) => void;
}

const MAX_QTY = 10;

/** Estado persistido no navegador (mock do backend). Chave: "vestra-store". */
export const useShop = create<ShopState>()(
  persist(
    (set, get) => ({
      cart: [],
      favorites: [],
      recent: [],
      looks: [],
      searches: [],
      user: null,
      coupon: null,
      shipping: null,
      body: null,
      setBody: (body) => set({ body }),

      addToCart: (productId, color, size, qty = 1) =>
        set((s) => {
          const key = `${productId}|${color}|${size}`;
          const found = s.cart.find((i) => i.key === key);
          if (found) {
            return {
              cart: s.cart.map((i) => (i.key === key ? { ...i, qty: Math.min(MAX_QTY, i.qty + qty) } : i)),
            };
          }
          return { cart: [...s.cart, { key, productId, color, size, qty }] };
        }),
      setQty: (key, qty) =>
        set((s) => ({
          cart: s.cart.map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : i)),
        })),
      removeFromCart: (key) => set((s) => ({ cart: s.cart.filter((i) => i.key !== key) })),
      clearCart: () => set({ cart: [], coupon: null }),

      toggleFavorite: (id) => {
        const has = get().favorites.includes(id);
        set((s) => ({ favorites: has ? s.favorites.filter((f) => f !== id) : [id, ...s.favorites] }));
        return !has;
      },
      addRecent: (id) => set((s) => ({ recent: [id, ...s.recent.filter((r) => r !== id)].slice(0, 12) })),
      addSearch: (q) => {
        const t = q.trim();
        if (!t) return;
        set((s) => ({ searches: [t, ...s.searches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6) }));
      },
      clearSearches: () => set({ searches: [] }),
      setCoupon: (coupon) => set({ coupon }),
      setShipping: (shipping) => set({ shipping }),
      saveLook: (look) => set((s) => ({ looks: [look, ...s.looks].slice(0, 12) })),
      removeLook: (id) => set((s) => ({ looks: s.looks.filter((l) => l.id !== id) })),
      signIn: (user) => set({ user }),
      signOut: () => set({ user: null }),
      mergeAccount: (serverCart, serverFavs) =>
        set((s) => {
          const merged = new Map(s.cart.map((c) => [c.key, c]));
          for (const it of serverCart) {
            const key = `${it.productId}|${it.color}|${it.size}`;
            const local = merged.get(key);
            merged.set(key, { ...it, key, qty: Math.min(MAX_QTY, Math.max(local?.qty ?? 0, it.qty)) });
          }
          return { cart: [...merged.values()], favorites: [...new Set([...s.favorites, ...serverFavs])] };
        }),
    }),
    {
      name: "vestra-store",
      // window.* para não tocar no localStorage experimental do Node no servidor.
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
      // v2: catálogo novo (ids mudaram) e looks com cor/tamanho → zera listas antigas.
      version: 2,
      migrate: (persisted, from) => {
        const s = persisted as Partial<ShopState>;
        return from < 2 ? { ...s, cart: [], favorites: [], recent: [], looks: [] } : s;
      },
      partialize: ({ cart, favorites, recent, looks, searches, user, coupon, shipping, body }) => ({
        cart,
        favorites,
        recent,
        looks,
        searches,
        user,
        coupon,
        shipping,
        body,
      }),
    },
  ),
);

/** true depois que o localStorage foi lido (evita "piscar" estado vazio). */
export function useShopHydrated() {
  return useSyncExternalStore(
    (cb) => useShop.persist.onFinishHydration(cb),
    () => useShop.persist.hasHydrated(),
    () => false,
  );
}

/* ── Estado de interface (não persistido) ─────────────────────────────── */

export interface Toast {
  id: number;
  title: string;
  description?: string;
  href?: string;
  hrefLabel?: string;
}

export interface Fly {
  id: number;
  src: string;
  from: { x: number; y: number; w: number; h: number };
}

interface UiState {
  cartOpen: boolean;
  menuOpen: boolean;
  toasts: Toast[];
  /** Imagem "voando" até a sacola ao adicionar um produto. */
  flights: Fly[];
  openCart: () => void;
  closeCart: () => void;
  setMenu: (open: boolean) => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
  flyToCart: (src: string, rect: DOMRect) => void;
  landed: (id: number) => void;
}

let toastId = 0;

export const useUi = create<UiState>()((set) => ({
  cartOpen: false,
  menuOpen: false,
  toasts: [],
  flights: [],
  flyToCart: (src, r) =>
    set((s) => ({ flights: [...s.flights, { id: ++toastId, src, from: { x: r.x, y: r.y, w: r.width, h: r.height } }] })),
  landed: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),
  openCart: () => set({ cartOpen: true, menuOpen: false }),
  closeCart: () => set({ cartOpen: false }),
  setMenu: (menuOpen) => set({ menuOpen }),
  toast: (t) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 3800);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
