import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import LoginView from "./LoginView";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your PitchSlot account to book pitches and manage your games.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading sign in…" />}>
      <LoginView />
    </Suspense>
  );
}
