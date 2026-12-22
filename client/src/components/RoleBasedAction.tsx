"use client";

import type { ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { normalizeUser } from "@/lib/auth";

interface RoleBasedActionProps {
  role: "player" | "owner";
  children: ReactNode;
}

export default function RoleBasedAction({ role, children }: RoleBasedActionProps) {
  const { data: session, isPending } = authClient.useSession();
  const account = session?.user ? normalizeUser(session.user) : null;
  const isVisible =
    !isPending && (!session?.user || account?.role === role);

  return isVisible ? <>{children}</> : null;
}
