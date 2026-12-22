import Link from "next/link";
import { cn } from "@/lib/cn";

/** Gradient tile with a minimalist pitch mark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[28%] bg-gradient-to-br from-emerald-400 to-emerald-700 text-white shadow-sm shadow-emerald-900/20 ring-1 ring-white/25 ring-inset",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]">
        <rect
          x="3.5"
          y="4.5"
          width="17"
          height="15"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path d="M12 4.5v15" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

interface LogoProps {
  /** Use the light wordmark on dark backgrounds. */
  dark?: boolean;
  className?: string;
  markClassName?: string;
  /** Render as a plain element instead of a home link. */
  asLink?: boolean;
}

export function Logo({ dark = false, className, markClassName, asLink = true }: LogoProps) {
  const content = (
    <>
      <LogoMark className={markClassName} />
      <span
        className={cn(
          "text-xl font-bold tracking-tight",
          dark ? "text-white" : "text-slate-900",
        )}
      >
        Pitch
        <span className={dark ? "text-emerald-300" : "text-emerald-600"}>Slot</span>
      </span>
    </>
  );

  if (!asLink) {
    return <span className={cn("inline-flex items-center gap-2.5", className)}>{content}</span>;
  }

  return (
    <Link
      href="/"
      aria-label="PitchSlot home"
      className={cn("inline-flex items-center gap-2.5 rounded-lg", className)}
    >
      {content}
    </Link>
  );
}
