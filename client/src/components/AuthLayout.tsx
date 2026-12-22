import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { CalendarIcon, ShieldCheckIcon, ZapIcon } from "@/components/icons";

const HIGHLIGHTS = [
  {
    icon: CalendarIcon,
    title: "Real-time availability",
    description: "See every open slot across nearby pitches before you leave the house.",
  },
  {
    icon: ZapIcon,
    title: "Book in seconds",
    description: "Pick a slot, pay securely, and lock in your game without the back-and-forth.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Built for every role",
    description: "Tailored dashboards for players, venue owners, and admins.",
  },
];

interface AuthLayoutProps {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  /** Optional line rendered below the card (e.g. a link to the other auth page). */
  footer?: ReactNode;
}

export default function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Brand / marketing panel */}
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[46%] lg:shrink-0 lg:flex-col lg:justify-between lg:p-10 xl:w-1/2 xl:p-14">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-950"
        />
        <div
          aria-hidden="true"
          className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-emerald-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -right-16 -bottom-32 h-[28rem] w-[28rem] rounded-full bg-teal-400/15 blur-3xl"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 600 800"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full text-white/[0.06]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="150" y="80" width="300" height="640" rx="8" />
          <path d="M150 400h300" />
          <circle cx="300" cy="400" r="70" />
          <circle cx="300" cy="400" r="4" fill="currentColor" />
          <rect x="225" y="80" width="150" height="90" />
          <rect x="225" y="630" width="150" height="90" />
          <rect x="262" y="80" width="76" height="36" />
          <rect x="262" y="684" width="76" height="36" />
        </svg>

        <div className="relative z-10">
          <Logo dark />
        </div>

        <div className="relative z-10 my-8 max-w-lg">
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-300/90 uppercase">
            Your match day, sorted
          </p>
          <h2 className="mt-4 text-4xl leading-[1.15] font-semibold tracking-tight text-white xl:text-[2.75rem]">
            Book the pitch. <span className="text-emerald-300">Bring the squad.</span>
          </h2>
          <p className="mt-5 text-base leading-7 text-slate-300">
            PitchSlot connects players with the best pitches in town, and gives venue owners
            the tools to keep every slot full.
          </p>
          <ul className="mt-9 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title: highlightTitle, description }) => (
              <li key={highlightTitle} className="flex gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300 ring-1 ring-white/15 ring-inset">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{highlightTitle}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-400">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          © PitchSlot. All rights reserved.
        </p>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-1 flex-col">
        <header className="flex items-center justify-between px-5 pt-6 sm:px-10 lg:hidden">
          <Logo />
          <Link
            href="/"
            className="rounded-lg text-sm font-medium text-slate-500 transition hover:text-slate-900"
          >
            Back to home
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 sm:py-12">
          <div className="w-full max-w-md">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/[0.04] sm:p-8">
              <div className="mb-7">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm leading-6 text-slate-500">{subtitle}</p>
              </div>
              {children}
            </div>
            {footer ? (
              <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
