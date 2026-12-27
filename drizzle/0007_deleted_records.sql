CREATE TABLE IF NOT EXISTS deleted_records (
  operation TEXT NOT NULL,
  subject TEXT NOT NULL,
  kind TEXT NOT NULL,
  record_id TEXT NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  snapshot TEXT NOT NULL,
  PRIMARY KEY(subject, operation)
);
