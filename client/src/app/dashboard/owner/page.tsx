import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import OwnerDashboardView from "./OwnerDashboardView";

export const metadata: Metadata = {
  title: "Owner dashboard",
};

export default function OwnerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["owner"]}>
      <OwnerDashboardView />
    </ProtectedRoute>
  );
}
