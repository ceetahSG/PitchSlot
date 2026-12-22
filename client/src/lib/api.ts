/**
 * Fetch wrapper for the PitchSlot REST API.
 *
 * - The server origin comes from `NEXT_PUBLIC_API_URL` (shared with
 *   `src/lib/auth-client.ts`); REST endpoints live under `/api`.
 * - Every request is sent with `credentials: "include"`, so the Better Auth
 *   httpOnly session cookie is the primary authentication mechanism.
 * - When a session exists, a short-lived JWT is fetched via
 *   `authClient.token()` (Better Auth JWT plugin) and sent as
 *   `Authorization: Bearer <token>` as a fallback for environments where
 *   cross-site cookies are blocked.
 */
import { authClient, NEXT_PUBLIC_API_URL } from "@/lib/auth-client";

/** Base URL of the REST API (`/api` prefix appended to the server origin). */
export const API_URL = `${NEXT_PUBLIC_API_URL}/api`;

/** Dispatched on `window` whenever an authenticated request comes back 401. */
export const UNAUTHORIZED_EVENT = "pitchslot:unauthorized";

export class ApiError extends Error {
  /** HTTP status code, or 0 when the request never reached the server. */
  readonly status: number;
  /** Parsed response body, when available. */
  readonly data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body" | "credentials"> {
  /** Request payload. Plain objects/arrays are JSON-encoded; FormData, Blob, etc. are sent as-is. */
  body?: unknown;
  /** Attach a Bearer JWT from `authClient.token()` when a session exists. Defaults to true. */
  auth?: boolean;
}

/**
 * Mints a short-lived JWT from Better Auth's `/api/auth/token` endpoint using
 * the session cookie. Returns `null` when there is no session (or the JWT
 * plugin is not enabled), in which case the cookie alone authenticates.
 */
async function getBearerToken(): Promise<string | null> {
  try {
    const { data } = await authClient.token();
    return data?.token ?? null;
  } catch {
    return null;
  }
}

function isRawBody(value: unknown): value is BodyInit {
  return (
    typeof value === "string" ||
    (typeof FormData !== "undefined" && value instanceof FormData) ||
    (typeof URLSearchParams !== "undefined" && value instanceof URLSearchParams) ||
    (typeof Blob !== "undefined" && value instanceof Blob) ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  );
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function extractErrorMessage(data: unknown, status: number): string {
  const fallback =
    status >= 500
      ? "Something went wrong on the server. Please try again in a moment."
      : `Request failed with status ${status}.`;

  if (typeof data === "string") {
    const text = data.trim();
    // Ignore HTML error pages returned by proxies.
    if (text && !text.startsWith("<")) return text;
    return fallback;
  }

  if (!data || typeof data !== "object") return fallback;
  const body = data as Record<string, unknown>;

  const nestedError =
    body.error && typeof body.error === "object"
      ? (body.error as Record<string, unknown>)
      : null;

  const candidates: unknown[] = [
    body.message,
    typeof body.error === "string" ? body.error : undefined,
    nestedError?.message,
    body.detail,
    body.title,
    Array.isArray(body.errors) ? body.errors[0] : undefined,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }

  if (body.errors && typeof body.errors === "object") {
    const first = Object.values(body.errors as Record<string, unknown>)[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (Array.isArray(first) && typeof first[0] === "string" && first[0].trim()) {
      return first[0].trim();
    }
  }

  return fallback;
}

/** Type guard for cancelled requests (AbortController). */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Performs a request against the API and returns the parsed JSON body.
 * Throws `ApiError` for non-2xx responses and network failures.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { body, auth = true, headers: initialHeaders, ...init } = options;

  const headers = new Headers(initialHeaders);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");

  let requestBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (isRawBody(body)) {
      requestBody = body;
    } else {
      requestBody = JSON.stringify(body);
      if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    }
  }

  if (auth && !headers.has("Authorization")) {
    const token = await getBearerToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...init,
      headers,
      body: requestBody,
      credentials: "include",
    });
  } catch (error) {
    // Let callers handle cancellations (e.g. AbortController on unmount) themselves.
    if (isAbortError(error)) throw error;
    throw new ApiError(
      "We couldn't reach the server. Check your connection and try again.",
      0,
    );
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const raw = await response.text();
  let data: unknown;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth && typeof window !== "undefined") {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(extractErrorMessage(data, response.status), response.status, data);
  }

  return data as T;
}

type OptionsWithoutBody = Omit<ApiRequestOptions, "body" | "method">;

export const api = {
  get: <T = unknown>(path: string, options?: OptionsWithoutBody) =>
    apiFetch<T>(path, { ...options, method: "GET" }),
  post: <T = unknown>(path: string, body?: unknown, options?: OptionsWithoutBody) =>
    apiFetch<T>(path, { ...options, method: "POST", body }),
  put: <T = unknown>(path: string, body?: unknown, options?: OptionsWithoutBody) =>
    apiFetch<T>(path, { ...options, method: "PUT", body }),
  patch: <T = unknown>(path: string, body?: unknown, options?: OptionsWithoutBody) =>
    apiFetch<T>(path, { ...options, method: "PATCH", body }),
  delete: <T = unknown>(path: string, options?: OptionsWithoutBody) =>
    apiFetch<T>(path, { ...options, method: "DELETE" }),
};

/** Returns a user-friendly message for errors thrown by the API layer. */
export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  return error instanceof ApiError && error.message ? error.message : fallback;
}
