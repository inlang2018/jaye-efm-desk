CREATE TABLE `role_enrollments` (
	`role` text PRIMARY KEY NOT NULL,
	`subject` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_enrollments_subject_unique` ON `role_enrollments` (`subject`);