import { api } from "@/lib/api";
import { normalizeTurf, parseTurfListResponse } from "@/lib/turfs";

export interface OwnerTurf {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  location: string;
  pricePerHour: number;
  amenities: string[];
  images: string[];
  status: "active" | "inactive";
}

export interface OwnerBooking {
  id: string;
  turfId: string | null;
  turfName: string;
  turfLocation: string | null;
  playerName: string;
  playerEmail: string | null;
  date: string;
  startTime: string;
  endTime: string;
  totalAmount: number | null;
  currency: string;
  paymentStatus: string;
  status: string;
}

const MAX_TURF_PAGE_SIZE = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function toAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[^0-9.-]+/g, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeOwnerTurf(
  raw: unknown,
  fallbackOwnerId = "",
): OwnerTurf | null {
  const turf = normalizeTurf(raw);
  if (!turf) return null;

  const record = isRecord(raw) ? raw : {};
  const ownerSource = record.ownerId ?? record.owner_id;
  const ownerId = isRecord(ownerSource)
    ? (firstString(ownerSource.id, ownerSource._id) ?? fallbackOwnerId)
    : (firstString(ownerSource) ?? fallbackOwnerId);
  const status = firstString(record.status, record.turfStatus)?.toLowerCase();

  return {
    id: turf.id,
    ownerId,
    name: turf.name,
    description: turf.description,
    location: turf.location,
    pricePerHour: turf.pricePerHour ?? 0,
    amenities: turf.amenities,
    images: turf.images,
    status: status === "inactive" ? "inactive" : "active",
  };
}

/** Normalises a `POST/PATCH /turfs` response (`{ turf }`, `{ data: { turf } }` or bare). */
export function parseOwnerTurfPayload(
  payload: unknown,
  fallbackOwnerId = "",
): OwnerTurf | null {
  if (!isRecord(payload)) return null;

  const data = isRecord(payload.data) ? payload.data : null;
  const source = isRecord(payload.turf)
    ? payload.turf
    : data && isRecord(data.turf)
      ? data.turf
      : (data ?? payload);

  return normalizeOwnerTurf(source, fallbackOwnerId);
}

/**
 * Fetches every public turf page and keeps the ones owned by the current owner.
 * The public list endpoint is the only turf listing available to owners.
 */
export async function fetchOwnerTurfs(
  ownerId: string,
  signal: AbortSignal,
): Promise<OwnerTurf[]> {
  const owned: OwnerTurf[] = [];
  const seen = new Set<string>();
  let page = 1;
  let totalPages = 1;

  do {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(MAX_TURF_PAGE_SIZE),
    });
    const payload = await api.get<unknown>(`/turfs?${params.toString()}`, {
      signal,
      auth: false,
    });
    const result = parseTurfListResponse(payload, {
      search: "",
      location: "",
      minPrice: null,
      maxPrice: null,
      sort: "",
      page,
    });

    let addedOnPage = 0;
    for (const item of result.turfs) {
      const turf = normalizeOwnerTurf(item, ownerId);
      if (turf && turf.ownerId === ownerId && !seen.has(turf.id)) {
        seen.add(turf.id);
        owned.push(turf);
        addedOnPage += 1;
      }
    }

    totalPages = result.pagination.totalPages;
    if (page > 1 && addedOnPage === 0) break;
    page += 1;
  } while (page <= totalPages && !signal.aborted);

  return owned;
}

function normalizeOwnerBooking(raw: unknown): OwnerBooking | null {
  if (!isRecord(raw)) return null;

  const id = firstString(raw.id, raw._id, raw.bookingId, raw.booking_id);
  if (!id) return null;

  const nestedTurf = isRecord(raw.turfId)
    ? raw.turfId
    : isRecord(raw.turf)
      ? raw.turf
      : isRecord(raw.pitch)
        ? raw.pitch
        : null;
  const nestedPlayer = isRecord(raw.playerId)
    ? raw.playerId
    : isRecord(raw.player)
      ? raw.player
      : null;

  const turfId =
    firstString(nestedTurf?.id, nestedTurf?._id) ??
    (typeof raw.turfId === "string" || typeof raw.turfId === "number"
      ? String(raw.turfId)
      : firstString(raw.turf_id));

  const playerEmail = firstString(
    nestedPlayer?.email,
    raw.playerEmail,
    raw.player_email,
  );

  return {
    id,
    turfId,
    turfName:
      firstString(
        nestedTurf?.name,
        raw.turfName,
        raw.turf_name,
        raw.pitchName,
        raw.pitch_name,
        raw.venueName,
        raw.venue_name,
      ) ?? "Pitch unavailable",
    turfLocation: firstString(
      nestedTurf?.location,
      raw.turfLocation,
      raw.turf_location,
    ),
    playerName:
      firstString(
        nestedPlayer?.name,
        raw.playerName,
        raw.player_name,
        playerEmail,
      ) ?? "Player",
    playerEmail,
    date: firstString(raw.date, raw.bookingDate, raw.booking_date) ?? "",
    startTime: firstString(raw.startTime, raw.start_time, raw.start) ?? "",
    endTime: firstString(raw.endTime, raw.end_time, raw.end) ?? "",
    totalAmount: toAmount(
      raw.totalAmount ?? raw.total_amount ?? raw.amount ?? raw.total ?? raw.price,
    ),
    currency: (
      firstString(raw.currency, raw.currencyCode, raw.currency_code) ?? "USD"
    ).toUpperCase(),
    paymentStatus:
      firstString(raw.paymentStatus, raw.payment_status)?.toLowerCase() ??
      "unpaid",
    status:
      firstString(raw.status, raw.bookingStatus, raw.booking_status)?.toLowerCase() ??
      "pending",
  };
}

/** Normalises `GET /bookings/owner` responses into the owner bookings list. */
export function parseOwnerBookings(payload: unknown): OwnerBooking[] {
  if (Array.isArray(payload)) {
    return payload
      .map(normalizeOwnerBooking)
      .filter((booking): booking is OwnerBooking => booking !== null);
  }
  if (!isRecord(payload)) return [];

  const data = isRecord(payload.data) ? payload.data : null;
  const candidates: unknown[] = [
    payload.bookings,
    data?.bookings,
    payload.items,
    data?.items,
    payload.results,
    data?.results,
    payload.data,
  ];
  const rawBookings =
    candidates.find((candidate): candidate is unknown[] =>
      Array.isArray(candidate),
    ) ?? [];

  return rawBookings
    .map(normalizeOwnerBooking)
    .filter((booking): booking is OwnerBooking => booking !== null);
}

export function parseUpdatedBookingStatus(
  payload: unknown,
  fallback: string,
): string {
  if (!isRecord(payload) || !isRecord(payload.booking)) return fallback;
  return firstString(payload.booking.status)?.toLowerCase() ?? fallback;
}
