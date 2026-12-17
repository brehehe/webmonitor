/**
 * Validates and normalizes an HTTP/HTTPS URL string.
 * Returns null if the input is not a valid http:// or https:// URL.
 */
export function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatTimestamp(date: Date, timezone = "Asia/Jakarta"): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}
