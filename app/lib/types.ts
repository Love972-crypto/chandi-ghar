export type OpeningHours = {
  day: string;
  open: string;
  close: string;
  closed?: boolean;
};

export type SiteSettings = {
  brandName: string;
  eyebrow: string;
  headline: string;
  tagline: string;
  ownerName: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  mapsUrl: string;
  instagram: string;
  openingHours: OpeningHours[];
  services: string[];
};

export type Category = {
  id: number;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  active: boolean;
};

export type Product = {
  id: number;
  slug: string;
  name: string;
  categorySlug: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  gallery: string[];
  metalPurity: string;
  weightG: number;
  silverRatePerG: number;
  makingCharge: number;
  discount: number;
  taxRate: number;
  featured: boolean;
  visible: boolean;
  stockStatus: string;
};

export type KittySettings = {
  minAmount: number;
  maxAmount: number;
  stepAmount: number;
  durationMonths: number;
  active: boolean;
  note: string;
};

export type Enquiry = {
  id: number;
  name: string;
  email: string;
  phone: string;
  message: string;
  type: "contact" | "product" | "kitty";
  productSlug: string;
  kittyAmount: number | null;
  status: "new" | "read" | "resolved";
  createdAt: string;
};

export type StorefrontData = {
  settings: SiteSettings;
  categories: Category[];
  products: Product[];
  kitty: KittySettings;
};

export function calculateProductPrice(product: Product) {
  const silverValue = Math.round(product.weightG * product.silverRatePerG);
  const subtotal = Math.max(0, silverValue + product.makingCharge - product.discount);
  const tax = Math.round(subtotal * (product.taxRate / 100));

  return {
    silverValue,
    subtotal,
    tax,
    total: subtotal + tax,
  };
}
