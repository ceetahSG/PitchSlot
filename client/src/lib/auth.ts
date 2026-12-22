/** Shared auth types and pure helpers (safe to use on the server or the client). */

export type UserRole = "player" | "owner" | "admin";

/** Roles a visitor can pick on the sign-up form. Admins are provisioned by the backend. */
export type AccountRole = Exclude<UserRole, "admin">;

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  /** Any additional fields returned by the API are preserved. */
  [key: string]: unknown;
}

export const ROLE_DASHBOARDS: Record<UserRole, string> = {
  player: "/dashboard/player",
  owner: "/dashboard/owner",
  admin: "/dashboard/admin",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  player: "Player",
  owner: "Venue owner",
  admin: "Admin",
};

export const SIGNUP_ROLES: readonly AccountRole[] = ["player", "owner"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Maps the many role spellings an API might return onto our three canonical roles. */
export function normalizeRole(value: unknown): UserRole {
  if (typeof value === "string") {
    const role = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (["admin", "administrator", "superadmin", "super_admin", "platform_admin"].includes(role)) {
      return "admin";
    }
    if (["owner", "venue_owner", "venueowner", "pitch_owner", "manager"].includes(role)) {
      return "owner";
    }
  }
  return "player";
}

/** Converts a raw API user object into the `User` shape used across the app. */
export function normalizeUser(raw: unknown): User | null {
  if (!isRecord(raw)) return null;

  const email = typeof raw.email === "string" ? raw.email.trim() : "";
  const idSource = raw.id ?? raw._id ?? raw.userId ?? raw.user_id;
  const id =
    idSource !== undefined && idSource !== null && String(idSource) !== ""
      ? String(idSource)
      : email;
  if (!id && !email) return null;

  const firstName =
    typeof raw.firstName === "string"
      ? raw.firstName
      : typeof raw.first_name === "string"
        ? raw.first_name
        : "";
  const lastName =
    typeof raw.lastName === "string"
      ? raw.lastName
      : typeof raw.last_name === "string"
        ? raw.last_name
        : "";
  const combinedName = [firstName, lastName].filter(Boolean).join(" ");

  const candidateName = [
    raw.name,
    raw.fullName,
    raw.full_name,
    raw.displayName,
    raw.username,
    combinedName,
  ].find((value): value is string => typeof value === "string" && value.trim().length > 0);

  const name = candidateName?.trim() || email.split("@")[0] || "Player";

  const avatarSource =
    raw.avatarUrl ??
    raw.avatar_url ??
    raw.avatar ??
    raw.picture ??
    raw.profilePicture ??
    raw.profile_picture;
  const avatarUrl =
    typeof avatarSource === "string" && avatarSource.trim() ? avatarSource : undefined;

  const roleSource =
    raw.role ??
    raw.userRole ??
    raw.user_role ??
    raw.userType ??
    raw.user_type ??
    (Array.isArray(raw.roles) ? raw.roles[0] : undefined);

  return {
    ...raw,
    id,
    email,
    name,
    role: normalizeRole(roleSource),
    ...(avatarUrl ? { avatarUrl } : {}),
  };
}

export interface AuthResult {
  user: User | null;
  token: string | null;
}

const TOKEN_KEYS = ["token", "accessToken", "access_token", "jwt", "idToken", "id_token"] as const;
const USER_KEYS = ["user", "profile", "account"] as const;

/**
 * Extracts `{ user, token }` from a login / register / Google / me response.
 * Tolerates common envelope styles: `{ user, token }`, `{ data: { user, token } }`,
 * `{ access_token, data: { ...user } }`, or a bare user object.
 */
export function extractAuthResult(payload: unknown): AuthResult {
  if (!isRecord(payload)) return { user: null, token: null };

  const nested = isRecord(payload.data)
    ? payload.data
    : isRecord(payload.result)
      ? payload.result
      : null;
  const scopes = nested ? [nested, payload] : [payload];

  let token: string | null = null;
  for (const scope of scopes) {
    for (const key of TOKEN_KEYS) {
      const value = scope[key];
      if (typeof value === "string" && value.trim()) {
        token = value;
        break;
      }
    }
    if (token) break;
  }

  let userSource: unknown = null;
  for (const scope of scopes) {
    for (const key of USER_KEYS) {
      if (isRecord(scope[key])) {
        userSource = scope[key];
        break;
      }
    }
    if (userSource) break;
  }

  if (!userSource) {
    // The payload (or its `data` envelope) may be the user object itself.
    const candidate = scopes.find(
      (scope) => typeof scope.email === "string" || "role" in scope || "userRole" in scope,
    );
    if (candidate) userSource = candidate;
  }

  return { user: normalizeUser(userSource), token };
}

const AUTH_PAGE_PATHS = ["/login", "/register", "/auth"];

function isAuthPagePath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0];
  return AUTH_PAGE_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Returns `value` when it is a safe internal path that is not an auth page,
 * otherwise `null`. Prevents open redirects (e.g. `//evil.com`).
 */
export function getSafeRedirect(value: string | null | undefined): string | null {
  if (!value) return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return null;
  for (let index = 0; index < path.length; index += 1) {
    const code = path.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return null;
  }
  if (isAuthPagePath(path)) return null;
  return path;
}

export function getDashboardPath(role: UserRole | null | undefined): string {
  return ROLE_DASHBOARDS[role ?? "player"] ?? ROLE_DASHBOARDS.player;
}

/** Where to send a user after auth: the `redirect` param when safe, else their role dashboard. */
export function resolvePostAuthPath(
  role: UserRole | null | undefined,
  redirectParam?: string | null,
): string {
  return getSafeRedirect(redirectParam) ?? getDashboardPath(role);
}

/** Two-letter initials for avatars. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PS";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return `${first}${last}`.toUpperCase() || "PS";
}
