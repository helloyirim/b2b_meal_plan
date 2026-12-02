CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL,
  occurred_at_ms INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  menu_key TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  target_name TEXT,
  summary TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  request_id TEXT NOT NULL UNIQUE,
  source_method TEXT NOT NULL,
  source_path TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE INDEX IF NOT EXISTS idx_activity_time ON activity_logs (occurred_at_ms DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_activity_actor_time ON activity_logs (actor_id, occurred_at_ms DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_activity_menu_time ON activity_logs (menu_key, occurred_at_ms DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_activity_action_time ON activity_logs (action_type, occurred_at_ms DESC, id DESC);
