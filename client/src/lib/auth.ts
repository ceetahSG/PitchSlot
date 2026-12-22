/** Shared auth types and pure helpers (safe to use on the server or the client). */

export type UserRole = "player" | "owner" | "admin";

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

/** Converts a raw API / Better Auth user object into the `User` shape used across the app. */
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
    raw.image ??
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

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Incorrect email or password. Please try again.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Try signing in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists. Try signing in instead.",
  INVALID_EMAIL: "Enter a valid email address.",
  PASSWORD_TOO_SHORT: "Your password must be at least 8 characters long.",
  PASSWORD_TOO_LONG: "Your password is too long.",
  EMAIL_NOT_VERIFIED: "Verify your email address before signing in.",
  FAILED_TO_CREATE_USER: "We couldn't create your account. Please try again.",
};

/**
 * Turns a Better Auth client error (`{ code, message, status, statusText }`)
 * into a user-friendly message, mapping common error codes to plain copy.
 */
export function getAuthErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!error) return fallback;
  if (typeof error === "string") return error.trim() || fallback;

  if (isRecord(error) || error instanceof Error) {
    const details = error as unknown as Record<string, unknown>;
    if (typeof details.code === "string") {
      const mapped = AUTH_ERROR_MESSAGES[details.code];
      if (mapped) return mapped;
    }
    if (typeof details.message === "string") {
      const message = details.message.trim();
      // Ignore raw HTML error pages returned by proxies.
      if (message && !message.startsWith("<")) return message;
    }
    if (typeof details.statusText === "string") {
      const statusText = details.statusText.trim();
      if (statusText && statusText !== "Internal Server Error") return statusText;
    }
  }

  return fallback;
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

/**
 * Builds the client URL Better Auth redirects back to after Google OAuth.
 * The optional internal `redirect` target is preserved for the callback view.
 */
export function buildOAuthCallbackUrl(origin: string, redirectParam?: string | null): string {
  const base = `${origin.replace(/\/+$/, "")}/auth/callback`;
  const safeRedirect = getSafeRedirect(redirectParam);
  return safeRedirect ? `${base}?redirect=${encodeURIComponent(safeRedirect)}` : base;
}

/** Two-letter initials for avatars. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PS";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return `${first}${last}`.toUpperCase() || "PS";
}
