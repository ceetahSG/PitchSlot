"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import ErrorAlert from "@/components/ErrorAlert";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Spinner from "@/components/Spinner";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  LockIcon,
  MapPinIcon,
  PitchIcon,
  RefreshIcon,
  StarIcon,
  UsersIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { ApiError, api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  addDays,
  formatDateLong,
  formatDateShort,
  formatPrice,
  formatTimeLabel,
  formatTimeRange,
  parseDateInput,
  toDateInputValue,
  todayDateInputValue,
} from "@/lib/format";
import {
  extractCheckoutUrl,
  filterPastSlots,
  generateHourlySlots,
  normalizeClockTime,
  parseTurfDetail,
  type TimeSlot,
  type Turf,
} from "@/lib/turfs";

interface DateOption {
  value: string;
  weekday: string;
  day: string;
  month: string;
  isToday: boolean;
}

const UPCOMING_DAYS = 14;

function buildDateOptions(): DateOption[] {
  const today = parseDateInput(todayDateInputValue()) ?? new Date();
  return Array.from({ length: UPCOMING_DAYS }, (_, index) => {
    const date = addDays(today, index);
    return {
      value: toDateInputValue(date),
      weekday:
        index === 0
          ? "Today"
          : new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date),
      day: new Intl.DateTimeFormat("en-US", { day: "numeric" }).format(date),
      month: new Intl.DateTimeFormat("en-US", { month: "short" }).format(date),
      isToday: index === 0,
    };
  });
}

/** Accepts a `date` URL param only when it is a valid date that is not in the past. */
function resolveInitialDate(param: string | null): string {
  const today = todayDateInputValue();
  const parsed = parseDateInput(param);
  if (!param || !parsed || param < today) return today;
  return param;
}

/** Keeps `date` / `slot` in the URL so login redirects and refreshes restore the selection. */
function syncBookingUrl(date: string | null, slotId: string | null): void {
  const url = new URL(window.location.href);
  if (date) url.searchParams.set("date", date);
  else url.searchParams.delete("date");
  if (slotId) url.searchParams.set("slot", slotId);
  else url.searchParams.delete("slot");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

type TurfLoadState =
  | { key: string; status: "success"; turf: Turf }
  | { key: string; status: "not-found" }
  | { key: string; status: "error"; message: string };

type SlotsLoadState =
  | { key: string; status: "success"; bookedSlots: BookedSlot[] }
  | { key: string; status: "error"; message: string };

interface BookedSlot {
  startTime: string;
  endTime: string;
}

function isAvailabilityRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBookedSlots(payload: unknown): BookedSlot[] {
  if (!isAvailabilityRecord(payload) || !Array.isArray(payload.bookedSlots)) {
    throw new ApiError("The server returned invalid availability data.", 502);
  }

  return payload.bookedSlots.map((value) => {
    if (!isAvailabilityRecord(value)) {
      throw new ApiError("The server returned invalid availability data.", 502);
    }

    const startTime =
      typeof value.startTime === "string" ? normalizeClockTime(value.startTime) : null;
    const endTime =
      typeof value.endTime === "string" ? normalizeClockTime(value.endTime) : null;
    if (!startTime || !endTime || endTime <= startTime) {
      throw new ApiError("The server returned invalid availability data.", 502);
    }

    return { startTime, endTime };
  });
}

export default function TurfDetailView() {
  const params = useParams<{ id: string | string[] }>();
  const rawId = params.id;
  const turfId = (Array.isArray(rawId) ? rawId[0] : rawId) ?? "";

  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  // Initial selection (restored from the URL after a login redirect).
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    resolveInitialDate(searchParams.get("date")),
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(() =>
    searchParams.get("slot"),
  );
  const selectedSlotIdRef = useRef(selectedSlotId);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const dateOptions = useMemo(() => buildDateOptions(), []);
  const today = todayDateInputValue();

  // --- Turf details -------------------------------------------------------
  const [turfAttempt, setTurfAttempt] = useState(0);
  const turfKey = `${turfId}#${turfAttempt}`;
  const [turfState, setTurfState] = useState<TurfLoadState | null>(null);
  const turfCurrent = turfState?.key === turfKey ? turfState : null;

  useEffect(() => {
    if (!turfId) return;
    const controller = new AbortController();

    api
      .get<unknown>(`/turfs/${encodeURIComponent(turfId)}`, {
        signal: controller.signal,
        auth: false,
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        const turf = parseTurfDetail(payload);
        if (turf) setTurfState({ key: turfKey, status: "success", turf });
        else setTurfState({ key: turfKey, status: "not-found" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        // 400 = invalid id format, 404 = no such turf.
        if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
          setTurfState({ key: turfKey, status: "not-found" });
          return;
        }
        setTurfState({
          key: turfKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load this pitch right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [turfKey, turfId]);

  // --- Availability for the selected date ---------------------------------
  const [slotsAttempt, setSlotsAttempt] = useState(0);
  const slotsKey = `${turfId}|${selectedDate}#${slotsAttempt}`;
  const [slotsState, setSlotsState] = useState<SlotsLoadState | null>(null);
  const slotsCurrent = slotsState?.key === slotsKey ? slotsState : null;
  const slotsLoading = slotsCurrent === null;
  const slotsError = slotsCurrent?.status === "error" ? slotsCurrent.message : null;

  const loadedTurf = turfCurrent?.status === "success" ? turfCurrent.turf : null;
  const candidateSlots = useMemo(
    () =>
      filterPastSlots(
        generateHourlySlots(loadedTurf?.openTime, loadedTurf?.closeTime),
        selectedDate,
      ),
    [loadedTurf?.openTime, loadedTurf?.closeTime, selectedDate],
  );
  const bookedSlots = useMemo(
    () => (slotsCurrent?.status === "success" ? slotsCurrent.bookedSlots : []),
    [slotsCurrent],
  );
  const slots = useMemo(
    () =>
      candidateSlots.map((slot) => ({
        ...slot,
        available: !bookedSlots.some(
          (booked) => slot.startTime < booked.endTime && slot.endTime > booked.startTime,
        ),
      })),
    [bookedSlots, candidateSlots],
  );

  useEffect(() => {
    if (!turfId) return;
    const controller = new AbortController();

    api
      .get<unknown>(
        `/turfs/${encodeURIComponent(turfId)}/availability?date=${encodeURIComponent(selectedDate)}`,
        { signal: controller.signal, auth: false },
      )
      .then((payload) => {
        if (controller.signal.aborted) return;
        const nextBookedSlots = parseBookedSlots(payload);
        const activeSlotId = selectedSlotIdRef.current;
        if (activeSlotId) {
          const activeSlot = candidateSlots.find((slot) => slot.id === activeSlotId);
          const isBooked =
            !activeSlot ||
            nextBookedSlots.some(
              (booked) =>
                activeSlot.startTime < booked.endTime && activeSlot.endTime > booked.startTime,
            );
          if (isBooked) {
            selectedSlotIdRef.current = null;
            setSelectedSlotId(null);
            syncBookingUrl(selectedDate, null);
          }
        }
        setSlotsState({ key: slotsKey, status: "success", bookedSlots: nextBookedSlots });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setSlotsState({
          key: slotsKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load time slots for this date. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [candidateSlots, slotsKey, turfId, selectedDate]);

  // If the browser restores this page from its back/forward cache after the Stripe
  // redirect, make sure the button isn't stuck in its loading state.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setCheckingOut(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  // --- Handlers -----------------------------------------------------------
  function handleDateChange(nextDate: string) {
    if (!parseDateInput(nextDate) || nextDate === selectedDate) return;
    setSelectedDate(nextDate);
    selectedSlotIdRef.current = null;
    setSelectedSlotId(null);
    setCheckoutError(null);
    syncBookingUrl(nextDate, null);
  }

  function handleSelectSlot(slot: TimeSlot) {
    if (!slot.available) return;
    const nextSlotId = selectedSlotId === slot.id ? null : slot.id;
    selectedSlotIdRef.current = nextSlotId;
    setSelectedSlotId(nextSlotId);
    setCheckoutError(null);
    syncBookingUrl(selectedDate, nextSlotId);
  }

  function redirectToLogin() {
    // Reset first: Next may keep this route's state alive while it is hidden,
    // so the button must not stay in its loading state if the user comes back.
    setCheckingOut(false);
    const returnPath = `${window.location.pathname}${window.location.search}`;
    router.push(`/login?redirect=${encodeURIComponent(returnPath)}`);
  }

  async function handleCheckout() {
    const turf = turfCurrent?.status === "success" ? turfCurrent.turf : null;
    const selectedSlot = slots.find((slot) => slot.id === selectedSlotId && slot.available);
    if (slotsCurrent?.status !== "success" || !turf || !selectedSlot || checkingOut) return;

    if (authLoading) return;
    if (!user) {
      redirectToLogin();
      return;
    }

    setCheckoutError(null);
    setCheckingOut(true);
    try {
      const payload = await api.post<unknown>("/bookings/checkout", {
        turfId: turf.id,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      });
      const checkoutUrl = extractCheckoutUrl(payload);
      if (!checkoutUrl || !/^https?:\/\//i.test(checkoutUrl)) {
        throw new ApiError("The server didn't return a checkout link. Please try again.", 500);
      }
      // Hand off to Stripe Checkout; its success_url returns to /payment/success.
      window.location.assign(checkoutUrl);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        redirectToLogin();
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        setCheckoutError(
          error.message === "Forbidden"
            ? "Only player accounts can book pitches. Sign in with a player account to complete this booking."
            : error.message,
        );
        setCheckingOut(false);
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        // Someone else took the slot while this page was open; refresh the slot list.
        setSlotsAttempt((value) => value + 1);
      }
      setCheckoutError(
        getApiErrorMessage(error, "We couldn't start checkout. Please try again."),
      );
      setCheckingOut(false);
    }
  }

  // --- Render states ------------------------------------------------------
  let content;

  if (!turfId || turfCurrent?.status === "not-found") {
    content = (
      <StateCard
        icon={<PitchIcon className="h-6 w-6" />}
        title="Pitch not found"
        description="This pitch may have been removed or the link may be incorrect. Browse other pitches to find your next game."
        action={
          <Link
            href="/turfs"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Browse pitches
          </Link>
        }
      />
    );
  } else if (turfCurrent === null) {
    content = <DetailSkeleton />;
  } else if (turfCurrent.status === "error") {
    content = (
      <StateCard
        icon={<AlertCircleIcon className="h-6 w-6" />}
        tone="error"
        title="We couldn't load this pitch"
        description={turfCurrent.message}
        action={
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => setTurfAttempt((value) => value + 1)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <RefreshIcon className="h-4 w-4" />
              Try again
            </button>
            <Link
              href="/turfs"
              className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              All pitches
            </Link>
          </div>
        }
      />
    );
  } else {
    const turf = turfCurrent.turf;
    const currency = turf.currency;
    const activeImage = turf.images[activeImageIndex] ?? turf.images[0] ?? null;
    const selectedSlot =
      slotsCurrent?.status === "success"
        ? (slots.find((slot) => slot.id === selectedSlotId && slot.available) ?? null)
        : null;
    const openSlots = slots.filter((slot) => slot.available).length;
    const total = selectedSlot ? (selectedSlot.price ?? turf.pricePerHour) : null;
    // The API only accepts bookings from player accounts.
    const requiresPlayerAccount = user !== null && user.role !== "player";
    const canBook =
      selectedSlot !== null && !checkingOut && !authLoading && !requiresPlayerAccount;

    content = (
      <>
        <Link
          href="/turfs"
          className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          All pitches
        </Link>

        {/* Gallery */}
        <div className="mt-4">
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-100 sm:aspect-[16/8] lg:aspect-[21/9]">
            {activeImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- turf images come from arbitrary API hosts
              <img
                src={activeImage}
                alt={`${turf.name} photo`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 via-emerald-100 to-teal-100 text-emerald-600/70">
                <PitchIcon className="h-16 w-16" />
              </div>
            )}
          </div>

          {turf.images.length > 1 ? (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
              {turf.images.slice(0, 8).map((image, index) => (
                <button
                  key={`${image}-${index}`}
                  type="button"
                  onClick={() => setActiveImageIndex(index)}
                  aria-label={`Show photo ${index + 1} of ${turf.name}`}
                  aria-pressed={activeImageIndex === index}
                  className={cn(
                    "relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none sm:h-[72px] sm:w-28",
                    activeImageIndex === index
                      ? "border-emerald-500 ring-2 ring-emerald-500/20"
                      : "border-transparent opacity-80 hover:opacity-100",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- turf images come from arbitrary API hosts */}
                  <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Title */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {turf.name}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="h-4 w-4 shrink-0 text-slate-400" />
                {turf.location}
              </span>
              {turf.rating !== null ? (
                <span className="inline-flex items-center gap-1">
                  <StarIcon className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <span className="font-medium text-slate-700">{turf.rating.toFixed(1)}</span>
                  {turf.reviewCount !== null ? (
                    <span className="text-slate-400">({turf.reviewCount} reviews)</span>
                  ) : null}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {turf.surface ? (
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 ring-inset">
                {turf.surface}
              </span>
            ) : null}
            {turf.capacity !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                <UsersIcon className="h-3.5 w-3.5" />
                Up to {turf.capacity} players
              </span>
            ) : null}
          </div>
        </div>

        {/* Details + booking */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="min-w-0 space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                About this pitch
              </h2>
              <p className="mt-3 text-sm leading-7 whitespace-pre-line text-slate-600">
                {turf.description ||
                  "This venue hasn't added a description yet. Pick a date and an open slot to book your game."}
              </p>
              {turf.address || turf.openTime || turf.closeTime ? (
                <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                  {turf.address ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                        Address
                      </dt>
                      <dd className="mt-1 text-sm leading-6 text-slate-700">{turf.address}</dd>
                    </div>
                  ) : null}
                  {turf.openTime || turf.closeTime ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                        Opening hours
                      </dt>
                      <dd className="mt-1 text-sm text-slate-700">
                        {formatTimeLabel(turf.openTime)} – {formatTimeLabel(turf.closeTime)}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </section>

            {turf.amenities.length > 0 ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Amenities</h2>
                <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {turf.amenities.map((amenity) => (
                    <li key={amenity} className="flex items-center gap-2.5 text-sm text-slate-600">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                        <CheckIcon className="h-3.5 w-3.5" />
                      </span>
                      {amenity}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {/* Date + slot picker */}
            <section
              aria-labelledby="slots-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="slots-heading"
                    className="text-lg font-semibold tracking-tight text-slate-900"
                  >
                    Pick a date &amp; time
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Availability for {formatDateLong(selectedDate)}.
                  </p>
                </div>
                <div>
                  <label htmlFor="booking-date" className="sr-only">
                    Choose another date
                  </label>
                  <input
                    id="booking-date"
                    type="date"
                    value={selectedDate}
                    min={today}
                    onChange={(event) => handleDateChange(event.target.value)}
                    className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:outline-none"
                  />
                </div>
              </div>

              <div
                role="group"
                aria-label="Upcoming dates"
                className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pt-1 pb-2"
              >
                {dateOptions.map((option) => {
                  const active = option.value === selectedDate;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleDateChange(option.value)}
                      aria-pressed={active}
                      className={cn(
                        "flex min-w-[70px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-center transition focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none",
                        active
                          ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50",
                      )}
                    >
                      <span
                        className={cn(
                          "text-[11px] font-medium tracking-wide uppercase",
                          active ? "text-emerald-100" : "text-slate-400",
                        )}
                      >
                        {option.weekday}
                      </span>
                      <span className="mt-0.5 text-base font-semibold">{option.day}</span>
                      <span
                        className={cn(
                          "text-[11px]",
                          active ? "text-emerald-100" : "text-slate-400",
                        )}
                      >
                        {option.month}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5">
                {slotsLoading ? (
                  <>
                    <span role="status" className="sr-only">
                      Loading time slots…
                    </span>
                    <div
                      aria-hidden="true"
                      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
                    >
                      {Array.from({ length: 8 }, (_, index) => (
                        <div key={index} className="h-[58px] animate-pulse rounded-xl bg-slate-100" />
                      ))}
                    </div>
                  </>
                ) : slotsError ? (
                  <div
                    role="alert"
                    className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="flex items-start gap-2">
                      <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      {slotsError}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSlotsAttempt((value) => value + 1)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <RefreshIcon className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  </div>
                ) : slots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
                    <ClockIcon className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      No slots available on this date
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Try another day from the date strip above.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        Available
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                        Booked
                      </span>
                      <span className="ml-auto font-medium text-slate-600">
                        {openSlots} of {slots.length} open
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Time slots"
                      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
                    >
                      {slots.map((slot) => {
                        const active = selectedSlot?.id === slot.id;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={!slot.available}
                            aria-pressed={active}
                            onClick={() => handleSelectSlot(slot)}
                            className={cn(
                              "flex flex-col items-center justify-center rounded-xl border px-2.5 py-2.5 text-center transition focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none",
                              active
                                ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                                : slot.available
                                  ? "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/60"
                                  : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400",
                            )}
                          >
                            <span className="text-[13px] font-semibold tabular-nums">
                              {formatTimeRange(slot.startTime, slot.endTime)}
                            </span>
                            <span
                              className={cn(
                                "mt-0.5 text-[11px] font-medium",
                                active
                                  ? "text-emerald-100"
                                  : slot.available
                                    ? "text-emerald-700"
                                    : "text-slate-400",
                              )}
                            >
                              {!slot.available
                                ? "Booked"
                                : slot.price !== null
                                  ? formatPrice(slot.price, currency)
                                  : "Available"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>

          {/* Booking summary */}
          <aside className="lg:sticky lg:top-24">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/[0.04] sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-slate-900">
                  <span className="text-2xl font-bold tracking-tight">
                    {formatPrice(turf.pricePerHour, currency)}
                  </span>
                  <span className="text-sm text-slate-500"> / hour</span>
                </p>
                {turf.rating !== null ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 ring-inset">
                    <StarIcon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {turf.rating.toFixed(1)}
                  </span>
                ) : null}
              </div>

              <h2 className="mt-5 text-sm font-semibold text-slate-900">Your booking</h2>
              <dl className="mt-3 space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Pitch</dt>
                  <dd className="text-right font-medium text-slate-900">{turf.name}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Date</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {formatDateShort(selectedDate)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Time</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {selectedSlot ? (
                      formatTimeRange(selectedSlot.startTime, selectedSlot.endTime)
                    ) : (
                      <span className="font-normal text-slate-400">Select a slot</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-3">
                  <dt className="font-semibold text-slate-900">Total</dt>
                  <dd className="text-right text-lg font-bold tracking-tight text-slate-900">
                    {formatPrice(total, currency)}
                  </dd>
                </div>
              </dl>

              {checkoutError ? <ErrorAlert message={checkoutError} className="mt-4" /> : null}

              <button
                type="button"
                onClick={handleCheckout}
                disabled={!canBook}
                aria-busy={checkingOut || undefined}
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm shadow-emerald-900/20 transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none active:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {checkingOut ? (
                  <>
                    <Spinner className="h-4 w-4" />
                    Redirecting to Stripe…
                  </>
                ) : (
                  <>
                    <CreditCardIcon className="h-4 w-4" />
                    Book &amp; Pay
                  </>
                )}
              </button>

              <p
                className={cn(
                  "mt-3 text-center text-xs leading-5",
                  requiresPlayerAccount ? "text-amber-700" : "text-slate-500",
                )}
              >
                {requiresPlayerAccount
                  ? "Only player accounts can book pitches. Sign in with a player account to complete this booking."
                  : selectedSlot
                    ? "You'll be redirected to Stripe's secure checkout to complete payment."
                    : "Choose an available time slot to continue."}
              </p>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <LockIcon className="h-3 w-3" />
                Payments are encrypted and processed by Stripe.
              </p>
            </div>
          </aside>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {content}
      </main>
      <SiteFooter />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading pitch details" className="animate-pulse">
      <div className="h-4 w-24 rounded bg-slate-200/80" />
      <div className="mt-4 aspect-[16/10] rounded-2xl bg-slate-200/70 sm:aspect-[16/8] lg:aspect-[21/9]" />
      <div className="mt-6 h-8 w-2/3 max-w-md rounded bg-slate-200/80" />
      <div className="mt-3 h-4 w-1/2 max-w-sm rounded bg-slate-200/60" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="h-40 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
        </div>
        <div className="h-96 rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

function StateCard({
  icon,
  title,
  description,
  action,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  tone?: "neutral" | "error";
}) {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center py-8 text-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/[0.04]">
        <div
          className={cn(
            "mx-auto flex h-12 w-12 items-center justify-center rounded-full ring-1",
            tone === "error"
              ? "bg-red-50 text-red-600 ring-red-200"
              : "bg-emerald-50 text-emerald-600 ring-emerald-200",
          )}
        >
          {icon}
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
        {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
      </div>
    </div>
  );
}
