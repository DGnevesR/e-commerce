import type { Metadata } from "next";
import { OutfitBuilder } from "./OutfitBuilder";

export const metadata: Metadata = {
  title: "Monte seu look",
  description: "Combine peças no provador virtual e leve o look inteiro de uma vez.",
};

export default function OutfitPage() {
  return <OutfitBuilder />;
}
