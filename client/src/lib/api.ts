/**
 * Fetch wrapper for the PitchSlot API.
 *
 * - Base URL comes from `NEXT_PUBLIC_API_URL` (see `.env.example`).
 * - Every request is sent with `credentials: "include"`, so an httpOnly
 *   session cookie is the primary authentication mechanism.
 * - When the API returns a token (login / register / Google), it is stored and
 *   sent as `Authorization: Bearer <token>` on later requests as a fallback for
 *   environments where cross-site cookies are blocked.
 */

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000/api"
).replace(/\/+$/, "");

const TOKEN_STORAGE_KEY = "pitchslot.access_token";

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

/** Local storage for the optional Bearer token fallback. */
export const tokenStore = {
  get(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },

  /** Stores a token, or removes the stored token when passed `null` / `undefined`. */
  set(token: string | null | undefined): void {
    if (typeof window === "undefined") return;
    try {
      if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Storage can be unavailable (private mode, blocked cookies).
      // Cookie-based authentication keeps working.
    }
  },

  clear(): void {
    tokenStore.set(null);
  },
};

export interface ApiRequestOptions extends Omit<RequestInit, "body" | "credentials"> {
  /** Request payload. Plain objects/arrays are JSON-encoded; FormData, Blob, etc. are sent as-is. */
  body?: unknown;
  /** Attach the stored Bearer token when present. Defaults to true. */
  auth?: boolean;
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
    const token = tokenStore.get();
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
    if (response.status === 401 && auth) {
      tokenStore.clear();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      }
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
