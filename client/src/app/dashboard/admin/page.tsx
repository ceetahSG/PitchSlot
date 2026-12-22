import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminDashboardView from "./AdminDashboardView";

export const metadata: Metadata = {
  title: "Admin dashboard",
};

export default function AdminDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <AdminDashboardView />
    </ProtectedRoute>
  );
}
