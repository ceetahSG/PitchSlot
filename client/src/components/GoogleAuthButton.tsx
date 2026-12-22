"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import { cn } from "@/lib/cn";
import { GoogleIcon } from "@/components/icons";
import Spinner from "@/components/Spinner";

/**
 * Google sign-in button.
 *
 * Primary mode (NEXT_PUBLIC_GOOGLE_CLIENT_ID is set): renders the official Google
 * Identity Services button and hands the returned ID token (`credential`) to
 * `onCredential`, which is expected to POST it to `/auth/google`.
 *
 * Fallback mode (no client ID): renders a styled button that starts a server-side
 * OAuth redirect at `GET {API_URL}/auth/google?redirect_uri={origin}/auth/callback`.
 */

const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

export type GoogleButtonText = "continue_with" | "signin_with" | "signup_with";

const LABELS: Record<GoogleButtonText, string> = {
  continue_with: "Continue with Google",
  signin_with: "Sign in with Google",
  signup_with: "Sign up with Google",
};

let gisLoader: Promise<void> | null = null;

function loadGoogleIdentity(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google sign-in is only available in the browser."));
  }
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoader) return gisLoader;

  gisLoader = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );
    const script = existing ?? document.createElement("script");

    const cleanup = () => {
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    };
    const handleLoad = () => {
      cleanup();
      if (window.google?.accounts?.id) {
        resolve();
      } else {
        gisLoader = null;
        reject(new Error("Google sign-in could not be initialised."));
      }
    };
    const handleError = () => {
      cleanup();
      gisLoader = null;
      script.remove();
      reject(new Error("Could not load Google sign-in. Check your connection and try again."));
    };

    script.addEventListener("load", handleLoad);
    script.addEventListener("error", handleError);
    if (!existing) {
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return gisLoader;
}

interface GoogleAuthButtonProps {
  /** Called with the Google ID token ("credential") once the user picks an account. */
  onCredential: (credential: string) => void | Promise<void>;
  /** Shows a pending overlay and blocks new clicks (e.g. while the backend verifies the token). */
  loading?: boolean;
  disabled?: boolean;
  text?: GoogleButtonText;
  className?: string;
}

const CUSTOM_BUTTON_CLASSES =
  "inline-flex h-10 w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export default function GoogleAuthButton({
  onCredential,
  loading = false,
  disabled = false,
  text = "continue_with",
  className,
}: GoogleAuthButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let lastWidth = 0;

    loadGoogleIdentity()
      .then(() => {
        const container = containerRef.current;
        const googleId = window.google?.accounts.id;
        if (cancelled || !container || !googleId) return;

        // The official button needs a pixel width. Re-render it when the card resizes.
        const renderButton = () => {
          const target = containerRef.current;
          if (cancelled || !target) return;

          const measured = Math.floor(target.clientWidth);
          const width = Math.min(400, Math.max(200, measured || 320));
          if (width === lastWidth) return;
          lastWidth = width;

          googleId.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response) => {
              if (response?.credential) {
                void onCredentialRef.current(response.credential);
              }
            },
            ux_mode: "popup",
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          target.replaceChildren();
          googleId.renderButton(target, {
            type: "standard",
            theme: "outline",
            size: "large",
            text,
            shape: "pill",
            logo_alignment: "center",
            width,
          });
          setReady(true);
        };

        renderButton();
        observer = new ResizeObserver(renderButton);
        observer.observe(container);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setScriptError(
          error instanceof Error ? error.message : "Could not load Google sign-in.",
        );
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [text, attempt]);

  const handleRedirect = () => {
    if (loading || disabled || redirecting) return;
    setRedirecting(true);
    const callbackUrl = `${window.location.origin}/auth/callback`;
    // Full-page redirect to the API's Google OAuth endpoint (external origin).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `${API_URL}/auth/google?redirect_uri=${encodeURIComponent(callbackUrl)}`,
    );
  };

  // Fallback: server-side OAuth redirect flow when no Google client ID is configured.
  if (!GOOGLE_CLIENT_ID) {
    const pending = loading || redirecting;
    return (
      <div className={cn("w-full max-w-[400px]", className)}>
        <button
          type="button"
          onClick={handleRedirect}
          disabled={pending || disabled}
          aria-busy={pending || undefined}
          className={CUSTOM_BUTTON_CLASSES}
        >
          {pending ? (
            <Spinner className="h-4 w-4 text-emerald-600" />
          ) : (
            <GoogleIcon className="h-[18px] w-[18px]" />
          )}
          {pending ? "Redirecting to Google…" : LABELS[text]}
        </button>
      </div>
    );
  }

  const busy = loading || disabled;

  return (
    <div className={cn("w-full max-w-[400px]", className)}>
      {scriptError ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setScriptError(null);
              setReady(false);
              setAttempt((value) => value + 1);
            }}
            disabled={busy}
            className={CUSTOM_BUTTON_CLASSES}
          >
            <GoogleIcon className="h-[18px] w-[18px]" />
            Try Google sign-in again
          </button>
          <p className="text-center text-xs leading-5 text-slate-500">{scriptError}</p>
        </div>
      ) : (
        <div className="relative h-10 w-full">
          <div
            ref={containerRef}
            className={cn(
              "flex h-10 w-full justify-center overflow-hidden rounded-full transition-opacity",
              busy && "pointer-events-none opacity-50",
            )}
          />
          {loading || !ready ? (
            <div
              role="status"
              className={cn(
                "absolute inset-0 flex items-center justify-center gap-2 rounded-full border bg-white text-sm font-medium",
                loading
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  : "border-slate-200 text-slate-600",
              )}
            >
              <Spinner
                className={cn("h-4 w-4", loading ? "text-emerald-600" : "text-slate-400")}
              />
              {loading ? "Signing in with Google…" : "Loading Google sign-in…"}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
