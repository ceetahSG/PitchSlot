import Link from "next/link";
import {
  ArrowRightIcon,
  MapPinIcon,
  PitchIcon,
  StarIcon,
  UsersIcon,
} from "@/components/icons";
import { formatPrice } from "@/lib/format";
import type { Turf } from "@/lib/turfs";

/** Presentational card for a turf in the public listing. */
export default function TurfCard({ turf }: { turf: Turf }) {
  const image = turf.images[0];

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg hover:shadow-slate-900/[0.06]">
      <Link
        href={`/turfs/${encodeURIComponent(turf.id)}`}
        aria-label={`View ${turf.name} and book a slot`}
        className="absolute inset-0 z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      />

      <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- turf images come from arbitrary API hosts
          <img
            src={image}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 via-emerald-100 to-teal-100 text-emerald-600/70">
            <PitchIcon className="h-12 w-12" />
          </div>
        )}

        {turf.rating !== null ? (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur">
            <StarIcon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {turf.rating.toFixed(1)}
            {turf.reviewCount !== null ? (
              <span className="font-normal text-slate-400">({turf.reviewCount})</span>
            ) : null}
          </span>
        ) : null}

        {turf.surface ? (
          <span className="absolute bottom-3 left-3 inline-flex items-center rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            {turf.surface}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-base font-semibold tracking-tight text-slate-900 transition group-hover:text-emerald-700">
          {turf.name}
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
          <MapPinIcon className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="truncate">{turf.location}</span>
        </p>

        {turf.capacity !== null ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <UsersIcon className="h-3.5 w-3.5 text-slate-400" />
            Up to {turf.capacity} players
          </p>
        ) : null}

        <div className="mt-auto">
          <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-slate-900">
              <span className="text-lg font-bold tracking-tight">
                {formatPrice(turf.pricePerHour, turf.currency)}
              </span>
              <span className="text-sm text-slate-500"> / hour</span>
            </p>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-600 transition group-hover:gap-1.5 group-hover:text-emerald-700">
              View slots
              <ArrowRightIcon className="h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Loading placeholder that mirrors the TurfCard layout. */
export function TurfCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="aspect-[16/10] animate-pulse bg-slate-200/70" />
      <div className="p-5">
        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
        <div className="mt-3 h-3.5 w-1/2 animate-pulse rounded bg-slate-200/60" />
        <div className="mt-3 h-3.5 w-1/3 animate-pulse rounded bg-slate-200/60" />
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <div className="h-5 w-20 animate-pulse rounded bg-slate-200/80" />
          <div className="h-4 w-16 animate-pulse rounded bg-slate-200/60" />
        </div>
      </div>
    </div>
  );
}
