import type { Metadata } from "next";
import DashboardView from "@/components/DashboardView";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata: Metadata = {
  title: "Admin dashboard",
};

export default function AdminDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <DashboardView role="admin" />
    </ProtectedRoute>
  );
}
