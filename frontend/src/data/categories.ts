import type { Collection } from "@/lib/types";
import { u } from "./images";

/** Ordem = ordem na barra de categorias. */
export const collections: Collection[] = [
  { slug: "novidades", name: "Novidades", blurb: "O que acabou de chegar. Drops novos toda semana.", image: u(63) },
  { slug: "masculino", name: "Masculino", blurb: "Camisetas, moletons, jaquetas e alfaiataria.", image: u(4) },
  { slug: "feminino", name: "Feminino", blurb: "Vestidos, casacos, tricô e básicos.", image: u(59) },
  { slug: "esportivo", name: "Esportivo", blurb: "Feito pra se mover: treino, corrida e yoga.", image: u(41) },
  { slug: "infantil", name: "Infantil", blurb: "Conforto e resistência para a brincadeira.", image: u(54) },
  { slug: "calcados", name: "Calçados", blurb: "Tênis, sapatos e saltos.", image: u(36) },
  { slug: "acessorios", name: "Acessórios", blurb: "Bonés, bolsas, óculos, relógios e joias.", image: u(47) },
  { slug: "promocoes", name: "Promoções", blurb: "Peças com preço especial por tempo limitado.", image: u(19) },
];

export const editorial = {
  hero: [
    {
      kicker: "Drop 002 · Verão 27",
      title: "Nova era",
      text: "Essenciais em preto, branco e cinza. Feitos para repetir.",
      image: u(13),
      focus: "50% 18%",
      primary: { label: "Ver o drop", href: "/categoria/novidades" },
      secondary: { label: "Masculino", href: "/categoria/masculino" },
    },
    {
      kicker: "Coleção esportiva",
      title: "Feito pra se mover",
      text: "Tecidos de secagem rápida para treino, corrida e yoga.",
      image: u(41),
      focus: "50% 35%",
      primary: { label: "Comprar esportivo", href: "/categoria/esportivo" },
      secondary: { label: "Tênis", href: "/categoria/calcados" },
    },
    {
      kicker: "Novo · Provador virtual",
      title: "Monte seu look",
      text: "Combine peças, veja o resultado e leve tudo de uma vez.",
      image: u(70),
      focus: "50% 40%",
      primary: { label: "Montar agora", href: "/monte-seu-look" },
      secondary: { label: "Feminino", href: "/categoria/feminino" },
    },
  ],
  banners: [
    { title: "Novos drops", text: "Toda semana", cta: "Explorar", href: "/categoria/novidades", image: u(63) },
    { title: "Essenciais", text: "Peças que combinam com tudo", cta: "Explorar", href: "/categoria/masculino?tipo=Camisetas", image: u(56) },
    { title: "Até 25% OFF", text: "Por tempo limitado", cta: "Ver promoções", href: "/categoria/promocoes", image: u(19) },
  ],
  lookbook: [4, 17, 30, 62, 66, 44, 61, 65].map(u),
  drop: { code: "DROP 003", date: "19.12 · 10h", image: u(57) },
};
