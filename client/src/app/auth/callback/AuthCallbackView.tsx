"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import FullPageLoader from "@/components/FullPageLoader";
import { LogoMark } from "@/components/Logo";
import { AlertCircleIcon, ArrowLeftIcon } from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { getSafeRedirect, resolvePostAuthPath } from "@/lib/auth";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. No changes were made to your account.",
  google: "We couldn't verify your Google account. Please try again.",
  state_mismatch: "Your Google sign-in session expired. Please try again.",
  state_not_found: "Your Google sign-in session expired. Please try again.",
  please_restart_the_process: "Your Google sign-in session expired. Please try again.",
};

function describeOAuthError(code: string): string {
  const known = OAUTH_ERROR_MESSAGES[code];
  if (known) return known;
  // Only surface short, plain-text error codes from the backend.
  if (code.length <= 120 && !code.includes("<") && !code.includes(">")) return code;
  return "Google sign-in could not be completed. Please try again.";
}

/**
 * Landing page Better Auth redirects to after Google OAuth
 * (`signIn.social({ provider: "google", callbackURL })`).
 * Waits for the session, then forwards the user to their safe `redirect`
 * target or role dashboard. OAuth failures arrive as `?error=<code>`.
 */
export default function AuthCallbackView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();

  const errorCode = searchParams.get("error");
  const redirectParam = searchParams.get("redirect");
  const safeRedirect = getSafeRedirect(redirectParam);

  const message = errorCode
    ? describeOAuthError(errorCode)
    : !loading && !user
      ? "We couldn't complete the Google sign-in. Your session may have expired — please try again."
      : null;

  useEffect(() => {
    if (errorCode || loading || !user) return;
    router.replace(resolvePostAuthPath(user.role, safeRedirect));
  }, [errorCode, loading, safeRedirect, user, router]);

  if (!message) {
    return <FullPageLoader label="Completing Google sign-in…" />;
  }

  const loginHref = safeRedirect
    ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
    : "/login";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/[0.04]">
        <div className="mb-6 flex justify-center">
          <LogoMark className="h-11 w-11" />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 ring-1 ring-red-200">
          <AlertCircleIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
          Google sign-in didn&apos;t finish
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{message}</p>
        <Link
          href={loginHref}
          className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
