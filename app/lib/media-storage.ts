import { del, put } from "@vercel/blob";

export type StoredMedia = {
  objectKey: string;
  publicUrl: string;
};

function isVercelRuntime() {
  return process.env.VERCEL === "1";
}

function blobToken() {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || "";
}

export function isExternalMediaUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function assertSafeObjectKey(objectKey: string) {
  const normalized = objectKey.replaceAll("\\", "/");
  const segments = normalized.split("/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized !== objectKey ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(normalized) ||
    segments.some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error("Invalid media object key.");
  }
  return normalized;
}

async function localMediaPath(objectKey: string) {
  const normalized = assertSafeObjectKey(objectKey);
  const { resolve, sep } = await import("node:path");
  const root = resolve(process.cwd(), ".data", "media");
  const target = resolve(root, ...normalized.split("/"));
  if (!target.startsWith(`${root}${sep}`)) throw new Error("Invalid media object key.");
  return { root, target };
}

export async function storeMedia(
  objectKey: string,
  file: File,
  contentType: "image/jpeg" | "image/png" | "image/webp",
): Promise<StoredMedia> {
  assertSafeObjectKey(objectKey);
  const token = blobToken();

  if (token || isVercelRuntime()) {
    const blob = await put(objectKey, file, {
      access: "public",
      addRandomSuffix: false,
      cacheControlMaxAge: 31_536_000,
      contentType,
      ...(token ? { token } : {}),
    });
    return { objectKey: blob.pathname, publicUrl: blob.url };
  }

  const { target } = await localMediaPath(objectKey);
  const { dirname } = await import("node:path");
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, new Uint8Array(await file.arrayBuffer()), { flag: "wx" });
  return { objectKey, publicUrl: `/api/media/${objectKey}` };
}

export async function deleteStoredMedia(media: StoredMedia[]) {
  if (!media.length) return;
  const token = blobToken();
  const remote = media.filter((item) => isExternalMediaUrl(item.publicUrl) || isVercelRuntime());
  const local = media.filter((item) => !remote.includes(item));

  if (remote.length) {
    await del(remote.map((item) => item.publicUrl || item.objectKey), token ? { token } : undefined);
  }

  if (local.length) {
    const { unlink } = await import("node:fs/promises");
    await Promise.all(
      local.map(async (item) => {
        const { target } = await localMediaPath(item.objectKey);
        try {
          await unlink(target);
        } catch (error) {
          if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
        }
      }),
    );
  }
}

export async function readLocalMedia(objectKey: string) {
  if (isVercelRuntime()) return null;
  const { target } = await localMediaPath(objectKey);
  const { readFile } = await import("node:fs/promises");
  try {
    return await readFile(target);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}
