# PitchSlot — Client

Frontend for **PitchSlot**, a pitch discovery and booking platform. Built with Next.js 16 (App Router), TypeScript, and Tailwind CSS v4.

It includes:

- Email/password and Google authentication with role-based redirects (`player`, `owner`, `admin`)
- Public pitch discovery (`/turfs`) with server-side search, filters, sort, and pagination
- Pitch details (`/turfs/[id]`) with a date picker, availability slots, and Stripe Checkout handoff
- Booking confirmation (`/payment/success`) backed by `POST /bookings/verify`
- Protected role dashboards (`/dashboard/player`, `/dashboard/owner`, `/dashboard/admin`)

## Getting started

Requires Node.js 20.9+ and a running PitchSlot API (see [API contract](#api-contract)).

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command             | Description                              |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | Start the development server             |
| `npm run build`     | Create an optimized production build     |
| `npm run start`     | Serve the production build               |
| `npm run lint`      | Run ESLint                               |
| `npm run typecheck` | Type-check with `tsc --noEmit`           |

## Environment variables

| Variable                   | Required | Description                                                                                                                                                                                                                          |
| -------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_API_URL`      | No       | Base URL of the API, including the `/api` prefix. Defaults to `http://localhost:5000/api` (the Express server's default port).                                                                                                  |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No   | Google OAuth Web Client ID. When set, the Google button uses Google Identity Services (One Tap / button) and posts the `credential` to `POST /auth/google`. When empty, the button redirects to `{API_URL}/auth/google?redirect_uri=…`. |

## Routes

| Route                            | Description                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                              | Landing page                                                                                                                                            |
| `/turfs`                         | Pitch listing. URL query params: `search`, `location`, `minPrice`, `maxPrice`, `sort`, `page` (all filtering/sorting/pagination happen on the server). |
| `/turfs/[id]`                    | Pitch details, date + slot picker, and Book & Pay. `date` and `slot` are mirrored in the URL so login redirects and refreshes restore the selection.   |
| `/payment/success?session_id=…`  | Stripe Checkout return page; verifies the session and shows the confirmation.                                                                          |
| `/login`, `/register`            | Auth pages. Accept `?redirect=<internal path>`; `/register` also accepts `?role=owner`.                                                                 |
| `/auth/callback`                 | Landing page for the Google OAuth redirect fallback. Reads `?token=`/`?access_token=` or `?error=`.                                                    |
| `/dashboard/player`              | Player dashboard (requires the `player` role)                                                                                                           |
| `/dashboard/owner`               | Owner dashboard (requires the `owner` role)                                                                                                             |
| `/dashboard/admin`               | Admin dashboard (requires the `admin` role)                                                                                                             |

## Authentication

- **Transport:** `src/lib/api.ts` is a `fetch` wrapper that always sends `credentials: "include"` (httpOnly session cookie) and also attaches the stored Bearer token (`localStorage` key `pitchslot.access_token`) when the API returns one.
- **State:** `src/context/AuthContext.tsx` exposes `user`, `loading`, `login`, `register`, `googleLogin`, `logout`, and `refreshUser`. It bootstraps the session with `GET /auth/me`, and clears the user if any authenticated request returns `401` (via the `pitchslot:unauthorized` window event).
- **Route protection:** `src/components/ProtectedRoute.tsx` checks authentication and `allowedRoles`. Unauthenticated visitors are sent to `/login?redirect=<current path + query>`; signed-in users with the wrong role see an access-denied screen with a link to their own dashboard.
- **Post-auth redirects:** `resolvePostAuthPath` sends users to a safe internal `redirect` param when present, otherwise to their role dashboard. `getSafeRedirect` rejects external URLs (`//evil.com`), control characters, backslashes, and auth pages to prevent open redirects.
- **Google sign-in:**
  - With `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: Google Identity Services renders the official button; the ID token (`credential`) is posted to `POST /auth/google`.
  - Without it: the button redirects to `{API_URL}/auth/google?redirect_uri={origin}/auth/callback`. The backend should redirect back to that URL (optionally with `?token=…&redirect=…` or `?error=…`).

## API contract

All endpoints are relative to `NEXT_PUBLIC_API_URL`. Requests and responses are JSON. The client parsers in `src/lib/auth.ts` and `src/lib/turfs.ts` tolerate common envelope/field naming variations (documented below), so the backend can use either flat or `{ data: … }` responses. Because the client runs on a different origin than the API, the API must allow the client origin with credentials (CORS) when cookies are used.

### Auth

| Method | Endpoint         | Request body                          | Response                                                             |
| ------ | ---------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `POST` | `/auth/login`    | `{ email, password }`                 | `{ user, token? }`                                                    |
| `POST` | `/auth/register` | `{ name, email, password, role }`     | `{ user, token? }` (`role`: `"player"` or `"owner"`)                  |
| `POST` | `/auth/google`   | `{ credential }`                      | `{ user, token? }`                                                    |
| `POST` | `/auth/logout`   | —                                     | Any 2xx response                                                      |
| `GET`  | `/auth/me`       | —                                     | `{ user }` (or a bare user object)                                    |

- A `user` looks like `{ id, email, name, role, avatarUrl? }`. Role spellings such as `venue_owner`, `owner`, `administrator`, `admin` are normalised to `player | owner | admin`.
- Tokens may be returned as `token`, `accessToken`, `access_token`, `jwt`, or `idToken`; they are optional if cookies are used.

### Turfs

| Method | Endpoint                          | Query / body                                                                                      | Response |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------------------- | -------- |
| `GET`  | `/turfs`                          | `search`, `location`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`                             | Paginated list of turfs |
| `GET`  | `/turfs/:id`                      | —                                                                                                 | `{ turf }`, `{ data: turf }`, or the turf object |
| `GET`  | `/turfs/:id/availability`         | `date=YYYY-MM-DD`                                                                                 | Time slots for that date (optional — see below) |
| `POST` | `/bookings/checkout` _(auth, player role)_ | `{ turfId, date, startTime, endTime }` (`date` = `YYYY-MM-DD`, times = `HH:mm`)          | `{ url }` — Stripe Checkout URL |
| `POST` | `/bookings/verify` _(auth)_       | `{ sessionId }`                                                                                   | `{ booking }` |

**`sort` values**: `price_asc`, `price_desc`, `rating_desc`, `newest`, `oldest`; omit `sort` to let the API apply its default order (newest). The listing requests `limit=9` and `page` starting at `1`.

**Turf shape returned by `GET /turfs` and `GET /turfs/:id`** (accepted aliases in parentheses):

```jsonc
{
  "id": "turf_123",                // _id, turfId, slug
  "name": "Riverside Arena",       // title, venueName
  "description": "…",              // about, summary
  "location": "Riverside, Austin", // or city / area / address fields
  "address": "12 River Rd",        // optional
  "pricePerHour": 60,              // price_per_hour, hourlyRate, price.amount, price (number)
  "currency": "USD",               // optional, defaults to USD
  "images": ["https://…"],         // imageUrls, photos, coverImage, image, imageUrl
  "rating": 4.9,                   // averageRating
  "reviewCount": 128,              // reviewsCount, totalReviews
  "surface": "3G artificial turf", // surfaceType, pitchType
  "capacity": 10,                  // maxPlayers
  "amenities": ["Floodlights", "Parking"], // facilities, features
  "openTime": "08:00",             // open_time, openingTime
  "closeTime": "23:00"             // close_time, closingTime
}
```

**List response shapes:** `{ turfs, pagination: { page, limit, total, totalPages } }` is the canonical form. Also accepted: `{ data: [...], meta: { total, page, … } }`, `{ items, total, page, totalPages }`, `{ results, count, … }`, or a bare array (single page).

**Availability response:** `{ slots: [{ id, startTime, endTime, available, price? }] }` is canonical. Also accepted: `{ data: { slots } }`, `{ data: [...] }`, `{ timeSlots }`, `{ availability }`, or a bare array. Each slot may use `start_time` / `start` / `from` and `end_time` / `end` / `to`; availability may be expressed as `available`, `isAvailable`, `booked: false`, or `status` (`booked`, `unavailable`, `reserved`, `pending`, `closed`, `taken`, `blocked`). Slot times are normalised to `HH:mm` before being posted to checkout.

> **No availability endpoint?** If `GET /turfs/:id/availability` responds `404`, `405`, or `501`, the details page falls back to standard one-hour slots (from the turf's `openTime`/`closeTime` when present, otherwise `08:00–22:00`), hides slots that have already started today, and relies on the backend's conflict check at checkout (`409` → slot refreshed and error shown).

**Checkout response:** `{ url: "https://checkout.stripe.com/…" }` (the API may also include `sessionId` and `bookingId`). Also accepted: `checkoutUrl`, `sessionUrl`, `redirectUrl` (snake_case or nested under `data`). The backend configures Stripe's `success_url` as `{clientOrigin}/payment/success?session_id={CHECKOUT_SESSION_ID}` and `cancel_url` as `{clientOrigin}/turfs/:id?date=YYYY-MM-DD`. Checkout requires a `player` account; other roles get a `403` and a clear message in the UI.

**Verify response:** `{ booking: { _id, turfId, playerId, date, startTime, endTime, totalAmount, paymentStatus, status, turfName?, email?, currency? } }` (the API's shape; `id`, `status`, `paymentStatus`, `turfName`, `date`, `startTime`, `endTime`, `totalAmount`, `currency`, and `email` are all read tolerantly from flat or nested objects). Statuses such as `confirmed`, `paid`, `completed`, `approved`, `succeeded`, and `booked` are treated as confirmed; other statuses show a "finalizing your booking" state with a refresh action. `date` values serialized as UTC midnight are formatted as the same calendar day regardless of the browser's timezone.

## Project structure

```
src/
├── app/
│   ├── page.tsx                 # Landing page
│   ├── login/, register/        # Auth pages (server wrapper + client view)
│   ├── auth/callback/           # Google OAuth redirect fallback
│   ├── dashboard/{player,owner,admin}/
│   ├── turfs/                   # Listing + [id] details
│   └── payment/success/         # Stripe return / verification page
├── components/                  # Shared UI (header/footer, cards, form controls, icons, guards)
├── context/AuthContext.tsx      # Auth provider + useAuth hook
└── lib/
    ├── api.ts                   # fetch wrapper, ApiError, token store
    ├── auth.ts                  # user/role normalisation + redirect helpers
    ├── turfs.ts                 # turf/slot/booking parsers + query serialisation
    ├── format.ts                # price/date/time formatting
    └── cn.ts                    # className helper
```

## Notes

- Turf images are rendered with plain `<img>` tags because they can come from arbitrary API hosts (see the inline `@next/next/no-img-element` disables); configure `next.config.ts` `images.remotePatterns` if you later switch to `next/image`.
- The project uses `cacheComponents` and `partialPrefetching`. Client views that read `useSearchParams` / `useParams` are wrapped in `<Suspense>` boundaries from their server `page.tsx` files.
