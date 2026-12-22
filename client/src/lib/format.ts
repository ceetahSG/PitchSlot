/** Formatting helpers shared by the public turf pages and booking confirmation. */

export function formatPrice(amount: number | null | undefined, currency = "USD"): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  const code = (currency || "USD").toUpperCase();
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(fractionDigits)}`;
  }
}

/** Formats a `YYYY-MM-DD` string (or Date) as a local calendar date. */
export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parses `YYYY-MM-DD` into a local midnight Date. Returns null for invalid input. */
export function parseDateInput(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  date.setHours(0, 0, 0, 0);
  return date;
}

export function todayDateInputValue(): string {
  return toDateInputValue(new Date());
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function resolveDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const inputDate = parseDateInput(trimmed);
  if (inputDate) return inputDate;
  // Date-only values serialized as UTC midnight (e.g. "2026-12-24T00:00:00.000Z")
  // describe a calendar day, so read the date part directly to avoid timezone shifts.
  const utcMidnight = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?(?:Z|[+-]00:?00)$/.exec(trimmed);
  if (utcMidnight) {
    const dateOnly = parseDateInput(utcMidnight[1]);
    if (dateOnly) return dateOnly;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** e.g. "Mon, Dec 22" */
export function formatDateShort(value: string | Date | null | undefined): string {
  const date = resolveDate(value);
  if (!date) return typeof value === "string" && value ? value : "—";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

/** e.g. "Monday, December 22, 2026" */
export function formatDateLong(value: string | Date | null | undefined): string {
  const date = resolveDate(value);
  if (!date) return typeof value === "string" && value ? value : "—";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

/**
 * Formats "18:00", "18:00:00" or an ISO date-time string as "6:00 PM".
 * Falls back to the original string when it can't be parsed.
 */
export function formatTimeLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const trimmed = value.trim();
  if (!trimmed) return "—";

  const timeMatch = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(trimmed);
  if (timeMatch) {
    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      const suffix = hours >= 12 ? "PM" : "AM";
      const displayHour = hours % 12 || 12;
      return `${displayHour}:${timeMatch[2]} ${suffix}`;
    }
    return trimmed;
  }

  if (trimmed.includes("T")) {
    const date = new Date(trimmed);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
    }
  }

  return trimmed;
}

export function formatTimeRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  const startLabel = start ? formatTimeLabel(start) : null;
  const endLabel = end ? formatTimeLabel(end) : null;
  if (startLabel && endLabel && startLabel !== "—" && endLabel !== "—") {
    return `${startLabel} – ${endLabel}`;
  }
  return startLabel ?? endLabel ?? "—";
}

/** e.g. "Dec 22, 2026, 3:45 PM" */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" && value.trim() ? value.trim() : "—";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Turns "confirmed" / "PAYMENT_SUCCEEDED" into "Payment succeeded" style labels. */
export function humanizeStatus(value: string | null | undefined): string {
  if (!value) return "—";
  const words = value.trim().replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
