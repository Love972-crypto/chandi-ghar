import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const appMetadata = sqliteTable("app_metadata", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const siteSettings = sqliteTable("site_settings", {
  id: integer("id").primaryKey(),
  brandName: text("brand_name").notNull(),
  eyebrow: text("eyebrow").notNull(),
  headline: text("headline").notNull(),
  tagline: text("tagline").notNull(),
  ownerName: text("owner_name").notNull(),
  phone: text("phone").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default("Chandigarh"),
  mapsUrl: text("maps_url").notNull().default(""),
  instagram: text("instagram").notNull().default(""),
  openingHours: text("opening_hours", { mode: "json" }).notNull(),
  services: text("services", { mode: "json" }).notNull(),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  categorySlug: text("category_slug").notNull(),
  shortDescription: text("short_description").notNull().default(""),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull().default(""),
  gallery: text("gallery", { mode: "json" }).notNull(),
  metalPurity: text("metal_purity").notNull().default("925 Silver"),
  weightG: real("weight_g").notNull().default(0),
  silverRatePerG: real("silver_rate_per_g").notNull().default(0),
  makingCharge: real("making_charge").notNull().default(0),
  discount: real("discount").notNull().default(0),
  taxRate: real("tax_rate").notNull().default(3),
  featured: integer("featured", { mode: "boolean" }).notNull().default(false),
  visible: integer("visible", { mode: "boolean" }).notNull().default(true),
  stockStatus: text("stock_status").notNull().default("In store"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("idx_products_category_visible").on(table.categorySlug, table.visible),
]);

export const kittySettings = sqliteTable("kitty_settings", {
  id: integer("id").primaryKey(),
  minAmount: integer("min_amount").notNull().default(1000),
  maxAmount: integer("max_amount").notNull().default(10000),
  stepAmount: integer("step_amount").notNull().default(1000),
  durationMonths: integer("duration_months").notNull().default(10),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  note: text("note").notNull().default(""),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const enquiries = sqliteTable("enquiries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  message: text("message").notNull().default(""),
  type: text("type").notNull().default("contact"),
  productSlug: text("product_slug").notNull().default(""),
  kittyAmount: integer("kitty_amount"),
  status: text("status").notNull().default("new"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("idx_enquiries_status_created").on(table.status, table.createdAt),
]);

export const adminUsers = sqliteTable("admin_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().unique(),
  email: text("email").notNull(),
  role: text("role").notNull().default("owner"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const media = sqliteTable("media", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  objectKey: text("object_key").notNull().unique(),
  filename: text("filename").notNull(),
  contentType: text("content_type").notNull(),
  altText: text("alt_text").notNull().default(""),
  uploadedBy: text("uploaded_by").notNull().default(""),
  publicUrl: text("public_url").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const visitDays = sqliteTable("visit_days", {
  day: text("day").primaryKey(),
  count: integer("count").notNull().default(0),
});

export const requestBuckets = sqliteTable("request_buckets", {
  scope: text("scope").notNull(),
  fingerprint: text("fingerprint").notNull(),
  windowStart: integer("window_start").notNull(),
  count: integer("count").notNull().default(0),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  primaryKey({ columns: [table.scope, table.fingerprint, table.windowStart] }),
  index("idx_request_buckets_window_start").on(table.windowStart),
]);

export const requestDedupes = sqliteTable("request_dedupes", {
  scope: text("scope").notNull(),
  fingerprint: text("fingerprint").notNull(),
  requestHash: text("request_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  primaryKey({ columns: [table.scope, table.fingerprint, table.requestHash] }),
  index("idx_request_dedupes_expires_at").on(table.expiresAt),
]);
