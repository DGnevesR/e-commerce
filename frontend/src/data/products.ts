import type { CategorySlug, ColorOption, Gender, GarmentId, Product, SizeStock } from "@/lib/types";
import garments from "./garments.json";
import { u } from "./images";

/* ----------------------------------------------------------------------------
 * Catálogo. Só imagens de produto (sem pessoas):
 *  - Drop 001: recortes da foto da arara + variações de cor (tools/garments).
 *  - Demais: fotos de produto do Unsplash (substitutas até as fotos oficiais).
 * O backend (backend/) usa este mesmo arquivo como semente do banco.
 * ------------------------------------------------------------------------- */

type SizeKind = "roupa" | "calcado" | "unico";

const LABELS: Record<SizeKind, string[]> = {
  roupa: ["PP", "P", "M", "G", "GG"],
  calcado: ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"],
  unico: ["U"],
};

/** Estoque determinístico: alguns tamanhos esgotados, alguns com "últimas unidades". */
function sizes(kind: SizeKind, seed: number): SizeStock[] {
  return LABELS[kind].map((label, i) => {
    const v = (seed * 7 + i * 5) % 11;
    return { label, stock: v === 0 ? 0 : v < 3 ? v : v + 4 };
  });
}

const FABRIC = {
  malha: ["100% algodão penteado, 240 g/m². Lavagem estonada.", "Lavar do avesso em água fria. Não usar alvejante. Secar à sombra."],
  moletom: ["80% algodão, 20% poliéster. Felpa por dentro, 380 g/m².", "Lavar do avesso em água fria. Não usar secadora."],
  jeans: ["100% algodão, denim 13 oz com lavagem.", "Lavar do avesso, poucas vezes, em água fria."],
  linho: ["55% linho, 45% viscose. Trama aberta e leve.", "Lavar à mão ou ciclo delicado. Passar ainda úmida."],
  plano: ["98% algodão, 2% elastano.", "Lavar à máquina em água fria. Passar em temperatura média."],
  casaco: ["Externo 100% poliéster; forro 100% viscose.", "Lavagem a seco recomendada."],
  tenis: ["Cabedal em couro e têxtil; solado de borracha.", "Limpar com pano úmido e sabão neutro. Não lavar à máquina."],
  acessorio: ["Materiais variados conforme o item.", "Guardar em local seco, longe do sol."],
} as const;

interface Seed {
  name: string;
  category: CategorySlug;
  gender: Gender;
  sport?: boolean;
  type: string;
  price: number;
  compareAt?: number;
  colors: ColorOption[];
  sizeKind: SizeKind;
  /** Número em data/images.ts ou id de foto do Unsplash. */
  images?: (number | string)[];
  tryOn?: GarmentId;
  fabric: keyof typeof FABRIC;
  description: string;
  tags: string[];
  isNew?: boolean;
  exclusive?: boolean;
}

const c = (name: string, hex: string): ColorOption => ({ name, hex });

/** Cores do drop vêm do manifesto gerado pelos recortes. */
function dropColors(id: GarmentId): ColorOption[] {
  return garments[id].colors.map((col) => ({ name: col.name, hex: col.hex, images: [col.image] }));
}

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const SEEDS: Seed[] = [
  // ── Drop 001 (provador virtual) ──────────────────────────────────────────
  { name: "Camiseta Oversized Memento", category: "unissex", gender: "unissex", type: "Camisetas", price: 149.9, colors: dropColors("tee"), sizeKind: "roupa", tryOn: "tee", fabric: "malha", isNew: true, exclusive: true, tags: ["oversized", "estampada", "streetwear", "drop"], description: "Modelagem boxy com ombro caído, malha pesada estonada e estampa Memento Mori em silk de alta densidade." },
  { name: "Moletom Zíper Catedral", category: "unissex", gender: "unissex", type: "Moletons", price: 329.9, compareAt: 389.9, colors: dropColors("hoodie"), sizeKind: "roupa", tryOn: "hoodie", fabric: "moletom", isNew: true, tags: ["capuz", "zíper", "cropped", "drop"], description: "Moletom cropped com zíper inteiro, capuz forrado, estampa catedral em tom sobre tom e escrita gótica na manga." },
  { name: "Calça Jeans Wide Thunder", category: "unissex", gender: "unissex", type: "Calças", price: 289.9, colors: dropColors("jeans"), sizeKind: "roupa", tryOn: "jeans", fabric: "jeans", isNew: true, exclusive: true, tags: ["wide leg", "bordado", "barra desfiada", "drop"], description: "Perna bem larga, cintura alta, bordado de raios em relevo e barra desfiada à mão." },
  { name: "Camisa Resort Linho", category: "unissex", gender: "unissex", type: "Camisas", price: 219.9, colors: dropColors("shirt"), sizeKind: "roupa", tryOn: "shirt", fabric: "linho", isNew: true, tags: ["linho", "gola camp", "verão", "drop"], description: "Camisa de gola camp em linho translúcido, bordado no peito e estampa desbotada nas costas." },

  // ── Roupas ───────────────────────────────────────────────────────────────
  { name: "Camiseta Básica Heavy", category: "masculino", gender: "unissex", type: "Camisetas", price: 99.9, colors: [c("Preto", "#111111")], sizeKind: "roupa", images: ["1618354691551-44de113f0164", 2], fabric: "malha", tags: ["básica", "preta"], description: "Malha 240 g/m², gola canelada firme e caimento reto. A camiseta que você repete." },
  { name: "Camiseta Graphic Original", category: "masculino", gender: "unissex", type: "Camisetas", price: 149.9, compareAt: 189.9, colors: [c("Off-white", "#ECE8DE")], sizeKind: "roupa", images: ["1627225924765-552d49cf47ad", "1627225793904-a2f900a6e4cf"], fabric: "malha", tags: ["estampada", "streetwear"], description: "Estampa frontal em silk de alta densidade." },
  { name: "Camiseta Azul Névoa", category: "masculino", gender: "unissex", type: "Camisetas", price: 109.9, colors: [c("Azul névoa", "#B7C9D9")], sizeKind: "roupa", images: [83], fabric: "malha", tags: ["básica", "cor"], description: "Algodão penteado em azul acinzentado, corte reto." },
  { name: "Moletom Careca Off-White", category: "masculino", gender: "unissex", type: "Moletons", price: 239.9, colors: [c("Off-white", "#ECE8DE")], sizeKind: "roupa", images: [10], fabric: "moletom", tags: ["básico", "conforto"], description: "Gola careca, ribanas largas e caimento levemente amplo." },
  { name: "Jaqueta Couro Sintético", category: "masculino", gender: "masculino", type: "Jaquetas", price: 599.9, compareAt: 799.9, colors: [c("Preto", "#111111")], sizeKind: "roupa", images: ["1727515546577-f7d82a47b51d", "1727518154538-59e7dc479f8f", "1727515192207-3dc860bfd773", "1727516299214-c4d54704b045"], fabric: "casaco", tags: ["couro", "biker"], description: "Modelo biker em couro sintético macio com ferragens grafite." },
  { name: "Jaqueta Varsity Areia", category: "masculino", gender: "unissex", type: "Jaquetas", price: 459.9, colors: [c("Areia", "#D8CCB4")], sizeKind: "roupa", images: ["1774413768903-057eb084133b", "1774413769417-29fde33e368b", "1774413768759-d3cc719c1a0e", "1774413768774-a499f1bd8e32"], fabric: "casaco", isNew: true, tags: ["bomber"], description: "Bomber em sarja com punhos e barra em ribana." },
  { name: "Calça Jeans Reta Índigo", category: "masculino", gender: "masculino", type: "Calças", price: 279.9, colors: [c("Índigo", "#2E3F5C")], sizeKind: "roupa", images: [22], fabric: "jeans", tags: ["jeans", "reta"], description: "Modelagem reta, cintura média e lavagem índigo uniforme." },
  { name: "Camisa Jeans Manga Longa", category: "masculino", gender: "masculino", type: "Camisas", price: 229.9, colors: [c("Azul médio", "#5B7FA6")], sizeKind: "roupa", images: [82], fabric: "plano", tags: ["jeans", "camisa"], description: "Denim leve, bolsos frontais e botões de pressão." },
  { name: "Camisa Social Branca", category: "masculino", gender: "masculino", type: "Camisas", price: 199.9, colors: [c("Branco", "#F7F7F5")], sizeKind: "roupa", images: [80], fabric: "plano", tags: ["social"], description: "Tricoline de algodão, colarinho firme e corte slim." },
  { name: "Suéter Tricô Off-White", category: "feminino", gender: "feminino", type: "Tricô", price: 289.9, colors: [c("Off-white", "#ECE8DE")], sizeKind: "unico", images: ["1765337210176-1bb643f4776b", "1765337210302-cb6271ae6f9f", "1765337210325-768dafc12989"], fabric: "malha", isNew: true, tags: ["tricô"], description: "Tricô macio com decote V e caimento solto, feito em tear." },

  // ── Calçados ─────────────────────────────────────────────────────────────
  { name: "Tênis Running Volt", category: "esportivo", gender: "unissex", sport: true, type: "Tênis", price: 599.9, compareAt: 699.9, colors: [c("Branco e laranja", "#F26B3A")], sizeKind: "calcado", images: ["1600185365926-3a2ce3cdb9eb", "1600185365778-7875a359b924", "1600185365483-26d7a4cc7519", "1600185652960-c9d8869d015c"], fabric: "tenis", tags: ["corrida", "amortecimento"], description: "Entressola com retorno de energia e cabedal em knit respirável." },
  { name: "Tênis Training Graphite", category: "esportivo", gender: "unissex", sport: true, type: "Tênis", price: 549.9, colors: [c("Grafite", "#55585C")], sizeKind: "calcado", images: [38], fabric: "tenis", tags: ["treino"], description: "Base estável para treino de força e solado com tração multidirecional." },
  { name: "Tênis Street Vermelho", category: "calcados", gender: "unissex", sport: true, type: "Tênis", price: 499.9, colors: [c("Vermelho", "#B3261E")], sizeKind: "calcado", images: ["1785237965098-b3c9b61d2b6c", "1785237965596-6fb5364d913a", 32], fabric: "tenis", tags: ["street"], description: "Silhueta de corrida retrô com cabedal em mesh e camurça." },
  { name: "Tênis Retrô Air", category: "calcados", gender: "unissex", type: "Tênis", price: 649.9, colors: [c("Off-white", "#ECE8DE")], sizeKind: "calcado", images: ["1718802319172-76d6ce3ba4d1", "1718802312665-d8219d8c64ed", "1718802312963-daa58ede8736"], fabric: "tenis", isNew: true, tags: ["retrô"], description: "Unidade de ar visível no calcanhar e recortes em camurça." },
  { name: "Tênis Couro Minimal", category: "calcados", gender: "unissex", type: "Tênis", price: 459.9, colors: [c("Branco", "#F7F7F5")], sizeKind: "calcado", images: ["1722489291844-b7ef817e10d5", "1722489291997-9aff86799ae5", "1722489291778-cb2a414d6ee0", "1722489291846-0bc130eac071"], fabric: "tenis", tags: ["couro", "básico"], description: "Couro liso, costura aparente e palmilha anatômica." },
  { name: "Tênis Skate Bordô", category: "calcados", gender: "unissex", type: "Tênis", price: 349.9, compareAt: 429.9, colors: [c("Bordô", "#6D1F2B")], sizeKind: "calcado", images: ["1771845222397-947dcdd55347", "1771844914108-8a2a7f0c485f", "1771844914102-93a0ce57625c"], fabric: "tenis", tags: ["skate"], description: "Lona resistente, biqueira reforçada e solado vulcanizado." },
  { name: "Tênis Pastel Dream", category: "calcados", gender: "feminino", type: "Tênis", price: 529.9, colors: [c("Lilás", "#C9B8E8")], sizeKind: "calcado", images: [34], fabric: "tenis", tags: ["chunky"], description: "Solado chunky e combinação de tons pastel." },
  { name: "Tênis Nobuck Caramelo", category: "calcados", gender: "masculino", type: "Tênis", price: 479.9, colors: [c("Caramelo", "#A8743E")], sizeKind: "calcado", images: [37], fabric: "tenis", tags: ["casual"], description: "Nobuck aveludado e solado de borracha crua." },
  { name: "Sapato Oxford Couro", category: "calcados", gender: "masculino", type: "Sapatos", price: 549.9, colors: [c("Marrom", "#6B3E1E")], sizeKind: "calcado", images: [79], fabric: "tenis", tags: ["social", "couro"], description: "Oxford em couro legítimo com solado de couro." },
  { name: "Scarpin Azul Royal", category: "calcados", gender: "feminino", type: "Saltos", price: 399.9, compareAt: 499.9, colors: [c("Azul royal", "#1F4FD1")], sizeKind: "calcado", images: [77], fabric: "tenis", tags: ["salto", "festa"], description: "Bico fino, salto de 9 cm e acabamento em verniz." },

  // ── Acessórios ───────────────────────────────────────────────────────────
  { name: "Boné Dad Hat Branco", category: "acessorios", gender: "unissex", type: "Bonés", price: 119.9, colors: [c("Branco", "#F7F7F5")], sizeKind: "unico", images: ["1775326521356-39f0ea9a2e5e", "1775326525952-dadb0b3575e8", 46], fabric: "acessorio", tags: ["boné"], description: "Aba curva, fecho ajustável de metal e bordado discreto." },
  { name: "Boné Washed Grafite", category: "acessorios", gender: "unissex", type: "Bonés", price: 129.9, colors: [c("Grafite", "#55585C")], sizeKind: "unico", images: [47], fabric: "acessorio", isNew: true, tags: ["boné", "lavado"], description: "Sarja estonada para um visual gasto desde o primeiro uso." },
  { name: "Mochila Couro Caramelo", category: "acessorios", gender: "unissex", sport: true, type: "Mochilas", price: 349.9, colors: [c("Caramelo", "#8B5A3C")], sizeKind: "unico", images: ["1622560480605-d83c853bc5c3", "1622560257067-108402fcedc0", "1622560481156-01fc7e1693e6"], fabric: "acessorio", tags: ["mochila", "notebook"], description: "Compartimento acolchoado para notebook de 15\" e tecido repelente à água." },
  { name: "Bolsa Estruturada Rubi", category: "acessorios", gender: "feminino", type: "Bolsas", price: 459.9, compareAt: 559.9, colors: [c("Vermelho", "#B3261E")], sizeKind: "unico", images: ["1789110855208-f346356650df", 49], fabric: "acessorio", tags: ["bolsa"], description: "Couro sintético estruturado com alça transversal removível." },
  { name: "Bolsa Palha Tangerina", category: "acessorios", gender: "feminino", type: "Bolsas", price: 389.9, colors: [c("Laranja", "#E46A2B")], sizeKind: "unico", images: ["1758959274047-b8a8b51be3b5", 50], fabric: "acessorio", tags: ["bolsa", "verão"], description: "Trama artesanal com forro interno e fecho magnético." },
  { name: "Óculos de Sol Classic", category: "acessorios", gender: "unissex", type: "Óculos", price: 259.9, colors: [c("Preto", "#111111")], sizeKind: "unico", images: ["1559070081-648fb00b2ed1", 52], fabric: "acessorio", tags: ["óculos", "uv400"], description: "Lentes com proteção UV400 e armação em acetato." },
  { name: "Relógio Chrono Steel", category: "acessorios", gender: "masculino", type: "Relógios", price: 899.9, compareAt: 1099.9, colors: [c("Aço", "#B8BCC2")], sizeKind: "unico", images: ["1629581678313-36cf745a9af9", "1629581081513-b5bd49769ff2", "1629581688635-5d88654e5bdd"], fabric: "acessorio", exclusive: true, tags: ["relógio"], description: "Cronógrafo em aço inox, resistente a 5 ATM." },
  { name: "Pulseira Elos Dourada", category: "acessorios", gender: "feminino", type: "Joias", price: 179.9, colors: [c("Dourado", "#C9A44C")], sizeKind: "unico", images: ["1777999802051-f6f0296e76af", "1778000000743-87e855360c51", 87], fabric: "acessorio", tags: ["pulseira"], description: "Banho de ouro 18k sobre latão, fecho lagosta." },
];

export const products: Product[] = SEEDS.map((s, i) => {
  const n = i + 1;
  const images = s.colors[0].images ?? (s.images ?? []).map((x) => (typeof x === "number" ? u(x) : `photo-${x}`));
  return {
    id: String(n),
    slug: slugify(s.name),
    sku: `VST-${String(n).padStart(4, "0")}`,
    name: s.name,
    category: s.category,
    gender: s.gender,
    sport: s.sport,
    type: s.type,
    price: s.price,
    compareAt: s.compareAt,
    colors: s.colors,
    sizes: sizes(s.sizeKind, n),
    images,
    tryOn: s.tryOn,
    isNew: s.isNew,
    exclusive: s.exclusive,
    rating: Math.min(5, 4.2 + ((n * 37) % 8) / 10),
    reviewCount: 12 + ((n * 53) % 240),
    sold: 40 + ((n * 97) % 2100) + (s.tryOn ? 1500 : 0),
    description: s.description,
    composition: FABRIC[s.fabric][0],
    care: FABRIC[s.fabric][1],
    tags: s.tags,
  };
});

/** Imagens da cor escolhida (cai nas imagens padrão). */
export function imagesFor(p: Product, color?: string) {
  return p.colors.find((c) => c.name === color)?.images ?? p.images;
}
