export type CategorySlug =
  | "masculino"
  | "feminino"
  | "esportivo"
  | "infantil"
  | "calcados"
  | "acessorios";

export type CollectionSlug = CategorySlug | "novidades" | "promocoes";

/** Camada usada no "Monte seu Look". `dress` ocupa parte de cima + de baixo. */
export type LookLayer = "top" | "bottom" | "dress" | "outer" | "shoes" | "accessory";

export interface ColorOption {
  name: string;
  hex: string;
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
  type: string;
  layer: LookLayer;
  price: number;
  compareAt?: number;
  colors: ColorOption[];
  sizes: SizeStock[];
  /** Unsplash ids ("photo-…") ou caminhos em /public. 1ª = frente, 2ª = em uso. */
  images: string[];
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
  image: string;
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
  productIds: string[];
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
