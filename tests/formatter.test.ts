import { describe, expect, test } from "bun:test";
import { formatHourlyRecapMessage, formatStatusChangeMessage } from "../src/formatter";
import type { CheckResult, MonitoredUrl } from "../src/types";

describe("formatStatusChangeMessage", () => {
  test("formats DOWN alert cleanly", () => {
    const result: CheckResult = {
      urlId: 1,
      url: "https://web1.com/",
      label: "Web Utama",
      status: "DOWN",
      statusCode: 502,
      latencyMs: 120,
      errorMessage: "HTTP 502 Bad Gateway",
      checkedAt: new Date("2026-12-17T08:00:00.000Z"),
    };

    const msg = formatStatusChangeMessage(result, "UP", "Asia/Jakarta");
    expect(msg).toContain("🚨 [NOT ACCESSIBLE] Web Utama (https://web1.com/)");
    expect(msg).toContain("Status Sebelumnya: UP");
    expect(msg).toContain("Status Sekarang: DOWN (HTTP 502)");
    expect(msg).toContain("Detail: HTTP 502 Bad Gateway");
  });

  test("formats UP recovery cleanly", () => {
    const result: CheckResult = {
      urlId: 1,
      url: "https://web1.com/",
      label: null,
      status: "UP",
      statusCode: 200,
      latencyMs: 185,
      errorMessage: null,
      checkedAt: new Date("2026-12-17T08:05:00.000Z"),
    };

    const msg = formatStatusChangeMessage(result, "DOWN", "Asia/Jakarta");
    expect(msg).toContain("✅ [ACCESSIBLE] https://web1.com/");
    expect(msg).toContain("Status Sebelumnya: DOWN");
    expect(msg).toContain("Status Sekarang: UP (HTTP 200)");
    expect(msg).toContain("Response Time: 185 ms");
  });
});

describe("formatHourlyRecapMessage", () => {
  test("formats summary of UP and DOWN URLs", () => {
    const urls: MonitoredUrl[] = [
      {
        id: 1,
        url: "https://web1.com/",
        label: null,
        is_active: true,
        last_status: "UP",
        last_status_code: 200,
        last_latency_ms: 150,
        last_error: null,
        last_checked_at: new Date(),
        last_status_changed_at: new Date(),
        created_at: new Date(),
      },
      {
        id: 2,
        url: "https://web2.com/",
        label: "API",
        is_active: true,
        last_status: "DOWN",
        last_status_code: 503,
        last_latency_ms: 90,
        last_error: "HTTP 503 Service Unavailable",
        last_checked_at: new Date(),
        last_status_changed_at: new Date(),
        created_at: new Date(),
      },
    ];

    const msg = formatHourlyRecapMessage(urls, "Asia/Jakarta", new Date("2026-12-17T09:00:00.000Z"));
    expect(msg).toContain("Total: 2 Link | ✅ Aktif: 1 | 🚨 Mati: 1");
    expect(msg).toContain("✅ https://web1.com/ (200 - 150ms)");
    expect(msg).toContain("🚨 API (https://web2.com/) (HTTP 503 Service Unavailable)");
  });
});
