"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, UNAUTHORIZED_EVENT, api, apiFetch, tokenStore } from "@/lib/api";
import {
  extractAuthResult,
  normalizeUser,
  type AccountRole,
  type User,
} from "@/lib/auth";

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role?: AccountRole;
}

export interface AuthContextValue {
  user: User | null;
  /** True while the initial session check (`GET /auth/me`) is in flight. */
  loading: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  /** Exchanges a Google ID token (`credential`) from Google Identity Services for a session. */
  googleLogin: (credential: string) => Promise<User>;
  logout: () => Promise<void>;
  /** Re-fetches the current user. Resolves `null` when there is no valid session. */
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const userRef = useRef<User | null>(null);
  const mountedRef = useRef(false);
  const refreshInFlightRef = useRef<Promise<User | null> | null>(null);

  const applyUser = useCallback((nextUser: User | null) => {
    userRef.current = nextUser;
    if (mountedRef.current) setUser(nextUser);
  }, []);

  const refreshUser = useCallback((): Promise<User | null> => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const request = (async (): Promise<User | null> => {
      try {
        const payload = await api.get<unknown>("/auth/me");
        const nextUser = extractAuthResult(payload).user ?? normalizeUser(payload);
        applyUser(nextUser);
        return nextUser;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          tokenStore.clear();
          applyUser(null);
          return null;
        }
        // A network hiccup or 5xx should not throw the user out of the app.
        return userRef.current;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = request;
    return request;
  }, [applyUser]);

  // Clear local auth state when any authenticated API call comes back 401 (expired session).
  useEffect(() => {
    const handleUnauthorized = () => applyUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [applyUser]);

  // Bootstrap the session once on mount (and re-validate when the app becomes visible again).
  useEffect(() => {
    mountedRef.current = true;
    void refreshUser().finally(() => {
      if (mountedRef.current) setLoading(false);
    });
    return () => {
      mountedRef.current = false;
    };
  }, [refreshUser]);

  const authenticate = useCallback(
    async (path: string, body: Record<string, unknown>): Promise<User> => {
      const payload = await apiFetch<unknown>(path, { method: "POST", body, auth: false });
      const { user: authUser, token } = extractAuthResult(payload);

      // Cookie sessions do not need a token: clear any stale token from a previous session.
      tokenStore.set(token);

      let nextUser = authUser;
      if (!nextUser) {
        // Some backends only set the session cookie and return no profile; fetch it next.
        try {
          const me = await api.get<unknown>("/auth/me");
          nextUser = extractAuthResult(me).user ?? normalizeUser(me);
        } catch {
          // Fall through to the error below.
        }
      }

      if (!nextUser) {
        throw new ApiError(
          "You're signed in, but we couldn't load your profile. Please try again.",
          500,
        );
      }

      applyUser(nextUser);
      return nextUser;
    },
    [applyUser],
  );

  const login = useCallback(
    (input: LoginInput) =>
      authenticate("/auth/login", {
        email: input.email.trim(),
        password: input.password,
      }),
    [authenticate],
  );

  const register = useCallback(
    (input: RegisterInput) =>
      authenticate("/auth/register", {
        name: input.name.trim(),
        email: input.email.trim(),
        password: input.password,
        role: input.role ?? "player",
      }),
    [authenticate],
  );

  const googleLogin = useCallback(
    (credential: string) => authenticate("/auth/google", { credential }),
    [authenticate],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.post<unknown>("/auth/logout");
    } catch {
      // Clear the local session even if the server is unreachable or the session already expired.
    } finally {
      tokenStore.clear();
      applyUser(null);
    }
  }, [applyUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, register, googleLogin, logout, refreshUser }),
    [user, loading, login, register, googleLogin, logout, refreshUser],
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
