CREATE INDEX `idx_enquiries_status_created` ON `enquiries` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_products_category_visible` ON `products` (`category_slug`,`visible`);