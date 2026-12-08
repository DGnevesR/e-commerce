import type { Metadata } from "next";
import { FittingRoom } from "./FittingRoom";

export const metadata: Metadata = {
  title: "Monte seu look — provador virtual",
  description: "Informe altura e peso, veja o manequim 3D com o seu corpo e prove as peças do Drop 001 em várias cores.",
};

export default function OutfitPage() {
  return <FittingRoom />;
}
