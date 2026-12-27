CREATE TABLE jaye_sessions (
  token_hash TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  credential TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE jaye_keys (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  media TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE jaye_staff (
  subject TEXT PRIMARY KEY,
  credential TEXT UNIQUE NOT NULL
);
--> statement-breakpoint
CREATE TABLE jaye_attempts (
  source TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE viewer_invites ADD COLUMN credential TEXT;
