CREATE TABLE IF NOT EXISTS demand_logs (
  id TEXT PRIMARY KEY NOT NULL,
  activity_id INTEGER NOT NULL,
  log_id INTEGER NOT NULL,
  timestamp_iso TEXT NOT NULL,
  database_inserted_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_demand_logs_activity_log
  ON demand_logs(activity_id, log_id);

CREATE INDEX IF NOT EXISTS idx_demand_logs_timestamp
  ON demand_logs(timestamp_iso);
