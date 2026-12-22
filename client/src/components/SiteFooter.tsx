"use client";

import Link from "next/link";
import { Logo } from "@/components/Logo";
import RoleBasedAction from "@/components/RoleBasedAction";
import { authClient } from "@/lib/auth-client";

export default function SiteFooter() {
  const { data: session, isPending } = authClient.useSession();

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Find your pitch. Lock your slot. PitchSlot makes booking a game as easy as
            sending a text.
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm" aria-label="Footer">
          <RoleBasedAction role="player">
            <Link href="/turfs" className="text-slate-600 transition hover:text-slate-900">
              Find a pitch
            </Link>
          </RoleBasedAction>
          <RoleBasedAction role="owner">
            <Link
              href="/register?role=owner"
              className="text-slate-600 transition hover:text-slate-900"
            >
              List your venue
            </Link>
          </RoleBasedAction>
          {!isPending && !session?.user ? (
            <Link href="/login" className="text-slate-600 transition hover:text-slate-900">
              Sign in
            </Link>
          ) : null}
        </nav>
      </div>
      <div className="border-t border-slate-100">
        <div className="mx-auto max-w-7xl px-4 py-5 text-xs text-slate-400 sm:px-6 lg:px-8">
          © PitchSlot. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
