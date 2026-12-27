ALTER TABLE `companies` ADD `sharedContact` text;--> statement-breakpoint
ALTER TABLE `companies` ADD `contactRevision` integer DEFAULT 0 NOT NULL;