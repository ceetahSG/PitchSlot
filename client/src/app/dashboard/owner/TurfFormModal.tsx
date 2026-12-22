"use client";

import { useEffect, useState, type FormEvent } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import { ChevronDownIcon } from "@/components/icons";
import { api, getApiErrorMessage } from "@/lib/api";
import { parseOwnerTurfPayload, type OwnerTurf } from "./ownerData";

interface TurfFormValues {
  name: string;
  location: string;
  pricePerHour: string;
  description: string;
  amenities: string;
  images: string;
  status: "active" | "inactive";
}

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
    images: turf?.images.join("\n") ?? "",
    status: turf?.status ?? "active",
  };
}

function splitList(value: string, separator: RegExp): string[] {
  return value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    setSaving(true);
    setError(null);

    const payload = {
      name,
      location,
      pricePerHour: price,
      description: values.description.trim(),
      amenities: splitList(values.amenities, /[,\n]+/),
      images: splitList(values.images, /\r?\n+/),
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
        setSaving(false);
        return;
      }
      onSaved(saved);
    } catch (requestError: unknown) {
      setError(
        getApiErrorMessage(
          requestError,
          isEdit
            ? "We couldn't update this pitch. Please try again."
            : "We couldn't add this pitch. Please try again.",
        ),
      );
      setSaving(false);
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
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
                Image URLs <span className="font-normal normal-case">(optional)</span>
              </label>
              <textarea
                id="turf-images"
                rows={2}
                placeholder={"https://example.com/pitch-1.jpg\nhttps://example.com/pitch-2.jpg"}
                value={values.images}
                onChange={(event) => updateField("images", event.target.value)}
                className={FIELD_TEXTAREA}
              />
              <p className="mt-1.5 text-xs text-slate-400">
                Paste one image URL per line.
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
              {saving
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
