CREATE TABLE `companies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_normalized_unique` ON `companies` (`normalized`);--> statement-breakpoint
CREATE TABLE `event_films` (
	`event` text NOT NULL,
	`film` text NOT NULL,
	FOREIGN KEY (`event`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`film`) REFERENCES `films`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_film_once` ON `event_films` (`event`,`film`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`venue` text NOT NULL,
	`company` text,
	`primaryFilm` text,
	`identity` text NOT NULL,
	`body` text NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`company`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`primaryFilm`) REFERENCES `films`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_identity_unique` ON `events` (`identity`);--> statement-breakpoint
CREATE TABLE `films` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`identity` text NOT NULL,
	`company` text,
	`body` text NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`company`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `films_identity_unique` ON `films` (`identity`);--> statement-breakpoint
CREATE TABLE `write_guard` (
	`ok` integer NOT NULL,
	CONSTRAINT "invariant_failed" CHECK("write_guard"."ok"=1)
);
--> statement-breakpoint
CREATE TABLE `members` (
	`subject` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`editSchedule` integer DEFAULT 0 NOT NULL,
	`editFilms` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_specialist_per_role` ON `members` (`role`) WHERE "members"."role" in ('screening','meeting');--> statement-breakpoint
CREATE TABLE `personal` (
	`event` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`event`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subject`) REFERENCES `members`(`subject`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `private_record` ON `personal` (`event`,`subject`);--> statement-breakpoint
CREATE TABLE `writes` (
	`subject` text NOT NULL,
	`request` text NOT NULL,
	`digest` text NOT NULL,
	`result` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exactly_once` ON `writes` (`subject`,`request`);