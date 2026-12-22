"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AuthLayout from "@/components/AuthLayout";
import ErrorAlert from "@/components/ErrorAlert";
import FormField from "@/components/FormField";
import FullPageLoader from "@/components/FullPageLoader";
import GoogleAuthButton from "@/components/GoogleAuthButton";
import SubmitButton from "@/components/SubmitButton";
import {
  ArrowRightIcon,
  BuildingIcon,
  LockIcon,
  MailIcon,
  UserIcon,
} from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/api";
import { resolvePostAuthPath, type AccountRole } from "@/lib/auth";
import { cn } from "@/lib/cn";

const ROLE_OPTIONS: Array<{
  value: AccountRole;
  title: string;
  description: string;
  icon: typeof UserIcon;
}> = [
  {
    value: "player",
    title: "Player",
    description: "Book pitches & track games",
    icon: UserIcon,
  },
  {
    value: "owner",
    title: "Venue owner",
    description: "List pitches & manage bookings",
    icon: BuildingIcon,
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const initialRole: AccountRole = searchParams.get("role") === "owner" ? "owner" : "player";
  const { user, loading, register, googleLogin } = useAuth();

  const [role, setRole] = useState<AccountRole>(initialRole);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = submitting || googleLoading;
  const destination = user ? resolvePostAuthPath(user.role, redirectParam) : null;

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Enter your full name so players and owners know who you are.");
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Your password must be at least 8 characters long.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await register({ name: trimmedName, email: trimmedEmail, password, role });
      setPassword("");
    } catch (err) {
      setError(getApiErrorMessage(err, "We couldn't create your account. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential: string) {
    if (busy) return;
    setError(null);
    setGoogleLoading(true);
    try {
      await googleLogin(credential);
    } catch (err) {
      setError(getApiErrorMessage(err, "Google sign-up failed. Please try again."));
    } finally {
      setGoogleLoading(false);
    }
  }

  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (destination) return <FullPageLoader label="Redirecting…" />;

  const loginHref = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : "/login";

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join as a player to book pitches, or as a venue owner to start taking bookings."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-emerald-600 transition hover:text-emerald-700"
          >
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleAuthButton
          text="signup_with"
          onCredential={handleGoogleCredential}
          loading={googleLoading}
          disabled={submitting}
        />

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
            or sign up with email
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        {error ? <ErrorAlert message={error} /> : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <fieldset disabled={busy}>
            <legend className="mb-1.5 block text-sm font-medium text-slate-700">
              I&apos;m signing up as
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {ROLE_OPTIONS.map((option) => {
                const active = role === option.value;
                const Icon = option.icon;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      "relative flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500 has-[:focus-visible]:ring-offset-2",
                      active
                        ? "border-emerald-500 bg-emerald-50/70 ring-4 ring-emerald-500/10"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                      busy && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={option.value}
                      checked={active}
                      onChange={() => setRole(option.value)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        active
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block text-sm font-semibold",
                          active ? "text-emerald-950" : "text-slate-800",
                        )}
                      >
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <FormField
            label="Full name"
            name="name"
            autoComplete="name"
            placeholder="Alex Morgan"
            icon={<UserIcon className="h-[18px] w-[18px]" />}
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
          />
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            icon={<MailIcon className="h-[18px] w-[18px]" />}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
          />
          <FormField
            label="Password"
            name="password"
            togglePassword
            autoComplete="new-password"
            placeholder="Create a password"
            hint="Use at least 8 characters."
            icon={<LockIcon className="h-[18px] w-[18px]" />}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />

          <SubmitButton type="submit" loading={submitting} loadingLabel="Creating account…">
            Create account
            <ArrowRightIcon className="h-4 w-4" />
          </SubmitButton>
        </form>
      </div>
    </AuthLayout>
  );
}
