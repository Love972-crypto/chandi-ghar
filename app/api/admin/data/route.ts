import { ensureDatabase } from "@/db/bootstrap";
import { requireAdmin } from "@/app/lib/admin-auth";
import { deleteStoredMedia } from "@/app/lib/media-storage";
import { getStorefrontData } from "@/app/lib/store-data";
import type { Database } from "@/db";

type CategoryLookup = { id: number; slug: string; active: number; image_url: string };
type ProductMediaRow = { image_url: string; gallery: string };
type MediaStorageRow = { object_key: string; public_url: string };

function cleanText(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanSlug(value: unknown) {
  return cleanText(value, 120)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function bool(value: unknown) {
  return value === true || value === 1 || value === "1" || value === "true";
}

function number(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function contributionAmount(value: unknown, fallback: number) {
  return clamp(Math.round(number(value, fallback) / 1000) * 1000, 1000, 10000);
}

function parseGallery(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mediaObjectKey(url: string) {
  const prefix = "/api/media/";
  if (!url.startsWith(prefix)) return "";
  try {
    const key = decodeURIComponent(url.slice(prefix.length));
    return key && !key.includes("..") ? key : "";
  } catch {
    return "";
  }
}

async function cleanupOrphanedMedia(database: Database, urls: string[]) {
  const mediaByKey = new Map<string, MediaStorageRow>();

  for (const url of [...new Set(urls.filter(Boolean))]) {
    const row = await database
      .prepare(`SELECT object_key, public_url FROM media
        WHERE public_url = ? OR object_key = ? LIMIT 1`)
      .bind(url, mediaObjectKey(url))
      .first<MediaStorageRow>();
    if (row) mediaByKey.set(row.object_key, row);
  }

  const orphaned: MediaStorageRow[] = [];
  for (const row of mediaByKey.values()) {
    const referenceUrls = [...new Set([row.public_url, `/api/media/${row.object_key}`].filter(Boolean))];
    let referenced = false;
    for (const url of referenceUrls) {
      const references = await database
        .prepare(`SELECT
          EXISTS(SELECT 1 FROM products WHERE image_url = ? OR instr(gallery, ?) > 0) OR
          EXISTS(SELECT 1 FROM categories WHERE image_url = ?) AS referenced`)
        .bind(url, url, url)
        .first<{ referenced: number }>();
      if (references?.referenced) {
        referenced = true;
        break;
      }
    }
    if (!referenced) orphaned.push(row);
  }

  if (!orphaned.length) return;
  await deleteStoredMedia(
    orphaned.map((row) => ({ objectKey: row.object_key, publicUrl: row.public_url })),
  );
  await database.batch(
    orphaned.map((row) => database.prepare("DELETE FROM media WHERE object_key = ?").bind(row.object_key)),
  );
}

async function cleanupAbandonedMedia(database: Database) {
  const stale = await database
    .prepare(`SELECT object_key, public_url FROM media
      WHERE created_at <= datetime('now', '-1 day')
      ORDER BY created_at ASC
      LIMIT 25`)
    .all<MediaStorageRow>();
  await cleanupOrphanedMedia(
    database,
    stale.results.flatMap((row) => [row.public_url, `/api/media/${row.object_key}`]),
  );
}

export async function GET(request: Request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  try {
    const database = await ensureDatabase();
    await cleanupAbandonedMedia(database).catch((error) => {
      console.warn("[chandi-ghar] Stale media cleanup will be retried", error);
    });
    const [publicData, allCategories, allProducts, enquiries, visits] = await Promise.all([
      getStorefrontData(),
      database.prepare("SELECT * FROM categories ORDER BY sort_order ASC, id ASC").all(),
      database.prepare("SELECT * FROM products ORDER BY updated_at DESC, id DESC").all(),
      database.prepare("SELECT * FROM enquiries ORDER BY created_at DESC, id DESC LIMIT 250").all(),
      database.prepare("SELECT * FROM visit_days ORDER BY day DESC LIMIT 30").all(),
    ]);

    return Response.json({ publicData, categories: allCategories.results, products: allProducts.results, enquiries: enquiries.results, visits: visits.results });
  } catch {
    return Response.json({ error: "Admin data could not be loaded." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  try {
    const body = (await request.json()) as { resource?: string; action?: string; payload?: Record<string, unknown> };
    const resource = body.resource;
    const action = body.action ?? "update";
    const payload = body.payload ?? {};
    const database = await ensureDatabase();

    if (resource === "settings") {
      const openingHours = Array.isArray(payload.openingHours) ? payload.openingHours : [];
      const services = Array.isArray(payload.services) ? payload.services.map((item) => cleanText(item, 80)).filter(Boolean) : [];
      await database
        .prepare(`UPDATE site_settings SET
          brand_name = ?, eyebrow = ?, headline = ?, tagline = ?, owner_name = ?,
          phone = ?, whatsapp = ?, email = ?, address = ?, city = ?, maps_url = ?,
          instagram = ?, opening_hours = ?, services = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = 1`)
        .bind(
          cleanText(payload.brandName, 80) || "CHANDI GHAR",
          cleanText(payload.eyebrow, 120),
          cleanText(payload.headline, 120),
          cleanText(payload.tagline, 500),
          cleanText(payload.ownerName, 120),
          cleanText(payload.phone, 40),
          cleanText(payload.whatsapp, 40),
          cleanText(payload.email, 160),
          cleanText(payload.address, 500),
          cleanText(payload.city, 100),
          cleanText(payload.mapsUrl, 500),
          cleanText(payload.instagram, 500),
          JSON.stringify(openingHours),
          JSON.stringify(services),
        )
        .run();
    } else if (resource === "kitty") {
      const minAmount = contributionAmount(payload.minAmount, 1000);
      const maxAmount = Math.max(minAmount, contributionAmount(payload.maxAmount, 10000));
      const availableRange = maxAmount - minAmount;
      const requestedStep = contributionAmount(payload.stepAmount, 1000);
      const stepAmount = availableRange > 0 && availableRange % requestedStep === 0 ? requestedStep : 1000;
      const durationMonths = Math.max(1, Math.min(24, Math.round(number(payload.durationMonths, 10))));
      await database
        .prepare(`UPDATE kitty_settings SET min_amount = ?, max_amount = ?, step_amount = ?, duration_months = ?, active = ?, note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`)
        .bind(minAmount, maxAmount, stepAmount, durationMonths, bool(payload.active) ? 1 : 0, cleanText(payload.note, 800))
        .run();
    } else if (resource === "category") {
      const id = Math.round(number(payload.id));
      if (action === "delete") {
        const category = await database
          .prepare("SELECT id, slug, active, image_url FROM categories WHERE id = ?")
          .bind(id)
          .first<CategoryLookup>();
        if (!category) return Response.json({ error: "Category not found." }, { status: 404 });
        const productCount = await database
          .prepare("SELECT COUNT(*) AS total FROM products WHERE category_slug = ?")
          .bind(category.slug)
          .first<{ total: number }>();
        if (Number(productCount?.total ?? 0) > 0) {
          return Response.json(
            { error: "Move or delete this category's products before deleting the category." },
            { status: 409 },
          );
        }
        await database.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
        try {
          await cleanupOrphanedMedia(database, [category.image_url]);
        } catch {
          return Response.json({ ok: true, warning: "Category deleted; unused image cleanup will be retried." });
        }
        return Response.json({ ok: true });
      } else {
        const slug = cleanSlug(payload.slug || payload.name);
        const imageUrl = cleanText(payload.imageUrl, 600);
        const active = bool(payload.active);
        const values = [slug, cleanText(payload.name, 100), cleanText(payload.description, 300), imageUrl, Math.round(number(payload.sortOrder)), active ? 1 : 0];
        if (!slug || !values[1]) return Response.json({ error: "Category name and slug are required." }, { status: 400 });
        if (active && !imageUrl) return Response.json({ error: "Add a category image before publishing it." }, { status: 400 });
        if (action === "create") {
          await database.prepare("INSERT INTO categories (slug, name, description, image_url, sort_order, active) VALUES (?, ?, ?, ?, ?, ?)").bind(...values).run();
        } else {
          const current = await database
            .prepare("SELECT id, slug, active, image_url FROM categories WHERE id = ?")
            .bind(id)
            .first<CategoryLookup>();
          if (!current) return Response.json({ error: "Category not found." }, { status: 404 });
          const statements = [
            database.prepare("UPDATE categories SET slug = ?, name = ?, description = ?, image_url = ?, sort_order = ?, active = ? WHERE id = ?").bind(...values, id),
          ];
          if (current.slug !== slug) {
            statements.push(
              database.prepare("UPDATE products SET category_slug = ?, updated_at = CURRENT_TIMESTAMP WHERE category_slug = ?").bind(slug, current.slug),
            );
          }
          await database.batch(statements);
          if (current.image_url !== imageUrl) {
            try {
              await cleanupOrphanedMedia(database, [current.image_url]);
            } catch {
              return Response.json({ ok: true, warning: "Category saved; unused image cleanup will be retried." });
            }
          }
        }
      }
    } else if (resource === "product") {
      if (action === "delete") {
        const id = Math.round(number(payload.id));
        const product = await database
          .prepare("SELECT image_url, gallery FROM products WHERE id = ?")
          .bind(id)
          .first<ProductMediaRow>();
        if (!product) return Response.json({ error: "Product not found." }, { status: 404 });
        await database.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
        try {
          await cleanupOrphanedMedia(database, [product.image_url, ...parseGallery(product.gallery)]);
        } catch {
          return Response.json({ ok: true, warning: "Product deleted; unused image cleanup will need a retry." });
        }
        return Response.json({ ok: true });
      } else {
        const slug = cleanSlug(payload.slug || payload.name);
        const imageUrl = cleanText(payload.imageUrl, 600);
        const galleryInput = Array.isArray(payload.gallery) ? payload.gallery.map((item) => cleanText(item, 600)).filter(Boolean) : [];
        const gallery = [...new Set([imageUrl, ...galleryInput].filter(Boolean))];
        const categorySlug = cleanSlug(payload.categorySlug);
        const visible = bool(payload.visible);
        if (visible && !imageUrl) {
          return Response.json({ error: "Add a product image before publishing it." }, { status: 400 });
        }
        const category = await database
          .prepare("SELECT id, slug, active, image_url FROM categories WHERE slug = ? LIMIT 1")
          .bind(categorySlug)
          .first<CategoryLookup>();
        if (!category) return Response.json({ error: "Choose an existing category." }, { status: 400 });
        if (visible && !category.active) {
          return Response.json({ error: "Publish the selected category before publishing this product." }, { status: 400 });
        }
        const values = [
          slug,
          cleanText(payload.name, 160),
          categorySlug,
          cleanText(payload.shortDescription, 400),
          cleanText(payload.description, 2200),
          imageUrl,
          JSON.stringify(gallery),
          cleanText(payload.metalPurity, 80) || "925 Silver",
          Math.max(0, number(payload.weightG)),
          Math.max(0, number(payload.silverRatePerG)),
          Math.max(0, number(payload.makingCharge)),
          Math.max(0, number(payload.discount)),
          clamp(number(payload.taxRate, 3), 0, 100),
          bool(payload.featured) ? 1 : 0,
          visible ? 1 : 0,
          cleanText(payload.stockStatus, 100) || "In store",
        ];
        if (!slug || !values[1] || !values[2]) return Response.json({ error: "Product name, slug and category are required." }, { status: 400 });
        if (action === "create") {
          await database.prepare(`INSERT INTO products (slug, name, category_slug, short_description, description, image_url, gallery, metal_purity, weight_g, silver_rate_per_g, making_charge, discount, tax_rate, featured, visible, stock_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values).run();
        } else {
          const id = Math.round(number(payload.id));
          const current = await database
            .prepare("SELECT slug, image_url, gallery FROM products WHERE id = ?")
            .bind(id)
            .first<{ slug: string; image_url: string; gallery: string }>();
          if (!current) return Response.json({ error: "Product not found." }, { status: 404 });
          const statements = [
            database.prepare(`UPDATE products SET slug = ?, name = ?, category_slug = ?, short_description = ?, description = ?, image_url = ?, gallery = ?, metal_purity = ?, weight_g = ?, silver_rate_per_g = ?, making_charge = ?, discount = ?, tax_rate = ?, featured = ?, visible = ?, stock_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(...values, id),
          ];
          if (current.slug !== slug) {
            statements.push(
              database.prepare("UPDATE enquiries SET product_slug = ? WHERE product_slug = ?").bind(slug, current.slug),
            );
          }
          await database.batch(statements);
          const previousMedia = [current.image_url, ...parseGallery(current.gallery)];
          const nextMedia = new Set(gallery);
          try {
            await cleanupOrphanedMedia(database, previousMedia.filter((url) => !nextMedia.has(url)));
          } catch {
            return Response.json({ ok: true, warning: "Product saved; unused image cleanup will be retried." });
          }
        }
      }
    } else if (resource === "enquiry") {
      if (action === "delete") await database.prepare("DELETE FROM enquiries WHERE id = ?").bind(number(payload.id)).run();
      else {
        const status = ["new", "read", "resolved"].includes(cleanText(payload.status, 20)) ? cleanText(payload.status, 20) : "read";
        await database.prepare("UPDATE enquiries SET status = ? WHERE id = ?").bind(status, number(payload.id)).run();
      }
    } else {
      return Response.json({ error: "Unsupported admin resource." }, { status: 400 });
    }

    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("UNIQUE") ? "That slug is already in use." : "The change could not be saved.";
    return Response.json({ error: message }, { status: 400 });
  }
}
