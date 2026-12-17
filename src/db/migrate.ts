import type { SqlClient } from "./client";

/**
 * Ensures required PostgreSQL tables and indexes exist.
 */
export async function runMigrations(sql: SqlClient): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS monitored_urls (
      id SERIAL PRIMARY KEY,
      url TEXT NOT NULL UNIQUE,
      label TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_status TEXT NOT NULL DEFAULT 'UNKNOWN',
      last_status_code INTEGER,
      last_latency_ms INTEGER,
      last_error TEXT,
      last_checked_at TIMESTAMPTZ,
      last_status_changed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS check_logs (
      id BIGSERIAL PRIMARY KEY,
      url_id INTEGER NOT NULL REFERENCES monitored_urls(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      status_code INTEGER,
      latency_ms INTEGER,
      error_message TEXT,
      checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_check_logs_url_checked_at
    ON check_logs (url_id, checked_at DESC)
  `;
}
