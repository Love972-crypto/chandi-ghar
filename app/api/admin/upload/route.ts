import { ensureDatabase } from "@/db/bootstrap";
import { requireAdmin } from "@/app/lib/admin-auth";
import { deleteStoredMedia, storeMedia } from "@/app/lib/media-storage";

type AllowedImageType = "image/jpeg" | "image/png" | "image/webp";

const allowedTypes = new Set<AllowedImageType>(["image/jpeg", "image/png", "image/webp"]);
const imageExtensions: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function safeFilename(filename: string, contentType: AllowedImageType) {
  const stem = filename.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "image";
  return `${stem}.${imageExtensions[contentType]}`;
}

function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(request: Request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const altText = typeof formData.get("altText") === "string" ? String(formData.get("altText")).trim().slice(0, 240) : "";
    if (!(file instanceof File)) return Response.json({ error: "Choose an image to upload." }, { status: 400 });
    if (!allowedTypes.has(file.type as AllowedImageType) || file.size > 4 * 1024 * 1024) {
      return Response.json({ error: "Use a JPG, PNG or WebP image up to 4 MB." }, { status: 400 });
    }

    const detectedType = detectImageType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!detectedType || detectedType !== file.type) {
      return Response.json({ error: "The selected file is not a valid JPG, PNG or WebP image." }, { status: 400 });
    }

    const filename = safeFilename(file.name, detectedType);
    const objectKey = `products/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${filename}`;
    const stored = await storeMedia(objectKey, file, detectedType);

    try {
      const database = await ensureDatabase();
      await database
        .prepare("INSERT INTO media (object_key, filename, content_type, alt_text, uploaded_by, public_url) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(
          stored.objectKey,
          filename,
          detectedType,
          altText,
          gate.access.identity?.userId ?? "",
          stored.publicUrl,
        )
        .run();
    } catch (error) {
      await deleteStoredMedia([stored]).catch(() => undefined);
      throw error;
    }

    return Response.json({ ok: true, url: stored.publicUrl, altText }, { status: 201 });
  } catch {
    return Response.json({ error: "The image could not be uploaded." }, { status: 503 });
  }
}
