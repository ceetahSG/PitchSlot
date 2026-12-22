"use client";

import Link from "next/link";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import { getDashboardPath, getInitials } from "@/lib/auth";

/** Public top navigation with auth-aware actions. */
export default function SiteHeader() {
  const { user, loading } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
            <Link
              href="/turfs"
              className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              Find a pitch
            </Link>
            <Link
              href="/register?role=owner"
              className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              List your venue
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {loading ? (
            <span
              aria-hidden="true"
              className="h-9 w-24 animate-pulse rounded-full bg-slate-200/80"
            />
          ) : user ? (
            <Link
              href={getDashboardPath(user.role)}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white pr-3.5 pl-1 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-semibold text-emerald-700">
                {getInitials(user.name)}
              </span>
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile"
        className="flex items-center gap-5 border-t border-slate-100 px-4 py-2.5 sm:px-6 md:hidden"
      >
        <Link
          href="/turfs"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
        >
          Find a pitch
        </Link>
        <Link
          href="/register?role=owner"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
        >
          List your venue
        </Link>
      </nav>
    </header>
  );
}
