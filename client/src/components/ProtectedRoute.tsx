"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import FullPageLoader from "@/components/FullPageLoader";
import { ShieldIcon } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import {
  ROLE_LABELS,
  getDashboardPath,
  normalizeRole,
  normalizeUser,
  type User,
  type UserRole,
} from "@/lib/auth";

interface ProtectedRouteProps {
  children: ReactNode;
  /** Roles allowed to view this page. Omit to allow any authenticated user. */
  allowedRoles?: readonly UserRole[];
}

/**
 * Guards a client subtree using the Better Auth session:
 * - while the session is loading: shows a full-page loader
 * - unauthenticated: redirects to `/login?redirect=<current path>`
 * - authenticated but wrong role: shows an access-denied screen
 */
export default function ProtectedRoute(props: ProtectedRouteProps) {
  return (
    <Suspense fallback={<FullPageLoader label="Checking your session…" />}>
      <ProtectedRouteContent {...props} />
    </Suspense>
  );
}

function ProtectedRouteContent({ children, allowedRoles }: ProtectedRouteProps) {
  const { data: session, isPending } = authClient.useSession();
  const router = useRouter();
  const pathname = usePathname();

  const user = session?.user ? normalizeUser(session.user) : null;
  const allowed = allowedRoles?.length
    ? allowedRoles.map((role) => normalizeRole(role))
    : null;
  const unauthenticated = !isPending && !user;

  useEffect(() => {
    if (!unauthenticated) return;
    const search = window.location.search;
    const currentPath = `${pathname || "/"}${search}`;
    router.replace(`/login?redirect=${encodeURIComponent(currentPath)}`);
  }, [unauthenticated, pathname, router]);

  if (isPending) {
    return <FullPageLoader label="Checking your session…" />;
  }

  if (!user) {
    return <FullPageLoader label="Redirecting to sign in…" />;
  }

  if (allowed && !allowed.includes(user.role)) {
    return <AccessDenied user={user} allowed={allowed} />;
  }

  return <>{children}</>;
}

function AccessDenied({ user, allowed }: { user: User; allowed: UserRole[] }) {
  const roleList = allowed
    .map((role) => ROLE_LABELS[role]?.toLowerCase() ?? role)
    .join(" or ");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/[0.04]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <ShieldIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
          You don&apos;t have access to this page
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          This area is only available to {roleList} accounts. You&apos;re signed in as{" "}
          <span className="font-medium text-slate-700">{user.email}</span> (
          {ROLE_LABELS[user.role].toLowerCase()}).
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href={getDashboardPath(user.role)}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Go to my dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
