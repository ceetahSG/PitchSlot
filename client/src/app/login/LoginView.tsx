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
import { ArrowRightIcon, LockIcon, MailIcon } from "@/components/icons";
import { useAuth } from "@/context/AuthContext";
import { authClient } from "@/lib/auth-client";
import { getAuthErrorMessage, normalizeUser, resolvePostAuthPath } from "@/lib/auth";

export default function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const { user, loading } = useAuth();
  const { refetch } = authClient.useSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destination = user ? resolvePostAuthPath(user.role, redirectParam) : null;

  // Leave the auth page once a session exists (fresh login or an existing session).
  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter your email and password to continue.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { data, error: authError } = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });
      if (authError) {
        setError(getAuthErrorMessage(authError, "We couldn't sign you in. Please try again."));
        return;
      }

      setPassword("");
      const signedInUser = normalizeUser(data?.user);
      // Make sure the shared session atom is populated before navigating to a protected route.
      await refetch();
      router.replace(resolvePostAuthPath(signedInUser?.role, redirectParam));
    } catch (err) {
      setError(getAuthErrorMessage(err, "We couldn't sign you in. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (destination) return <FullPageLoader label="Redirecting…" />;

  const registerHref = redirectParam
    ? `/register?redirect=${encodeURIComponent(redirectParam)}`
    : "/register";

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to book your next pitch, manage bookings, and keep your squad on schedule."
      footer={
        <>
          New to PitchSlot?{" "}
          <Link
            href={registerHref}
            className="font-semibold text-emerald-600 transition hover:text-emerald-700"
          >
            Create an account
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <GoogleAuthButton
          redirectTo={redirectParam}
          text="continue_with"
          disabled={submitting}
        />

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
            or sign in with email
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        {error ? <ErrorAlert message={error} /> : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            icon={<MailIcon className="h-[18px] w-[18px]" />}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
          />
          <FormField
            label="Password"
            name="password"
            togglePassword
            autoComplete="current-password"
            placeholder="Enter your password"
            icon={<LockIcon className="h-[18px] w-[18px]" />}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />

          <SubmitButton type="submit" loading={submitting} loadingLabel="Signing in…">
            Sign in
            <ArrowRightIcon className="h-4 w-4" />
          </SubmitButton>
        </form>
      </div>
    </AuthLayout>
  );
}
