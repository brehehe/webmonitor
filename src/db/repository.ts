import type { SqlClient } from "./client";
import type { CheckResult, MonitoredUrl } from "../types";

export class UrlRepository {
  constructor(private readonly sql: SqlClient) {}

  async listUrls(activeOnly = false): Promise<MonitoredUrl[]> {
    if (activeOnly) {
      return await this.sql<MonitoredUrl[]>`
        SELECT * FROM monitored_urls
        WHERE is_active = TRUE
        ORDER BY id ASC
      `;
    }
    return await this.sql<MonitoredUrl[]>`
      SELECT * FROM monitored_urls
      ORDER BY id ASC
    `;
  }

  async addUrl(url: string, label: string | null = null): Promise<MonitoredUrl> {
    const rows = await this.sql<MonitoredUrl[]>`
      INSERT INTO monitored_urls (url, label)
      VALUES (${url}, ${label})
      RETURNING *
    `;
    const created = rows[0];
    if (!created) {
      throw new Error("Failed to insert monitored URL");
    }
    return created;
  }

  async removeUrl(url: string): Promise<boolean> {
    const rows = await this.sql<{ id: number }[]>`
      DELETE FROM monitored_urls
      WHERE url = ${url}
      RETURNING id
    `;
    return rows.length > 0;
  }

  async setUrlActive(url: string, isActive: boolean): Promise<MonitoredUrl | null> {
    const rows = await this.sql<MonitoredUrl[]>`
      UPDATE monitored_urls
      SET is_active = ${isActive}
      WHERE url = ${url}
      RETURNING *
    `;
    return rows[0] ?? null;
  }

  /**
   * Updates the latest status of a URL and appends a check log entry in one transaction.
   */
  async recordCheckResult(result: CheckResult, statusChanged: boolean): Promise<void> {
    await this.sql.begin(async (tx) => {
      const txSql = tx as unknown as SqlClient;
      await txSql`
        UPDATE monitored_urls
        SET
          last_status = ${result.status},
          last_status_code = ${result.statusCode},
          last_latency_ms = ${result.latencyMs},
          last_error = ${result.errorMessage},
          last_checked_at = ${result.checkedAt},
          last_status_changed_at = CASE
            WHEN ${statusChanged} THEN ${result.checkedAt}
            ELSE last_status_changed_at
          END
        WHERE id = ${result.urlId}
      `;

      await txSql`
        INSERT INTO check_logs (url_id, status, status_code, latency_ms, error_message, checked_at)
        VALUES (
          ${result.urlId},
          ${result.status},
          ${result.statusCode},
          ${result.latencyMs},
          ${result.errorMessage},
          ${result.checkedAt}
        )
      `;
    });
  }
}
