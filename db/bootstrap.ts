import {
  defaultCategories,
  defaultKitty,
  defaultProducts,
  defaultSettings,
} from "@/app/lib/default-data";
import { pruneAbuseRecords } from "@/app/lib/abuse-control";
import { getDatabase, type Database, type DatabasePreparedStatement } from "@/db";

const INITIAL_SEED_KEY = "initial_catalog_seed_v1";
const GENERATED_IMAGE_PATH_MIGRATION_KEY = "generated_image_paths_jpg_v1";
const MEDIA_PUBLIC_URL_MIGRATION_KEY = "media_public_url_v1";

let initialization: Promise<Database> | null = null;

export function ensureDatabase(): Promise<Database> {
  if (initialization) return initialization;

  initialization = initialize().catch((error) => {
    if (process.env.CHANDI_ALLOW_DEFAULTS !== "true") {
      console.error("[chandi-ghar] Database initialization failed", error);
    }
    initialization = null;
    throw error;
  });
  return initialization;
}

async function initialize() {
  const database = await getDatabase();

  await database.batch([
    database.prepare(`CREATE TABLE IF NOT EXISTS app_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY,
      brand_name TEXT NOT NULL,
      eyebrow TEXT NOT NULL,
      headline TEXT NOT NULL,
      tagline TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      whatsapp TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT 'Chandigarh',
      maps_url TEXT NOT NULL DEFAULT '',
      instagram TEXT NOT NULL DEFAULT '',
      opening_hours TEXT NOT NULL,
      services TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category_slug TEXT NOT NULL,
      short_description TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      gallery TEXT NOT NULL DEFAULT '[]',
      metal_purity TEXT NOT NULL DEFAULT '925 Silver',
      weight_g REAL NOT NULL DEFAULT 0,
      silver_rate_per_g REAL NOT NULL DEFAULT 0,
      making_charge REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 3,
      featured INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      stock_status TEXT NOT NULL DEFAULT 'In store',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS kitty_settings (
      id INTEGER PRIMARY KEY,
      min_amount INTEGER NOT NULL DEFAULT 1000,
      max_amount INTEGER NOT NULL DEFAULT 10000,
      step_amount INTEGER NOT NULL DEFAULT 1000,
      duration_months INTEGER NOT NULL DEFAULT 10,
      active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'contact',
      product_slug TEXT NOT NULL DEFAULT '',
      kitty_amount INTEGER,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      object_key TEXT NOT NULL UNIQUE,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL DEFAULT '',
      public_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS visit_days (
      day TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS request_buckets (
      scope TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (scope, fingerprint, window_start)
    )`),
    database.prepare(`CREATE TABLE IF NOT EXISTS request_dedupes (
      scope TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (scope, fingerprint, request_hash)
    )`),
    database.prepare("CREATE INDEX IF NOT EXISTS idx_products_category_visible ON products(category_slug, visible)"),
    database.prepare("CREATE INDEX IF NOT EXISTS idx_enquiries_status_created ON enquiries(status, created_at)"),
    database.prepare("CREATE INDEX IF NOT EXISTS idx_request_buckets_window_start ON request_buckets(window_start)"),
    database.prepare("CREATE INDEX IF NOT EXISTS idx_request_dedupes_expires_at ON request_dedupes(expires_at)"),
  ]);

  await migrateMediaPublicUrl(database);
  await seedInitialDataOnce(database);
  await migrateGeneratedImagePaths(database);
  await pruneAbuseRecords(database);

  // Turso/libSQL does not guarantee support for SQLite's optional optimizer
  // pragma. Initialization must not fail if a remote database rejects it.
  try {
    await database.prepare("PRAGMA optimize").run();
  } catch {
    // The schema and data are already ready; this is only a best-effort hint.
  }
  return database;
}

async function migrateMediaPublicUrl(database: Database) {
  const marker = await database
    .prepare("SELECT value FROM app_metadata WHERE key = ?")
    .bind(MEDIA_PUBLIC_URL_MIGRATION_KEY)
    .first<{ value: string }>();
  let columns = await database.prepare("PRAGMA table_info(media)").all<{ name: string }>();
  if (!columns.results.some((column) => column.name === "public_url")) {
    try {
      await database.prepare("ALTER TABLE media ADD COLUMN public_url TEXT NOT NULL DEFAULT ''").run();
    } catch (error) {
      columns = await database.prepare("PRAGMA table_info(media)").all<{ name: string }>();
      if (!columns.results.some((column) => column.name === "public_url")) throw error;
    }
  }
  if (!marker) {
    await database
      .prepare("INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)")
      .bind(MEDIA_PUBLIC_URL_MIGRATION_KEY, "complete")
      .run();
  }
}

async function seedInitialDataOnce(database: Database) {
  const marker = await database
    .prepare("SELECT value FROM app_metadata WHERE key = ?")
    .bind(INITIAL_SEED_KEY)
    .first<{ value: string }>();
  if (marker) return;

  const [settingsCount, kittyCount, categoryCount, productCount] = await Promise.all([
    database.prepare("SELECT COUNT(*) AS total FROM site_settings").first<{ total: number }>(),
    database.prepare("SELECT COUNT(*) AS total FROM kitty_settings").first<{ total: number }>(),
    database.prepare("SELECT COUNT(*) AS total FROM categories").first<{ total: number }>(),
    database.prepare("SELECT COUNT(*) AS total FROM products").first<{ total: number }>(),
  ]);

  const totals = {
    settings: Number(settingsCount?.total ?? 0),
    kitty: Number(kittyCount?.total ?? 0),
    categories: Number(categoryCount?.total ?? 0),
    products: Number(productCount?.total ?? 0),
  };
  const isFreshDatabase = Object.values(totals).every((total) => total === 0);
  const statements: DatabasePreparedStatement[] = [];

  if (totals.settings === 0) {
    statements.push(
      database
        .prepare(`INSERT OR IGNORE INTO site_settings (
          id, brand_name, eyebrow, headline, tagline, owner_name, phone, whatsapp,
          email, address, city, maps_url, instagram, opening_hours, services
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(
          defaultSettings.brandName,
          defaultSettings.eyebrow,
          defaultSettings.headline,
          defaultSettings.tagline,
          defaultSettings.ownerName,
          defaultSettings.phone,
          defaultSettings.whatsapp,
          defaultSettings.email,
          defaultSettings.address,
          defaultSettings.city,
          defaultSettings.mapsUrl,
          defaultSettings.instagram,
          JSON.stringify(defaultSettings.openingHours),
          JSON.stringify(defaultSettings.services),
        ),
    );
  }

  if (totals.kitty === 0) {
    statements.push(
      database
        .prepare(`INSERT OR IGNORE INTO kitty_settings (
          id, min_amount, max_amount, step_amount, duration_months, active, note
        ) VALUES (1, ?, ?, ?, ?, ?, ?)`)
        .bind(
          defaultKitty.minAmount,
          defaultKitty.maxAmount,
          defaultKitty.stepAmount,
          defaultKitty.durationMonths,
          defaultKitty.active ? 1 : 0,
          defaultKitty.note,
        ),
    );
  }

  if (isFreshDatabase) {
    statements.push(
      ...defaultCategories.map((category) =>
        database
          .prepare(`INSERT OR IGNORE INTO categories (
            slug, name, description, image_url, sort_order, active
          ) VALUES (?, ?, ?, ?, ?, ?)`)
          .bind(
            category.slug,
            category.name,
            category.description,
            category.imageUrl,
            category.sortOrder,
            category.active ? 1 : 0,
          ),
      ),
      ...defaultProducts.map((product) =>
        database
          .prepare(`INSERT OR IGNORE INTO products (
            slug, name, category_slug, short_description, description, image_url,
            gallery, metal_purity, weight_g, silver_rate_per_g, making_charge,
            discount, tax_rate, featured, visible, stock_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(
            product.slug,
            product.name,
            product.categorySlug,
            product.shortDescription,
            product.description,
            product.imageUrl,
            JSON.stringify(product.gallery),
            product.metalPurity,
            product.weightG,
            product.silverRatePerG,
            product.makingCharge,
            product.discount,
            product.taxRate,
            product.featured ? 1 : 0,
            product.visible ? 1 : 0,
            product.stockStatus,
          ),
      ),
    );
  }

  statements.push(
    database
      .prepare("INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)")
      .bind(INITIAL_SEED_KEY, isFreshDatabase ? "seeded" : "adopted-existing-data"),
  );
  await database.batch(statements);
}

async function migrateGeneratedImagePaths(database: Database) {
  const marker = await database
    .prepare("SELECT value FROM app_metadata WHERE key = ?")
    .bind(GENERATED_IMAGE_PATH_MIGRATION_KEY)
    .first<{ value: string }>();
  if (marker) return;

  const targetPaths = new Set([
    ...defaultCategories.map((category) => category.imageUrl),
    ...defaultProducts.flatMap((product) => [product.imageUrl, ...product.gallery]),
  ]);
  const statements: DatabasePreparedStatement[] = [];

  for (const targetPath of targetPaths) {
    if (!targetPath.endsWith(".jpg")) continue;
    const basePath = targetPath.slice(0, -4);
    for (const legacyPath of [`${basePath}.png`, `${basePath}.webp`]) {
      statements.push(
        database.prepare("UPDATE categories SET image_url = ? WHERE image_url = ?").bind(targetPath, legacyPath),
        database.prepare("UPDATE products SET image_url = ? WHERE image_url = ?").bind(targetPath, legacyPath),
        database.prepare("UPDATE products SET gallery = replace(gallery, ?, ?)").bind(legacyPath, targetPath),
      );
    }
  }

  statements.push(
    database
      .prepare("INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)")
      .bind(GENERATED_IMAGE_PATH_MIGRATION_KEY, "complete"),
  );
  await database.batch(statements);
}
