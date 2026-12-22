import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import TurfDetailView from "./TurfDetailView";

export const metadata: Metadata = {
  title: "Pitch details",
  description: "View pitch details, pick a date and time slot, and book securely with Stripe.",
};

export default function TurfDetailPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading pitch…" />}>
      <TurfDetailView />
    </Suspense>
  );
}
