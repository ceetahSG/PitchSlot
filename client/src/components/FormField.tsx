"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

interface FormFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> {
  label: string;
  /** Decorative icon rendered inside the left edge of the input. */
  icon?: ReactNode;
  /** Helper text shown below the input. */
  hint?: string;
  /** Renders a show/hide toggle and treats the input as a password. */
  togglePassword?: boolean;
}

export default function FormField({
  label,
  icon,
  hint,
  togglePassword = false,
  type = "text",
  name,
  ...inputProps
}: FormFieldProps) {
  const id = useId();
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = togglePassword ? (showPassword ? "text" : "password") : type;
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        {icon ? (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            {icon}
          </span>
        ) : null}
        <input
          id={id}
          name={name}
          type={resolvedType}
          aria-describedby={hintId}
          className={cn(
            "block h-11 w-full rounded-xl border border-slate-200 bg-white text-sm text-slate-900 shadow-sm shadow-slate-900/[0.03] transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
            icon ? "pl-10" : "pl-3.5",
            togglePassword ? "pr-11" : "pr-3.5",
          )}
          {...inputProps}
        />
        {togglePassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-600 focus-visible:text-emerald-600 focus-visible:outline-none"
          >
            {showPassword ? (
              <EyeOffIcon className="h-[18px] w-[18px]" />
            ) : (
              <EyeIcon className="h-[18px] w-[18px]" />
            )}
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
