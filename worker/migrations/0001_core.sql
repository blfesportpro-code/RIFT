PRAGMA foreign_keys = ON;

-- RIFT data model. Timestamps are Unix milliseconds (UTC).
-- This schema stores virtual prediction points only; no money or payment data.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  is_suspended INTEGER NOT NULL DEFAULT 0 CHECK (is_suspended IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS team_memberships (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'player'
    CHECK (role IN ('owner', 'captain', 'player', 'manager')),
  joined_at INTEGER NOT NULL,
  left_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_membership_current
  ON team_memberships(team_id, user_id) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_membership_user ON team_memberships(user_id, left_at);

CREATE TABLE IF NOT EXISTS roster_versions (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  effective_at INTEGER NOT NULL,
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  UNIQUE(team_id, version_number)
);

CREATE TABLE IF NOT EXISTS roster_version_members (
  roster_version_id TEXT NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  player_tag TEXT,
  PRIMARY KEY(roster_version_id, user_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  team_a_id TEXT NOT NULL REFERENCES teams(id),
  team_b_id TEXT NOT NULL REFERENCES teams(id),
  scheduled_at INTEGER NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('BO3', 'BO5', 'BO7')),
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('draft', 'scheduled', 'live', 'completed', 'cancelled')),
  opponent_confirmation TEXT NOT NULL DEFAULT 'pending'
    CHECK (opponent_confirmation IN ('pending', 'accepted', 'declined', 'not_required')),
  event_name TEXT,
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  discord_event_id TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (team_a_id <> team_b_id)
);
CREATE INDEX IF NOT EXISTS idx_matches_schedule ON matches(status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_matches_teams ON matches(team_a_id, team_b_id, scheduled_at);

CREATE TABLE IF NOT EXISTS match_results (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
  team_a_score INTEGER NOT NULL CHECK (team_a_score >= 0),
  team_b_score INTEGER NOT NULL CHECK (team_b_score >= 0),
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'official', 'rejected', 'contested')),
  submitted_by_user_id TEXT REFERENCES users(id),
  verified_by_user_id TEXT REFERENCES users(id),
  discord_message_id TEXT UNIQUE,
  source TEXT NOT NULL DEFAULT 'discord' CHECK (source IN ('discord', 'admin')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (team_a_score <> team_b_score)
);

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  predicted_team_id TEXT NOT NULL REFERENCES teams(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(match_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_predictions_match ON predictions(match_id);

-- Database-level guardrails. The API must also validate the exact millisecond cutoff.
CREATE TRIGGER IF NOT EXISTS trg_prediction_insert_guard
BEFORE INSERT ON predictions
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM matches m
    WHERE m.id = NEW.match_id
      AND m.status = 'scheduled'
      AND m.scheduled_at > (CAST(strftime('%s', 'now') AS INTEGER) * 1000)
      AND m.opponent_confirmation <> 'declined'
      AND NEW.predicted_team_id IN (m.team_a_id, m.team_b_id)
  ) THEN RAISE(ABORT, 'prediction_not_allowed') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_prediction_update_guard
BEFORE UPDATE OF match_id, predicted_team_id ON predictions
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM matches m
    WHERE m.id = NEW.match_id
      AND m.status = 'scheduled'
      AND m.scheduled_at > (CAST(strftime('%s', 'now') AS INTEGER) * 1000)
      AND m.opponent_confirmation <> 'declined'
      AND NEW.predicted_team_id IN (m.team_a_id, m.team_b_id)
  ) THEN RAISE(ABORT, 'prediction_not_allowed') END;
END;

CREATE TABLE IF NOT EXISTS prediction_awards (
  id TEXT PRIMARY KEY,
  prediction_id TEXT NOT NULL UNIQUE REFERENCES predictions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  points_awarded INTEGER NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  difficulty_factor REAL NOT NULL DEFAULT 1.0 CHECK (difficulty_factor >= 0),
  awarded_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_awards_user ON prediction_awards(user_id, awarded_at);

CREATE TABLE IF NOT EXISTS team_rating_history (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  rating_before INTEGER NOT NULL,
  rating_after INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(team_id, match_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_type, entity_id, created_at);
