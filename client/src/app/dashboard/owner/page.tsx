import type { Metadata } from "next";
import DashboardView from "@/components/DashboardView";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata: Metadata = {
  title: "Owner dashboard",
};

export default function OwnerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["owner"]}>
      <DashboardView role="owner" />
    </ProtectedRoute>
  );
}
