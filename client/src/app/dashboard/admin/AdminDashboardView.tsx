"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ErrorAlert from "@/components/ErrorAlert";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Spinner from "@/components/Spinner";
import {
  AlertCircleIcon,
  BuildingIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  ClockIcon,
  CreditCardIcon,
  MailIcon,
  MapPinIcon,
  RefreshIcon,
  UsersIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import {
  ADMIN_ROLE_OPTIONS,
  ADMIN_USERS_PAGE_SIZE,
  parseAdminPayments,
  parseAdminStats,
  parseAdminUserResponse,
  parseAdminUsers,
  type AdminPayment,
  type AdminStats,
  type AdminUser,
  type AdminUsersResult,
} from "@/lib/admin";
import { api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { getInitials, type UserRole } from "@/lib/auth";
import { cn } from "@/lib/cn";
import {
  formatDateShort,
  formatDateTime,
  formatPrice,
  formatTimeRange,
  humanizeStatus,
} from "@/lib/format";

type StatsState =
  | { key: string; status: "success"; data: AdminStats }
  | { key: string; status: "error"; message: string };

type UsersState =
  | { key: string; status: "success"; data: AdminUsersResult }
  | { key: string; status: "error"; message: string };

type PaymentsState =
  | { key: string; status: "success"; payments: AdminPayment[] }
  | { key: string; status: "error"; message: string };

type PendingAction = { userId: string; kind: "role" | "block" };

const TH =
  "px-5 py-3.5 text-xs font-semibold tracking-wide whitespace-nowrap text-slate-500 uppercase";
const PAGINATION_BUTTON =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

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

function StatusBadge({ value }: { value: string }) {
  const normalized = value.trim().toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        STATUS_STYLES[normalized] ?? "bg-slate-100 text-slate-600 ring-slate-200",
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {humanizeStatus(normalized)}
    </span>
  );
}

function PaymentBadge({ value }: { value: string }) {
  const normalized = value.trim().toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        PAYMENT_STYLES[normalized] ?? "bg-slate-100 text-slate-600 ring-slate-200",
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {humanizeStatus(normalized)}
    </span>
  );
}

function UserStatusBadge({ blocked }: { blocked: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        blocked
          ? "bg-rose-50 text-rose-700 ring-rose-200"
          : "bg-emerald-50 text-emerald-700 ring-emerald-200",
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {blocked ? "Blocked" : "Active"}
    </span>
  );
}

function SectionHeading({
  id,
  title,
  description,
  meta,
}: {
  id: string;
  title: string;
  description: string;
  meta?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2
          id={id}
          className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
        >
          {title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      {meta ? <p className="text-sm text-slate-500">{meta}</p> : null}
    </div>
  );
}

function SectionError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-10 text-center"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertCircleIcon className="h-5 w-5" />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-600">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <RefreshIcon className="h-4 w-4" />
        Try again
      </button>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  tone,
}: {
  icon: typeof UsersIcon;
  title: string;
  description: string;
  tone: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full ring-1 ring-inset",
          tone,
        )}
      >
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">{description}</p>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Loading platform stats…
      </span>
      <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200/80" />
                <div className="mt-3 h-8 w-20 animate-pulse rounded bg-slate-200/70" />
                <div className="mt-2.5 h-3 w-28 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TableSkeleton({ label }: { label: string }) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <span role="status" className="sr-only">
        {label}
      </span>
      <div aria-hidden="true">
        <div className="h-12 border-b border-slate-200 bg-slate-50/80" />
        <div className="divide-y divide-slate-100">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4 px-5 py-4">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-slate-100" />
              <div className="min-w-0 flex-1">
                <div className="h-4 w-2/5 animate-pulse rounded bg-slate-200/80" />
                <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="hidden h-9 w-28 animate-pulse rounded-lg bg-slate-100 sm:block" />
              <div className="hidden h-6 w-16 animate-pulse rounded-full bg-slate-100 md:block" />
              <div className="h-9 w-20 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatsOverview({
  state,
  onRetry,
}: {
  state: StatsState | null;
  onRetry: () => void;
}) {
  if (state === null) return <StatsSkeleton />;
  if (state.status === "error") {
    return (
      <SectionError
        title="We couldn't load platform stats"
        message={state.message}
        onRetry={onRetry}
      />
    );
  }

  const { data } = state;
  const cards = [
    {
      label: "Total users",
      value: data.totalUsers.toLocaleString("en-US"),
      hint: "Registered accounts",
      icon: UsersIcon,
      tone: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    },
    {
      label: "Total pitches",
      value: data.totalTurfs.toLocaleString("en-US"),
      hint: "Venues on PitchSlot",
      icon: BuildingIcon,
      tone: "bg-sky-50 text-sky-600 ring-sky-100",
    },
    {
      label: "Total bookings",
      value: data.totalBookings.toLocaleString("en-US"),
      hint: "All-time reservations",
      icon: ClipboardListIcon,
      tone: "bg-amber-50 text-amber-600 ring-amber-100",
    },
    {
      label: "Total revenue",
      value: formatPrice(data.totalRevenue),
      hint: "From paid bookings",
      icon: CreditCardIcon,
      tone: "bg-violet-50 text-violet-600 ring-violet-100",
    },
  ];

  return (
    <section aria-label="Platform overview">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <dt className="text-sm font-medium text-slate-500">{label}</dt>
                <dd className="mt-2">
                  <span className="block text-2xl font-semibold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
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

interface UsersSectionProps {
  state: UsersState | null;
  pendingAction: PendingAction | null;
  actionError: string | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onRoleChange: (user: AdminUser, role: UserRole) => void;
  onToggleBlock: (user: AdminUser) => void;
}

function UsersSection({
  state,
  pendingAction,
  actionError,
  onRetry,
  onPageChange,
  onRoleChange,
  onToggleBlock,
}: UsersSectionProps) {
  const total = state?.status === "success" ? state.data.total : null;

  return (
    <section aria-labelledby="admin-users-heading">
      <SectionHeading
        id="admin-users-heading"
        title="Users"
        description="Change account roles and block or unblock access."
        meta={total !== null ? `${total} ${total === 1 ? "user" : "users"}` : null}
      />

      {actionError ? <ErrorAlert message={actionError} className="mt-4" /> : null}

      <div className="mt-4">
        {state === null ? (
          <TableSkeleton label="Loading users…" />
        ) : state.status === "error" ? (
          <SectionError
            title="We couldn't load users"
            message={state.message}
            onRetry={onRetry}
          />
        ) : state.data.users.length === 0 ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <EmptyState
              icon={UsersIcon}
              title="No users yet"
              description="New accounts will show up here as players sign up."
              tone="bg-emerald-50 text-emerald-600 ring-emerald-100"
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-[820px] w-full divide-y divide-slate-200 text-left text-sm">
                <caption className="sr-only">Platform users</caption>
                <thead className="bg-slate-50/80">
                  <tr>
                    <th scope="col" className={TH}>
                      User
                    </th>
                    <th scope="col" className={TH}>
                      Role
                    </th>
                    <th scope="col" className={TH}>
                      Status
                    </th>
                    <th scope="col" className={TH}>
                      Joined
                    </th>
                    <th scope="col" className={cn(TH, "text-right")}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.data.users.map((account) => {
                    const pendingKind =
                      pendingAction?.userId === account.id ? pendingAction.kind : null;
                    const rowBusy = pendingAction !== null;
                    const label = account.email || account.name;

                    return (
                      <tr
                        key={account.id}
                        aria-busy={pendingKind !== null || undefined}
                        className={cn(
                          "transition-colors hover:bg-slate-50/60",
                          pendingKind !== null && "bg-slate-50/80",
                        )}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-700"
                            >
                              {getInitials(account.name || account.email)}
                            </span>
                            <div className="min-w-0">
                              <p className="max-w-[220px] truncate font-semibold text-slate-900">
                                {account.name}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                                <MailIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="max-w-[200px] truncate">
                                  {account.email || "No email"}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <div className="relative inline-flex items-center">
                              <label
                                htmlFor={`user-role-${account.id}`}
                                className="sr-only"
                              >
                                Role for {label}
                              </label>
                              <select
                                id={`user-role-${account.id}`}
                                value={account.role}
                                disabled={rowBusy}
                                onChange={(event) =>
                                  onRoleChange(account, event.target.value as UserRole)
                                }
                                className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-slate-700 shadow-sm transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {ADMIN_ROLE_OPTIONS.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                              <ChevronDownIcon
                                aria-hidden="true"
                                className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400"
                              />
                            </div>
                            {pendingKind === "role" ? (
                              <Spinner className="h-3.5 w-3.5 text-emerald-600" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <UserStatusBadge blocked={account.isBlocked} />
                        </td>
                        <td className="px-5 py-4 text-xs whitespace-nowrap text-slate-500">
                          {formatDateTime(account.createdAt)}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onToggleBlock(account)}
                            disabled={rowBusy}
                            aria-busy={pendingKind === "block" || undefined}
                            aria-label={
                              account.isBlocked
                                ? `Unblock ${label}`
                                : `Block ${label}`
                            }
                            className={cn(
                              "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border bg-white px-3 text-xs font-semibold shadow-sm transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
                              account.isBlocked
                                ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50 focus-visible:ring-emerald-500"
                                : "border-rose-200 text-rose-700 hover:bg-rose-50 focus-visible:ring-rose-500",
                            )}
                          >
                            {pendingKind === "block" ? (
                              <Spinner className="h-3.5 w-3.5" />
                            ) : null}
                            {pendingKind === "block"
                              ? account.isBlocked
                                ? "Unblocking…"
                                : "Blocking…"
                              : account.isBlocked
                                ? "Unblock"
                                : "Block"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Showing{" "}
                <span className="font-medium text-slate-700 tabular-nums">
                  {(state.data.page - 1) * state.data.limit + 1}–
                  {Math.min(state.data.page * state.data.limit, state.data.total)}
                </span>{" "}
                of{" "}
                <span className="font-medium text-slate-700 tabular-nums">
                  {state.data.total}
                </span>{" "}
                {state.data.total === 1 ? "user" : "users"}
              </p>
              {state.data.totalPages > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPageChange(state.data.page - 1)}
                    disabled={state.data.page <= 1 || pendingAction !== null}
                    aria-label="Previous page"
                    className={PAGINATION_BUTTON}
                  >
                    <ChevronLeftIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">Previous</span>
                  </button>
                  <span className="px-1 text-sm text-slate-500 tabular-nums">
                    Page {state.data.page} of {state.data.totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPageChange(state.data.page + 1)}
                    disabled={
                      state.data.page >= state.data.totalPages ||
                      pendingAction !== null
                    }
                    aria-label="Next page"
                    className={PAGINATION_BUTTON}
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function PaymentsSection({
  state,
  onRetry,
}: {
  state: PaymentsState | null;
  onRetry: () => void;
}) {
  const meta =
    state?.status === "success"
      ? `${state.payments.length} paid ${state.payments.length === 1 ? "payment" : "payments"}`
      : null;

  return (
    <section aria-labelledby="admin-payments-heading">
      <SectionHeading
        id="admin-payments-heading"
        title="Payments"
        description="Paid bookings across PitchSlot, newest first."
        meta={meta}
      />

      <div className="mt-4">
        {state === null ? (
          <TableSkeleton label="Loading payments…" />
        ) : state.status === "error" ? (
          <SectionError
            title="We couldn't load payments"
            message={state.message}
            onRetry={onRetry}
          />
        ) : state.payments.length === 0 ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <EmptyState
              icon={CreditCardIcon}
              title="No payments yet"
              description="Paid bookings will appear here as soon as players complete checkout."
              tone="bg-sky-50 text-sky-600 ring-sky-100"
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-[960px] w-full divide-y divide-slate-200 text-left text-sm">
                <caption className="sr-only">All paid bookings</caption>
                <thead className="bg-slate-50/80">
                  <tr>
                    <th scope="col" className={TH}>
                      Player
                    </th>
                    <th scope="col" className={TH}>
                      Pitch
                    </th>
                    <th scope="col" className={TH}>
                      Game slot
                    </th>
                    <th scope="col" className={cn(TH, "text-right")}>
                      Amount
                    </th>
                    <th scope="col" className={TH}>
                      Payment
                    </th>
                    <th scope="col" className={TH}>
                      Booking
                    </th>
                    <th scope="col" className={TH}>
                      Paid on
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.payments.map((payment) => (
                    <tr
                      key={payment.id}
                      className="transition-colors hover:bg-slate-50/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-semibold text-sky-700"
                          >
                            {getInitials(payment.playerName)}
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-[200px] truncate font-semibold text-slate-900">
                              {payment.playerName}
                            </p>
                            <p className="mt-0.5 max-w-[200px] truncate text-xs text-slate-500">
                              {payment.playerEmail || "No email"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="min-w-0">
                          {payment.turfId ? (
                            <Link
                              href={`/turfs/${encodeURIComponent(payment.turfId)}`}
                              className="inline-block max-w-[200px] truncate font-semibold text-slate-900 transition hover:text-emerald-700 focus-visible:rounded focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                            >
                              {payment.turfName}
                            </Link>
                          ) : (
                            <span className="block max-w-[200px] truncate font-semibold text-slate-900">
                              {payment.turfName}
                            </span>
                          )}
                          {payment.turfLocation ? (
                            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                              <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="max-w-[180px] truncate">
                                {payment.turfLocation}
                              </span>
                            </p>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="font-medium text-slate-900">
                          {formatDateShort(payment.date)}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
                          {formatTimeRange(payment.startTime, payment.endTime)}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatPrice(payment.totalAmount, payment.currency)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <PaymentBadge value={payment.paymentStatus} />
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <StatusBadge value={payment.status} />
                      </td>
                      <td className="px-5 py-4 text-xs whitespace-nowrap text-slate-500">
                        {formatDateTime(payment.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function AdminDashboardView() {
  const { user } = useAuth();
  const firstName = user?.name.trim().split(/\s+/)[0];

  const [statsAttempt, setStatsAttempt] = useState(0);
  const statsKey = String(statsAttempt);
  const [statsState, setStatsState] = useState<StatsState | null>(null);

  const [usersPage, setUsersPage] = useState(1);
  const [usersAttempt, setUsersAttempt] = useState(0);
  const usersKey = `${usersPage}:${usersAttempt}`;
  const [usersState, setUsersState] = useState<UsersState | null>(null);

  const [paymentsAttempt, setPaymentsAttempt] = useState(0);
  const paymentsKey = String(paymentsAttempt);
  const [paymentsState, setPaymentsState] = useState<PaymentsState | null>(null);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<unknown>("/admin/stats", { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setStatsState({
          key: statsKey,
          status: "success",
          data: parseAdminStats(payload),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setStatsState({
          key: statsKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load platform stats right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [statsKey]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(usersPage),
      limit: String(ADMIN_USERS_PAGE_SIZE),
    });

    api
      .get<unknown>(`/admin/users?${params.toString()}`, { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setUsersState({
          key: usersKey,
          status: "success",
          data: parseAdminUsers(payload, usersPage, ADMIN_USERS_PAGE_SIZE),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setUsersState({
          key: usersKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load users right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [usersKey, usersPage]);

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<unknown>("/admin/payments", { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setPaymentsState({
          key: paymentsKey,
          status: "success",
          payments: parseAdminPayments(payload),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setPaymentsState({
          key: paymentsKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load payments right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [paymentsKey]);

  const currentStats = statsState?.key === statsKey ? statsState : null;
  const currentUsers = usersState?.key === usersKey ? usersState : null;
  const currentPayments = paymentsState?.key === paymentsKey ? paymentsState : null;
  const loading =
    currentStats === null || currentUsers === null || currentPayments === null;

  function updateUserRow(updated: AdminUser) {
    setUsersState((previous) => {
      if (!previous || previous.key !== usersKey || previous.status !== "success") {
        return previous;
      }
      return {
        ...previous,
        data: {
          ...previous.data,
          users: previous.data.users.map((account) =>
            account.id === updated.id ? updated : account,
          ),
        },
      };
    });
  }

  async function handleRoleChange(account: AdminUser, nextRole: UserRole) {
    if (pendingAction !== null || account.role === nextRole) return;

    setActionError(null);
    setPendingAction({ userId: account.id, kind: "role" });
    try {
      const payload = await api.patch<unknown>(
        `/admin/users/${encodeURIComponent(account.id)}/role`,
        { role: nextRole },
      );
      const updated = parseAdminUserResponse(payload) ?? { ...account, role: nextRole };
      updateUserRow(updated);
    } catch (error) {
      setActionError(
        getApiErrorMessage(
          error,
          `We couldn't update ${account.email || account.name}'s role. Please try again.`,
        ),
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function handleToggleBlock(account: AdminUser) {
    if (pendingAction !== null) return;

    setActionError(null);
    setPendingAction({ userId: account.id, kind: "block" });
    try {
      const payload = await api.patch<unknown>(
        `/admin/users/${encodeURIComponent(account.id)}/block`,
      );
      const updated = parseAdminUserResponse(payload) ?? {
        ...account,
        isBlocked: !account.isBlocked,
      };
      updateUserRow(updated);
    } catch (error) {
      setActionError(
        getApiErrorMessage(
          error,
          `We couldn't update ${account.email || account.name}'s access. Please try again.`,
        ),
      );
    } finally {
      setPendingAction(null);
    }
  }

  function handleUsersPageChange(page: number) {
    if (pendingAction !== null || page < 1) return;
    setActionError(null);
    setUsersPage(page);
  }

  function handleRefresh() {
    setActionError(null);
    setStatsAttempt((value) => value + 1);
    setUsersAttempt((value) => value + 1);
    setPaymentsAttempt((value) => value + 1);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-slate-200/70 bg-white">
          <div className="mx-auto max-w-7xl px-4 pt-8 pb-7 sm:px-6 sm:pt-10 sm:pb-8 lg:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
                  Admin dashboard
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                  Welcome back{firstName ? `, ${firstName}` : ""}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                  Monitor platform activity, manage user roles and access, and review
                  payments in one place.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                aria-busy={loading || undefined}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
              >
                {loading ? (
                  <Spinner className="h-4 w-4 text-slate-500" />
                ) : (
                  <RefreshIcon className="h-4 w-4" />
                )}
                {loading ? "Loading…" : "Refresh"}
              </button>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <StatsOverview
            state={currentStats}
            onRetry={() => setStatsAttempt((value) => value + 1)}
          />

          <UsersSection
            state={currentUsers}
            pendingAction={pendingAction}
            actionError={actionError}
            onRetry={() => setUsersAttempt((value) => value + 1)}
            onPageChange={handleUsersPageChange}
            onRoleChange={handleRoleChange}
            onToggleBlock={handleToggleBlock}
          />

          <PaymentsSection
            state={currentPayments}
            onRetry={() => setPaymentsAttempt((value) => value + 1)}
          />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
