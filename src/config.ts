import type { AppConfig } from "./types";

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (!value || value.trim() === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer for ${name}: "${value}"`);
  }
  return parsed;
}

function parseNonNegativeInt(value: string | undefined, fallback: number, name: string): number {
  if (!value || value.trim() === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error(`Invalid non-negative integer for ${name}: "${value}"`);
  }
  return parsed;
}

function parseChatIds(raw: string | undefined): number[] {
  if (!raw || raw.trim() === "") {
    throw new Error("ALLOWED_CHAT_IDS is required (comma-separated Telegram chat IDs)");
  }
  const ids = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const parsed = Number(item);
      if (!Number.isInteger(parsed)) {
        throw new Error(`Invalid chat ID in ALLOWED_CHAT_IDS: "${item}"`);
      }
      return parsed;
    });

  if (ids.length === 0) {
    throw new Error("ALLOWED_CHAT_IDS must contain at least one valid chat ID");
  }
  return ids;
}

export function loadConfig(env: Record<string, string | undefined> = Bun.env): AppConfig {
  const telegramBotToken = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!telegramBotToken) {
    throw new Error("TELEGRAM_BOT_TOKEN is required");
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  return {
    telegramBotToken,
    allowedChatIds: parseChatIds(env.ALLOWED_CHAT_IDS),
    databaseUrl,
    scanIntervalSeconds: parsePositiveInt(env.SCAN_INTERVAL_SECONDS, 60, "SCAN_INTERVAL_SECONDS"),
    hourlyReportMinutes: parsePositiveInt(env.HOURLY_REPORT_MINUTES, 60, "HOURLY_REPORT_MINUTES"),
    requestTimeoutMs: parsePositiveInt(env.REQUEST_TIMEOUT_MS, 10000, "REQUEST_TIMEOUT_MS"),
    retryCount: parseNonNegativeInt(env.RETRY_COUNT, 2, "RETRY_COUNT"),
    retryDelayMs: parseNonNegativeInt(env.RETRY_DELAY_MS, 3000, "RETRY_DELAY_MS"),
    concurrencyLimit: parsePositiveInt(env.CONCURRENCY_LIMIT, 5, "CONCURRENCY_LIMIT"),
    timezone: env.TIMEZONE?.trim() || "Asia/Jakarta",
  };
}
