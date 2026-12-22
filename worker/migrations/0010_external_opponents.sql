-- External opponents are represented by a hidden system-only team row so existing
-- match/result foreign keys remain intact. They are never exposed as RIFT teams.
ALTER TABLE matches ADD COLUMN external_opponent_name TEXT;
ALTER TABLE matches ADD COLUMN external_opponent_logo_url TEXT;

INSERT OR IGNORE INTO teams(id,slug,name,verification_status,created_by_user_id,created_at,updated_at)
SELECT 'rift-external-opponent','rift-external-opponent','[SYSTEM] External opponent','rejected',id,
       CAST(strftime('%s','now') AS INTEGER)*1000,
       CAST(strftime('%s','now') AS INTEGER)*1000
FROM users
ORDER BY created_at
LIMIT 1;
