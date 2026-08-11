CREATE TABLE `app_metadata` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `request_buckets` (
	`scope` text NOT NULL,
	`fingerprint` text NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	PRIMARY KEY(`scope`, `fingerprint`, `window_start`)
);
--> statement-breakpoint
CREATE INDEX `idx_request_buckets_window_start` ON `request_buckets` (`window_start`);--> statement-breakpoint
CREATE TABLE `request_dedupes` (
	`scope` text NOT NULL,
	`fingerprint` text NOT NULL,
	`request_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	PRIMARY KEY(`scope`, `fingerprint`, `request_hash`)
);
--> statement-breakpoint
CREATE INDEX `idx_request_dedupes_expires_at` ON `request_dedupes` (`expires_at`);
--> statement-breakpoint
INSERT OR IGNORE INTO `app_metadata` (`key`, `value`)
SELECT 'initial_catalog_seed_v1', 'adopted-existing-data'
WHERE EXISTS (SELECT 1 FROM `site_settings`)
   OR EXISTS (SELECT 1 FROM `kitty_settings`)
   OR EXISTS (SELECT 1 FROM `categories`)
   OR EXISTS (SELECT 1 FROM `products`);
--> statement-breakpoint
UPDATE `categories`
SET `image_url` = replace(`image_url`, '.png', '.webp')
WHERE `image_url` IN (
  '/images/generated/chandi-ghar-oxidized-statement-ring.png',
  '/images/generated/chandi-ghar-engraved-silver-bangle.png',
  '/images/generated/chandi-ghar-mens-sculptural-kada.png',
  '/images/generated/chandi-ghar-chain-moonstone-indigo.png',
  '/images/generated/chandi-ghar-panjeba-payal-ivory.png',
  '/images/generated/chandi-ghar-necklace-earring-set-slate.png'
);
--> statement-breakpoint
UPDATE `products`
SET `image_url` = replace(`image_url`, '.png', '.webp')
WHERE `image_url` IN (
  '/images/generated/chandi-ghar-oxidized-statement-ring.png',
  '/images/generated/chandi-ghar-engraved-silver-bangle.png',
  '/images/generated/chandi-ghar-mens-sculptural-kada.png',
  '/images/generated/chandi-ghar-chain-moonstone-indigo.png',
  '/images/generated/chandi-ghar-panjeba-payal-ivory.png',
  '/images/generated/chandi-ghar-necklace-earring-set-slate.png'
);
--> statement-breakpoint
UPDATE `products`
SET `gallery` = replace(
  replace(
    replace(
      replace(
        replace(
          replace(
            `gallery`,
            '/images/generated/chandi-ghar-oxidized-statement-ring.png',
            '/images/generated/chandi-ghar-oxidized-statement-ring.webp'
          ),
          '/images/generated/chandi-ghar-engraved-silver-bangle.png',
          '/images/generated/chandi-ghar-engraved-silver-bangle.webp'
        ),
        '/images/generated/chandi-ghar-mens-sculptural-kada.png',
        '/images/generated/chandi-ghar-mens-sculptural-kada.webp'
      ),
      '/images/generated/chandi-ghar-chain-moonstone-indigo.png',
      '/images/generated/chandi-ghar-chain-moonstone-indigo.webp'
    ),
    '/images/generated/chandi-ghar-panjeba-payal-ivory.png',
    '/images/generated/chandi-ghar-panjeba-payal-ivory.webp'
  ),
  '/images/generated/chandi-ghar-necklace-earring-set-slate.png',
  '/images/generated/chandi-ghar-necklace-earring-set-slate.webp'
);
--> statement-breakpoint
INSERT OR IGNORE INTO `app_metadata` (`key`, `value`)
VALUES ('generated_image_paths_webp_v1', 'complete');
