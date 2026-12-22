import Link from "next/link";
import RoleBasedAction from "@/components/RoleBasedAction";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import {
  ArrowRightIcon,
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  MapPinIcon,
  SearchIcon,
  ShieldCheckIcon,
  StarIcon,
  ZapIcon,
} from "@/components/icons";

const FEATURES = [
  {
    icon: SearchIcon,
    title: "Find the right pitch",
    description:
      "Search by name, area, or city, filter by price, and sort by rating to find a venue that fits your squad.",
  },
  {
    icon: CalendarIcon,
    title: "See real availability",
    description:
      "Open slots for the next two weeks are shown up front, so you always know which kick-off times are free.",
  },
  {
    icon: CreditCardIcon,
    title: "Pay securely in seconds",
    description:
      "Lock your slot with a secure Stripe checkout. No phone calls, no back-and-forth, no holding deposits.",
  },
];

const STEPS = [
  {
    title: "Search nearby pitches",
    description:
      "Browse pitches by location and price, and compare surfaces, capacity, and ratings at a glance.",
  },
  {
    title: "Pick a date and slot",
    description:
      "Choose a day that works for everyone and select from the open time slots for that pitch.",
  },
  {
    title: "Pay and play",
    description:
      "Complete checkout with Stripe and get an instant booking confirmation. All that's left is the game.",
  },
];

function HeroPreview() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-full max-w-md select-none lg:max-w-none"
    >
      <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-emerald-400/25 to-teal-400/5 blur-2xl" />

      <div className="relative rounded-3xl border border-white/10 bg-white p-5 shadow-2xl shadow-emerald-950/50 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-emerald-600 uppercase">
              Riverside Arena
            </p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
              Evening 5-a-side
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
              <MapPinIcon className="h-3.5 w-3.5" />
              Riverside · Floodlit
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 ring-inset">
            <StarIcon className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            4.9
          </span>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2">
          {[
            { weekday: "Fri", day: "12" },
            { weekday: "Sat", day: "13", active: true },
            { weekday: "Sun", day: "14" },
            { weekday: "Mon", day: "15" },
          ].map((date) => (
            <div
              key={date.day}
              className={
                date.active
                  ? "flex flex-col items-center rounded-xl border border-emerald-600 bg-emerald-600 px-2 py-2 text-white shadow-sm"
                  : "flex flex-col items-center rounded-xl border border-slate-200 bg-white px-2 py-2 text-slate-600"
              }
            >
              <span
                className={
                  date.active
                    ? "text-[10px] font-medium tracking-wide text-emerald-100 uppercase"
                    : "text-[10px] font-medium tracking-wide text-slate-400 uppercase"
                }
              >
                {date.weekday}
              </span>
              <span className="mt-0.5 text-sm font-semibold">{date.day}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-center">
            <p className="text-xs font-semibold text-slate-700 tabular-nums">5:00 – 6:00 PM</p>
            <p className="mt-0.5 text-[10px] font-medium text-emerald-700">Available</p>
          </div>
          <div className="rounded-xl border border-emerald-600 bg-emerald-600 px-2.5 py-2.5 text-center shadow-sm">
            <p className="text-xs font-semibold text-white tabular-nums">6:00 – 7:00 PM</p>
            <p className="mt-0.5 text-[10px] font-medium text-emerald-100">Selected</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-2.5 text-center">
            <p className="text-xs font-semibold text-slate-400 tabular-nums">7:00 – 8:00 PM</p>
            <p className="mt-0.5 text-[10px] font-medium text-slate-400">Booked</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-center">
            <p className="text-xs font-semibold text-slate-700 tabular-nums">8:00 – 9:00 PM</p>
            <p className="mt-0.5 text-[10px] font-medium text-emerald-700">Available</p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-[11px] text-slate-400">Total</p>
            <p className="text-lg font-bold tracking-tight text-slate-900">
              $60 <span className="text-xs font-normal text-slate-500">/ hour</span>
            </p>
          </div>
          <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm">
            <CreditCardIcon className="h-4 w-4" />
            Book &amp; Pay
          </span>
        </div>
      </div>

      <div className="absolute -right-3 -bottom-5 flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl shadow-emerald-950/30 sm:-right-6">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircleIcon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold text-slate-900">Booking confirmed</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
            <ClockIcon className="h-3 w-3" />
            Sat · 6:00 – 7:00 PM
          </p>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-slate-950">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-950"
          />
          <div
            aria-hidden="true"
            className="absolute -top-32 -left-24 h-[28rem] w-[28rem] rounded-full bg-emerald-500/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="absolute -right-24 -bottom-40 h-[30rem] w-[30rem] rounded-full bg-teal-400/10 blur-3xl"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 800 600"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-y-0 right-0 hidden h-full w-2/3 text-white/[0.05] lg:block"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="220" y="40" width="360" height="520" rx="8" />
            <path d="M220 300h360" />
            <circle cx="400" cy="300" r="70" />
            <circle cx="400" cy="300" r="4" fill="currentColor" />
            <rect x="310" y="40" width="180" height="80" />
            <rect x="310" y="480" width="180" height="80" />
          </svg>

          <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:px-8 lg:py-28">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-200">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Your match day, sorted
              </span>
              <h1 className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Find your pitch.{" "}
                <span className="bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent">
                  Lock your slot.
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
                PitchSlot shows you every open time at great pitches near you. Pick a slot, pay
                securely with Stripe, and get back to the game — no calls, no waiting.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <RoleBasedAction role="player">
                  <Link
                    href="/turfs"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 focus-visible:outline-none"
                  >
                    Find a pitch
                    <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </RoleBasedAction>
                <RoleBasedAction role="owner">
                  <Link
                    href="/register?role=owner"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 focus-visible:outline-none"
                  >
                    <BuildingIcon className="h-4 w-4" />
                    List your venue
                  </Link>
                </RoleBasedAction>
              </div>
              <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-slate-300">
                <li className="inline-flex items-center gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-400" />
                  Live slot availability
                </li>
                <li className="inline-flex items-center gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-400" />
                  Secure Stripe checkout
                </li>
                <li className="inline-flex items-center gap-2">
                  <CheckIcon className="h-4 w-4 text-emerald-400" />
                  Instant confirmation
                </li>
              </ul>
            </div>

            <HeroPreview />
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
              Why PitchSlot
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Everything you need for match day
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500 sm:text-base">
              From finding a free hour to getting your whole squad on the pitch, PitchSlot keeps
              booking simple.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg hover:shadow-slate-900/[0.06]"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 ring-inset">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-slate-900">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start lg:gap-16">
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
                  How it works
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                  From search to kick-off in three steps
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-500 sm:text-base">
                  No phone tag with venue managers and no spreadsheets. Just pick a pitch, choose
                  a time, and play.
                </p>
                <Link
                  href="/turfs"
                  className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  Browse pitches
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </div>

              <ol className="space-y-4">
                {STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white shadow-sm">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold tracking-tight text-slate-900">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-500">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Owner CTA */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-slate-900 px-6 py-10 shadow-xl shadow-emerald-900/20 sm:px-10 sm:py-12 lg:px-14">
            <div
              aria-hidden="true"
              className="absolute -top-24 -right-16 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl"
            />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-emerald-200 uppercase">
                  <ZapIcon className="h-3.5 w-3.5" />
                  For venue owners
                </p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Run a venue? Keep every slot full.
                </h2>
                <p className="mt-3 text-sm leading-6 text-emerald-50/80 sm:text-base">
                  List your pitches, publish your availability, and let players book and pay
                  online. You focus on the turf — PitchSlot handles the scheduling.
                </p>
                <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-emerald-50/90">
                  <li className="inline-flex items-center gap-2">
                    <ShieldCheckIcon className="h-4 w-4 text-emerald-300" />
                    Secure online payments
                  </li>
                  <li className="inline-flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-emerald-300" />
                    Centralised booking calendar
                  </li>
                </ul>
              </div>
              <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <RoleBasedAction role="owner">
                  <Link
                    href="/register?role=owner"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-800 focus-visible:outline-none"
                  >
                    List your venue
                    <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </RoleBasedAction>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-800 focus-visible:outline-none"
                >
                  Owner sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
