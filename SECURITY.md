# Security

## Reporting a problem

Use **Report a vulnerability** on this repository's **Security** tab (GitHub private vulnerability reporting),
with what you found and how to reproduce it. Please do not open a public issue for anything exploitable.

## What Meridian is trusted with

Sign-in sessions (through Supabase), saved trips, orders and passes. Payments go through Cashfree's own
checkout, so Meridian never sees card or UPI details. The server holds the Supabase secret key, the Cashfree
keys and the travel and AI provider keys. The browser holds none of them.

## What is enforced, and where

| Rule | Where | Test |
|---|---|---|
| The price comes from the server's price list, never from the browser | `netlify/functions/checkout.mts`, `shared/pricing.ts` `priceFor` | `pricing` in `shared/logic.test.ts` |
| A pass is granted only after the server asks Cashfree, the order belongs to the caller and the paid amount matches the stored order | `netlify/functions/verify.mts` | none |
| One pass per order, even when two verify calls race | `supabase/schema.sql` (`passes.order_id` is the primary key), `verify.mts` | none |
| Order ids are 80 random bits, and their format is checked before any lookup | `checkout.mts`, `verify.mts` | none |
| Plan-building calls (flights, hotels, legs, booking links) need a signed-in user with a pass, or an admin, when payments are on | `shared/server.ts` `requirePlanAccess` | none |
| Chat, place suggestions, checkout, verify and `/api/me` need a signed-in user; the token is checked with Supabase on every request | `shared/server.ts` `userFrom`, `requireUser` | none |
| Admin means a confirmed email on `ADMIN_EMAILS`. `/api/health` refuses everyone else | `shared/server.ts` `isAdmin`, `netlify/functions/health.mts` | `access` in `shared/logic.test.ts` |
| Row level security on every table. A user reads only their own orders and passes, and only their own trips. Only the server writes orders and passes | `supabase/schema.sql` | none |
| Secret keys stay on the server. The browser gets only the Supabase URL and publishable key | `shared/server.ts`, `client/src/lib/supabase.ts`, `.env.example` | none |
| Inputs are checked before any paid call: airport codes, dates, party size, budget, text lengths. Chat keeps 12 messages of 2,000 characters at most | `shared/server.ts` `searchError`, each function | `rejects bad searches before any paid call is made` |
| Signed out, translate and photo work only for the app's own text in `shared/ui-strings.json`. Any other text needs a sign-in, and text a user brings is never cached on the server. Unknown language codes are refused | `netlify/functions/translate.mts`, `netlify/functions/photo.mts`, `shared/server.ts` `isUiString` | `translation allow-list` and `photos` in `shared/security.test.ts` |
| A pass counts only in the payments mode (sandbox or live) it was bought in | `shared/server.ts` `passUntil`, `netlify/functions/verify.mts`, `supabase/schema.sql` (`passes.mode`) | `passes` in `shared/security.test.ts` |
| Upstream error text stays in the function log. The browser gets a generic message with a request reference | `shared/server.ts` `handle` | `errors` in `shared/security.test.ts` |
| Rate limits per user on chat, places, checkout and plan-building calls; per IP on translate and photo | `shared/server.ts` `rateLimited`, each function | none |
| Cache keys are hashes, so user input never names a stored blob | `shared/server.ts` `hashKey` | none |
| The `next` link after sign-in only goes to a path on this site | `shared/destinations.ts` `safeNext` | `only follows same-site next links` |
| Model and partner text is never inserted as HTML. React escapes it; translations are written with `nodeValue` and `setAttribute` only | `client/src/lib/translate.ts` | none |
| Partner booking links are forced to `http(s)` and open with `rel="noopener noreferrer"` | `shared/travel.ts` `bookingLinks`, `client/src/pages/Book.tsx` | none |
| Every outside call times out after 20 seconds | `shared/travel.ts` `call` | none |
| Pages cannot be framed, and send `nosniff`, a strict referrer policy and a permissions policy that turns off camera, microphone and location | `netlify.toml` | none |

## What is checked on every change

Two workflows run on every pull request and every push to `main`, with read-only repository permissions.
Every action in them is pinned to a full commit SHA.

[`.github/workflows/ci.yml`](.github/workflows/ci.yml):

| Check | Tool | Fails the run when |
|---|---|---|
| Types | `tsc` | any type error |
| Logic and security rules | Vitest, `shared/logic.test.ts` and `shared/security.test.ts` | any failing test |
| Build | Vite | the build breaks |

[`.github/workflows/security.yml`](.github/workflows/security.yml) calls the shared
[aegis-pipelines security workflow](https://github.com/debanjan0212/aegis-pipelines#what-the-security-workflow-fails-on),
and also runs once a week:

| Check | Tool | Fails the run when |
|---|---|---|
| Workflow security | zizmor | an action is not pinned to a commit, or a job has wider permissions than it needs |
| Secrets in the full Git history | gitleaks | any match |
| Packages and settings | Trivy, on `package-lock.json` and the config files | a high or critical finding that has a fix |
| Static analysis | CodeQL, on the TypeScript and the workflows | results go to the Security tab; they do not fail the run |

Dependencies are locked in `package-lock.json`, and CI installs them with `npm ci`.
[`.github/dependabot.yml`](.github/dependabot.yml) proposes package and action updates each week.

## What is not covered yet

- Rate limits live in each function instance's memory. They reset on a cold start and are not shared between
  instances. Anyone can make more accounts with an email link, which multiplies the per-user limits.
- No Content-Security-Policy header.
- No payment webhook. A pass is granted only when the buyer's browser calls verify after paying.
- Saved trip data has no size limit; only the title is capped.
- Admin rights depend on an email list. The code does not require MFA for the admin account; turn it on in Supabase.
- Netlify builds with `npm install`, not `npm ci`.
- No audit log of payments or admin actions beyond the `orders` and `passes` rows and Netlify's function logs.
- No test covers `checkout.mts` or `verify.mts` end to end.
