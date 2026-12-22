import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProfileView from "./ProfileView";

export const metadata: Metadata = {
  title: "Profile",
};

export default function ProfilePage() {
  return (
    <ProtectedRoute allowedRoles={["player", "owner", "admin"]}>
      <ProfileView />
    </ProtectedRoute>
  );
}
