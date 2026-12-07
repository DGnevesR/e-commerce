"use client";

import { useEffect } from "react";
import { useShop } from "@/lib/store";

/** Lê o localStorage depois da hidratação para o HTML do servidor bater com o do cliente. */
export function StoreHydrator() {
  useEffect(() => {
    void useShop.persist.rehydrate();
  }, []);
  return null;
}
