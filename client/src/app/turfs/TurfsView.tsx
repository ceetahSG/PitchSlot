"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Spinner from "@/components/Spinner";
import TurfCard, { TurfCardSkeleton } from "@/components/TurfCard";
import {
  AlertCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  SearchXIcon,
} from "@/components/icons";
import { api, getApiErrorMessage, isAbortError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  TURF_SORT_OPTIONS,
  buildTurfsSearchParams,
  parseTurfListResponse,
  parseTurfsQuery,
  type Pagination as PaginationInfo,
  type TurfListResult,
  type TurfQuery,
  type TurfSort,
} from "@/lib/turfs";

/** Wait for typing to pause before querying the server / rewriting the URL. */
const DEBOUNCE_MS = 350;

const FIELD_LABEL =
  "mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase";
const FIELD_INPUT =
  "h-11 w-full rounded-xl border border-slate-200 bg-white text-sm text-slate-900 shadow-sm shadow-slate-900/[0.03] transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:outline-none";
const NUMBER_INPUT =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

/** Raw text values of the filter controls (kept as strings so inputs stay fully controlled). */
interface FilterForm {
  search: string;
  location: string;
  minPrice: string;
  maxPrice: string;
  sort: TurfSort;
  page: number;
}

const EMPTY_FILTER_FORM: FilterForm = {
  search: "",
  location: "",
  minPrice: "",
  maxPrice: "",
  sort: "",
  page: 1,
};

type ListResult =
  | { requestKey: string; status: "success"; data: TurfListResult }
  | { requestKey: string; status: "error"; message: string };

function parsePriceInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function formFromQuery(query: TurfQuery): FilterForm {
  return {
    search: query.search,
    location: query.location,
    minPrice: query.minPrice !== null ? String(query.minPrice) : "",
    maxPrice: query.maxPrice !== null ? String(query.maxPrice) : "",
    sort: query.sort,
    page: query.page,
  };
}

function queryFromForm(form: FilterForm): TurfQuery {
  return {
    search: form.search.trim(),
    location: form.location.trim(),
    minPrice: parsePriceInput(form.minPrice),
    maxPrice: parsePriceInput(form.maxPrice),
    sort: form.sort,
    page: Math.max(1, Math.floor(form.page)),
  };
}

function queriesEqual(a: TurfQuery, b: TurfQuery): boolean {
  return (
    a.search === b.search &&
    a.location === b.location &&
    a.minPrice === b.minPrice &&
    a.maxPrice === b.maxPrice &&
    a.sort === b.sort &&
    a.page === b.page
  );
}

/** Shareable URL for a query; defaults are omitted to keep links clean. */
function turfsHref(query: TurfQuery): string {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.location) params.set("location", query.location);
  if (query.minPrice !== null) params.set("minPrice", String(query.minPrice));
  if (query.maxPrice !== null) params.set("maxPrice", String(query.maxPrice));
  if (query.sort) params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  const search = params.toString();
  return search ? `/turfs?${search}` : "/turfs";
}

function getPageItems(
  current: number,
  total: number,
): Array<number | "start-ellipsis" | "end-ellipsis"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const items: Array<number | "start-ellipsis" | "end-ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("start-ellipsis");
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < total - 1) items.push("end-ellipsis");
  items.push(total);
  return items;
}

const PAGE_BUTTON =
  "inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-2.5 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

function Pagination({
  pagination,
  disabled,
  onChange,
}: {
  pagination: PaginationInfo;
  disabled?: boolean;
  onChange: (page: number) => void;
}) {
  const { page, totalPages } = pagination;
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-1.5 sm:gap-2">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={disabled || page <= 1}
        aria-label="Previous page"
        className={cn(PAGE_BUTTON, "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
      >
        <ChevronLeftIcon className="h-4 w-4" />
        <span className="hidden sm:inline">Previous</span>
      </button>

      <span className="px-2 text-sm text-slate-500 sm:hidden">
        Page {page} of {totalPages}
      </span>

      <div className="hidden items-center gap-1.5 sm:flex">
        {getPageItems(page, totalPages).map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              onClick={() => onChange(item)}
              disabled={disabled}
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
              className={cn(
                PAGE_BUTTON,
                "px-0",
                item === page
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {item}
            </button>
          ) : (
            <span
              key={item}
              aria-hidden="true"
              className="inline-flex h-9 w-6 items-center justify-center text-sm text-slate-400"
            >
              …
            </span>
          ),
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={disabled || page >= totalPages}
        aria-label="Next page"
        className={cn(PAGE_BUTTON, "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRightIcon className="h-4 w-4" />
      </button>
    </nav>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-14 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertCircleIcon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-slate-900">We couldn&apos;t load pitches</h3>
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

function EmptyState({
  hasActiveFilters,
  onClear,
}: {
  hasActiveFilters: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <SearchXIcon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-slate-900">No pitches found</h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
        {hasActiveFilters
          ? "Try widening your search, changing the location, or adjusting the price range."
          : "There are no pitches listed yet. Check back soon — new venues are added regularly."}
      </p>
      {hasActiveFilters ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Clear filters
        </button>
      ) : null}
    </div>
  );
}

export default function TurfsView() {
  const searchParams = useSearchParams();

  // The URL is read once on mount; afterwards local state drives fetching and is mirrored back to the URL.
  const [form, setForm] = useState<FilterForm>(() =>
    formFromQuery(parseTurfsQuery(new URLSearchParams(searchParams.toString()))),
  );
  const [appliedQuery, setAppliedQuery] = useState<TurfQuery>(() => queryFromForm(form));
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  const draftQuery = queryFromForm(form);
  const hasActiveFilters = Boolean(
    draftQuery.search ||
      draftQuery.location ||
      draftQuery.minPrice !== null ||
      draftQuery.maxPrice !== null ||
      draftQuery.sort,
  );

  const commitQuery = useCallback((nextQuery: TurfQuery) => {
    setAppliedQuery((previous) => (queriesEqual(previous, nextQuery) ? previous : nextQuery));
  }, []);

  const syncUrl = useCallback((nextQuery: TurfQuery) => {
    const href = turfsHref(nextQuery);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== href) window.history.replaceState(null, "", href);
  }, []);

  // Debounce text filters: after the user pauses, query the server and mirror state into the URL.
  useEffect(() => {
    const timer = setTimeout(() => {
      const nextQuery = queryFromForm(form);
      commitQuery(nextQuery);
      syncUrl(nextQuery);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [form, commitQuery, syncUrl]);

  // Browser back/forward: restore filters from the URL (Next keeps useSearchParams in sync too).
  useEffect(() => {
    const handlePopState = () => {
      const nextQuery = parseTurfsQuery(new URLSearchParams(window.location.search));
      setForm(formFromQuery(nextQuery));
      commitQuery(nextQuery);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [commitQuery]);

  // Server-side search / filter / sort / pagination request.
  const requestParams = useMemo(
    () => buildTurfsSearchParams(appliedQuery).toString(),
    [appliedQuery],
  );
  const requestKey = `${requestParams}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();

    api
      .get<unknown>(`/turfs?${requestParams}`, { signal: controller.signal, auth: false })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setResult({
          requestKey,
          status: "success",
          data: parseTurfListResponse(payload, appliedQuery),
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setResult({
          requestKey,
          status: "error",
          message: getApiErrorMessage(
            error,
            "We couldn't load pitches right now. Please try again.",
          ),
        });
      });

    return () => controller.abort();
  }, [requestKey, requestParams, appliedQuery]);

  // Derived request state (no synchronous setState needed when the query changes).
  const current = result?.requestKey === requestKey ? result : null;
  const isLoading = current === null;
  const errorMessage = current?.status === "error" ? current.message : null;
  const data = current?.status === "success" ? current.data : null;
  // Keep showing the previous results (dimmed) while the next page/filter loads.
  const staleData = data ?? (result?.status === "success" ? result.data : null);
  const isRefreshing = isLoading && staleData !== null;
  const pagination = staleData?.pagination ?? null;
  const turfs = staleData?.turfs ?? [];

  const applyImmediately = useCallback(
    (nextForm: FilterForm) => {
      setForm(nextForm);
      const nextQuery = queryFromForm(nextForm);
      commitQuery(nextQuery);
      syncUrl(nextQuery);
    },
    [commitQuery, syncUrl],
  );

  function updateField(patch: Partial<FilterForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyImmediately(form);
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1) return;
    if (nextPage === appliedQuery.page && nextPage === form.page) return;
    applyImmediately({ ...form, page: nextPage });
    resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleClearFilters() {
    if (!hasActiveFilters && form.page === 1) return;
    applyImmediately({ ...EMPTY_FILTER_FORM });
    resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  let summary = "Finding pitches…";
  if (errorMessage && !staleData) {
    summary = "Couldn't load pitches";
  } else if (pagination) {
    if (pagination.total === 0) {
      summary = "No pitches found";
    } else {
      const from = (pagination.page - 1) * pagination.limit + 1;
      const to = Math.min(pagination.page * pagination.limit, pagination.total);
      summary = `Showing ${from}–${to} of ${pagination.total} ${
        pagination.total === 1 ? "pitch" : "pitches"
      }`;
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-slate-200/70 bg-white">
          <div className="mx-auto max-w-7xl px-4 pt-8 pb-7 sm:px-6 sm:pt-10 sm:pb-8 lg:px-8">
            <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
              Find a pitch
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
              Book your next game
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
              Search pitches by name or area, narrow results by price, and lock in an open slot
              in minutes.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <form
            onSubmit={handleSubmit}
            role="search"
            aria-label="Filter pitches"
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
              <div className="col-span-2 lg:col-span-4">
                <label htmlFor="turf-search" className={FIELD_LABEL}>
                  Search
                </label>
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    id="turf-search"
                    type="search"
                    enterKeyHint="search"
                    placeholder="Pitch name, area, or facility"
                    value={form.search}
                    onChange={(event) =>
                      updateField({ search: event.target.value, page: 1 })
                    }
                    className={cn(
                      FIELD_INPUT,
                      "pr-3.5 pl-10 [&::-webkit-search-cancel-button]:appearance-none",
                    )}
                  />
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 lg:col-span-2">
                <label htmlFor="turf-location" className={FIELD_LABEL}>
                  Location
                </label>
                <div className="relative">
                  <MapPinIcon className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    id="turf-location"
                    type="text"
                    placeholder="City or area"
                    value={form.location}
                    onChange={(event) =>
                      updateField({ location: event.target.value, page: 1 })
                    }
                    className={cn(FIELD_INPUT, "pr-3.5 pl-10")}
                  />
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 lg:col-span-3">
                <span className={FIELD_LABEL}>Price per hour</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="Min"
                    aria-label="Minimum price per hour"
                    value={form.minPrice}
                    onChange={(event) =>
                      updateField({ minPrice: event.target.value, page: 1 })
                    }
                    className={cn(FIELD_INPUT, NUMBER_INPUT, "px-3.5")}
                  />
                  <span aria-hidden="true" className="text-slate-300">
                    –
                  </span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="Max"
                    aria-label="Maximum price per hour"
                    value={form.maxPrice}
                    onChange={(event) =>
                      updateField({ maxPrice: event.target.value, page: 1 })
                    }
                    className={cn(FIELD_INPUT, NUMBER_INPUT, "px-3.5")}
                  />
                </div>
              </div>

              <div className="col-span-2 sm:col-span-2 lg:col-span-3">
                <label htmlFor="turf-sort" className={FIELD_LABEL}>
                  Sort by
                </label>
                <div className="relative">
                  <select
                    id="turf-sort"
                    value={form.sort}
                    onChange={(event) =>
                      applyImmediately({
                        ...form,
                        sort: event.target.value as TurfSort,
                        page: 1,
                      })
                    }
                    className={cn(
                      FIELD_INPUT,
                      "cursor-pointer appearance-none pr-9 pl-3.5",
                    )}
                  >
                    {TURF_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            {hasActiveFilters ? (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg text-sm font-medium text-emerald-700 transition hover:text-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  Clear filters
                </button>
              </div>
            ) : null}
          </form>

          <div ref={resultsTopRef} className="mt-7 scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <h2 className="text-sm text-slate-600" aria-live="polite">
                {summary}
              </h2>
              {isRefreshing ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <Spinner className="h-3.5 w-3.5" />
                  Updating results…
                </span>
              ) : null}
            </div>

            <div className="mt-4">
              {errorMessage ? (
                <ErrorState
                  message={errorMessage}
                  onRetry={() => setAttempt((value) => value + 1)}
                />
              ) : !staleData ? (
                <>
                  <span role="status" className="sr-only">
                    Loading pitches…
                  </span>
                  <div
                    aria-hidden="true"
                    className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {Array.from({ length: 6 }, (_, index) => (
                      <TurfCardSkeleton key={index} />
                    ))}
                  </div>
                </>
              ) : turfs.length === 0 ? (
                <EmptyState hasActiveFilters={hasActiveFilters} onClear={handleClearFilters} />
              ) : (
                <>
                  <div
                    aria-busy={isRefreshing || undefined}
                    className={cn(
                      "grid gap-5 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3",
                      isRefreshing && "pointer-events-none opacity-60",
                    )}
                  >
                    {turfs.map((turf) => (
                      <TurfCard key={turf.id} turf={turf} />
                    ))}
                  </div>
                  {pagination ? (
                    <Pagination
                      pagination={pagination}
                      disabled={isLoading}
                      onChange={handlePageChange}
                    />
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
