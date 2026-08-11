import { ensureDatabase } from "@/db/bootstrap";
import { defaultStorefrontData } from "./default-data";
import type { Category, KittySettings, Product, SiteSettings, StorefrontData } from "./types";

type SettingsRow = {
  brand_name: string;
  eyebrow: string;
  headline: string;
  tagline: string;
  owner_name: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  maps_url: string;
  instagram: string;
  opening_hours: string;
  services: string;
};

type CategoryRow = {
  id: number;
  slug: string;
  name: string;
  description: string;
  image_url: string;
  sort_order: number;
  active: number;
};

type ProductRow = {
  id: number;
  slug: string;
  name: string;
  category_slug: string;
  short_description: string;
  description: string;
  image_url: string;
  gallery: string;
  metal_purity: string;
  weight_g: number;
  silver_rate_per_g: number;
  making_charge: number;
  discount: number;
  tax_rate: number;
  featured: number;
  visible: number;
  stock_status: string;
};

type KittyRow = {
  min_amount: number;
  max_amount: number;
  step_amount: number;
  duration_months: number;
  active: number;
  note: string;
};

function safeJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function getStorefrontData(): Promise<StorefrontData> {
  try {
    const database = await ensureDatabase();
    const [settingsResult, categoryResult, productResult, kittyResult] = await Promise.all([
      database.prepare("SELECT * FROM site_settings WHERE id = 1").first<SettingsRow>(),
      database
        .prepare("SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC, id ASC")
        .all<CategoryRow>(),
      database
        .prepare(`SELECT products.* FROM products
          INNER JOIN categories ON categories.slug = products.category_slug
          WHERE products.visible = 1 AND categories.active = 1
          ORDER BY products.featured DESC, products.id ASC`)
        .all<ProductRow>(),
      database.prepare("SELECT * FROM kitty_settings WHERE id = 1").first<KittyRow>(),
    ]);

    if (!settingsResult || !kittyResult) throw new Error("Required storefront records are missing.");

    const settings: SiteSettings = {
      brandName: settingsResult.brand_name,
      eyebrow: settingsResult.eyebrow,
      headline: settingsResult.headline,
      tagline: settingsResult.tagline,
      ownerName: settingsResult.owner_name,
      phone: settingsResult.phone,
      whatsapp: settingsResult.whatsapp,
      email: settingsResult.email,
      address: settingsResult.address,
      city: settingsResult.city,
      mapsUrl: settingsResult.maps_url,
      instagram: settingsResult.instagram,
      openingHours: safeJson(settingsResult.opening_hours, defaultStorefrontData.settings.openingHours),
      services: safeJson(settingsResult.services, defaultStorefrontData.settings.services),
    };

    const categories: Category[] = categoryResult.results.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      imageUrl: row.image_url,
      sortOrder: row.sort_order,
      active: Boolean(row.active),
    }));

    const products: Product[] = productResult.results.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      categorySlug: row.category_slug,
      shortDescription: row.short_description,
      description: row.description,
      imageUrl: row.image_url,
      gallery: safeJson(row.gallery, [row.image_url]),
      metalPurity: row.metal_purity,
      weightG: Number(row.weight_g),
      silverRatePerG: Number(row.silver_rate_per_g),
      makingCharge: Number(row.making_charge),
      discount: Number(row.discount),
      taxRate: Number(row.tax_rate),
      featured: Boolean(row.featured),
      visible: Boolean(row.visible),
      stockStatus: row.stock_status,
    }));

    const kitty: KittySettings = {
      minAmount: kittyResult.min_amount,
      maxAmount: kittyResult.max_amount,
      stepAmount: kittyResult.step_amount,
      durationMonths: kittyResult.duration_months,
      active: Boolean(kittyResult.active),
      note: kittyResult.note,
    };

    return { settings, categories, products, kitty };
  } catch (error) {
    const defaultsAllowed = process.env.VERCEL !== "1" &&
      (process.env.NODE_ENV === "development" || process.env.CHANDI_ALLOW_DEFAULTS === "true");
    if (defaultsAllowed) return defaultStorefrontData;
    throw new Error("Storefront data is temporarily unavailable.", { cause: error });
  }
}
