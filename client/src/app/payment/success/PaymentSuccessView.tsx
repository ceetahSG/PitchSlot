"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Spinner from "@/components/Spinner";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClipboardListIcon,
  ClockIcon,
  CreditCardIcon,
  DownloadIcon,
  PitchIcon,
  RefreshIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { ApiError, api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  formatDateLong,
  formatPrice,
  formatTimeRange,
  humanizeStatus,
} from "@/lib/format";
import { downloadBookingReceipt } from "@/lib/generateReceipt";
import {
  isConfirmedBooking,
  parseBookingConfirmation,
  type BookingConfirmation,
} from "@/lib/turfs";
import { getDashboardPath } from "@/lib/auth";

type VerifyState =
  | { key: string; status: "success"; booking: BookingConfirmation | null }
  | { key: string; status: "error"; message: string; unauthorized: boolean };

const PRIMARY_BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
const SECONDARY_BUTTON =
  "inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none";
const RECEIPT_BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-100 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none";

function DetailRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="flex items-center gap-2 text-sm text-slate-500">
        <span className="shrink-0 text-slate-400">{icon}</span>
        {label}
      </dt>
      <dd className="text-right text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

/**
 * Stripe Checkout return page. Reads `?session_id=` and calls
 * `POST /bookings/verify` to confirm the booking, then shows the receipt.
 */
export default function PaymentSuccessView() {
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const sessionId = (
    searchParams.get("session_id") ??
    searchParams.get("sessionId") ??
    ""
  ).trim();

  const [attempt, setAttempt] = useState(0);
  const requestKey = `${sessionId}#${attempt}`;
  const [verifyState, setVerifyState] = useState<VerifyState | null>(null);
  const current = verifyState?.key === requestKey ? verifyState : null;

  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();

    api
      .post<unknown>("/bookings/verify", { sessionId }, { signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setVerifyState({
          key: requestKey,
          status: "success",
          booking: parseBookingConfirmation(payload),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setVerifyState({
          key: requestKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't confirm your payment yet. If you were charged, your booking will be confirmed shortly.",
          ),
          unauthorized: error instanceof ApiError && error.status === 401,
        });
      });

    return () => controller.abort();
  }, [requestKey, sessionId]);

  const returnPath = `/payment/success?session_id=${encodeURIComponent(sessionId)}`;
  const signInHref = `/login?redirect=${encodeURIComponent(returnPath)}`;

  let content: ReactNode;

  if (!sessionId) {
    content = (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/[0.04]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <AlertCircleIcon className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          We couldn&apos;t find a payment session
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
          This page appears after a successful Stripe checkout. If you&apos;ve already paid,
          check your email for your booking confirmation, or head back to the pitch list to
          make a new booking.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link href="/turfs" className={PRIMARY_BUTTON}>
            Browse pitches
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
          <Link href="/" className={SECONDARY_BUTTON}>
            Back to home
          </Link>
        </div>
      </div>
    );
  } else if (current === null) {
    content = (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xl shadow-slate-900/[0.04]"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
          <Spinner className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
          Confirming your payment…
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          We&apos;re verifying your checkout with Stripe. Please don&apos;t close this page.
        </p>
      </div>
    );
  } else if (current.status === "error") {
    content = (
      <div
        role="alert"
        className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/[0.04]"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600 ring-1 ring-red-200">
          <AlertCircleIcon className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
          We couldn&apos;t confirm your booking
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
          {current.message}
        </p>
        <p className="mx-auto mt-3 max-w-md text-xs leading-5 text-slate-500">
          If your card was charged, please don&apos;t pay again — try refreshing in a moment
          or sign in to check your bookings.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className={PRIMARY_BUTTON}
          >
            <RefreshIcon className="h-4 w-4" />
            Try again
          </button>
          {current.unauthorized ? (
            <Link href={signInHref} className={SECONDARY_BUTTON}>
              Sign in to check bookings
            </Link>
          ) : (
            <Link href="/turfs" className={SECONDARY_BUTTON}>
              Browse pitches
            </Link>
          )}
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Reference session{" "}
          <span className="font-mono break-all text-slate-500">{sessionId}</span>
        </p>
      </div>
    );
  } else {
    const { booking } = current;
    const confirmed = !booking || isConfirmedBooking(booking.status);

    content = (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/[0.04]">
        <div
          aria-hidden="true"
          className={cn("h-1.5 w-full", confirmed ? "bg-emerald-500" : "bg-amber-400")}
        />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <span
              className={cn(
                "flex h-16 w-16 items-center justify-center rounded-full ring-8",
                confirmed
                  ? "bg-emerald-50 text-emerald-600 ring-emerald-50/70"
                  : "bg-amber-50 text-amber-600 ring-amber-50/70",
              )}
            >
              {confirmed ? (
                <CheckCircleIcon className="h-8 w-8" />
              ) : (
                <ClockIcon className="h-8 w-8" />
              )}
            </span>
            <p
              className={cn(
                "mt-6 text-xs font-semibold tracking-[0.18em] uppercase",
                confirmed ? "text-emerald-600" : "text-amber-600",
              )}
            >
              {confirmed ? "Payment successful" : "Payment received"}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {confirmed ? "You're booked!" : "We're finalizing your booking"}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              {confirmed
                ? "Your slot is locked in and your payment is confirmed. Keep this page for your records."
                : "Your payment went through and your booking is being confirmed. Refresh in a moment — you won't be charged again."}
            </p>
          </div>

          {booking ? (
            <div className="mt-7 rounded-xl border border-slate-200 bg-slate-50/60 px-4 sm:px-5">
              <dl className="divide-y divide-slate-200/80">
                {booking.turfName ? (
                  <DetailRow icon={<PitchIcon className="h-4 w-4" />} label="Pitch">
                    {booking.turfName}
                  </DetailRow>
                ) : null}
                {booking.date ? (
                  <DetailRow icon={<CalendarIcon className="h-4 w-4" />} label="Date">
                    {formatDateLong(booking.date)}
                  </DetailRow>
                ) : null}
                {booking.startTime || booking.endTime ? (
                  <DetailRow icon={<ClockIcon className="h-4 w-4" />} label="Time">
                    {formatTimeRange(booking.startTime, booking.endTime)}
                  </DetailRow>
                ) : null}
                {booking.totalAmount !== null ? (
                  <DetailRow icon={<CreditCardIcon className="h-4 w-4" />} label="Total paid">
                    {formatPrice(booking.totalAmount, booking.currency)}
                  </DetailRow>
                ) : null}
                {booking.id ? (
                  <DetailRow
                    icon={<ClipboardListIcon className="h-4 w-4" />}
                    label="Booking reference"
                  >
                    <span className="font-mono text-xs break-all sm:text-sm">{booking.id}</span>
                  </DetailRow>
                ) : null}
              </dl>
            </div>
          ) : null}

          {booking ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset",
                  confirmed
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-amber-50 text-amber-700 ring-amber-200",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    confirmed ? "bg-emerald-500" : "bg-amber-500",
                  )}
                />
                {confirmed ? "Booking confirmed" : humanizeStatus(booking.status)}
              </span>
              {booking.paymentStatus ? (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  Payment: {humanizeStatus(booking.paymentStatus)}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-center">
            {confirmed ? (
              <>
                {booking ? (
                  <button
                    type="button"
                    onClick={() =>
                      downloadBookingReceipt({
                        ...booking,
                        stripeSessionId: booking.stripeSessionId ?? sessionId,
                      })
                    }
                    className={RECEIPT_BUTTON}
                  >
                    <DownloadIcon className="h-4 w-4" />
                    Download Receipt
                  </button>
                ) : null}
                <Link href="/turfs" className={PRIMARY_BUTTON}>
                  Find another pitch
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <Link
                  href={user ? getDashboardPath(user.role) : "/"}
                  className={SECONDARY_BUTTON}
                >
                  {user ? "Go to dashboard" : "Back to home"}
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className={PRIMARY_BUTTON}
                >
                  <RefreshIcon className="h-4 w-4" />
                  Refresh status
                </button>
                <Link href="/turfs" className={SECONDARY_BUTTON}>
                  Browse pitches
                </Link>
              </>
            )}
          </div>

          {!confirmed && sessionId ? (
            <p className="mt-4 text-center text-xs text-slate-400">
              Reference session{" "}
              <span className="font-mono break-all text-slate-500">{sessionId}</span>
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:px-6 sm:py-16">
        <div className="w-full max-w-xl">{content}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
