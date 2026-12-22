"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import Spinner from "@/components/Spinner";
import {
  ActivityIcon,
  BarChartIcon,
  BellIcon,
  BuildingIcon,
  CalendarIcon,
  ClipboardListIcon,
  LogOutIcon,
  SearchIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABELS, getInitials, type UserRole } from "@/lib/auth";

const ROLE_CONTENT: Record<
  UserRole,
  {
    description: string;
    cards: Array<{ icon: typeof SearchIcon; title: string; description: string }>;
  }
> = {
  player: {
    description:
      "Your home base for finding pitches, booking slots, and keeping your squad on schedule.",
    cards: [
      {
        icon: SearchIcon,
        title: "Find a pitch",
        description: "Browse venues near you and compare open slots.",
      },
      {
        icon: CalendarIcon,
        title: "My bookings",
        description: "Upcoming and past games will live here.",
      },
      {
        icon: BellIcon,
        title: "Match reminders",
        description: "Get nudges before kick-off so you never miss a game.",
      },
    ],
  },
  owner: {
    description: "Manage your venue, keep every slot full, and track bookings in real time.",
    cards: [
      {
        icon: BuildingIcon,
        title: "My pitches",
        description: "Add pitches, set opening hours, and update pricing.",
      },
      {
        icon: ClipboardListIcon,
        title: "Booking requests",
        description: "Review upcoming reservations and availability.",
      },
      {
        icon: BarChartIcon,
        title: "Revenue overview",
        description: "See how your venue is performing over time.",
      },
    ],
  },
  admin: {
    description: "Oversee users, approve venues, and keep the platform running smoothly.",
    cards: [
      {
        icon: UsersIcon,
        title: "User management",
        description: "Search accounts and manage roles and access.",
      },
      {
        icon: ShieldCheckIcon,
        title: "Venue approvals",
        description: "Review new pitches before they go live.",
      },
      {
        icon: ActivityIcon,
        title: "Platform activity",
        description: "Monitor bookings and payment health.",
      },
    ],
  },
};

export default function DashboardView({ role }: { role: UserRole }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const content = ROLE_CONTENT[role];
  const firstName = user?.name.trim().split(/\s+/)[0] ?? "";

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Logo />
          <div className="flex items-center gap-3 sm:gap-4">
            {user ? (
              <div className="hidden items-center gap-2.5 sm:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-700">
                  {getInitials(user.name)}
                </span>
                <span className="text-sm">
                  <span className="block leading-4 font-medium text-slate-900">
                    {user.name}
                  </span>
                  <span className="block text-xs leading-4 text-slate-500">
                    {ROLE_LABELS[user.role]}
                  </span>
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
            >
              {loggingOut ? (
                <Spinner className="h-4 w-4 text-slate-500" />
              ) : (
                <LogOutIcon className="h-4 w-4" />
              )}
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 ring-inset">
            {ROLE_LABELS[role]} dashboard
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Welcome{firstName ? `, ${firstName}` : ""}!
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {content.description}
          </p>
          {role === "player" ? (
            <Link
              href="/turfs"
              className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              Browse pitches
            </Link>
          ) : null}
        </section>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {content.cards.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">{title}</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
