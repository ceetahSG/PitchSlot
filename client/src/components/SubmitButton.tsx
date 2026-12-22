"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import Spinner from "@/components/Spinner";
import { cn } from "@/lib/cn";

interface SubmitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  children: ReactNode;
}

export default function SubmitButton({
  loading = false,
  loadingLabel = "Please wait…",
  disabled,
  children,
  className,
  ...props
}: SubmitButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm shadow-emerald-900/20 transition hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none active:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    >
      {loading ? (
        <>
          <Spinner className="h-4 w-4" />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
