-- Team-specific cosmetic catalog generated automatically on first shop visit.
ALTER TABLE team_shop_items ADD COLUMN team_id TEXT REFERENCES teams(id) ON DELETE CASCADE;
ALTER TABLE team_shop_items ADD COLUMN variant_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_shop_team_variant
  ON team_shop_items(team_id,variant_key) WHERE team_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_team_shop_team_active
  ON team_shop_items(team_id,active,item_type);
