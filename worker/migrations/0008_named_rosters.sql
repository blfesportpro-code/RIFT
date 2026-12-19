-- Named team rosters with versioned player lists.
CREATE TABLE IF NOT EXISTS team_rosters (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 40),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_rosters_name
  ON team_rosters(team_id, lower(name));
ALTER TABLE roster_versions ADD COLUMN roster_id TEXT REFERENCES team_rosters(id) ON DELETE CASCADE;
INSERT INTO team_rosters(id,team_id,name,created_by_user_id,created_at,updated_at)
SELECT 'legacy-'||t.id,t.id,'Roster principal',t.created_by_user_id,t.created_at,t.updated_at
FROM teams t
WHERE EXISTS (SELECT 1 FROM roster_versions rv WHERE rv.team_id=t.id);
UPDATE roster_versions
SET roster_id='legacy-'||team_id
WHERE roster_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_roster_versions_roster
  ON roster_versions(roster_id,version_number DESC);
