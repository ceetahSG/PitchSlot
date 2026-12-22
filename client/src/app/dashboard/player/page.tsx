import type { Metadata } from "next";
import DashboardView from "@/components/DashboardView";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata: Metadata = {
  title: "Player dashboard",
};

export default function PlayerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["player"]}>
      <DashboardView role="player" />
    </ProtectedRoute>
  );
}
