import type { UrlRepository } from "./db/repository";
import { formatHourlyRecapMessage, formatStatusChangeMessage } from "./formatter";
import { scanUrls, shouldNotifyStatusChange } from "./scanner";
import type { AppConfig, CheckResult } from "./types";

export interface Notifier {
  broadcast(message: string): Promise<void>;
}

export class MonitorService {
  private scanTimer: ReturnType<typeof setTimeout> | null = null;
  private hourlyTimer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;
  private inFlightScan: Promise<CheckResult[]> | null = null;

  constructor(
    private readonly repo: UrlRepository,
    private readonly notifier: Notifier,
    private readonly config: AppConfig
  ) {}

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log(
      `[Monitor] Starting nonstop scan every ${this.config.scanIntervalSeconds}s and hourly recap every ${this.config.hourlyReportMinutes}m`
    );

    // Run first scan immediately, then schedule next cycles sequentially
    void this.scheduleNextScan(0);

    // Schedule routine recap every N minutes (default 60 minutes)
    const hourlyMs = this.config.hourlyReportMinutes * 60 * 1000;
    this.hourlyTimer = setInterval(() => {
      void this.sendHourlyRecap();
    }, hourlyMs);
  }

  stop(): void {
    this.isRunning = false;
    if (this.scanTimer) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.hourlyTimer) {
      clearInterval(this.hourlyTimer);
      this.hourlyTimer = null;
    }
    console.log("[Monitor] Stopped.");
  }

  private async scheduleNextScan(delayMs: number): Promise<void> {
    if (!this.isRunning) return;
    this.scanTimer = setTimeout(async () => {
      if (!this.isRunning) return;
      try {
        await this.runScanCycle();
      } catch (err) {
        console.error("[Monitor] Scan cycle failed:", err);
      } finally {
        if (this.isRunning) {
          void this.scheduleNextScan(this.config.scanIntervalSeconds * 1000);
        }
      }
    }, delayMs);
  }

  async runScanCycle(): Promise<CheckResult[]> {
    if (this.inFlightScan) {
      return this.inFlightScan;
    }

    this.inFlightScan = this.executeScanCycle().finally(() => {
      this.inFlightScan = null;
    });
    return this.inFlightScan;
  }

  private async executeScanCycle(): Promise<CheckResult[]> {
    const activeUrls = await this.repo.listUrls(true);
    if (activeUrls.length === 0) {
      return [];
    }

    const results = await scanUrls(activeUrls, {
      timeoutMs: this.config.requestTimeoutMs,
      retryCount: this.config.retryCount,
      retryDelayMs: this.config.retryDelayMs,
      concurrencyLimit: this.config.concurrencyLimit,
    });

    const previousStatusMap = new Map(activeUrls.map((u) => [u.id, u.last_status]));

    for (const result of results) {
      const previousStatus = previousStatusMap.get(result.urlId) ?? "UNKNOWN";
      const notify = shouldNotifyStatusChange(previousStatus, result.status);
      const statusChanged = previousStatus !== result.status;

      await this.repo.recordCheckResult(result, statusChanged);

      if (notify) {
        const message = formatStatusChangeMessage(result, previousStatus, this.config.timezone);
        await this.notifier.broadcast(message);
      }
    }

    return results;
  }

  async sendHourlyRecap(): Promise<void> {
    try {
      const allUrls = await this.repo.listUrls(false);
      const message = formatHourlyRecapMessage(allUrls, this.config.timezone);
      await this.notifier.broadcast(message);
    } catch (err) {
      console.error("[Monitor] Failed to send hourly recap:", err);
    }
  }
}
