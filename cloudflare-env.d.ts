declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
    ADMIN_EMAILS?: string;
    LOCAL_ADMIN?: string;
  }
}
