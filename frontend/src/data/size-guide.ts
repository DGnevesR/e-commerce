export const sizeGuide = {
  roupa: {
    title: "Roupas (adulto)",
    head: ["Tamanho", "Tórax/Busto (cm)", "Cintura (cm)", "Quadril (cm)"],
    rows: [
      ["PP", "82–86", "66–70", "86–90"],
      ["P", "88–92", "72–76", "92–96"],
      ["M", "94–98", "78–82", "98–102"],
      ["G", "100–106", "84–90", "104–110"],
      ["GG", "108–114", "92–98", "112–118"],
    ],
  },
  calcado: {
    title: "Calçados",
    head: ["Número (BR)", "Comprimento do pé (cm)"],
    rows: [
      ["34", "22,0"], ["35", "22,7"], ["36", "23,3"], ["37", "24,0"], ["38", "24,7"],
      ["39", "25,3"], ["40", "26,0"], ["41", "26,7"], ["42", "27,3"], ["43", "28,0"], ["44", "28,7"],
    ],
  },
  infantil: {
    title: "Infantil",
    head: ["Tamanho", "Idade", "Altura (cm)"],
    rows: [
      ["2", "1–2 anos", "86–92"],
      ["4", "3–4 anos", "98–104"],
      ["6", "5–6 anos", "110–116"],
      ["8", "7–8 anos", "122–128"],
      ["10", "9–10 anos", "134–140"],
    ],
  },
} as const;

export type SizeGuideKind = keyof typeof sizeGuide;
