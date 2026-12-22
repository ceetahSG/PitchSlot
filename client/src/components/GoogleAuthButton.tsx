"use client";

import { useState } from "react";
import { GoogleIcon } from "@/components/icons";
import Spinner from "@/components/Spinner";
import { authClient } from "@/lib/auth-client";
import { buildOAuthCallbackUrl, getAuthErrorMessage } from "@/lib/auth";
import { cn } from "@/lib/cn";

export type GoogleButtonText = "continue_with" | "signin_with" | "signup_with";

const LABELS: Record<GoogleButtonText, string> = {
  continue_with: "Continue with Google",
  signin_with: "Sign in with Google",
  signup_with: "Sign up with Google",
};

interface GoogleAuthButtonProps {
  /** Internal path to return to after OAuth (e.g. the `?redirect=` param). */
  redirectTo?: string | null;
  text?: GoogleButtonText;
  disabled?: boolean;
  className?: string;
}

/**
 * Starts Better Auth's Google OAuth flow via
 * `authClient.signIn.social({ provider: "google", callbackURL })`.
 * The browser is redirected to Google and returns through `/auth/callback`.
 */
export default function GoogleAuthButton({
  redirectTo,
  text = "continue_with",
  disabled = false,
  className,
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = loading || disabled;

  async function handleGoogleSignIn() {
    if (busy) return;
    setError(null);
    setLoading(true);
    try {
      const origin = window.location.origin;
      const callbackURL = buildOAuthCallbackUrl(origin, redirectTo);
      const { error: authError } = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        // Send OAuth failures back to the client callback page too; it keeps
        // the `redirect` query string and renders a friendly error state.
        errorCallbackURL: callbackURL,
      });
      if (authError) {
        setError(getAuthErrorMessage(authError, "Google sign-in failed. Please try again."));
        setLoading(false);
      }
      // On success the Better Auth client redirects the browser to Google; keep the busy state.
    } catch (err) {
      setError(getAuthErrorMessage(err, "Google sign-in failed. Please try again."));
      setLoading(false);
    }
  }

  return (
    <div className={cn("w-full max-w-[400px]", className)}>
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={busy}
        aria-busy={loading || undefined}
        className="inline-flex h-10 w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <Spinner className="h-4 w-4 text-emerald-600" />
        ) : (
          <GoogleIcon className="h-[18px] w-[18px]" />
        )}
        {loading ? "Redirecting to Google…" : LABELS[text]}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-center text-xs leading-5 text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
