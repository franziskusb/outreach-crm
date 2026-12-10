CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lead_id` integer NOT NULL,
	`type` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`meta` text,
	`source_key` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activities_source_key_unique` ON `activities` (`source_key`);--> statement-breakpoint
CREATE INDEX `activities_lead_idx` ON `activities` (`lead_id`);--> statement-breakpoint
CREATE TABLE `appointments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lead_id` integer NOT NULL,
	`kind` text NOT NULL,
	`starts_at` text NOT NULL,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `appointments_starts_idx` ON `appointments` (`starts_at`);--> statement-breakpoint
CREATE TABLE `calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`call_sid` text NOT NULL,
	`lead_id` integer,
	`direction` text NOT NULL,
	`from_number` text,
	`started_at` text NOT NULL,
	`outcome` text,
	`duration_s` integer,
	`recorded` integer DEFAULT false NOT NULL,
	`disposition` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calls_call_sid_unique` ON `calls` (`call_sid`);--> statement-breakpoint
CREATE INDEX `calls_lead_idx` ON `calls` (`lead_id`);--> statement-breakpoint
CREATE TABLE `leads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`place_id` text NOT NULL,
	`is_test` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`score` integer,
	`name` text NOT NULL,
	`owner` text,
	`trades` text,
	`city` text,
	`phone_e164` text,
	`phone_display` text,
	`website` text,
	`maps_url` text,
	`impressum_url` text,
	`reviews` integer,
	`rating` real,
	`ads_status` text,
	`meta_pixel` integer DEFAULT false NOT NULL,
	`booking_tool` integer DEFAULT false NOT NULL,
	`stage` text DEFAULT 'recherchiert' NOT NULL,
	`stage_changed_at` text,
	`next_contact_at` text,
	`disqualify_reason` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leads_place_id_unique` ON `leads` (`place_id`);--> statement-breakpoint
CREATE INDEX `leads_phone_idx` ON `leads` (`phone_e164`);--> statement-breakpoint
CREATE INDEX `leads_next_contact_idx` ON `leads` (`next_contact_at`);--> statement-breakpoint
CREATE TABLE `recordings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recording_sid` text NOT NULL,
	`call_sid` text NOT NULL,
	`call_id` integer,
	`lead_id` integer,
	`kind` text NOT NULL,
	`region` text,
	`path` text NOT NULL,
	`seconds` integer,
	`channels` integer DEFAULT 1 NOT NULL,
	`transcript_path` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`call_id`) REFERENCES `calls`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recordings_recording_sid_unique` ON `recordings` (`recording_sid`);--> statement-breakpoint
CREATE INDEX `recordings_lead_idx` ON `recordings` (`lead_id`);--> statement-breakpoint
CREATE INDEX `recordings_call_idx` ON `recordings` (`call_sid`);