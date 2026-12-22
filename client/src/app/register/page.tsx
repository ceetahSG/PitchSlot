import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import RegisterView from "./RegisterView";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Join PitchSlot as a player or list your venue as a pitch owner.",
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading sign up…" />}>
      <RegisterView />
    </Suspense>
  );
}
