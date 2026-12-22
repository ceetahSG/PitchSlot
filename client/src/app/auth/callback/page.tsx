import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import AuthCallbackView from "./AuthCallbackView";

export const metadata: Metadata = {
  title: "Completing sign in",
  robots: { index: false, follow: false },
};

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Completing sign in…" />}>
      <AuthCallbackView />
    </Suspense>
  );
}
