
CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  prediction_points INTEGER NOT NULL DEFAULT 0 CHECK (prediction_points >= 0),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS badges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '✦',
  rarity TEXT NOT NULL DEFAULT 'common' CHECK (rarity IN ('common','rare','epic','legendary'))
);

CREATE TABLE IF NOT EXISTS user_badges (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  earned_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS profile_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('frame','title','theme')),
  cost_points INTEGER NOT NULL CHECK (cost_points >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE IF NOT EXISTS user_inventory (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES profile_items(id) ON DELETE CASCADE,
  purchased_at INTEGER NOT NULL,
  equipped_at INTEGER,
  PRIMARY KEY(user_id, item_id)
);

CREATE TABLE IF NOT EXISTS friendships (
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','blocked')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(requester_id, addressee_id),
  CHECK(requester_id <> addressee_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('match','team','news')),
  target_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type,target_id,created_at);

CREATE TABLE IF NOT EXISTS reactions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('comment','match','news')),
  target_id TEXT NOT NULL,
  reaction TEXT NOT NULL CHECK (reaction IN ('like','fire','gg')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,target_type,target_id,reaction)
);

CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  author_user_id TEXT REFERENCES users(id),
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  published_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  href TEXT,
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,read_at,created_at);

CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  challenge_type TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK(target_value > 0),
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK(reward_xp >= 0),
  reward_points INTEGER NOT NULL DEFAULT 0 CHECK(reward_points >= 0),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);

CREATE TABLE IF NOT EXISTS user_challenges (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  progress INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  claimed_at INTEGER,
  PRIMARY KEY(user_id,challenge_id)
);

CREATE TABLE IF NOT EXISTS duels (
  id TEXT PRIMARY KEY,
  challenger_id TEXT NOT NULL REFERENCES users(id),
  opponent_id TEXT NOT NULL REFERENCES users(id),
  match_id TEXT REFERENCES matches(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','completed','declined')),
  winner_user_id TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK(challenger_id <> opponent_id)
);

CREATE TABLE IF NOT EXISTS admin_roles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('admin','moderator')),
  granted_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_user_id TEXT NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','dismissed')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO badges(id,name,description,icon,rarity) VALUES
 ('first-pick','Premier pronostic','Réalise ton premier pronostic.','🎯','common'),
 ('perfect-five','Série de 5','Réussis cinq pronostics consécutifs.','🔥','rare'),
 ('community-member','Membre RIFT','Rejoins la communauté RIFT.','✦','common');

INSERT OR IGNORE INTO profile_items(id,name,item_type,cost_points) VALUES
 ('frame-violet','Cadre Violet','frame',100),
 ('frame-cyan','Cadre Cyan','frame',150),
 ('title-analyst','Analyste','title',250),
 ('theme-neon','Thème Neon','theme',400);

INSERT OR IGNORE INTO challenges(id,title,description,challenge_type,target_value,reward_xp,reward_points,starts_at,ends_at,active)
VALUES
 ('weekly-5-picks','Pronostiqueur actif','Réalise cinq pronostics cette semaine.','predictions',5,100,20,CAST(strftime('%s','now') AS INTEGER)*1000,(CAST(strftime('%s','now') AS INTEGER)+604800)*1000,1),
 ('weekly-3-correct','Dans le mille','Réussis trois pronostics cette semaine.','correct_predictions',3,150,30,CAST(strftime('%s','now') AS INTEGER)*1000,(CAST(strftime('%s','now') AS INTEGER)+604800)*1000,1);

ALTER TABLE users ADD COLUMN display_name TEXT;
ALTER TABLE users ADD COLUMN bio TEXT;
ALTER TABLE users ADD COLUMN favorite_team_id TEXT REFERENCES teams(id);
