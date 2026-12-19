-- RIFT team identity, team-to-team messaging and team cosmetics.
ALTER TABLE teams ADD COLUMN primary_color TEXT NOT NULL DEFAULT '#7657FF';
ALTER TABLE teams ADD COLUMN team_points INTEGER NOT NULL DEFAULT 0 CHECK(team_points >= 0);
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_single_owner ON team_memberships(team_id) WHERE left_at IS NULL AND role='owner';
CREATE TABLE IF NOT EXISTS team_conversations (
 id TEXT PRIMARY KEY, team_a_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 team_b_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 created_by_user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL,
 CHECK(team_a_id <> team_b_id), UNIQUE(team_a_id,team_b_id)
);
CREATE INDEX IF NOT EXISTS idx_team_conversations_a ON team_conversations(team_a_id,created_at);
CREATE INDEX IF NOT EXISTS idx_team_conversations_b ON team_conversations(team_b_id,created_at);
CREATE TABLE IF NOT EXISTS team_messages (
 id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES team_conversations(id) ON DELETE CASCADE,
 sender_user_id TEXT NOT NULL REFERENCES users(id), sender_team_id TEXT NOT NULL REFERENCES teams(id),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000), created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_team_messages_conversation ON team_messages(conversation_id,created_at);
CREATE TABLE IF NOT EXISTS team_shop_items (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
 item_type TEXT NOT NULL CHECK(item_type IN ('badge','banner','frame','theme')),
 asset_key TEXT NOT NULL, cost_points INTEGER NOT NULL CHECK(cost_points >= 0),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
CREATE TABLE IF NOT EXISTS team_inventory (
 team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES team_shop_items(id) ON DELETE CASCADE,
 purchased_at INTEGER NOT NULL, equipped_at INTEGER, PRIMARY KEY(team_id,item_id)
);
INSERT OR IGNORE INTO team_shop_items(id,name,description,item_type,asset_key,cost_points) VALUES
 ('team-badge-violet','Badge Violet','Badge violet pour la fiche équipe.','badge','badge-violet',100),
 ('team-badge-elite','Badge Élite','Badge distinctif pour la fiche équipe.','badge','badge-elite',250),
 ('team-banner-neon','Bannière Neon','Bannière violette pour la page équipe.','banner','banner-neon',300),
 ('team-frame-cyan','Cadre Cyan','Cadre cyan pour l’identité de l’équipe.','frame','frame-cyan',150),
 ('team-theme-dark','Thème Dark','Habillage sombre pour la fiche équipe.','theme','theme-dark',200);

-- One-time virtual currency award per official team win.
CREATE TABLE IF NOT EXISTS team_point_awards (
 team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
 match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
 points_awarded INTEGER NOT NULL CHECK(points_awarded >= 0),
 awarded_at INTEGER NOT NULL,
 PRIMARY KEY(team_id,match_id)
);
