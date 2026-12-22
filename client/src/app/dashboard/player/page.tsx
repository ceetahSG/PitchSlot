import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import PlayerDashboardView from "./PlayerDashboardView";

export const metadata: Metadata = {
  title: "Player dashboard",
};

export default function PlayerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["player"]}>
      <PlayerDashboardView />
    </ProtectedRoute>
  );
}
