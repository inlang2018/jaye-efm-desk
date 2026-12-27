CREATE TABLE `viewer_invites` (
	`email` text PRIMARY KEY NOT NULL,
	`subject` text,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `viewer_invites_subject_unique` ON `viewer_invites` (`subject`);