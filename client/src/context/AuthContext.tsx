"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { UNAUTHORIZED_EVENT } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { normalizeUser, type User } from "@/lib/auth";

export interface AuthContextValue {
  /** Current Better Auth user, normalised to the app's `User` shape. */
  user: User | null;
  /** True while the initial session request is in flight. */
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();

  const user = session?.user ? normalizeUser(session.user) : null;

  const logout = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Clear local auth state even if the request fails or the session already expired.
    } finally {
      try {
        // Flush the session atom before resolving so routes see the signed-out state.
        await refetch();
      } catch {
        // The session query updates its own error state; nothing else to clean up here.
      }
    }
  }, [refetch]);

  // An expired session discovered by an API call should also clear client auth state.
  useEffect(() => {
    const handleUnauthorized = () => {
      void refetch();
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [refetch]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading: isPending, logout }),
    [user, isPending, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an <AuthProvider>.");
  }
  return context;
}
