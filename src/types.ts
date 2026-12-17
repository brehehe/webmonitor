export type UrlStatus = "UP" | "DOWN" | "UNKNOWN";

export interface MonitoredUrl {
  id: number;
  url: string;
  label: string | null;
  is_active: boolean;
  last_status: UrlStatus;
  last_status_code: number | null;
  last_latency_ms: number | null;
  last_error: string | null;
  last_checked_at: Date | null;
  last_status_changed_at: Date | null;
  created_at: Date;
}

export interface CheckResult {
  urlId: number;
  url: string;
  label: string | null;
  status: "UP" | "DOWN";
  statusCode: number | null;
  latencyMs: number;
  errorMessage: string | null;
  checkedAt: Date;
}

export interface AppConfig {
  telegramBotToken: string;
  allowedChatIds: number[];
  databaseUrl: string;
  scanIntervalSeconds: number;
  hourlyReportMinutes: number;
  requestTimeoutMs: number;
  retryCount: number;
  retryDelayMs: number;
  concurrencyLimit: number;
  timezone: string;
}
