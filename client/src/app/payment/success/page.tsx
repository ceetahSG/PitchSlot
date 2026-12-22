import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import PaymentSuccessView from "./PaymentSuccessView";

export const metadata: Metadata = {
  title: "Booking confirmation",
  description: "Confirming your PitchSlot booking after payment.",
  robots: { index: false, follow: false },
};

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Confirming your booking…" />}>
      <PaymentSuccessView />
    </Suspense>
  );
}
