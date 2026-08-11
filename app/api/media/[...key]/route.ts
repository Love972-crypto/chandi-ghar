import { isExternalMediaUrl, readLocalMedia } from "@/app/lib/media-storage";
import { ensureDatabase } from "@/db/bootstrap";

type MediaRow = {
  content_type: string;
  public_url: string;
};

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  const { key } = await context.params;
  const objectKey = key.join("/");
  if (!objectKey || objectKey.includes("..") || objectKey.includes("\\")) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const database = await ensureDatabase();
    const media = await database
      .prepare("SELECT content_type, public_url FROM media WHERE object_key = ? LIMIT 1")
      .bind(objectKey)
      .first<MediaRow>();
    if (!media) return new Response("Not found", { status: 404 });

    if (isExternalMediaUrl(media.public_url)) {
      return new Response(null, {
        status: 307,
        headers: {
          location: media.public_url,
          "cache-control": "public, max-age=300",
          "x-content-type-options": "nosniff",
        },
      });
    }

    const body = await readLocalMedia(objectKey);
    if (!body) return new Response("Not found", { status: 404 });
    return new Response(body, {
      headers: {
        "content-type": media.content_type,
        "content-length": String(body.byteLength),
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Media is temporarily unavailable", { status: 503 });
  }
}
