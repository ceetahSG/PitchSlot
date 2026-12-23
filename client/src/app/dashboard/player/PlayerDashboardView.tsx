"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ErrorAlert from "@/components/ErrorAlert";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Spinner from "@/components/Spinner";
import {
  AlertCircleIcon,
  CalendarIcon,
  ClipboardListIcon,
  ClockIcon,
  CreditCardIcon,
  DownloadIcon,
  MapPinIcon,
  PitchIcon,
  RefreshIcon,
  SearchIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  formatDateShort,
  formatPrice,
  formatTimeRange,
  humanizeStatus,
  toDateInputValue,
} from "@/lib/format";
import { downloadBookingReceipt } from "@/lib/generateReceipt";

interface PlayerBooking {
  id: string;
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
  stripeSessionId: string | null;
}

type LoadState =
  | { key: string; status: "success"; bookings: PlayerBooking[]; loadedAt: number }
  | { key: string; status: "error"; message: string };

const EMPTY_BOOKINGS: PlayerBooking[] = [];
const UPCOMING_STATUSES = new Set(["pending", "paid", "approved"]);

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  paid: "bg-sky-50 text-sky-700 ring-sky-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  completed: "bg-slate-100 text-slate-600 ring-slate-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
};

const PAYMENT_STYLES: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  unpaid: "bg-amber-50 text-amber-700 ring-amber-200",
};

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

function normalizeBooking(raw: unknown): PlayerBooking | null {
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

  const turfId =
    firstString(nestedTurf?.id, nestedTurf?._id) ??
    (typeof raw.turfId === "string" || typeof raw.turfId === "number"
      ? String(raw.turfId)
      : firstString(raw.turf_id));

  const turfName =
    firstString(
      nestedTurf?.name,
      raw.turfName,
      raw.turf_name,
      raw.pitchName,
      raw.pitch_name,
      raw.venueName,
      raw.venue_name,
    ) ?? "Pitch unavailable";

  const turfLocation = firstString(
    nestedTurf?.location,
    raw.turfLocation,
    raw.turf_location,
    raw.location,
  );

  return {
    id,
    turfId,
    turfName,
    turfLocation,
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
      firstString(raw.paymentStatus, raw.payment_status)?.toLowerCase() ?? "unpaid",
    status:
      firstString(raw.status, raw.bookingStatus, raw.booking_status)?.toLowerCase() ??
      "pending",
    stripeSessionId: firstString(
      raw.stripeSessionId,
      raw.stripe_session_id,
      raw.sessionId,
      raw.session_id,
    ),
  };
}

function parseBookings(payload: unknown): PlayerBooking[] {
  if (Array.isArray(payload)) {
    return payload
      .map(normalizeBooking)
      .filter((booking): booking is PlayerBooking => booking !== null);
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
    candidates.find((candidate): candidate is unknown[] => Array.isArray(candidate)) ?? [];

  return rawBookings
    .map(normalizeBooking)
    .filter((booking): booking is PlayerBooking => booking !== null);
}

/** Returns the local end-of-slot timestamp, used to keep the upcoming count current. */
function getSlotEndTimestamp(booking: PlayerBooking): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(booking.date);
  let year: number;
  let month: number;
  let day: number;

  if (dateMatch) {
    year = Number(dateMatch[1]);
    month = Number(dateMatch[2]);
    day = Number(dateMatch[3]);
  } else {
    const parsedDate = new Date(booking.date);
    if (Number.isNaN(parsedDate.getTime())) return null;
    year = parsedDate.getFullYear();
    month = parsedDate.getMonth() + 1;
    day = parsedDate.getDate();
  }

  const timeMatch =
    /^(\d{1,2}):(\d{2})/.exec(booking.endTime) ??
    /T(\d{1,2}):(\d{2})/.exec(booking.endTime);
  const hours = timeMatch ? Number(timeMatch[1]) : 23;
  const minutes = timeMatch ? Number(timeMatch[2]) : 59;
  if (hours > 23 || minutes > 59) return null;

  const slotEnd = new Date(year, month - 1, day, hours, minutes, 0, 0);
  return Number.isNaN(slotEnd.getTime()) ? null : slotEnd.getTime();
}

function isUpcomingBooking(booking: PlayerBooking, now: number): boolean {
  if (!UPCOMING_STATUSES.has(booking.status)) return false;
  const slotEnd = getSlotEndTimestamp(booking);
  if (slotEnd !== null) return slotEnd >= now;
  const datePart = booking.date.slice(0, 10);
  return datePart !== "" && datePart >= toDateInputValue(new Date(now));
}

function StatusBadge({ value, kind }: { value: string; kind: "payment" | "status" }) {
  const normalized = value.trim().toLowerCase();
  const styles =
    kind === "payment" ? PAYMENT_STYLES[normalized] : STATUS_STYLES[normalized];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        styles ?? "bg-slate-100 text-slate-600 ring-slate-200",
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {humanizeStatus(value)}
    </span>
  );
}

function SummaryCards({
  bookings,
  loadedAt,
}: {
  bookings: PlayerBooking[];
  loadedAt: number;
}) {
  const summary = useMemo(() => {
    const paidBookings = bookings.filter((booking) => booking.paymentStatus === "paid");
    const paidTotal = paidBookings.reduce(
      (total, booking) => total + (booking.totalAmount ?? 0),
      0,
    );
    const upcoming = bookings
      .filter((booking) => isUpcomingBooking(booking, loadedAt))
      .sort(
        (a, b) =>
          (getSlotEndTimestamp(a) ?? Number.POSITIVE_INFINITY) -
          (getSlotEndTimestamp(b) ?? Number.POSITIVE_INFINITY),
      );

    return {
      total: bookings.length,
      paidTotal,
      paidCount: paidBookings.length,
      upcomingCount: upcoming.length,
      nextUpcoming: upcoming[0] ?? null,
    };
  }, [bookings, loadedAt]);

  const cards = [
    {
      label: "Total bookings",
      value: String(summary.total),
      hint:
        summary.total === 0 ? "No reservations yet" : "All-time pitch reservations",
      icon: ClipboardListIcon,
      tone: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    },
    {
      label: "Paid total",
      value: formatPrice(summary.paidTotal),
      hint: `${summary.paidCount} paid ${summary.paidCount === 1 ? "booking" : "bookings"}`,
      icon: CreditCardIcon,
      tone: "bg-sky-50 text-sky-600 ring-sky-100",
    },
    {
      label: "Upcoming bookings",
      value: String(summary.upcomingCount),
      hint: summary.nextUpcoming
        ? `Next game ${formatDateShort(summary.nextUpcoming.date)}`
        : "Nothing on the calendar",
      icon: CalendarIcon,
      tone: "bg-amber-50 text-amber-600 ring-amber-100",
    },
  ];

  return (
    <section aria-label="Booking summary">
      <dl className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ label, value, hint, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <dt className="text-sm font-medium text-slate-500">{label}</dt>
                <dd className="mt-2">
                  <span className="block text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
                    {value}
                  </span>
                  <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>
                </dd>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                  tone,
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

function EmptyBookingsState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
        <PitchIcon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-slate-900">No bookings yet</h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
        Find a pitch that suits your squad, pick a slot, and your reservations will show up
        here.
      </p>
      <Link
        href="/turfs"
        className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <SearchIcon className="h-4 w-4" />
        Browse pitches
      </Link>
    </div>
  );
}

function BookingHistory({
  bookings,
  cancellingId,
  onCancel,
}: {
  bookings: PlayerBooking[];
  cancellingId: string | null;
  onCancel: (booking: PlayerBooking) => void;
}) {
  return (
    <section aria-labelledby="booking-history-heading" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="booking-history-heading"
            className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
          >
            Booking history
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {bookings.length === 0
              ? "Your reservations will appear here."
              : "Every pitch you've booked, newest first."}
          </p>
        </div>
        {bookings.length > 0 ? (
          <p className="text-sm text-slate-500">
            {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
          </p>
        ) : null}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {bookings.length === 0 ? (
          <EmptyBookingsState />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] divide-y divide-slate-200 text-left text-sm">
              <caption className="sr-only">Your booking history</caption>
              <thead className="bg-slate-50/80">
                <tr>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Turf
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Date &amp; slot
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-right text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Amount
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Payment
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-right text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((booking) => {
                  const isPending = booking.status === "pending";
                  const isPaid = booking.paymentStatus === "paid";
                  const isCancelling = cancellingId === booking.id;

                  return (
                    <tr
                      key={booking.id}
                      className="align-top transition-colors hover:bg-slate-50/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 ring-inset"
                          >
                            <PitchIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            {booking.turfId ? (
                              <Link
                                href={`/turfs/${encodeURIComponent(booking.turfId)}`}
                                className="inline-block max-w-[220px] truncate font-semibold text-slate-900 transition hover:text-emerald-700 focus-visible:rounded focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                              >
                                {booking.turfName}
                              </Link>
                            ) : (
                              <span className="block max-w-[220px] truncate font-semibold text-slate-900">
                                {booking.turfName}
                              </span>
                            )}
                            {booking.turfLocation ? (
                              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="max-w-[200px] truncate">
                                  {booking.turfLocation}
                                </span>
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="font-medium text-slate-900">
                          {formatDateShort(booking.date)}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
                          {formatTimeRange(booking.startTime, booking.endTime)}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatPrice(booking.totalAmount, booking.currency)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <StatusBadge value={booking.paymentStatus} kind="payment" />
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <StatusBadge value={booking.status} kind="status" />
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {isPaid ? (
                            <button
                              type="button"
                              onClick={() => downloadBookingReceipt(booking)}
                              aria-label={`Download receipt for booking at ${booking.turfName}`}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                            >
                              <DownloadIcon className="h-3.5 w-3.5" />
                              Download Receipt
                            </button>
                          ) : null}
                          {isPending ? (
                            <button
                              type="button"
                              onClick={() => onCancel(booking)}
                              disabled={cancellingId !== null}
                              aria-busy={isCancelling || undefined}
                              aria-label={`Cancel booking at ${booking.turfName}`}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isCancelling ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : null}
                              {isCancelling ? "Cancelling…" : "Cancel"}
                            </button>
                          ) : null}
                          {!isPaid && !isPending ? (
                            <span aria-hidden="true" className="text-slate-300">
                              —
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Loading your bookings…
      </span>
      <div aria-hidden="true">
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200/80" />
                  <div className="mt-3 h-8 w-20 animate-pulse rounded bg-slate-200/70" />
                  <div className="mt-2.5 h-3 w-32 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-100" />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8">
          <div className="h-5 w-36 animate-pulse rounded bg-slate-200/80" />
          <div className="mt-2 h-3.5 w-56 animate-pulse rounded bg-slate-100" />
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-12 border-b border-slate-200 bg-slate-50/80" />
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center gap-4 px-5 py-4">
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-slate-100" />
                <div className="flex-1">
                  <div className="h-4 w-2/5 animate-pulse rounded bg-slate-200/80" />
                  <div className="mt-2 h-3 w-1/4 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="hidden h-4 w-20 animate-pulse rounded bg-slate-200/70 sm:block" />
                <div className="hidden h-6 w-16 animate-pulse rounded-full bg-slate-100 md:block" />
                <div className="hidden h-6 w-16 animate-pulse rounded-full bg-slate-100 lg:block" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-14 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertCircleIcon className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-base font-semibold text-slate-900">
        We couldn&apos;t load your bookings
      </h2>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-600">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <RefreshIcon className="h-4 w-4" />
        Try again
      </button>
    </div>
  );
}

export default function PlayerDashboardView() {
  const { user } = useAuth();
  const firstName = user?.name.trim().split(/\s+/)[0];

  const [attempt, setAttempt] = useState(0);
  const requestKey = String(attempt);
  const [loadState, setLoadState] = useState<LoadState | null>(null);
  const current = loadState?.key === requestKey ? loadState : null;

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<unknown>("/bookings/my", { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setLoadState({
          key: requestKey,
          status: "success",
          bookings: parseBookings(payload),
          loadedAt: Date.now(),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setLoadState({
          key: requestKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load your bookings right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [requestKey]);

  async function handleCancel(booking: PlayerBooking) {
    if (booking.status !== "pending" || cancellingId !== null) return;

    setCancelError(null);
    setCancellingId(booking.id);

    try {
      const payload = await api.patch<unknown>(
        `/bookings/${encodeURIComponent(booking.id)}/status`,
        { status: "cancelled" },
      );
      const returnedBooking =
        isRecord(payload) && isRecord(payload.booking) ? payload.booking : null;
      const nextStatus =
        firstString(returnedBooking?.status)?.toLowerCase() ?? "cancelled";

      setLoadState((previous) => {
        if (
          !previous ||
          previous.key !== requestKey ||
          previous.status !== "success"
        ) {
          return previous;
        }
        return {
          ...previous,
          bookings: previous.bookings.map((item) =>
            item.id === booking.id ? { ...item, status: nextStatus } : item,
          ),
        };
      });
    } catch (error: unknown) {
      setCancelError(
        getApiErrorMessage(
          error,
          "We couldn't cancel this booking. Please try again.",
        ),
      );
    } finally {
      setCancellingId(null);
    }
  }

  function handleRetry() {
    setCancelError(null);
    setAttempt((value) => value + 1);
  }

  const bookings = current?.status === "success" ? current.bookings : EMPTY_BOOKINGS;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-slate-200/70 bg-white">
          <div className="mx-auto max-w-7xl px-4 pt-8 pb-7 sm:px-6 sm:pt-10 sm:pb-8 lg:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
                  Player dashboard
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                  Welcome back{firstName ? `, ${firstName}` : ""}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                  Track your upcoming games, review past bookings, and manage your
                  reservations in one place.
                </p>
              </div>
              <Link
                href="/turfs"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none sm:self-auto"
              >
                <SearchIcon className="h-4 w-4" />
                Find a pitch
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {current === null ? (
            <DashboardSkeleton />
          ) : current.status === "error" ? (
            <LoadErrorState message={current.message} onRetry={handleRetry} />
          ) : (
            <>
              <SummaryCards bookings={bookings} loadedAt={current.loadedAt} />
              {cancelError ? (
                <ErrorAlert message={cancelError} className="mt-6" />
              ) : null}
              <BookingHistory
                bookings={bookings}
                cancellingId={cancellingId}
                onCancel={handleCancel}
              />
            </>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
