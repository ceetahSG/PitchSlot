import { normalizeRole, type UserRole } from "@/lib/auth";

const IMGBB_UPLOAD_URL = "https://api.imgbb.com/1/upload";
const IMAGE_URL_MAX_LENGTH = 2048;

export interface UpdatedProfile {
  id?: string;
  name?: string;
  email?: string;
  image?: string | null;
  role?: UserRole;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns true for absolute http(s) image URLs within a safe length. */
export function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > IMAGE_URL_MAX_LENGTH) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Extracts `data.url` from an ImgBB upload response. */
export function parseImgbbUploadUrl(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const data = payload.data;
  if (!isRecord(data)) return null;
  return isValidImageUrl(data.url) ? data.url.trim() : null;
}

function getImgbbErrorMessage(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const error = payload.error;
  if (isRecord(error) && typeof error.message === "string" && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim()) return error.trim();
  return null;
}

/** Uploads a profile image to ImgBB via FormData and returns its hosted URL. */
export async function uploadProfileImage(file: File, apiKey: string): Promise<string> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error(
      "Image uploads are not configured. Add NEXT_PUBLIC_IMGBB_API_KEY to your environment and try again.",
    );
  }

  const formData = new FormData();
  formData.append("image", file);

  let response: Response;
  try {
    response = await fetch(`${IMGBB_UPLOAD_URL}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      body: formData,
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error(
      "We couldn't reach the image upload service. Check your connection and try again.",
    );
  }

  const raw = await response.text();
  let payload: unknown = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = raw;
    }
  }

  const uploadedUrl = parseImgbbUploadUrl(payload);
  if (!response.ok || !uploadedUrl) {
    throw new Error(
      getImgbbErrorMessage(payload) ??
        "We couldn't upload your image. Please try a different file and try again.",
    );
  }

  return uploadedUrl;
}

/** Normalizes the PATCH /api/users/me response (`{ user }`, `{ data }`, or flat user). */
export function parseUpdatedProfile(payload: unknown): UpdatedProfile | null {
  if (!isRecord(payload)) return null;

  let candidate: unknown = payload;
  if (isRecord(payload.user)) {
    candidate = payload.user;
  } else if (isRecord(payload.data)) {
    candidate = isRecord(payload.data.user) ? payload.data.user : payload.data;
  }
  if (!isRecord(candidate)) return null;

  const updated: UpdatedProfile = {};
  const rawId = candidate.id ?? candidate._id;
  if (typeof rawId === "string" || typeof rawId === "number") {
    updated.id = String(rawId);
  }
  if (typeof candidate.name === "string" && candidate.name.trim()) {
    updated.name = candidate.name.trim();
  }
  if (typeof candidate.email === "string") {
    updated.email = candidate.email.trim();
  }
  if (candidate.image === null) {
    updated.image = null;
  } else if (typeof candidate.image === "string") {
    updated.image = candidate.image.trim() || null;
  }
  if (typeof candidate.role === "string") {
    updated.role = normalizeRole(candidate.role);
  }

  return Object.keys(updated).length > 0 ? updated : null;
}
