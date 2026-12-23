import { formatTimeLabel, toDateInputValue } from "@/lib/format";

/** Public turf discovery + booking helpers: types, query (de)serialisation and tolerant API parsers. */

export const TURFS_PAGE_SIZE = 9;

/** Sort values accepted by `GET /turfs`; `""` lets the API apply its default order. */
export const TURF_SORT_OPTIONS = [
  { value: "", label: "Recommended" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating_desc", label: "Top rated" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const;

export type TurfSort = (typeof TURF_SORT_OPTIONS)[number]["value"];

export interface Turf {
  id: string;
  name: string;
  description: string;
  location: string;
  address: string;
  city: string;
  pricePerHour: number | null;
  currency: string;
  images: string[];
  rating: number | null;
  reviewCount: number | null;
  surface: string | null;
  capacity: number | null;
  amenities: string[];
  openTime: string | null;
  closeTime: string | null;
  /** Any additional fields returned by the API are preserved. */
  [key: string]: unknown;
}

export interface TurfQuery {
  search: string;
  location: string;
  minPrice: number | null;
  maxPrice: number | null;
  sort: TurfSort;
  page: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ParamReader {
  get(name: string): string | null;
}

function parseNonNegativeNumber(value: string | null): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

/** Reads list filters/pagination from URL search params. */
export function parseTurfsQuery(params: ParamReader): TurfQuery {
  const sortParam = params.get("sort") ?? "";
  const sort: TurfSort =
    TURF_SORT_OPTIONS.find((option) => option.value === sortParam)?.value ?? "";

  return {
    search: (params.get("search") ?? "").trim(),
    location: (params.get("location") ?? "").trim(),
    minPrice: parseNonNegativeNumber(params.get("minPrice")),
    maxPrice: parseNonNegativeNumber(params.get("maxPrice")),
    sort,
    page: parsePage(params.get("page")),
  };
}

/** Serialises a query into `GET /turfs` search params (all filtering happens server-side). */
export function buildTurfsSearchParams(query: TurfQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.location) params.set("location", query.location);
  if (query.minPrice !== null) params.set("minPrice", String(query.minPrice));
  if (query.maxPrice !== null) params.set("maxPrice", String(query.maxPrice));
  if (query.sort) params.set("sort", query.sort);
  params.set("page", String(query.page));
  params.set("limit", String(TURFS_PAGE_SIZE));
  return params;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[^0-9.-]+/g, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      result.push(item.trim());
    } else if (isRecord(item)) {
      const label = firstString(item.name, item.label, item.title, item.url);
      if (label) result.push(label);
    }
  }
  return result;
}

function toImages(raw: Record<string, unknown>): string[] {
  const candidates: string[] = [];

  for (const key of ["images", "imageUrls", "image_urls", "photos", "gallery", "media"]) {
    candidates.push(...toStringList(raw[key]));
  }

  for (const key of [
    "coverImage",
    "cover_image",
    "image",
    "imageUrl",
    "image_url",
    "cover",
    "thumbnail",
  ]) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) {
      candidates.push(value.trim());
    } else if (isRecord(value)) {
      const url = firstString(value.url, value.src);
      if (url) candidates.push(url);
    }
  }

  return Array.from(new Set(candidates));
}

/** Converts a raw API turf object into the `Turf` shape used by the UI. */
export function normalizeTurf(raw: unknown): Turf | null {
  if (!isRecord(raw)) return null;

  const idSource = raw.id ?? raw._id ?? raw.turfId ?? raw.turf_id ?? raw.slug;
  if (idSource === undefined || idSource === null || String(idSource).trim() === "") return null;
  const id = String(idSource);

  const locationObj = isRecord(raw.location) ? raw.location : null;
  const priceObj = isRecord(raw.price) ? raw.price : null;

  const city = firstString(raw.city, locationObj?.city, locationObj?.town) ?? "";
  const area =
    firstString(
      raw.area,
      raw.district,
      raw.neighborhood,
      locationObj?.area,
      locationObj?.district,
      locationObj?.neighborhood,
    ) ?? "";
  const address =
    firstString(raw.address, raw.street, locationObj?.address, locationObj?.street) ?? "";

  const locationString =
    firstString(raw.location) ??
    firstString([area, city].filter(Boolean).join(", ")) ??
    (address || null);

  const name = firstString(raw.name, raw.title, raw.venueName, raw.venue_name) ?? "Unnamed pitch";
  const description = firstString(raw.description, raw.about, raw.details, raw.summary) ?? "";

  const pricePerHour = toNumber(
    priceObj?.amount ??
      raw.pricePerHour ??
      raw.price_per_hour ??
      raw.hourlyRate ??
      raw.hourly_rate ??
      raw.rate ??
      raw.price,
  );
  const currency = (
    firstString(raw.currency, raw.currencyCode, raw.currency_code, priceObj?.currency) ?? "USD"
  ).toUpperCase();

  const rating = toNumber(
    raw.rating ?? raw.averageRating ?? raw.average_rating ?? raw.avgRating ?? raw.avg_rating,
  );
  const reviewCountRaw = toNumber(
    raw.reviewCount ??
      raw.reviewsCount ??
      raw.reviews_count ??
      raw.totalReviews ??
      raw.total_reviews ??
      (Array.isArray(raw.reviews) ? raw.reviews.length : undefined),
  );
  const capacityRaw = toNumber(raw.capacity ?? raw.maxPlayers ?? raw.max_players ?? raw.players);

  return {
    ...raw,
    id,
    name,
    description,
    location: locationString || "Location unavailable",
    address,
    city,
    pricePerHour,
    currency,
    images: toImages(raw),
    rating,
    reviewCount: reviewCountRaw !== null ? Math.round(reviewCountRaw) : null,
    surface: firstString(
      raw.surface,
      raw.surfaceType,
      raw.surface_type,
      raw.pitchType,
      raw.pitch_type,
      raw.fieldType,
    ),
    capacity: capacityRaw !== null ? Math.round(capacityRaw) : null,
    amenities: Array.from(
      new Set([
        ...toStringList(raw.amenities),
        ...toStringList(raw.facilities),
        ...toStringList(raw.features),
      ]),
    ),
    openTime: firstString(raw.openTime, raw.open_time, raw.openingTime, raw.opening_time),
    closeTime: firstString(raw.closeTime, raw.close_time, raw.closingTime, raw.closing_time),
  };
}

export interface TurfListResult {
  turfs: Turf[];
  pagination: Pagination;
}

/**
 * Normalises `GET /turfs` responses. Supported shapes include:
 * `{ turfs, pagination }`, `{ data: [...], meta }`, `{ items, total, page, totalPages }`
 * and bare arrays.
 */
export function parseTurfListResponse(payload: unknown, query: TurfQuery): TurfListResult {
  const emptyPagination: Pagination = {
    page: 1,
    limit: TURFS_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  };

  if (Array.isArray(payload)) {
    const turfs = payload.map(normalizeTurf).filter((turf): turf is Turf => turf !== null);
    return {
      turfs,
      pagination: {
        page: 1,
        limit: Math.max(turfs.length, TURFS_PAGE_SIZE),
        total: turfs.length,
        totalPages: turfs.length > 0 ? 1 : 0,
      },
    };
  }

  if (!isRecord(payload)) return { turfs: [], pagination: emptyPagination };

  const data = payload.data;
  const dataRecord = isRecord(data) ? data : null;
  const scopes: Array<Record<string, unknown>> = [];
  if (dataRecord) scopes.push(dataRecord);
  scopes.push(payload);

  let rawItems: unknown[] | null = Array.isArray(data) ? data : null;
  if (!rawItems) {
    for (const scope of scopes) {
      for (const key of ["turfs", "items", "results", "venues", "records", "list"]) {
        if (Array.isArray(scope[key])) {
          rawItems = scope[key] as unknown[];
          break;
        }
      }
      if (rawItems) break;
    }
  }

  const turfs = (rawItems ?? [])
    .map(normalizeTurf)
    .filter((turf): turf is Turf => turf !== null);

  // Look in pagination/meta objects first, then at the top level of each scope.
  const metaScopes: Array<Record<string, unknown>> = [];
  for (const container of [...scopes, payload]) {
    for (const key of ["pagination", "meta", "pageInfo", "page_info"]) {
      const meta = container[key];
      if (isRecord(meta)) metaScopes.push(meta);
    }
  }
  metaScopes.push(...scopes);

  const pickNumber = (...keys: string[]): number | null => {
    for (const scope of metaScopes) {
      for (const key of keys) {
        const value = toNumber(scope[key]);
        if (value !== null) return value;
      }
    }
    return null;
  };

  const total = Math.max(
    0,
    Math.round(
      pickNumber("total", "totalCount", "total_count", "count", "totalItems", "total_items") ??
        turfs.length,
    ),
  );
  const limit = Math.max(
    1,
    Math.round(pickNumber("limit", "perPage", "per_page", "pageSize", "page_size") ?? TURFS_PAGE_SIZE),
  );
  const computedTotalPages = total > 0 ? Math.ceil(total / limit) : 0;
  const reportedTotalPages = pickNumber(
    "totalPages",
    "total_pages",
    "lastPage",
    "last_page",
    "pages",
  );
  const totalPages = Math.max(0, Math.round(reportedTotalPages ?? computedTotalPages));
  const reportedPage = Math.round(
    pickNumber("page", "currentPage", "current_page", "pageNumber", "page_number") ?? query.page,
  );
  const page = totalPages > 0 ? Math.min(Math.max(reportedPage, 1), totalPages) : 1;

  return { turfs, pagination: { page, limit, total, totalPages } };
}

/** Normalises `GET /turfs/:id` responses (`{ turf }`, `{ data: { ... } }` or a bare object). */
export function parseTurfDetail(payload: unknown): Turf | null {
  if (!isRecord(payload)) return null;
  const data = isRecord(payload.data) ? payload.data : payload;
  const candidate = isRecord(data.turf) ? data.turf : isRecord(payload.turf) ? payload.turf : data;
  return normalizeTurf(candidate);
}

export interface TimeSlot {
  id: string;
  /** 24-hour wall-clock time, e.g. "18:00". */
  startTime: string;
  /** 24-hour wall-clock time, e.g. "19:00". */
  endTime: string;
  startLabel: string;
  endLabel: string;
  price: number | null;
  available: boolean;
}

/** Normalises "9:00", "09:00:00" or an ISO date-time to "HH:mm"; returns null when unparseable. */
export function normalizeClockTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const plain = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(trimmed);
  const match = plain ?? /T(\d{2}):(\d{2})/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const DEFAULT_OPEN_MINUTES = 8 * 60;
const DEFAULT_CLOSE_MINUTES = 22 * 60;

function parseClockMinutes(value: string | null | undefined): number | null {
  const normalized = normalizeClockTime(value);
  if (!normalized) return null;
  const [hours, minutes] = normalized.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatClockMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Builds standard one-hour candidate slots from a turf's opening hours. */
export function generateHourlySlots(
  openTime?: string | null,
  closeTime?: string | null,
): TimeSlot[] {
  const parsedOpen = parseClockMinutes(openTime);
  const parsedClose = parseClockMinutes(closeTime);

  let start = parsedOpen !== null ? parsedOpen : DEFAULT_OPEN_MINUTES;
  let end = parsedClose !== null ? parsedClose : DEFAULT_CLOSE_MINUTES;
  if (end <= start) {
    // Missing or inconsistent opening hours: fall back to the default window.
    start = DEFAULT_OPEN_MINUTES;
    end = DEFAULT_CLOSE_MINUTES;
  }

  const slots: TimeSlot[] = [];
  for (let minutes = start; minutes + 60 <= end; minutes += 60) {
    const startTime = formatClockMinutes(minutes);
    const endTime = formatClockMinutes(minutes + 60);
    slots.push({
      id: `${startTime}-${endTime}`,
      startTime,
      endTime,
      startLabel: formatTimeLabel(startTime),
      endLabel: formatTimeLabel(endTime),
      price: null,
      available: true,
    });
  }
  return slots;
}

/** Drops slots that have already started when `date` (YYYY-MM-DD) is today. */
export function filterPastSlots(slots: TimeSlot[], date: string): TimeSlot[] {
  const now = new Date();
  if (date !== toDateInputValue(now)) return slots;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return slots.filter((slot) => {
    const startMinutes = parseClockMinutes(slot.startTime);
    return startMinutes === null || startMinutes > nowMinutes;
  });
}

const UNAVAILABLE_STATUSES = new Set([
  "booked",
  "unavailable",
  "reserved",
  "pending",
  "closed",
  "taken",
  "blocked",
]);

function isSlotAvailable(slot: Record<string, unknown>): boolean {
  if (typeof slot.available === "boolean") return slot.available;
  if (typeof slot.isAvailable === "boolean") return slot.isAvailable;
  if (typeof slot.is_available === "boolean") return slot.is_available;
  if (typeof slot.booked === "boolean") return !slot.booked;
  if (typeof slot.isBooked === "boolean") return !slot.isBooked;
  if (typeof slot.is_booked === "boolean") return !slot.is_booked;
  if (typeof slot.status === "string") {
    return !UNAVAILABLE_STATUSES.has(slot.status.trim().toLowerCase());
  }
  return true;
}

function extractSlotArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  const data = payload.data;
  if (Array.isArray(data)) return data;
  const scopes = [isRecord(data) ? data : payload, payload];
  for (const scope of scopes) {
    for (const key of ["slots", "timeSlots", "time_slots", "availability", "availabilities"]) {
      if (Array.isArray(scope[key])) return scope[key] as unknown[];
    }
  }
  return [];
}

/**
 * Normalises `GET /turfs/:id/availability?date=YYYY-MM-DD` responses into a
 * time-sorted list of slots. Accepts `{ slots }`, `{ data: { slots } }`,
 * `{ data: [...] }`, `{ availability: [...] }` or a bare array.
 */
export function parseAvailability(payload: unknown): TimeSlot[] {
  const parsed: Array<{ slot: TimeSlot; index: number; sortKey: number | null }> = [];

  extractSlotArray(payload).forEach((item, index) => {
    if (!isRecord(item)) return;

    const rawStart =
      firstString(item.startTime, item.start_time, item.start, item.from, item.startsAt, item.starts_at) ??
      "";
    const rawEnd =
      firstString(item.endTime, item.end_time, item.end, item.to, item.endsAt, item.ends_at) ?? "";
    if (!rawStart && !rawEnd) return;

    // Keep HH:mm wall-clock values so they can be posted back to `/bookings/checkout`.
    const startTime = normalizeClockTime(rawStart) ?? rawStart;
    const endTime = normalizeClockTime(rawEnd) ?? rawEnd;

    const match = /^(\d{1,2}):(\d{2})/.exec(startTime);
    const sortKey = match ? Number(match[1]) * 60 + Number(match[2]) : null;

    parsed.push({
      index,
      sortKey,
      slot: {
        id: firstString(item.id, item._id, item.slotId, item.slot_id, item.key) ?? `${startTime}-${endTime}`,
        startTime,
        endTime,
        startLabel: formatTimeLabel(startTime),
        endLabel: formatTimeLabel(endTime),
        price: toNumber(
          item.price ?? item.pricePerHour ?? item.price_per_hour ?? item.rate ?? item.amount,
        ),
        available: isSlotAvailable(item),
      },
    });
  });

  return parsed
    .sort((a, b) => {
      if (a.sortKey !== null && b.sortKey !== null && a.sortKey !== b.sortKey) {
        return a.sortKey - b.sortKey;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.slot);
}

export interface BookedSlot {
  startTime: string;
  endTime: string;
}

function extractBookedSlotArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  const data = isRecord(payload.data) ? payload.data : null;
  const scopes = [payload, data].filter((scope): scope is Record<string, unknown> => scope !== null);
  for (const scope of scopes) {
    for (const key of ["bookedSlots", "booked_slots", "booked", "unavailableSlots", "unavailable_slots"]) {
      if (Array.isArray(scope[key])) return scope[key] as unknown[];
    }
  }
  return [];
}

/**
 * Normalises `GET /turfs/:id/availability?date=YYYY-MM-DD` responses
 * (`{ bookedSlots: [{ startTime, endTime }] }`) into clock-time ranges.
 */
export function parseBookedSlots(payload: unknown): BookedSlot[] {
  const booked: BookedSlot[] = [];
  for (const item of extractBookedSlotArray(payload)) {
    if (!isRecord(item)) continue;
    const startTime = normalizeClockTime(
      firstString(item.startTime, item.start_time, item.start, item.from) ?? "",
    );
    const endTime = normalizeClockTime(
      firstString(item.endTime, item.end_time, item.end, item.to) ?? "",
    );
    if (!startTime || !endTime || endTime <= startTime) continue;
    booked.push({ startTime, endTime });
  }
  return booked;
}

/** Returns true when two `HH:mm` ranges overlap (touching endpoints do not overlap). */
export function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const aStart = parseClockMinutes(startA);
  const aEnd = parseClockMinutes(endA);
  const bStart = parseClockMinutes(startB);
  const bEnd = parseClockMinutes(endB);
  if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
    return startA === startB && endA === endB;
  }
  return aStart < bEnd && aEnd > bStart;
}

export function isSlotBooked(
  slot: Pick<TimeSlot, "startTime" | "endTime">,
  bookedSlots: BookedSlot[],
): boolean {
  return bookedSlots.some((booked) =>
    timeRangesOverlap(slot.startTime, slot.endTime, booked.startTime, booked.endTime),
  );
}

/** Marks each slot unavailable when any active booking overlaps its time range. */
export function applyBookedSlots(slots: TimeSlot[], bookedSlots: BookedSlot[]): TimeSlot[] {
  if (bookedSlots.length === 0) return slots;
  return slots.map((slot) => ({
    ...slot,
    available: slot.available && !isSlotBooked(slot, bookedSlots),
  }));
}

const CHECKOUT_URL_KEYS = [
  "url",
  "checkoutUrl",
  "checkout_url",
  "sessionUrl",
  "session_url",
  "redirectUrl",
  "redirect_url",
];

/** Finds the Stripe Checkout URL in a `POST /bookings/checkout` response. */
export function extractCheckoutUrl(payload: unknown): string | null {
  if (typeof payload === "string") {
    return /^https?:\/\//i.test(payload.trim()) ? payload.trim() : null;
  }
  if (!isRecord(payload)) return null;

  const scopes: unknown[] = [payload, payload.data, payload.session, payload.checkout];
  if (isRecord(payload.data)) {
    scopes.push(payload.data.session, payload.data.checkout);
  }

  for (const scope of scopes) {
    if (!isRecord(scope)) continue;
    for (const key of CHECKOUT_URL_KEYS) {
      const value = scope[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return null;
}

export interface BookingConfirmation {
  id: string;
  status: string;
  paymentStatus: string | null;
  turfName: string | null;
  turfLocation: string | null;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  totalAmount: number | null;
  currency: string;
  stripeSessionId: string | null;
  email: string | null;
}

const CONFIRMED_STATUSES = new Set([
  "confirmed",
  "paid",
  "completed",
  "complete",
  "succeeded",
  "success",
  "active",
  "booked",
]);

export function isConfirmedBooking(status: string | null | undefined): boolean {
  return !!status && CONFIRMED_STATUSES.has(status.trim().toLowerCase());
}

/**
 * Normalises `POST /bookings/verify` responses (`{ booking: {...} }`,
 * `{ data: { booking: {...} } }` or a flat booking object).
 */
export function parseBookingConfirmation(payload: unknown): BookingConfirmation | null {
  if (!isRecord(payload)) return null;

  const root = isRecord(payload.data) ? payload.data : payload;
  const bookingSource = isRecord(root.booking)
    ? root.booking
    : isRecord(payload.booking)
      ? payload.booking
      : null;

  const scopes: Array<Record<string, unknown>> = [];
  if (bookingSource) scopes.push(bookingSource);
  scopes.push(root);
  if (root !== payload) scopes.push(payload);

  function pickString(...getters: Array<(scope: Record<string, unknown>) => unknown>): string | null {
    for (const scope of scopes) {
      for (const getter of getters) {
        const value = firstString(getter(scope));
        if (value) return value;
      }
    }
    return null;
  }

  function pickNumber(...getters: Array<(scope: Record<string, unknown>) => unknown>): number | null {
    for (const scope of scopes) {
      for (const getter of getters) {
        const value = toNumber(getter(scope));
        if (value !== null) return value;
      }
    }
    return null;
  }

  const nestedName = (key: string) => (scope: Record<string, unknown>) => {
    const nested = scope[key];
    return isRecord(nested) ? nested.name : undefined;
  };
  const nestedField = (key: string, field: string) => (scope: Record<string, unknown>) => {
    const nested = scope[key];
    return isRecord(nested) ? nested[field] : undefined;
  };
  const nestedRecordField = (key: string, fields: string[]) => (scope: Record<string, unknown>) => {
    const nested = scope[key];
    if (!isRecord(nested)) return undefined;
    for (const field of fields) {
      if (nested[field] !== undefined && nested[field] !== null) return nested[field];
    }
    return undefined;
  };

  const id =
    pickString(
      (s) => s.id,
      (s) => s._id,
      (s) => s.bookingId,
      (s) => s.booking_id,
      (s) => s.reference,
      (s) => s.bookingReference,
      (s) => s.booking_reference,
    ) ?? "";
  const turfName = pickString(
    (s) => s.turfName,
    (s) => s.turf_name,
    (s) => s.pitchName,
    (s) => s.pitch_name,
    (s) => s.venueName,
    (s) => s.venue_name,
    nestedName("turf"),
    nestedName("venue"),
    nestedName("pitch"),
  );
  const turfLocation = pickString(
    (s) => s.turfLocation,
    (s) => s.turf_location,
    (s) => s.venueLocation,
    (s) => s.venue_location,
    (s) => s.location,
    nestedField("turf", "location"),
    nestedField("venue", "location"),
    nestedField("pitch", "location"),
    nestedField("turfId", "location"),
  );
  const date = pickString(
    (s) => s.date,
    (s) => s.bookingDate,
    (s) => s.booking_date,
    nestedField("slot", "date"),
  );

  if (!id && !turfName && !date) return null;

  const status =
    pickString((s) => s.status, (s) => s.bookingStatus, (s) => s.booking_status) ?? "confirmed";
  const paymentStatus = pickString(
    (s) => s.paymentStatus,
    (s) => s.payment_status,
    nestedField("payment", "status"),
  );
  const stripeSessionId = pickString(
    (s) => s.stripeSessionId,
    (s) => s.stripe_session_id,
    (s) => s.sessionId,
    (s) => s.session_id,
    nestedField("payment", "stripeSessionId"),
    nestedField("payment", "stripe_session_id"),
    nestedField("payment", "sessionId"),
    nestedField("payment", "session_id"),
  );
  const totalAmount = pickNumber(
    (s) => s.totalAmount,
    (s) => s.total_amount,
    (s) => s.amount,
    (s) => s.total,
    (s) => s.price,
    nestedRecordField("payment", ["amount", "total"]),
    nestedRecordField("slot", ["price", "amount"]),
  );
  const currency = (
    pickString(
      (s) => s.currency,
      (s) => s.currencyCode,
      (s) => s.currency_code,
      nestedField("payment", "currency"),
    ) ?? "USD"
  ).toUpperCase();

  return {
    id,
    status,
    paymentStatus,
    turfName,
    turfLocation,
    date,
    startTime: pickString(
      (s) => s.startTime,
      (s) => s.start_time,
      nestedField("slot", "startTime"),
      nestedField("slot", "start_time"),
      nestedField("slot", "start"),
    ),
    endTime: pickString(
      (s) => s.endTime,
      (s) => s.end_time,
      nestedField("slot", "endTime"),
      nestedField("slot", "end_time"),
      nestedField("slot", "end"),
    ),
    totalAmount,
    currency,
    stripeSessionId,
    email: pickString(
      (s) => s.email,
      (s) => s.customerEmail,
      (s) => s.customer_email,
      (s) => s.guestEmail,
      (s) => s.guest_email,
    ),
  };
}
