"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import { AlertCircleIcon, ChevronDownIcon } from "@/components/icons";
import { api, getApiErrorMessage } from "@/lib/api";
import { uploadProfileImage as uploadImageToImgbb } from "@/lib/profile";
import { parseOwnerTurfPayload, type OwnerTurf } from "./ownerData";

interface TurfFormValues {
  name: string;
  location: string;
  pricePerHour: string;
  description: string;
  amenities: string;
  status: "active" | "inactive";
}

interface TurfImageItem {
  id: string;
  previewUrl: string;
  file?: File;
  url?: string;
}

type SavingStage = "idle" | "uploading" | "saving";

const MAX_TURF_IMAGES = 5;
const MAX_TURF_IMAGE_BYTES = 5 * 1024 * 1024;

const FIELD_LABEL =
  "mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase";
const FIELD_INPUT =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 shadow-sm shadow-slate-900/[0.03] transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:outline-none";
const FIELD_TEXTAREA =
  "w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-6 text-slate-900 shadow-sm shadow-slate-900/[0.03] transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:outline-none";

function initialValues(turf: OwnerTurf | null): TurfFormValues {
  return {
    name: turf?.name ?? "",
    location: turf?.location ?? "",
    pricePerHour: turf !== null ? String(turf.pricePerHour) : "",
    description: turf?.description ?? "",
    amenities: turf?.amenities.join(", ") ?? "",
    status: turf?.status ?? "active",
  };
}

function splitList(value: string, separator: RegExp): string[] {
  return value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getModalErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return getApiErrorMessage(error, fallback);
}

/** Accessible add/edit form modal for a single turf. */
export default function TurfFormModal({
  turf,
  ownerId,
  onClose,
  onSaved,
}: {
  turf: OwnerTurf | null;
  ownerId: string;
  onClose: () => void;
  onSaved: (turf: OwnerTurf) => void;
}) {
  const isEdit = turf !== null;
  const [values, setValues] = useState<TurfFormValues>(() => initialValues(turf));
  const [images, setImages] = useState<TurfImageItem[]>(() =>
    (turf?.images ?? []).map((url, index) => ({
      id: `existing-${index}`,
      previewUrl: url,
      url,
    })),
  );
  const [savingStage, setSavingStage] = useState<SavingStage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const nextImageIdRef = useRef(0);
  const saving = savingStage !== "idle";

  useEffect(() => {
    return () => {
      for (const url of blobUrlsRef.current) URL.revokeObjectURL(url);
      blobUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  function updateField<K extends keyof TurfFormValues>(
    field: K,
    value: TurfFormValues[K],
  ) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const selected = Array.from(input.files ?? []);
    input.value = "";
    if (selected.length === 0) return;

    setImageError(null);

    if (selected.some((file) => file.type && !file.type.startsWith("image/"))) {
      setImageError("Only image files can be uploaded.");
      return;
    }

    if (images.length + selected.length > MAX_TURF_IMAGES) {
      setImageError(
        `You can upload up to ${MAX_TURF_IMAGES} images per pitch. Remove some images before selecting more.`,
      );
      return;
    }

    const oversized = selected.find((file) => file.size > MAX_TURF_IMAGE_BYTES);
    if (oversized) {
      setImageError(
        `"${oversized.name}" is larger than 5 MB. Each image must be 5 MB or smaller.`,
      );
      return;
    }

    const added = selected.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      blobUrlsRef.current.push(previewUrl);
      return {
        id: `new-${nextImageIdRef.current++}`,
        previewUrl,
        file,
      };
    });
    setImages((previous) => [...previous, ...added]);
  }

  function handleRemoveImage(id: string) {
    const target = images.find((item) => item.id === id);
    if (target?.file) {
      URL.revokeObjectURL(target.previewUrl);
      blobUrlsRef.current = blobUrlsRef.current.filter(
        (url) => url !== target.previewUrl,
      );
    }
    setImages((previous) => previous.filter((item) => item.id !== id));
    setImageError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const name = values.name.trim();
    const location = values.location.trim();
    const price = Number(values.pricePerHour);

    if (!name) {
      setError("Pitch name is required.");
      return;
    }
    if (!location) {
      setError("Location is required.");
      return;
    }
    if (
      !values.pricePerHour.trim() ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      setError("Enter a valid hourly price of 0 or more.");
      return;
    }
    if (images.length > MAX_TURF_IMAGES) {
      setImageError(
        `You can upload up to ${MAX_TURF_IMAGES} images per pitch. Remove ${
          images.length - MAX_TURF_IMAGES
        } before saving.`,
      );
      return;
    }

    const selectedFiles = images.flatMap((item) => (item.file ? [item.file] : []));
    setError(null);
    setImageError(null);
    setSavingStage(selectedFiles.length > 0 ? "uploading" : "saving");

    let uploadedUrls: string[] = [];
    if (selectedFiles.length > 0) {
      try {
        const apiKey = process.env.NEXT_PUBLIC_IMGBB_API_KEY ?? "";
        uploadedUrls = await Promise.all(
          selectedFiles.map((file) => uploadImageToImgbb(file, apiKey)),
        );
      } catch (uploadError: unknown) {
        setImageError(
          getModalErrorMessage(
            uploadError,
            "We couldn't upload your images. Please try again.",
          ),
        );
        setSavingStage("idle");
        return;
      }
      setSavingStage("saving");
    }

    const existingUrls = images.flatMap((item) => (item.url ? [item.url] : []));
    const payload = {
      name,
      location,
      pricePerHour: price,
      description: values.description.trim(),
      amenities: splitList(values.amenities, /[,\n]+/),
      images: [...existingUrls, ...uploadedUrls],
      status: values.status,
    };

    try {
      const response = isEdit
        ? await api.patch<unknown>(
            `/turfs/${encodeURIComponent(turf.id)}`,
            payload,
          )
        : await api.post<unknown>("/turfs", payload);
      const saved = parseOwnerTurfPayload(response, ownerId);
      if (!saved) {
        setError("The server returned an unexpected response. Please try again.");
        setSavingStage("idle");
        return;
      }
      onSaved(saved);
    } catch (requestError: unknown) {
      setError(
        getModalErrorMessage(
          requestError,
          isEdit
            ? "We couldn't update this pitch. Please try again."
            : "We couldn't add this pitch. Please try again.",
        ),
      );
      setSavingStage("idle");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={() => {
          if (!saving) onClose();
        }}
        className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="turf-form-title"
        className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2
              id="turf-form-title"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              {isEdit ? "Edit turf" : "Add a turf"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isEdit
                ? "Update the details players see on your listing."
                : "Tell players about your pitch and set your hourly rate."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          aria-busy={saving || undefined}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            {error ? <ErrorAlert message={error} /> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="turf-name" className={FIELD_LABEL}>
                  Pitch name
                </label>
                <input
                  id="turf-name"
                  type="text"
                  required
                  maxLength={100}
                  autoFocus
                  placeholder="Riverside Arena"
                  value={values.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  className={FIELD_INPUT}
                />
              </div>
              <div>
                <label htmlFor="turf-location" className={FIELD_LABEL}>
                  Location
                </label>
                <input
                  id="turf-location"
                  type="text"
                  required
                  maxLength={200}
                  placeholder="City or area"
                  value={values.location}
                  onChange={(event) =>
                    updateField("location", event.target.value)
                  }
                  className={FIELD_INPUT}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="turf-price" className={FIELD_LABEL}>
                  Price per hour
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-slate-400">
                    $
                  </span>
                  <input
                    id="turf-price"
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="45"
                    value={values.pricePerHour}
                    onChange={(event) =>
                      updateField("pricePerHour", event.target.value)
                    }
                    className={`${FIELD_INPUT} pl-7`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="turf-status" className={FIELD_LABEL}>
                  Status
                </label>
                <div className="relative">
                  <select
                    id="turf-status"
                    value={values.status}
                    onChange={(event) =>
                      updateField(
                        "status",
                        event.target.value as TurfFormValues["status"],
                      )
                    }
                    className={`${FIELD_INPUT} cursor-pointer appearance-none pr-9`}
                  >
                    <option value="active">Active — visible to players</option>
                    <option value="inactive">Inactive — hidden from booking</option>
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="turf-description" className={FIELD_LABEL}>
                Description <span className="font-normal normal-case">(optional)</span>
              </label>
              <textarea
                id="turf-description"
                rows={3}
                maxLength={2000}
                placeholder="Surface, size, facilities, and anything players should know."
                value={values.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                className={FIELD_TEXTAREA}
              />
            </div>

            <div>
              <label htmlFor="turf-amenities" className={FIELD_LABEL}>
                Amenities <span className="font-normal normal-case">(optional)</span>
              </label>
              <input
                id="turf-amenities"
                type="text"
                placeholder="Parking, Floodlights, Changing rooms"
                value={values.amenities}
                onChange={(event) =>
                  updateField("amenities", event.target.value)
                }
                className={FIELD_INPUT}
              />
              <p className="mt-1.5 text-xs text-slate-400">
                Separate amenities with commas.
              </p>
            </div>

            <div>
              <label htmlFor="turf-images" className={FIELD_LABEL}>
                Images{" "}
                <span className="font-normal normal-case">
                  (optional, up to {MAX_TURF_IMAGES})
                </span>
              </label>
              <input
                ref={fileInputRef}
                id="turf-images"
                name="images"
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                disabled={saving}
                className="sr-only"
              />
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-700">
                      Upload pitch photos
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      PNG, JPG, GIF, or WebP. Up to {MAX_TURF_IMAGES} images, 5 MB
                      each.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving || images.length >= MAX_TURF_IMAGES}
                    className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {images.length >= MAX_TURF_IMAGES
                      ? "Limit reached"
                      : images.length > 0
                        ? "Add images"
                        : "Choose images"}
                  </button>
                </div>
              </div>
              {imageError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{imageError}</span>
                </p>
              ) : null}
              {images.length > 0 ? (
                <ul
                  aria-label="Selected turf images"
                  className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5"
                >
                  {images.map((item, index) => {
                    const label = item.file
                      ? item.file.name
                      : `image ${index + 1}`;
                    return (
                      <li
                        key={item.id}
                        className="relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- previews can be blob or external URLs */}
                        <img
                          src={item.previewUrl}
                          alt={
                            item.file
                              ? item.file.name
                              : `Turf image ${index + 1}`
                          }
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(item.id)}
                          disabled={saving}
                          aria-label={`Remove ${label}`}
                          className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/70 text-sm leading-none text-white shadow-sm transition hover:bg-slate-950 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <p className="mt-1.5 text-xs text-slate-400">
                {images.length > 0
                  ? `${images.length}/${MAX_TURF_IMAGES} images selected. `
                  : ""}
                Selected images are uploaded when you save.
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <Spinner className="h-4 w-4" /> : null}
              {savingStage === "uploading"
                ? "Uploading images…"
                : saving
                  ? isEdit
                    ? "Saving…"
                    : "Adding…"
                  : isEdit
                    ? "Save changes"
                    : "Add turf"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
