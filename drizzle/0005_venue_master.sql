CREATE TABLE venues (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, normalized TEXT NOT NULL UNIQUE, active INTEGER NOT NULL, body TEXT NOT NULL, version INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE rooms (id TEXT PRIMARY KEY NOT NULL, venueId TEXT NOT NULL REFERENCES venues(id), name TEXT NOT NULL, normalized TEXT NOT NULL, active INTEGER NOT NULL, body TEXT NOT NULL, version INTEGER NOT NULL, UNIQUE(venueId, normalized));
--> statement-breakpoint
CREATE TABLE venue_history (id INTEGER PRIMARY KEY, actor TEXT, entity TEXT NOT NULL, entityId TEXT NOT NULL, version INTEGER NOT NULL, changedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, body TEXT NOT NULL, UNIQUE(entity,entityId,version));
--> statement-breakpoint
ALTER TABLE events ADD COLUMN venueId TEXT REFERENCES venues(id);
--> statement-breakpoint
ALTER TABLE events ADD COLUMN roomId TEXT REFERENCES rooms(id);
--> statement-breakpoint
CREATE TABLE venue_setup (id INTEGER PRIMARY KEY, completedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
