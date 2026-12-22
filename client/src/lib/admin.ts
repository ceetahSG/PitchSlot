import { normalizeRole, type UserRole } from "@/lib/auth";

/** Admin dashboard types and tolerant parsers for `/api/admin/*` responses. */

export const ADMIN_USERS_PAGE_SIZE = 10;

export const ADMIN_ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  { value: "player", label: "Player" },
  { value: "owner", label: "Venue owner" },
  { value: "admin", label: "Admin" },
];

export interface AdminStats {
  totalUsers: number;
  totalTurfs: number;
  totalBookings: number;
  totalRevenue: number;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isBlocked: boolean;
  createdAt: string | null;
}

export interface AdminUsersResult {
  users: AdminUser[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminPayment {
  id: string;
  playerName: string;
  playerEmail: string;
  turfId: string | null;
  turfName: string;
  turfLocation: string | null;
  date: string;
  startTime: string;
  endTime: string;
  totalAmount: number | null;
  currency: string;
  paymentStatus: string;
  status: string;
  createdAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[^0-9.-]+/g, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function nonNegativeNumber(value: unknown): number {
  const parsed = toNumber(value);
  return parsed !== null && parsed > 0 ? parsed : 0;
}

function positiveInt(value: unknown, fallback: number): number {
  const parsed = toNumber(value);
  if (parsed === null || parsed < 1) return fallback;
  return Math.max(1, Math.trunc(parsed));
}

function toBoolean(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    (typeof value === "string" && value.trim().toLowerCase() === "true")
  );
}

function toDateString(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

/** Parses `GET /api/admin/stats` → `{ totalUsers, totalTurfs, totalBookings, totalRevenue }`. */
export function parseAdminStats(payload: unknown): AdminStats {
  const record = isRecord(payload) ? payload : {};
  const data = isRecord(record.data) ? record.data : record;
  const stats = isRecord(data.stats) ? data.stats : data;

  return {
    totalUsers: nonNegativeNumber(stats.totalUsers ?? stats.total_users ?? stats.users),
    totalTurfs: nonNegativeNumber(
      stats.totalTurfs ??
        stats.total_turfs ??
        stats.turfs ??
        stats.totalPitches ??
        stats.total_pitches,
    ),
    totalBookings: nonNegativeNumber(
      stats.totalBookings ?? stats.total_bookings ?? stats.bookings,
    ),
    totalRevenue: nonNegativeNumber(
      stats.totalRevenue ?? stats.total_revenue ?? stats.revenue,
    ),
  };
}

/** Converts a raw admin user (Better Auth / Mongo document) into the shape used by the table. */
export function normalizeAdminUser(raw: unknown): AdminUser | null {
  if (!isRecord(raw)) return null;

  const id = firstString(raw.id, raw._id, raw.userId, raw.user_id);
  if (!id) return null;

  const email = firstString(raw.email) ?? "";
  const fallbackName = email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
  const name =
    firstString(raw.name, raw.fullName, raw.full_name, raw.username) ||
    fallbackName ||
    "User";
  const roleSource =
    raw.role ??
    raw.userRole ??
    raw.user_role ??
    (Array.isArray(raw.roles) ? raw.roles[0] : undefined);

  return {
    id,
    name,
    email,
    role: normalizeRole(roleSource),
    isBlocked: toBoolean(raw.isBlocked ?? raw.is_blocked ?? raw.blocked),
    createdAt: toDateString(raw.createdAt ?? raw.created_at ?? raw.created),
  };
}

/** Parses `GET /api/admin/users` → `{ users, page, limit, total, totalPages }`. */
export function parseAdminUsers(
  payload: unknown,
  fallbackPage = 1,
  fallbackLimit = ADMIN_USERS_PAGE_SIZE,
): AdminUsersResult {
  const record = isRecord(payload) ? payload : {};
  const source = isRecord(record.data) ? record.data : record;
  const listCandidates: unknown[] = [
    Array.isArray(payload) ? payload : undefined,
    source.users,
    source.items,
    source.results,
  ];
  const rawUsers =
    listCandidates.find((candidate): candidate is unknown[] => Array.isArray(candidate)) ?? [];
  const users = rawUsers
    .map(normalizeAdminUser)
    .filter((user): user is AdminUser => user !== null);

  const total = Math.max(
    users.length,
    nonNegativeNumber(
      source.total ?? source.count ?? source.totalUsers ?? source.total_users ?? users.length,
    ),
  );
  const page = positiveInt(source.page ?? source.currentPage ?? source.current_page, fallbackPage);
  const limit = positiveInt(source.limit ?? source.pageSize ?? source.page_size, fallbackLimit);
  const reportedTotalPages = toNumber(source.totalPages ?? source.total_pages ?? source.pages);
  const totalPages =
    reportedTotalPages !== null && reportedTotalPages >= 0
      ? Math.trunc(reportedTotalPages)
      : Math.ceil(total / limit);

  return { users, page, limit, total, totalPages };
}

/** Parses a role/block mutation response (`{ user }`) into the updated table row. */
export function parseAdminUserResponse(payload: unknown): AdminUser | null {
  if (!isRecord(payload)) return null;
  if (isRecord(payload.user)) return normalizeAdminUser(payload.user);
  if (isRecord(payload.data)) {
    if (isRecord(payload.data.user)) return normalizeAdminUser(payload.data.user);
    return normalizeAdminUser(payload.data);
  }
  return normalizeAdminUser(payload);
}

/** Converts a populated paid-booking document into the shape used by the payments table. */
export function normalizeAdminPayment(raw: unknown): AdminPayment | null {
  if (!isRecord(raw)) return null;

  const id = firstString(raw.id, raw._id, raw.bookingId, raw.booking_id);
  if (!id) return null;

  const player = isRecord(raw.playerId)
    ? raw.playerId
    : isRecord(raw.player)
      ? raw.player
      : null;
  const turf = isRecord(raw.turfId) ? raw.turfId : isRecord(raw.turf) ? raw.turf : null;

  const playerName =
    firstString(
      player?.name,
      player?.fullName,
      raw.playerName,
      raw.player_name,
    ) ?? "Unknown player";
  const playerEmail =
    firstString(player?.email, raw.playerEmail, raw.player_email) ?? "";

  const turfId =
    firstString(turf?.id, turf?._id) ??
    (typeof raw.turfId === "string" || typeof raw.turfId === "number"
      ? String(raw.turfId)
      : firstString(raw.turf_id));
  const turfName =
    firstString(turf?.name, raw.turfName, raw.turf_name, raw.pitchName) ??
    "Pitch unavailable";
  const turfLocation =
    firstString(turf?.location, raw.turfLocation, raw.turf_location) ?? null;

  return {
    id,
    playerName,
    playerEmail,
    turfId,
    turfName,
    turfLocation,
    date: firstString(raw.date, raw.bookingDate, raw.booking_date) ?? "",
    startTime: firstString(raw.startTime, raw.start_time) ?? "",
    endTime: firstString(raw.endTime, raw.end_time) ?? "",
    totalAmount: toNumber(
      raw.totalAmount ?? raw.total_amount ?? raw.amount ?? raw.total,
    ),
    currency: (
      firstString(raw.currency, raw.currencyCode, raw.currency_code) ?? "USD"
    ).toUpperCase(),
    paymentStatus:
      firstString(raw.paymentStatus, raw.payment_status)?.toLowerCase() ?? "paid",
    status:
      firstString(raw.status, raw.bookingStatus, raw.booking_status)?.toLowerCase() ??
      "paid",
    createdAt: toDateString(raw.createdAt ?? raw.created_at ?? raw.paidAt ?? raw.paid_at),
  };
}

/** Parses `GET /api/admin/payments` → `{ payments }` (newest first, as returned by the server). */
export function parseAdminPayments(payload: unknown): AdminPayment[] {
  const record = isRecord(payload) ? payload : {};
  const source = isRecord(record.data) ? record.data : record;
  const listCandidates: unknown[] = [
    Array.isArray(payload) ? payload : undefined,
    source.payments,
    source.items,
    source.results,
  ];
  const rawPayments =
    listCandidates.find((candidate): candidate is unknown[] => Array.isArray(candidate)) ?? [];

  return rawPayments
    .map(normalizeAdminPayment)
    .filter((payment): payment is AdminPayment => payment !== null);
}
