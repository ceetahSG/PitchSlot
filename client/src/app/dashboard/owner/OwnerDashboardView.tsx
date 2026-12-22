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
  MapPinIcon,
  PitchIcon,
  RefreshIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  formatDateShort,
  formatPrice,
  formatTimeRange,
  humanizeStatus,
} from "@/lib/format";
import TurfFormModal from "./TurfFormModal";
import {
  fetchOwnerTurfs,
  parseOwnerBookings,
  parseUpdatedBookingStatus,
  type OwnerBooking,
  type OwnerTurf,
} from "./ownerData";

type LoadState =
  | {
      key: string;
      status: "success";
      turfs: OwnerTurf[];
      bookings: OwnerBooking[];
    }
  | { key: string; status: "error"; message: string };

type TurfModalState = { mode: "create" } | { mode: "edit"; turf: OwnerTurf } | null;
type BookingAction = "approved" | "completed" | "cancelled";

const EMPTY_TURFS: OwnerTurf[] = [];
const EMPTY_BOOKINGS: OwnerBooking[] = [];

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

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M21.17 6.81a2.83 2.83 0 0 0-4-4L3.84 16.14a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

function StatusBadge({
  value,
  kind,
}: {
  value: string;
  kind: "payment" | "status";
}) {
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
  turfs,
  bookings,
}: {
  turfs: OwnerTurf[];
  bookings: OwnerBooking[];
}) {
  const summary = useMemo(() => {
    const activeTurfs = turfs.filter((turf) => turf.status === "active").length;
    const paidBookings = bookings.filter(
      (booking) => booking.paymentStatus === "paid",
    );
    const paidTotal = paidBookings.reduce(
      (total, booking) => total + (booking.totalAmount ?? 0),
      0,
    );
    const awaitingApproval = bookings.filter(
      (booking) => booking.status === "paid",
    ).length;

    return {
      activeTurfs,
      inactiveTurfs: turfs.length - activeTurfs,
      paidCount: paidBookings.length,
      paidTotal,
      awaitingApproval,
    };
  }, [turfs, bookings]);

  const cards = [
    {
      label: "My turfs",
      value: String(turfs.length),
      hint:
        turfs.length === 0
          ? "List your first pitch"
          : `${summary.activeTurfs} active · ${summary.inactiveTurfs} inactive`,
      icon: PitchIcon,
      tone: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    },
    {
      label: "Total bookings",
      value: String(bookings.length),
      hint:
        summary.awaitingApproval > 0
          ? `${summary.awaitingApproval} awaiting approval`
          : "All incoming reservations",
      icon: ClipboardListIcon,
      tone: "bg-sky-50 text-sky-600 ring-sky-100",
    },
    {
      label: "Earned revenue",
      value: formatPrice(summary.paidTotal),
      hint: `${summary.paidCount} paid ${summary.paidCount === 1 ? "booking" : "bookings"}`,
      icon: CreditCardIcon,
      tone: "bg-amber-50 text-amber-600 ring-amber-100",
    },
  ];

  return (
    <section aria-label="Dashboard summary">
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

function MyTurfsSection({
  turfs,
  deletingTurfId,
  onAdd,
  onEdit,
  onDelete,
}: {
  turfs: OwnerTurf[];
  deletingTurfId: string | null;
  onAdd: () => void;
  onEdit: (turf: OwnerTurf) => void;
  onDelete: (turf: OwnerTurf) => void;
}) {
  return (
    <section aria-labelledby="my-turfs-heading" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="my-turfs-heading"
            className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
          >
            My turfs
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Add pitches, update details, and keep availability current.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <PlusIcon className="h-4 w-4" />
          Add turf
        </button>
      </div>

      {turfs.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <PitchIcon className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No turfs yet
          </h3>
          <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
            Add your first pitch to start receiving bookings from players.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {turfs.map((turf) => {
            const isDeleting = deletingTurfId === turf.id;
            const image = turf.images[0];

            return (
              <article
                key={turf.id}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative h-36 overflow-hidden bg-slate-100">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- turf images come from arbitrary API hosts
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 via-emerald-100 to-teal-100 text-emerald-600/70">
                      <PitchIcon className="h-10 w-10" />
                    </div>
                  )}
                  <span
                    className={cn(
                      "absolute top-3 left-3 inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur",
                      turf.status === "active"
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900/75 text-white",
                    )}
                  >
                    {turf.status === "active" ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold tracking-tight text-slate-900">
                      {turf.name}
                    </h3>
                    <p className="shrink-0 text-right text-slate-900">
                      <span className="text-sm font-semibold">
                        {formatPrice(turf.pricePerHour)}
                      </span>
                      <span className="block text-xs font-normal text-slate-500">
                        per hour
                      </span>
                    </p>
                  </div>

                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
                    <MapPinIcon className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">{turf.location}</span>
                  </p>

                  {turf.description ? (
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-500">
                      {turf.description}
                    </p>
                  ) : null}

                  <div className="mt-auto pt-5">
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                      <Link
                        href={`/turfs/${encodeURIComponent(turf.id)}`}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 transition hover:text-emerald-800 focus-visible:rounded focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                      >
                        View listing
                      </Link>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit(turf)}
                          disabled={deletingTurfId !== null}
                          title={`Edit ${turf.name}`}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <PencilIcon className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(turf)}
                          disabled={deletingTurfId !== null}
                          aria-busy={isDeleting || undefined}
                          title={`Delete ${turf.name}`}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isDeleting ? (
                            <Spinner className="h-3.5 w-3.5" />
                          ) : (
                            <TrashIcon className="h-3.5 w-3.5" />
                          )}
                          {isDeleting ? "Deleting…" : "Delete"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function IncomingBookingsSection({
  bookings,
  updatingBooking,
  onUpdateStatus,
}: {
  bookings: OwnerBooking[];
  updatingBooking: { id: string; status: BookingAction } | null;
  onUpdateStatus: (booking: OwnerBooking, status: BookingAction) => void;
}) {
  return (
    <section aria-labelledby="incoming-bookings-heading" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="incoming-bookings-heading"
            className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
          >
            Incoming bookings
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Approve, complete, or cancel bookings for your pitches.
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
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <CalendarIcon className="h-6 w-6" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              No bookings yet
            </h3>
            <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
              When players book one of your pitches, their reservations will
              appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1040px] divide-y divide-slate-200 text-left text-sm">
              <caption className="sr-only">
                Incoming bookings for your pitches
              </caption>
              <thead className="bg-slate-50/80">
                <tr>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"
                  >
                    Player
                  </th>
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
                  const isTerminal =
                    booking.status === "completed" ||
                    booking.status === "cancelled";
                  const isRowUpdating = updatingBooking?.id === booking.id;
                  const isActionBusy = (status: BookingAction) =>
                    isRowUpdating && updatingBooking?.status === status;

                  return (
                    <tr
                      key={booking.id}
                      className="align-top transition-colors hover:bg-slate-50/60"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {booking.playerName}
                        </p>
                        {booking.playerEmail ? (
                          <p className="mt-1 max-w-[200px] truncate text-xs text-slate-500">
                            {booking.playerEmail}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-4">
                        <p className="max-w-[200px] truncate font-medium text-slate-900">
                          {booking.turfName}
                        </p>
                        {booking.turfLocation ? (
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="max-w-[180px] truncate">
                              {booking.turfLocation}
                            </span>
                          </p>
                        ) : null}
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
                        {isTerminal ? (
                          <span aria-hidden="true" className="text-slate-300">
                            —
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(booking, "approved")}
                              disabled={updatingBooking !== null}
                              aria-busy={isActionBusy("approved") || undefined}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isActionBusy("approved") ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : null}
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(booking, "completed")}
                              disabled={updatingBooking !== null}
                              aria-busy={isActionBusy("completed") || undefined}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isActionBusy("completed") ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : null}
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(booking, "cancelled")}
                              disabled={updatingBooking !== null}
                              aria-busy={isActionBusy("cancelled") || undefined}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isActionBusy("cancelled") ? (
                                <Spinner className="h-3.5 w-3.5" />
                              ) : null}
                              Cancel
                            </button>
                          </div>
                        )}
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
        Loading your dashboard…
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

        <div className="mt-8 flex items-end justify-between gap-3">
          <div>
            <div className="h-5 w-28 animate-pulse rounded bg-slate-200/80" />
            <div className="mt-2 h-3.5 w-56 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-200/80" />
        </div>
        <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="h-36 animate-pulse bg-slate-200/70" />
              <div className="p-5">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
                <div className="mt-3 h-3.5 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="mt-5 h-9 w-full animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200/80" />
          <div className="mt-2 h-3.5 w-64 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-12 border-b border-slate-200 bg-slate-50/80" />
          <div className="divide-y divide-slate-100">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-4 px-5 py-4">
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-slate-100" />
                <div className="flex-1">
                  <div className="h-4 w-2/5 animate-pulse rounded bg-slate-200/80" />
                  <div className="mt-2 h-3 w-1/4 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="hidden h-4 w-24 animate-pulse rounded bg-slate-200/70 sm:block" />
                <div className="hidden h-6 w-16 animate-pulse rounded-full bg-slate-100 md:block" />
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
        We couldn&apos;t load your dashboard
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

export default function OwnerDashboardView() {
  const { user } = useAuth();
  const ownerId = user?.id ?? "";
  const firstName = user?.name.trim().split(/\s+/)[0];

  const [attempt, setAttempt] = useState(0);
  const requestKey = `${ownerId}:${attempt}`;
  const [loadState, setLoadState] = useState<LoadState | null>(null);
  const current = loadState?.key === requestKey ? loadState : null;

  const [turfModal, setTurfModal] = useState<TurfModalState>(null);
  const [deletingTurfId, setDeletingTurfId] = useState<string | null>(null);
  const [turfActionError, setTurfActionError] = useState<string | null>(null);

  const [updatingBooking, setUpdatingBooking] = useState<{
    id: string;
    status: BookingAction;
  } | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  useEffect(() => {
    if (!ownerId) return;
    const controller = new AbortController();

    Promise.all([
      fetchOwnerTurfs(ownerId, controller.signal),
      api.get<unknown>("/bookings/owner", { signal: controller.signal }),
    ])
      .then(([turfs, bookingsPayload]) => {
        if (controller.signal.aborted) return;
        setLoadState({
          key: requestKey,
          status: "success",
          turfs,
          bookings: parseOwnerBookings(bookingsPayload),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setLoadState({
          key: requestKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load your dashboard right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [ownerId, requestKey]);

  function handleRetry() {
    setTurfActionError(null);
    setBookingError(null);
    setAttempt((value) => value + 1);
  }

  function handleTurfSaved(saved: OwnerTurf) {
    setLoadState((previous) => {
      if (
        !previous ||
        previous.key !== requestKey ||
        previous.status !== "success"
      ) {
        return previous;
      }
      const exists = previous.turfs.some((turf) => turf.id === saved.id);
      return {
        ...previous,
        turfs: exists
          ? previous.turfs.map((turf) => (turf.id === saved.id ? saved : turf))
          : [saved, ...previous.turfs],
      };
    });
    setTurfActionError(null);
    setTurfModal(null);
  }

  async function handleDeleteTurf(turf: OwnerTurf) {
    if (deletingTurfId !== null) return;
    setTurfActionError(null);
    setDeletingTurfId(turf.id);

    try {
      await api.delete<unknown>(`/turfs/${encodeURIComponent(turf.id)}`);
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
          turfs: previous.turfs.filter((item) => item.id !== turf.id),
        };
      });
    } catch (error: unknown) {
      setTurfActionError(
        getApiErrorMessage(
          error,
          "We couldn't delete this pitch. Please try again.",
        ),
      );
    } finally {
      setDeletingTurfId(null);
    }
  }

  async function handleBookingStatusChange(
    booking: OwnerBooking,
    status: BookingAction,
  ) {
    if (updatingBooking !== null) return;
    setBookingError(null);
    setUpdatingBooking({ id: booking.id, status });

    try {
      const payload = await api.patch<unknown>(
        `/bookings/${encodeURIComponent(booking.id)}/status`,
        { status },
      );
      const nextStatus = parseUpdatedBookingStatus(payload, status);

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
      setBookingError(
        getApiErrorMessage(
          error,
          "We couldn't update this booking. Please try again.",
        ),
      );
    } finally {
      setUpdatingBooking(null);
    }
  }

  const turfs = current?.status === "success" ? current.turfs : EMPTY_TURFS;
  const bookings =
    current?.status === "success" ? current.bookings : EMPTY_BOOKINGS;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-slate-200/70 bg-white">
          <div className="mx-auto max-w-7xl px-4 pt-8 pb-7 sm:px-6 sm:pt-10 sm:pb-8 lg:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
                  Owner dashboard
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                  Welcome back{firstName ? `, ${firstName}` : ""}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                  Manage your pitches, keep bookings moving, and track the revenue
                  you&apos;ve earned.
                </p>
              </div>
              <Link
                href="/turfs"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none sm:self-auto"
              >
                <PitchIcon className="h-4 w-4" />
                Public listings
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
              <SummaryCards turfs={turfs} bookings={bookings} />

              {turfActionError ? (
                <ErrorAlert message={turfActionError} className="mt-6" />
              ) : null}
              <MyTurfsSection
                turfs={turfs}
                deletingTurfId={deletingTurfId}
                onAdd={() => {
                  setTurfActionError(null);
                  setTurfModal({ mode: "create" });
                }}
                onEdit={(turf) => {
                  setTurfActionError(null);
                  setTurfModal({ mode: "edit", turf });
                }}
                onDelete={handleDeleteTurf}
              />

              {bookingError ? (
                <ErrorAlert message={bookingError} className="mt-6" />
              ) : null}
              <IncomingBookingsSection
                bookings={bookings}
                updatingBooking={updatingBooking}
                onUpdateStatus={handleBookingStatusChange}
              />
            </>
          )}
        </div>
      </main>

      <SiteFooter />

      {turfModal ? (
        <TurfFormModal
          key={turfModal.mode === "edit" ? turfModal.turf.id : "new"}
          turf={turfModal.mode === "edit" ? turfModal.turf : null}
          ownerId={ownerId}
          onClose={() => setTurfModal(null)}
          onSaved={handleTurfSaved}
        />
      ) : null}
    </div>
  );
}
