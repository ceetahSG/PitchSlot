"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import ErrorAlert from "@/components/ErrorAlert";
import FormField from "@/components/FormField";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SubmitButton from "@/components/SubmitButton";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  MailIcon,
  ShieldCheckIcon,
  UserIcon,
} from "@/components/icons";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import {
  ROLE_LABELS,
  getDashboardPath,
  getInitials,
  normalizeUser,
  type UserRole,
} from "@/lib/auth";
import { cn } from "@/lib/cn";
import {
  parseUpdatedProfile,
  uploadProfileImage,
} from "@/lib/profile";

type SavingStage = "idle" | "uploading" | "saving";

const NAME_MAX_LENGTH = 100;

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  player: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  owner: "bg-sky-50 text-sky-700 ring-sky-200",
  admin: "bg-violet-50 text-violet-700 ring-violet-200",
};

function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        ROLE_BADGE_STYLES[role],
      )}
    >
      <ShieldCheckIcon className="h-3.5 w-3.5" />
      {ROLE_LABELS[role]}
    </span>
  );
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const rounded =
    value >= 10 || unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unitIndex]}`;
}

function getProfileErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export default function ProfileView() {
  const { data: session, refetch } = authClient.useSession();
  const sessionUser = session?.user ?? null;
  const account = sessionUser ? normalizeUser(sessionUser) : null;

  const serverName = sessionUser?.name?.trim() || account?.name || "";
  const email = sessionUser?.email?.trim() || account?.email || "";
  const role: UserRole = account?.role ?? "player";
  const serverImage =
    typeof sessionUser?.image === "string" && sessionUser.image.trim()
      ? sessionUser.image.trim()
      : account?.avatarUrl ?? null;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [name, setName] = useState(serverName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [savingStage, setSavingStage] = useState<SavingStage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const saving = savingStage !== "idle";
  const avatarSrc = previewUrl ?? serverImage;
  const showAvatarImage = Boolean(avatarSrc && avatarSrc !== failedImageUrl);
  const initials = getInitials(serverName || name || email);
  const selectedFileSize = selectedFile ? formatFileSize(selectedFile.size) : "";

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  function setSelectedPhoto(file: File | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    const nextPreview = file ? URL.createObjectURL(file) : null;
    previewUrlRef.current = nextPreview;
    setSelectedFile(file);
    setPreviewUrl(nextPreview);
    setFailedImageUrl(null);
  }

  function clearSelectedFile() {
    setSelectedPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    setName(event.target.value);
    setError(null);
    setSuccess(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setError(null);
    setSuccess(null);

    if (!file) {
      setSelectedPhoto(null);
      return;
    }

    if (file.type && !file.type.startsWith("image/")) {
      setError("Choose an image file (PNG, JPG, GIF, or WebP).");
      clearSelectedFile();
      return;
    }

    setSelectedPhoto(file);
  }

  function handleRemovePhoto() {
    clearSelectedFile();
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSuccess(null);
      setError("Enter your name before saving.");
      return;
    }
    if (trimmedName.length > NAME_MAX_LENGTH) {
      setSuccess(null);
      setError(`Name must be ${NAME_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setError(null);
    setSuccess(null);
    setSavingStage(selectedFile ? "uploading" : "saving");

    try {
      let imageUrl: string | null = serverImage;

      if (selectedFile) {
        const apiKey = process.env.NEXT_PUBLIC_IMGBB_API_KEY ?? "";
        imageUrl = await uploadProfileImage(selectedFile, apiKey);
        setSavingStage("saving");
      }

      const body: { name: string; image?: string } = { name: trimmedName };
      if (imageUrl) body.image = imageUrl;

      const response = await api.patch<unknown>("/users/me", body);
      const updated = parseUpdatedProfile(response);

      setName(updated?.name ?? trimmedName);
      clearSelectedFile();

      try {
        // Refresh the shared Better Auth session so the navbar updates immediately.
        await refetch();
      } catch {
        // The profile is saved; the next session fetch will pick up the changes.
      }

      setSuccess("Profile updated successfully.");
    } catch (err) {
      setError(
        getProfileErrorMessage(
          err,
          "We couldn't update your profile right now. Please try again.",
        ),
      );
    } finally {
      setSavingStage("idle");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-slate-200/70 bg-white">
          <div className="mx-auto max-w-5xl px-4 pt-8 pb-7 sm:px-6 sm:pt-10 sm:pb-8 lg:px-8">
            <p className="text-xs font-semibold tracking-[0.18em] text-emerald-600 uppercase">
              Account settings
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
              Your profile
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
              Update the name and photo shown across PitchSlot. Your email and role
              stay tied to your account.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
            <aside
              aria-label="Profile summary"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-col items-center text-center">
                <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-2xl font-semibold text-emerald-700 ring-4 ring-emerald-50 sm:h-28 sm:w-28 sm:text-3xl">
                  {showAvatarImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- profile photos can be hosted on external services
                    <img
                      src={avatarSrc ?? undefined}
                      alt={`${serverName || "User"} profile photo`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImageUrl(avatarSrc)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span aria-hidden="true">{initials}</span>
                  )}
                </span>

                <h2 className="mt-4 max-w-full truncate text-xl font-semibold tracking-tight text-slate-900">
                  {serverName || "Your profile"}
                </h2>
                <p className="mt-1 flex max-w-full items-center justify-center gap-1.5 text-sm text-slate-500">
                  <MailIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{email || "No email"}</span>
                </p>
                <div className="mt-3">
                  <RoleBadge role={role} />
                </div>
              </div>

              <p className="mt-6 border-t border-slate-100 pt-5 text-xs leading-5 text-slate-500">
                Your display name and photo are visible to players and venue owners
                wherever you appear on PitchSlot.
              </p>

              <Link
                href={getDashboardPath(role)}
                className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <ArrowLeftIcon className="h-4 w-4" />
                Back to dashboard
              </Link>
            </aside>

            <section
              aria-labelledby="profile-details-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
            >
              <h2
                id="profile-details-heading"
                className="text-lg font-semibold tracking-tight text-slate-900"
              >
                Personal information
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Edit your display name or upload a new profile photo.
              </p>

              {error ? <ErrorAlert message={error} className="mt-5" /> : null}
              {success ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
                >
                  <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <p className="leading-5">{success}</p>
                </div>
              ) : null}

              <form
                onSubmit={handleSubmit}
                noValidate
                aria-busy={saving || undefined}
                className="mt-5 space-y-5"
              >
                <FormField
                  label="Display name"
                  name="name"
                  autoComplete="name"
                  placeholder="Your name"
                  icon={<UserIcon className="h-[18px] w-[18px]" />}
                  value={name}
                  onChange={handleNameChange}
                  disabled={saving}
                  maxLength={NAME_MAX_LENGTH}
                />

                <FormField
                  label="Email address"
                  name="email"
                  type="email"
                  value={email}
                  readOnly
                  icon={<MailIcon className="h-[18px] w-[18px]" />}
                  hint="Email is tied to your sign-in method and can't be changed here."
                />

                <div>
                  <label
                    htmlFor="profile-image"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Profile photo
                  </label>
                  <input
                    ref={fileInputRef}
                    id="profile-image"
                    name="image"
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={saving}
                    className="sr-only"
                  />
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-700">
                          {selectedFile ? selectedFile.name : "Upload a new photo"}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          {selectedFile
                            ? `${
                                selectedFileSize ? `${selectedFileSize} · ` : ""
                              }A new photo uploads when you save.`
                            : "PNG, JPG, GIF, or WebP. Your preview updates before you save."}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {selectedFile ? (
                          <button
                            type="button"
                            onClick={handleRemovePhoto}
                            disabled={saving}
                            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Remove
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={saving}
                          className="inline-flex h-9 items-center justify-center rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {selectedFile ? "Change photo" : "Choose photo"}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Selected photos are uploaded to ImgBB when you save your profile.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-end">
                  <SubmitButton
                    type="submit"
                    loading={saving}
                    loadingLabel={
                      savingStage === "uploading"
                        ? "Uploading image…"
                        : "Saving changes…"
                    }
                    className="sm:w-auto sm:min-w-[170px]"
                  >
                    Save changes
                  </SubmitButton>
                </div>
              </form>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
