import type { CheckResult, MonitoredUrl, UrlStatus } from "./types";

export interface ScanOptions {
  timeoutMs: number;
  retryCount: number;
  retryDelayMs: number;
  concurrencyLimit: number;
  fetchFn?: typeof fetch;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatFetchError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return "Request timed out";
    }
    return err.message;
  }
  return String(err);
}

async function attemptFetch(
  url: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<{ status: "UP" | "DOWN"; statusCode: number | null; latencyMs: number; errorMessage: string | null }> {
  const start = performance.now();
  try {
    const response = await fetchFn(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "User-Agent": "WebMonitorBot/1.0",
      },
    });
    const latencyMs = Math.round(performance.now() - start);
    // Drain body to release socket resources promptly
    await response.body?.cancel().catch(() => undefined);

    if (response.status >= 200 && response.status < 400) {
      return {
        status: "UP",
        statusCode: response.status,
        latencyMs,
        errorMessage: null,
      };
    }

    return {
      status: "DOWN",
      statusCode: response.status,
      latencyMs,
      errorMessage: `HTTP ${response.status} ${response.statusText || ""}`.trim(),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      status: "DOWN",
      statusCode: null,
      latencyMs,
      errorMessage: formatFetchError(err),
    };
  }
}

export async function checkSingleUrl(
  target: Pick<MonitoredUrl, "id" | "url" | "label">,
  options: Omit<ScanOptions, "concurrencyLimit">
): Promise<CheckResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const maxAttempts = 1 + Math.max(0, options.retryCount);

  let lastAttempt = await attemptFetch(target.url, options.timeoutMs, fetchFn);
  for (let attempt = 2; attempt <= maxAttempts && lastAttempt.status === "DOWN"; attempt++) {
    if (options.retryDelayMs > 0) {
      await sleep(options.retryDelayMs);
    }
    lastAttempt = await attemptFetch(target.url, options.timeoutMs, fetchFn);
  }

  return {
    urlId: target.id,
    url: target.url,
    label: target.label,
    status: lastAttempt.status,
    statusCode: lastAttempt.statusCode,
    latencyMs: lastAttempt.latencyMs,
    errorMessage: lastAttempt.errorMessage,
    checkedAt: new Date(),
  };
}

export async function scanUrls(
  targets: Array<Pick<MonitoredUrl, "id" | "url" | "label">>,
  options: ScanOptions
): Promise<CheckResult[]> {
  if (targets.length === 0) return [];

  const results: CheckResult[] = new Array(targets.length);
  const workerCount = Math.min(Math.max(1, options.concurrencyLimit), targets.length);
  let nextIndex = 0;

  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      const current = nextIndex++;
      if (current >= targets.length) break;
      const target = targets[current]!;
      results[current] = await checkSingleUrl(target, options);
    }
  });

  await Promise.all(workers);
  return results;
}

/**
 * Determines whether a Telegram instant alert should be sent for a status transition.
 */
export function shouldNotifyStatusChange(previousStatus: UrlStatus, nextStatus: "UP" | "DOWN"): boolean {
  if (previousStatus === "UNKNOWN") {
    return nextStatus === "DOWN";
  }
  return previousStatus !== nextStatus;
}
