import type { CategorySlug, ColorOption, LookLayer, Product, SizeStock } from "@/lib/types";
import { u } from "./images";

/* ----------------------------------------------------------------------------
 * Catálogo MOCK. Quando o backend existir, estes dados virão da API
 * (ver vault/04 - Técnico/Plano do backend.md). Valores determinísticos.
 * ------------------------------------------------------------------------- */

const C = {
  preto: { name: "Preto", hex: "#111111" },
  branco: { name: "Branco", hex: "#F7F7F5" },
  offwhite: { name: "Off-white", hex: "#ECE8DE" },
  cinza: { name: "Cinza mescla", hex: "#9B9B98" },
  grafite: { name: "Grafite", hex: "#55585C" },
  indigo: { name: "Índigo", hex: "#2E3F5C" },
  azul: { name: "Azul", hex: "#5B7FA6" },
  marinho: { name: "Marinho", hex: "#1F2A44" },
  caqui: { name: "Caqui", hex: "#C2A878" },
  caramelo: { name: "Caramelo", hex: "#A8743E" },
  terracota: { name: "Terracota", hex: "#B5562F" },
  vermelho: { name: "Vermelho", hex: "#B3261E" },
  bordo: { name: "Bordô", hex: "#6D1F2B" },
  rose: { name: "Rosé", hex: "#D9A79A" },
  laranja: { name: "Laranja", hex: "#E46A2B" },
  amarelo: { name: "Amarelo", hex: "#E8B931" },
  oliva: { name: "Verde oliva", hex: "#5E6B3A" },
  neon: { name: "Verde neon", hex: "#C6F432" },
  lilas: { name: "Lilás", hex: "#C9B8E8" },
  royal: { name: "Azul royal", hex: "#1F4FD1" },
  marrom: { name: "Marrom", hex: "#6B3E1E" },
  aco: { name: "Aço", hex: "#B8BCC2" },
  dourado: { name: "Dourado", hex: "#C9A44C" },
  serenity: { name: "Azul serenity", hex: "#A9BCD0" },
} satisfies Record<string, ColorOption>;

type SizeKind = "roupa" | "calcado" | "infantil" | "unico";

const LABELS: Record<SizeKind, string[]> = {
  roupa: ["PP", "P", "M", "G", "GG"],
  calcado: ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"],
  infantil: ["2", "4", "6", "8", "10"],
  unico: ["U"],
};

/** Estoque determinístico: alguns tamanhos esgotados, alguns com "últimas unidades". */
function sizes(kind: SizeKind, seed: number): SizeStock[] {
  return LABELS[kind].map((label, i) => {
    const v = (seed * 7 + i * 5) % 11;
    return { label, stock: v === 0 ? 0 : v < 3 ? v : v + 4 };
  });
}

const DEFAULTS: Record<string, { composition: string; care: string }> = {
  malha: {
    composition: "100% algodão penteado, 220 g/m².",
    care: "Lavar à máquina em água fria, do avesso. Não usar alvejante. Secar à sombra.",
  },
  moletom: {
    composition: "80% algodão, 20% poliéster. Felpa por dentro.",
    care: "Lavar do avesso em água fria. Não usar secadora.",
  },
  plano: {
    composition: "98% algodão, 2% elastano.",
    care: "Lavar à máquina em água fria. Passar em temperatura média.",
  },
  casaco: {
    composition: "Tecido externo 100% poliéster; forro 100% viscose.",
    care: "Lavagem a seco recomendada.",
  },
  tenis: {
    composition: "Cabedal em couro e têxtil; solado de borracha.",
    care: "Limpar com pano úmido e sabão neutro. Não lavar à máquina.",
  },
  acessorio: {
    composition: "Materiais variados conforme o item.",
    care: "Guardar em local seco, longe do sol.",
  },
  esporte: {
    composition: "88% poliamida, 12% elastano. Secagem rápida, proteção UV 50+.",
    care: "Lavar em água fria. Não usar amaciante.",
  },
};

interface Seed {
  name: string;
  category: CategorySlug;
  type: string;
  layer: LookLayer;
  price: number;
  compareAt?: number;
  colors: ColorOption[];
  sizeKind: SizeKind;
  images: number[];
  fabric: keyof typeof DEFAULTS;
  description: string;
  tags: string[];
  isNew?: boolean;
  exclusive?: boolean;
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
  // ── Masculino ────────────────────────────────────────────────────────────
  { name: "Camiseta Oversized Essential", category: "masculino", type: "Camisetas", layer: "top", price: 129.9, colors: [C.preto, C.offwhite, C.cinza], sizeKind: "roupa", images: [75, 6], fabric: "malha", isNew: true, tags: ["oversized", "básica", "streetwear"], description: "Modelagem ampla, ombro caído e malha encorpada. A base de qualquer look." },
  { name: "Camiseta Box Fit Branca", category: "masculino", type: "Camisetas", layer: "top", price: 119.9, colors: [C.branco], sizeKind: "roupa", images: [73, 1], fabric: "malha", tags: ["básica", "branca"], description: "Corte reto e gola canelada firme. Fica bem sozinha ou por baixo de jaqueta." },
  { name: "Camiseta Graphic Original", category: "masculino", type: "Camisetas", layer: "top", price: 149.9, compareAt: 189.9, colors: [C.offwhite], sizeKind: "roupa", images: [3, 76], fabric: "malha", tags: ["estampada", "streetwear"], description: "Estampa em silk de alta densidade na frente. Edição da coleção de verão." },
  { name: "Camiseta Peace Print", category: "masculino", type: "Camisetas", layer: "top", price: 139.9, colors: [C.preto], sizeKind: "roupa", images: [5, 2], fabric: "malha", isNew: true, tags: ["estampada", "preta"], description: "Estampa frontal em contraste com a malha preta lavada." },
  { name: "Moletom Canguru Mescla", category: "masculino", type: "Moletons", layer: "top", price: 279.9, compareAt: 349.9, colors: [C.cinza], sizeKind: "roupa", images: [9], fabric: "moletom", tags: ["capuz", "inverno", "conforto"], description: "Capuz forrado, bolso canguru e punhos canelados. Felpa macia por dentro." },
  { name: "Moletom Careca Off-White", category: "masculino", type: "Moletons", layer: "top", price: 249.9, colors: [C.offwhite, C.preto], sizeKind: "roupa", images: [10, 8], fabric: "moletom", tags: ["básico", "conforto"], description: "Gola careca, caimento levemente amplo e acabamento limpo." },
  { name: "Jaqueta Bomber Terracota", category: "masculino", type: "Jaquetas", layer: "outer", price: 459.9, colors: [C.terracota], sizeKind: "roupa", images: [15], fabric: "casaco", isNew: true, exclusive: true, tags: ["bomber", "terceira peça"], description: "Bomber em sarja com punhos e barra em ribana. Bolsos laterais com zíper." },
  { name: "Jaqueta Couro Sintético", category: "masculino", type: "Jaquetas", layer: "outer", price: 599.9, compareAt: 799.9, colors: [C.preto], sizeKind: "roupa", images: [14, 13], fabric: "casaco", tags: ["couro", "biker", "preta"], description: "Modelo biker em couro sintético macio, fechamento assimétrico e ferragens grafite." },
  { name: "Jaqueta Jeans Clássica", category: "masculino", type: "Jaquetas", layer: "outer", price: 389.9, colors: [C.indigo], sizeKind: "roupa", images: [18, 17], fabric: "plano", tags: ["jeans", "trucker"], description: "Trucker em denim 12 oz, lavagem escura e botões metálicos." },
  { name: "Calça Jeans Reta Índigo", category: "masculino", type: "Calças", layer: "bottom", price: 299.9, colors: [C.indigo, C.preto], sizeKind: "roupa", images: [22, 20], fabric: "plano", tags: ["jeans", "reta"], description: "Modelagem reta, cintura média e lavagem índigo uniforme." },
  { name: "Calça Chino Caqui", category: "masculino", type: "Calças", layer: "bottom", price: 249.9, compareAt: 299.9, colors: [C.caqui], sizeKind: "roupa", images: [21], fabric: "plano", tags: ["chino", "alfaiataria"], description: "Sarja com toque de elastano, perna afunilada e barra italiana." },
  { name: "Camisa Jeans Manga Longa", category: "masculino", type: "Camisas", layer: "top", price: 229.9, colors: [C.azul], sizeKind: "roupa", images: [82, 65], fabric: "plano", tags: ["jeans", "camisa"], description: "Denim leve, bolsos frontais e botões de pressão." },
  { name: "Camisa Social Branca Slim", category: "masculino", type: "Camisas", layer: "top", price: 199.9, colors: [C.branco], sizeKind: "roupa", images: [80, 84], fabric: "plano", tags: ["social", "trabalho"], description: "Tricoline de algodão, colarinho firme e corte slim." },
  { name: "Sobretudo Lã Caramelo", category: "masculino", type: "Casacos", layer: "outer", price: 899.9, colors: [C.caramelo], sizeKind: "roupa", images: [31, 66], fabric: "casaco", exclusive: true, tags: ["lã", "inverno", "alfaiataria"], description: "Lã batida com corte longo e lapela clássica. Peça para durar anos." },
  { name: "Bermuda Sarja Vermelha", category: "masculino", type: "Bermudas", layer: "bottom", price: 159.9, compareAt: 199.9, colors: [C.vermelho], sizeKind: "roupa", images: [85], fabric: "plano", tags: ["verão", "bermuda"], description: "Comprimento acima do joelho e cós com elástico interno." },
  { name: "Blazer Alfaiataria Marinho", category: "masculino", type: "Alfaiataria", layer: "outer", price: 699.9, colors: [C.marinho], sizeKind: "roupa", images: [67, 64], fabric: "casaco", tags: ["blazer", "social"], description: "Blazer de dois botões com ombro estruturado e forro completo." },

  // ── Feminino ─────────────────────────────────────────────────────────────
  { name: "Vestido Longo Rubi", category: "feminino", type: "Vestidos", layer: "dress", price: 389.9, colors: [C.vermelho], sizeKind: "roupa", images: [24], fabric: "plano", isNew: true, tags: ["festa", "longo"], description: "Vestido longo com saia ampla e alças finas reguláveis." },
  { name: "Vestido Midi Floral", category: "feminino", type: "Vestidos", layer: "dress", price: 299.9, compareAt: 399.9, colors: [C.vermelho], sizeKind: "roupa", images: [25, 28], fabric: "plano", tags: ["floral", "verão"], description: "Estampa floral exclusiva, decote em V e cintura marcada." },
  { name: "Vestido Fluido Serenity", category: "feminino", type: "Vestidos", layer: "dress", price: 329.9, colors: [C.serenity], sizeKind: "roupa", images: [26], fabric: "plano", tags: ["fluido", "praia"], description: "Viscose leve que se move com você. Fenda lateral." },
  { name: "Vestido Branco Ombro a Ombro", category: "feminino", type: "Vestidos", layer: "dress", price: 279.9, colors: [C.branco], sizeKind: "roupa", images: [27], fabric: "plano", tags: ["branco", "réveillon"], description: "Decote ombro a ombro com elástico e babado na barra." },
  { name: "Calça Jogger Rosé", category: "feminino", type: "Calças", layer: "bottom", price: 199.9, colors: [C.rose], sizeKind: "roupa", images: [23], fabric: "moletom", tags: ["jogger", "conforto"], description: "Moletom leve, cós alto com cordão e punhos na barra." },
  { name: "Camiseta Graphic Feminina", category: "feminino", type: "Camisetas", layer: "top", price: 129.9, colors: [C.branco], sizeKind: "roupa", images: [72], fabric: "malha", isNew: true, tags: ["estampada", "básica"], description: "Corte reto, estampa frontal e malha macia." },
  { name: "Moletom Cropped Laranja", category: "feminino", type: "Moletons", layer: "top", price: 239.9, compareAt: 289.9, colors: [C.laranja], sizeKind: "roupa", images: [11, 12], fabric: "moletom", tags: ["cropped", "cor"], description: "Comprimento cropped, ombro caído e barra crua." },
  { name: "Parka Utilitária Oliva", category: "feminino", type: "Casacos", layer: "outer", price: 549.9, colors: [C.oliva], sizeKind: "roupa", images: [16], fabric: "casaco", tags: ["utilitária", "inverno"], description: "Bolsos cargo, capuz embutido e cordão de ajuste na cintura." },
  { name: "Casaco Alongado Bordô", category: "feminino", type: "Casacos", layer: "outer", price: 649.9, compareAt: 849.9, colors: [C.bordo], sizeKind: "roupa", images: [59, 30], fabric: "casaco", tags: ["lã", "inverno"], description: "Casaco longo em lã com faixa na cintura." },
  { name: "Poncho Tricô Off-White", category: "feminino", type: "Tricô", layer: "outer", price: 289.9, colors: [C.offwhite], sizeKind: "unico", images: [68], fabric: "malha", isNew: true, tags: ["tricô", "boho"], description: "Tricô vazado feito em tear, caimento solto." },
  { name: "Top Bralette Amarelo", category: "feminino", type: "Tops", layer: "top", price: 119.9, colors: [C.amarelo], sizeKind: "roupa", images: [60], fabric: "malha", tags: ["top", "verão"], description: "Bralette com bojo removível e alças cruzadas nas costas." },

  // ── Esportivo ────────────────────────────────────────────────────────────
  { name: "Conjunto Training Solar", category: "esportivo", type: "Conjuntos", layer: "dress", price: 349.9, colors: [C.amarelo], sizeKind: "roupa", images: [29], fabric: "esporte", isNew: true, tags: ["conjunto", "treino"], description: "Jaqueta e calça em tecido tecnológico com secagem rápida." },
  { name: "Top Performance Preto", category: "esportivo", type: "Tops", layer: "top", price: 149.9, colors: [C.preto], sizeKind: "roupa", images: [45, 41], fabric: "esporte", tags: ["top", "alta sustentação"], description: "Alta sustentação, costas nadador e faixa elástica larga." },
  { name: "Legging Yoga Flow", category: "esportivo", type: "Leggings", layer: "bottom", price: 189.9, compareAt: 229.9, colors: [C.preto], sizeKind: "roupa", images: [42], fabric: "esporte", tags: ["legging", "yoga"], description: "Cintura alta, toque gelado e tecido que não fica transparente." },
  { name: "Tênis Running Volt", category: "esportivo", type: "Tênis", layer: "shoes", price: 599.9, compareAt: 699.9, colors: [C.neon], sizeKind: "calcado", images: [35, 43], fabric: "tenis", tags: ["corrida", "amortecimento"], description: "Entressola com retorno de energia e cabedal em knit respirável." },
  { name: "Tênis Training Graphite", category: "esportivo", type: "Tênis", layer: "shoes", price: 549.9, colors: [C.grafite], sizeKind: "calcado", images: [38], fabric: "tenis", tags: ["treino", "academia"], description: "Base estável para treino de força e solado com tração multidirecional." },

  // ── Calçados ─────────────────────────────────────────────────────────────
  { name: "Tênis Street Vermelho", category: "calcados", type: "Tênis", layer: "shoes", price: 499.9, colors: [C.vermelho], sizeKind: "calcado", images: [32], fabric: "tenis", tags: ["street", "vermelho"], description: "Silhueta de corrida retrô com cabedal em mesh e camurça." },
  { name: "Tênis Retrô Air", category: "calcados", type: "Tênis", layer: "shoes", price: 649.9, colors: [C.offwhite, C.laranja], sizeKind: "calcado", images: [33, 40], fabric: "tenis", isNew: true, tags: ["retrô", "amortecimento"], description: "Unidade de ar visível no calcanhar e recortes em camurça." },
  { name: "Tênis Couro Minimal", category: "calcados", type: "Tênis", layer: "shoes", price: 459.9, colors: [C.branco], sizeKind: "calcado", images: [36], fabric: "tenis", tags: ["couro", "branco", "básico"], description: "Couro liso, costura aparente e palmilha anatômica." },
  { name: "Tênis Skate Bordô", category: "calcados", type: "Tênis", layer: "shoes", price: 349.9, compareAt: 429.9, colors: [C.bordo], sizeKind: "calcado", images: [39], fabric: "tenis", tags: ["skate", "lona"], description: "Lona resistente, biqueira reforçada e solado vulcanizado." },
  { name: "Tênis Pastel Dream", category: "calcados", type: "Tênis", layer: "shoes", price: 529.9, colors: [C.lilas], sizeKind: "calcado", images: [34], fabric: "tenis", tags: ["pastel", "chunky"], description: "Solado chunky e combinação de tons pastel." },
  { name: "Tênis Nobuck Caramelo", category: "calcados", type: "Tênis", layer: "shoes", price: 479.9, colors: [C.caramelo], sizeKind: "calcado", images: [37], fabric: "tenis", tags: ["nobuck", "casual"], description: "Nobuck aveludado e solado de borracha crua." },
  { name: "Sapato Oxford Couro", category: "calcados", type: "Sapatos", layer: "shoes", price: 549.9, colors: [C.marrom], sizeKind: "calcado", images: [79], fabric: "tenis", tags: ["social", "couro"], description: "Oxford em couro legítimo com solado de couro e salto baixo." },
  { name: "Scarpin Azul Royal", category: "calcados", type: "Saltos", layer: "shoes", price: 399.9, compareAt: 499.9, colors: [C.royal], sizeKind: "calcado", images: [77], fabric: "tenis", tags: ["salto", "festa"], description: "Bico fino, salto de 9 cm e acabamento em verniz." },

  // ── Acessórios ───────────────────────────────────────────────────────────
  { name: "Boné Dad Hat Branco", category: "acessorios", type: "Bonés", layer: "accessory", price: 119.9, colors: [C.branco], sizeKind: "unico", images: [46], fabric: "acessorio", tags: ["boné", "básico"], description: "Aba curva, fecho ajustável de metal e bordado discreto." },
  { name: "Boné Washed Grafite", category: "acessorios", type: "Bonés", layer: "accessory", price: 129.9, colors: [C.grafite], sizeKind: "unico", images: [47], fabric: "acessorio", isNew: true, tags: ["boné", "lavado"], description: "Sarja estonada para um visual gasto desde o primeiro uso." },
  { name: "Mochila Urban Navy", category: "acessorios", type: "Mochilas", layer: "accessory", price: 349.9, colors: [C.marinho], sizeKind: "unico", images: [48], fabric: "acessorio", tags: ["mochila", "notebook"], description: "Compartimento acolchoado para notebook de 15\" e tecido repelente à água." },
  { name: "Bolsa Estruturada Rubi", category: "acessorios", type: "Bolsas", layer: "accessory", price: 459.9, compareAt: 559.9, colors: [C.vermelho], sizeKind: "unico", images: [49], fabric: "acessorio", tags: ["bolsa", "couro"], description: "Couro sintético estruturado, alça de mão e alça transversal removível." },
  { name: "Bolsa Palha Tangerina", category: "acessorios", type: "Bolsas", layer: "accessory", price: 389.9, colors: [C.laranja], sizeKind: "unico", images: [50], fabric: "acessorio", tags: ["bolsa", "verão"], description: "Trama artesanal com forro interno e fecho magnético." },
  { name: "Óculos de Sol Classic", category: "acessorios", type: "Óculos", layer: "accessory", price: 259.9, colors: [C.preto], sizeKind: "unico", images: [52], fabric: "acessorio", tags: ["óculos", "uv400"], description: "Lentes com proteção UV400 e armação em acetato." },
  { name: "Relógio Chrono Steel", category: "acessorios", type: "Relógios", layer: "accessory", price: 899.9, compareAt: 1099.9, colors: [C.aco], sizeKind: "unico", images: [51], fabric: "acessorio", exclusive: true, tags: ["relógio", "aço"], description: "Cronógrafo em aço inox, resistente a 5 ATM." },
  { name: "Pulseira Elos Dourada", category: "acessorios", type: "Joias", layer: "accessory", price: 179.9, colors: [C.dourado], sizeKind: "unico", images: [87], fabric: "acessorio", tags: ["pulseira", "dourada"], description: "Banho de ouro 18k sobre latão, fecho lagosta." },

  // ── Infantil ─────────────────────────────────────────────────────────────
  { name: "Camiseta Infantil Básica", category: "infantil", type: "Camisetas", layer: "top", price: 69.9, colors: [C.branco], sizeKind: "infantil", images: [55], fabric: "malha", tags: ["infantil", "básica"], description: "Algodão macio e costuras reforçadas para aguentar a brincadeira." },
  { name: "Capa de Chuva Infantil", category: "infantil", type: "Casacos", layer: "outer", price: 189.9, compareAt: 229.9, colors: [C.amarelo], sizeKind: "infantil", images: [53], fabric: "casaco", tags: ["infantil", "chuva"], description: "Impermeável com capuz e faixas refletivas." },
  { name: "Conjunto Infantil Colegial", category: "infantil", type: "Conjuntos", layer: "dress", price: 219.9, colors: [C.marinho, C.azul], sizeKind: "infantil", images: [54], fabric: "plano", isNew: true, tags: ["infantil", "conjunto"], description: "Cardigã, camisa e bermuda que combinam entre si." },
];

export const products: Product[] = SEEDS.map((s, i) => {
  const n = i + 1;
  return {
    id: String(n),
    slug: slugify(s.name),
    sku: `VST-${String(n).padStart(4, "0")}`,
    name: s.name,
    category: s.category,
    type: s.type,
    layer: s.layer,
    price: s.price,
    compareAt: s.compareAt,
    colors: s.colors,
    sizes: sizes(s.sizeKind, n),
    images: s.images.map(u),
    isNew: s.isNew,
    exclusive: s.exclusive,
    rating: Math.min(5, 4.2 + ((n * 37) % 8) / 10),
    reviewCount: 12 + ((n * 53) % 240),
    sold: 40 + ((n * 97) % 2100),
    description: s.description,
    composition: DEFAULTS[s.fabric].composition,
    care: DEFAULTS[s.fabric].care,
    tags: s.tags,
  };
});
