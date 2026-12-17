import type { CheckResult, MonitoredUrl, UrlStatus } from "./types";
import { formatTimestamp } from "./utils";

function displayTarget(url: string, label: string | null): string {
  return label ? `${label} (${url})` : url;
}

export function formatStatusChangeMessage(
  result: CheckResult,
  previousStatus: UrlStatus,
  timezone: string
): string {
  const timeStr = formatTimestamp(result.checkedAt, timezone);
  const target = displayTarget(result.url, result.label);

  if (result.status === "DOWN") {
    const statusInfo = result.statusCode ? `HTTP ${result.statusCode}` : "Unreachable";
    return [
      `🚨 [NOT ACCESSIBLE] ${target}`,
      `Status Sebelumnya: ${previousStatus}`,
      `Status Sekarang: DOWN (${statusInfo})`,
      `Detail: ${result.errorMessage ?? "Unknown error"}`,
      `Waktu Cek: ${timeStr}`,
    ].join("\n");
  }

  return [
    `✅ [ACCESSIBLE] ${target}`,
    `Status Sebelumnya: ${previousStatus}`,
    `Status Sekarang: UP (HTTP ${result.statusCode ?? 200})`,
    `Response Time: ${result.latencyMs} ms`,
    `Waktu Cek: ${timeStr}`,
  ].join("\n");
}

export function formatHourlyRecapMessage(
  urls: MonitoredUrl[],
  timezone: string,
  now = new Date()
): string {
  const timeStr = formatTimestamp(now, timezone);

  if (urls.length === 0) {
    return `📊 Rekap Monitoring Web (${timeStr})\nBelum ada URL yang terdaftar. Gunakan /add <url> untuk menambahkan.`;
  }

  let upCount = 0;
  let downCount = 0;
  let unknownCount = 0;

  const lines = urls.map((item) => {
    const target = displayTarget(item.url, item.label);
    const activeTag = item.is_active ? "" : " [PAUSED]";

    if (item.last_status === "UP") {
      upCount++;
      const latency = item.last_latency_ms !== null ? `${item.last_latency_ms}ms` : "-";
      return `✅ ${target}${activeTag} (${item.last_status_code ?? 200} - ${latency})`;
    }
    if (item.last_status === "DOWN") {
      downCount++;
      const detail = item.last_error ?? `HTTP ${item.last_status_code ?? "?"}`;
      return `🚨 ${target}${activeTag} (${detail})`;
    }
    unknownCount++;
    return `⏳ ${target}${activeTag} (Belum dicek)`;
  });

  const header = [
    `📊 Rekap Monitoring Web (${timeStr})`,
    `Total: ${urls.length} Link | ✅ Aktif: ${upCount} | 🚨 Mati: ${downCount}${unknownCount > 0 ? ` | ⏳ Pending: ${unknownCount}` : ""}`,
    "",
  ];

  return [...header, ...lines].join("\n");
}

export function formatScanResultsMessage(
  results: CheckResult[],
  timezone: string,
  now = new Date()
): string {
  const timeStr = formatTimestamp(now, timezone);
  if (results.length === 0) {
    return `🔍 Hasil Cek Manual (${timeStr})\nTidak ada URL aktif untuk dicek.`;
  }

  const upCount = results.filter((r) => r.status === "UP").length;
  const downCount = results.length - upCount;

  const lines = results.map((r) => {
    const target = displayTarget(r.url, r.label);
    if (r.status === "UP") {
      return `✅ ${target} (${r.statusCode ?? 200} - ${r.latencyMs}ms)`;
    }
    return `🚨 ${target} (${r.errorMessage ?? "Unreachable"})`;
  });

  return [
    `🔍 Hasil Cek Manual (${timeStr})`,
    `Total: ${results.length} Link | ✅ Aktif: ${upCount} | 🚨 Mati: ${downCount}`,
    "",
    ...lines,
  ].join("\n");
}
