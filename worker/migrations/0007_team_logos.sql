CREATE TABLE IF NOT EXISTS team_logos (
  id TEXT PRIMARY KEY,
  data_base64 TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
  created_at INTEGER NOT NULL
);
