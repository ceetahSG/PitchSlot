import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, jwtClient } from "better-auth/client/plugins";

/**
 * Server origin used by Better Auth (its endpoints live under `/api/auth`).
 *
 * `NEXT_PUBLIC_API_URL` may be configured as the bare server origin
 * (`http://localhost:5000`) or with the REST `/api` suffix; both normalise to
 * the same origin so the auth client and `src/lib/api.ts` stay in sync.
 */
export const NEXT_PUBLIC_API_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");

export const authClient = createAuthClient({
  baseURL: NEXT_PUBLIC_API_URL,
  plugins: [
    jwtClient(),
    inferAdditionalFields({
      user: {
        role: {
          type: "string",
          required: false,
          defaultValue: "player",
          input: true,
        },
        isBlocked: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    }),
  ],
});
