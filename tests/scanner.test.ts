import { describe, expect, test } from "bun:test";
import { checkSingleUrl, scanUrls, shouldNotifyStatusChange } from "../src/scanner";
import { normalizeHttpUrl } from "../src/utils";

describe("normalizeHttpUrl", () => {
  test("accepts valid http and https URLs", () => {
    expect(normalizeHttpUrl("https://example.com")).toBe("https://example.com/");
    expect(normalizeHttpUrl(" http://localhost:3000/health ")).toBe("http://localhost:3000/health");
  });

  test("rejects invalid or non-http URLs", () => {
    expect(normalizeHttpUrl("")).toBeNull();
    expect(normalizeHttpUrl("not-a-url")).toBeNull();
    expect(normalizeHttpUrl("ftp://example.com")).toBeNull();
  });
});

describe("shouldNotifyStatusChange", () => {
  test("notifies on UP <-> DOWN transitions and UNKNOWN -> DOWN", () => {
    expect(shouldNotifyStatusChange("UP", "DOWN")).toBe(true);
    expect(shouldNotifyStatusChange("DOWN", "UP")).toBe(true);
    expect(shouldNotifyStatusChange("UNKNOWN", "DOWN")).toBe(true);
  });

  test("does not notify when status is unchanged or UNKNOWN -> UP", () => {
    expect(shouldNotifyStatusChange("UP", "UP")).toBe(false);
    expect(shouldNotifyStatusChange("DOWN", "DOWN")).toBe(false);
    expect(shouldNotifyStatusChange("UNKNOWN", "UP")).toBe(false);
  });
});

describe("checkSingleUrl & scanUrls", () => {
  test("marks 2xx response as UP", async () => {
    const mockFetch = (async () => new Response("ok", { status: 200, statusText: "OK" })) as unknown as typeof fetch;

    const result = await checkSingleUrl(
      { id: 1, url: "https://example.com/", label: "Main" },
      { timeoutMs: 2000, retryCount: 0, retryDelayMs: 0, fetchFn: mockFetch }
    );

    expect(result.status).toBe("UP");
    expect(result.statusCode).toBe(200);
    expect(result.errorMessage).toBeNull();
  });

  test("retries on failure and succeeds if retry returns 200", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      if (calls === 1) {
        throw new Error("ECONNRESET");
      }
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    const result = await checkSingleUrl(
      { id: 2, url: "https://retry.example.com/", label: null },
      { timeoutMs: 2000, retryCount: 1, retryDelayMs: 1, fetchFn: mockFetch }
    );

    expect(calls).toBe(2);
    expect(result.status).toBe("UP");
    expect(result.statusCode).toBe(200);
  });

  test("marks 5xx response as DOWN after retries", async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      return new Response("error", { status: 503, statusText: "Service Unavailable" });
    }) as unknown as typeof fetch;

    const result = await checkSingleUrl(
      { id: 3, url: "https://down.example.com/", label: null },
      { timeoutMs: 2000, retryCount: 2, retryDelayMs: 1, fetchFn: mockFetch }
    );

    expect(calls).toBe(3);
    expect(result.status).toBe("DOWN");
    expect(result.statusCode).toBe(503);
    expect(result.errorMessage).toBe("HTTP 503 Service Unavailable");
  });

  test("scanUrls preserves order with concurrency limit", async () => {
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("fail")) {
        return new Response("err", { status: 500, statusText: "Internal Server Error" });
      }
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    const results = await scanUrls(
      [
        { id: 1, url: "https://ok1.test/", label: null },
        { id: 2, url: "https://fail.test/", label: null },
        { id: 3, url: "https://ok2.test/", label: null },
      ],
      { timeoutMs: 2000, retryCount: 0, retryDelayMs: 0, concurrencyLimit: 2, fetchFn: mockFetch }
    );

    expect(results).toHaveLength(3);
    expect(results[0]?.status).toBe("UP");
    expect(results[1]?.status).toBe("DOWN");
    expect(results[2]?.status).toBe("UP");
  });
});
