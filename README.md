# PitchSlot

A pitch discovery and booking platform for players, pitch owners, and platform admins.

## 1. Problem & Solution

**Problem:** Finding and reserving a football pitch is often fragmented across calls, messages, and manual availability tracking, which leads to slow confirmations, double bookings, and unclear payment records.

**Solution:** PitchSlot centralises pitch discovery, slot booking, and payments in one web app. Players search and book available pitches with Stripe Checkout; owners manage their listings and incoming reservations; admins oversee users, listings, bookings, and revenue. Role-based dashboards and server-side booking guards keep each side of the marketplace in sync.

## 2. Roles & Features

| Role       | Features |
| ---------- | -------- |
| **Player** | Email/password or Google sign-in; browse, search, filter, and sort pitches; view pitch details and time slots; pay via Stripe Checkout; view booking stats and history; cancel pending bookings. |
| **Owner**  | Owner dashboard with turf, booking, and earned-revenue stats; add, edit, and delete own pitches; view incoming bookings; approve, complete, or cancel bookings for own pitches. |
| **Admin**  | Platform stats; paginated user list; change user roles; block/unblock users; view paid payments and revenue. |

All dashboards are role-protected on the client and enforced again by backend authentication, role, and ownership checks. Blocked accounts are denied access.

## 3. Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Better Auth React client
- **Backend:** Node.js 20+, Express 5 (ESM), Better Auth (email/password, Google OAuth, JWT plugin), Zod
- **Database:** MongoDB with Mongoose
- **Payments:** Stripe Checkout (test mode)

## 4. Token Storage Strategy

**Primary auth uses Better Auth's httpOnly session cookie. Tokens are not stored in `localStorage`.**

- **httpOnly cookie (chosen):** JavaScript cannot read the cookie, so an XSS bug cannot directly steal the session. The browser sends it automatically with `credentials: "include"`, and the server controls expiry and revocation. Production cookies use `SameSite=None` for cross-origin client/API deployments; credentialed CORS and trusted-origin configuration are also required.
- **Third-party cookie edge case:** `SameSite=None` does not override browser-level third-party-cookie blocking. The current client and API use separate Vercel sites, so allow third-party cookies specifically for `server-seven-blond-35.vercel.app` (do not enable them globally) and start a fresh sign-in. OAuth state cookies expire after five minutes. If browser or organization policy blocks third-party cookies, use same-site client/API domains or a same-origin API proxy instead.
- **localStorage (rejected):** Simple for cross-origin API calls, but readable by any script on the page, so a single XSS vulnerability exposes the credential. It also requires manual expiry/refresh handling and is harder to revoke server-side.
- **JWT API fallback:** REST requests can send a short-lived JWT from Better Auth (`/api/auth/token`) as `Authorization: Bearer <token>`. It is not persisted in browser storage and only authenticates REST requests; it cannot establish or replace the cookie-backed browser session.

CORS is restricted to `CLIENT_URL` with credentials enabled, and Better Auth trusts only that origin.

## 5. Key Design Decision: Preventing Double Bookings

Double booking is blocked at two layers:

1. **Server-side overlap check:** Before creating a booking, `POST /api/bookings/checkout` queries for any active booking (`pending`, `paid`, `approved`, `completed`) on the same turf and date whose time range overlaps the requested slot (`existing.startTime < newEndTime && existing.endTime > newStartTime`). Any conflict returns `409`.
2. **Unique compound index:** MongoDB enforces a unique partial index on `{ turfId, date, startTime, endTime }` for non-cancelled statuses. If two requests race past the application check for the same slot, the database rejects the second write with duplicate-key error `11000`, which the API also maps to `409`.

Because cancelled bookings are excluded from both checks, a cancelled slot becomes bookable again. The application check handles arbitrary overlaps; the database index is the final concurrency guard.

## 6. Environment, Local Setup & Links

### Environment Variables

**`server/.env`** (copy from `server/.env.example`)

| Variable | Purpose |
| -------- | ------- |
| `NODE_ENV` | Runtime environment (e.g. `development`) |
| `PORT` | API server port (default `5000`) |
| `MONGODB_URI` | MongoDB connection string |
| `BETTER_AUTH_SECRET` | Long random secret for Better Auth |
| `BETTER_AUTH_URL` | Public server origin (e.g. `http://localhost:5000`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (optional for email/password auth) |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `CLIENT_URL` | Frontend origin used for CORS, auth redirects, and Stripe return URLs |
| `STRIPE_SECRET_KEY` | Stripe test secret key |
| `STRIPE_CURRENCY` | Checkout currency code (e.g. `usd`) |

**`client/.env.local`** (copy from `client/.env.example`)

| Variable | Purpose |
| -------- | ------- |
| `NEXT_PUBLIC_API_URL` | Server origin (e.g. `http://localhost:5000`); a trailing `/api` is accepted and normalised |

For local Google OAuth, add `http://localhost:5000/api/auth/callback/google` as an authorised redirect URI in the Google Cloud console.

### Local Run Steps

Prerequisites: Node.js 20+, npm, a running MongoDB instance (local or Atlas), and Stripe test keys.

```bash
# 1. Configure and start the API
cd server
cp .env.example .env        # fill in the values
npm install
npm run dev                 # http://localhost:5000 (health check: /health)

# 2. In another terminal, configure and start the client
cd client
cp .env.example .env.local  # set NEXT_PUBLIC_API_URL
npm install
npm run dev                 # http://localhost:3000
```

Useful client checks: `npm run lint`, `npm run typecheck`, `npm run build`.

### Live Links

- **Client:** [Live client](https://client-xi-three-20.vercel.app)
- **Server:** [Live server](https://server-seven-blond-35.vercel.app/) (API under `/api`, Better Auth under `/api/auth`)

### Test Login Placeholders

Replace these with real test accounts before publishing. No seed script is included: register accounts through `/register` (new users default to `player`), then use the Admin dashboard's **Users** section to assign `owner` or `admin` roles.

| Role | Email | Password |
| ---- | ----- | -------- |
| Player | `player@example.com` | `REPLACE_WITH_TEST_PASSWORD` |
| Owner | `owner@example.com` | `REPLACE_WITH_TEST_PASSWORD` |
| Admin | `admin@example.com` | `REPLACE_WITH_TEST_PASSWORD` |
