CREATE TABLE IF NOT EXISTS radar_catalog (
 subject TEXT NOT NULL,
 film_key TEXT NOT NULL,
 title TEXT NOT NULL,
 year TEXT NOT NULL,
 body TEXT NOT NULL,
 PRIMARY KEY (subject, film_key)
);
