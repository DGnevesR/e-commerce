/** Departamento principal do produto (breadcrumb e filtros). */
export type CategorySlug = "masculino" | "feminino" | "unissex" | "esportivo" | "calcados" | "acessorios";
export type Gender = "masculino" | "feminino" | "unissex";

export type CollectionSlug =
  | "novidades"
  | "drop-001"
  | "masculino"
  | "feminino"
  | "esportivo"
  | "calcados"
  | "acessorios"
  | "promocoes";

/** Peças com recorte próprio que podem ser vestidas no provador. */
export type GarmentId = "tee" | "hoodie" | "jeans" | "shirt";

/** Camada no provador. `top` = parte de cima, `outer` = terceira peça. */
export type LookLayer = "top" | "outer" | "bottom";

export interface ColorOption {
  name: string;
  hex: string;
  /** Imagens desta cor (recortes). Sem isso, usa `Product.images`. */
  images?: string[];
}

export interface SizeStock {
  label: string;
  stock: number;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  category: CategorySlug;
  gender: Gender;
  sport?: boolean;
  type: string;
  price: number;
  compareAt?: number;
  colors: ColorOption[];
  sizes: SizeStock[];
  /** Imagens padrão (1ª cor). Recortes em /products ou ids do Unsplash ("photo-…"). */
  images: string[];
  tryOn?: GarmentId;
  isNew?: boolean;
  exclusive?: boolean;
  rating: number;
  reviewCount: number;
  sold: number;
  description: string;
  composition: string;
  care: string;
  tags: string[];
}

export interface Collection {
  slug: CollectionSlug;
  name: string;
  blurb: string;
  /** Imagens da capa (só produto, sem pessoas). */
  images: string[];
}

export interface CartItem {
  key: string;
  productId: string;
  color: string;
  size: string;
  qty: number;
}

export interface ShippingOption {
  id: "pac" | "sedex" | "retirada";
  name: string;
  price: number;
  eta: string;
}

export interface SavedLook {
  id: string;
  name: string;
  items: { productId: string; color: string; size: string }[];
}

export interface BodyProfile {
  sex: "feminino" | "masculino";
  height: number; // cm
  weight: number; // kg
}

export interface Review {
  author: string;
  city: string;
  date: string;
  rating: number;
  size: string;
  fit: "Pequeno" | "Veste bem" | "Grande";
  text: string;
}
