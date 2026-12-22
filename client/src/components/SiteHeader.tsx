"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import {
  BarChartIcon,
  ChevronDownIcon,
  LogOutIcon,
  UserIcon,
} from "@/components/icons";
import { getDashboardPath, normalizeUser } from "@/lib/auth";
import { authClient } from "@/lib/auth-client";

const MENU_ITEM_CLASS =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** Public top navigation with auth-aware actions. */
export default function SiteHeader() {
  const { data: session, isPending, refetch } = authClient.useSession();
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const user = session?.user ?? null;
  const account = user ? normalizeUser(user) : null;
  const showFindPitch =
    !isPending && (!user || account?.role === "player");
  const showListVenue =
    !isPending && (!user || account?.role === "owner");

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  async function handleLogout() {
    setIsOpen(false);
    try {
      await authClient.signOut();
    } catch {
      // Still send the user to sign in if the session has already expired.
    }
    try {
      await refetch();
    } catch {
      // Ignore refresh errors; the login page re-checks the session.
    }
    router.replace("/login");
    router.refresh();
  }

  const rawAvatarUrl =
    typeof user?.image === "string" && user.image.trim() ? user.image : null;
  const avatarUrl =
    rawAvatarUrl && rawAvatarUrl !== failedAvatarUrl ? rawAvatarUrl : null;
  const displayName = user?.name?.trim() || account?.name || "Account";
  const firstLetter = Array.from(displayName)[0]?.toUpperCase() ?? "U";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Logo />
          {showFindPitch || showListVenue ? (
            <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
              {showFindPitch ? (
                <Link
                  href="/turfs"
                  className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
                >
                  Find a pitch
                </Link>
              ) : null}
              {showListVenue ? (
                <Link
                  href="/register?role=owner"
                  className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
                >
                  List your venue
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {isPending ? (
            <span
              aria-hidden="true"
              className="h-9 w-24 animate-pulse rounded-full bg-slate-200/80"
            />
          ) : user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-controls="account-menu"
                title={displayName}
                className="inline-flex h-9 max-w-[15rem] items-center gap-2 rounded-full border border-slate-200 bg-white pr-2.5 pl-1 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- profile images come from external OAuth providers
                  <img
                    src={avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                    className="h-7 w-7 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-semibold text-emerald-700"
                  >
                    {firstLetter}
                  </span>
                )}
                <span className="max-w-[8.5rem] truncate sm:max-w-[12rem]">
                  {displayName}
                </span>
                <ChevronDownIcon
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen ? (
                <div
                  id="account-menu"
                  role="menu"
                  aria-label="Account menu"
                  className="absolute top-full right-0 z-50 mt-2 w-56 origin-top-right overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/10"
                >
                  <Link
                    href={getDashboardPath(account?.role)}
                    role="menuitem"
                    onClick={() => setIsOpen(false)}
                    className={`${MENU_ITEM_CLASS} text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:bg-slate-50 focus-visible:ring-emerald-500`}
                  >
                    <BarChartIcon className="h-4 w-4 text-slate-400" />
                    Dashboard
                  </Link>
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setIsOpen(false)}
                    className={`${MENU_ITEM_CLASS} text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:bg-slate-50 focus-visible:ring-emerald-500`}
                  >
                    <UserIcon className="h-4 w-4 text-slate-400" />
                    Profile
                  </Link>
                  <div className="my-1 h-px bg-slate-100" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className={`${MENU_ITEM_CLASS} text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:ring-rose-500`}
                  >
                    <LogOutIcon className="h-4 w-4 text-rose-500" />
                    Logout
                  </button>
                </div>
              ) : null}
            </div>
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

      {showFindPitch || showListVenue ? (
        <nav
          aria-label="Mobile"
          className="flex items-center gap-5 border-t border-slate-100 px-4 py-2.5 sm:px-6 md:hidden"
        >
          {showFindPitch ? (
            <Link
              href="/turfs"
              className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              Find a pitch
            </Link>
          ) : null}
          {showListVenue ? (
            <Link
              href="/register?role=owner"
              className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              List your venue
            </Link>
          ) : null}
        </nav>
      ) : null}
    </header>
  );
}
