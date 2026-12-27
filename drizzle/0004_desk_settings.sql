CREATE TABLE IF NOT EXISTS desk_settings (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, config TEXT NOT NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO desk_settings(id,revision,config) VALUES(1,0,'{}');
