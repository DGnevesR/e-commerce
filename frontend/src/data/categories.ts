import type { Collection } from "@/lib/types";
import garments from "./garments.json";
import { u } from "./images";

const g = (id: keyof typeof garments, i = 0) => garments[id].colors[i].image;

/** Ordem = ordem na barra de categorias. Imagens só de produto (sem pessoas). */
export const collections: Collection[] = [
  { slug: "novidades", name: "Novidades", blurb: "O que acabou de chegar. Drops novos toda semana.", images: [g("tee", 2), g("jeans", 1), g("hoodie", 1)] },
  { slug: "drop-001", name: "Drop 001", blurb: "Quatro peças, várias cores. Prove no provador virtual antes de comprar.", images: [g("tee"), g("hoodie"), g("jeans"), g("shirt")] },
  { slug: "masculino", name: "Masculino", blurb: "Camisetas, moletons, jaquetas, camisas e calçados.", images: [g("hoodie"), u(14), g("jeans")] },
  { slug: "feminino", name: "Feminino", blurb: "Peças unissex do drop, tricô, bolsas e calçados.", images: [g("shirt", 3), u(68), u(49)] },
  { slug: "esportivo", name: "Esportivo", blurb: "Tênis de corrida e treino, mochila e básicos.", images: [u(35), u(38), u(48)] },
  { slug: "calcados", name: "Calçados", blurb: "Tênis, sapatos e saltos.", images: [u(36), u(33), u(77)] },
  { slug: "acessorios", name: "Acessórios", blurb: "Bonés, bolsas, óculos, relógios e joias.", images: [u(47), u(52), u(50)] },
  { slug: "promocoes", name: "Promoções", blurb: "Peças com preço especial por tempo limitado.", images: [g("hoodie", 2), u(39), u(14)] },
];

export const editorial = {
  /** Foto original da arara (sem pessoas), recortada sem o texto do rodapé. */
  rack: "/editorial/rack.webp",
  drop: { code: "DROP 002", date: "19.12 · 10h" },
};
