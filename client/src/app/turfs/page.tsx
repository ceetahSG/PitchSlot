import { Suspense } from "react";
import type { Metadata } from "next";
import FullPageLoader from "@/components/FullPageLoader";
import TurfsView from "./TurfsView";

export const metadata: Metadata = {
  title: "Find a pitch",
  description:
    "Browse football pitches near you, filter by location and price, and book an open slot in minutes.",
};

export default function TurfsPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading pitches…" />}>
      <TurfsView />
    </Suspense>
  );
}
