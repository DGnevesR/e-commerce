"use client";

import { useState } from "react";
import { imagesFor } from "@/lib/catalog";
import type { Product } from "@/lib/types";
import { Gallery } from "./Gallery";
import { PurchasePanel } from "./PurchasePanel";

/** Galeria + compra compartilham a cor escolhida (as fotos trocam com a cor). */
export function ProductView({ p }: { p: Product }) {
  const [color, setColor] = useState(p.colors[0].name);
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-7">
        <Gallery p={p} images={imagesFor(p, color)} />
      </div>
      <div className="lg:col-span-5">
        <div className="lg:sticky lg:top-36">
          <PurchasePanel p={p} color={color} onColor={setColor} />
        </div>
      </div>
    </div>
  );
}
