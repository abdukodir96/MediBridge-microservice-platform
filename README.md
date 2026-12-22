# MediBridge

Korea medical tourism marketplace — microservice platform connecting
international patients with verified Korean clinics.

## Screenshots

<!--
  Drop real PNGs from the running app into docs/screenshots/ using the
  filenames below (priority order — the first 2-3 matter most):
    1. landing.png        — Landing page
    2. find-clinics.png   — Find Clinics, filters/search visible
    3. booking.png        — Booking flow or Payment screen, escrow "locked
                             price" badge visible — the screen that shows the
                             most engineering depth
    4. dashboard.png      — Patient My Page or Clinic Dashboard, real data
    5. chat.png           — Chat, showing the real-time feature
-->

![Landing page](docs/screenshots/landing.png)
![Find Clinics](docs/screenshots/find-clinics.png)
![Booking flow](docs/screenshots/booking.png)
![Dashboard](docs/screenshots/dashboard.png)
![Chat](docs/screenshots/chat.png)

## Architecture

- **gateway** — API Gateway (NestJS)
- **core** — Core service (NestJS + GraphQL + MongoDB)
- **payment** — Payment service (NestJS + PostgreSQL)
- **chat** — Chat service (NestJS + Socket.io)
- **ai** — AI service (Python + FastAPI)
- **web** — Frontend (Next.js)

## Getting started

```bash
cp .env.example .env   # fill in JWT_SECRET: openssl rand -hex 32
docker compose up --build
```

This starts everything — MongoDB, PostgreSQL, and all five NestJS/Python
services (`core`, `gateway`, `payment`, `chat`, `ai`) — with services able
to reach each other by their Compose service name (e.g. `core`, `payment`)
instead of `localhost`. No cloud accounts or manual DB setup needed —
except optionally `GEMINI_API_KEY` (see Translation below), which just
disables chat translation if left blank.

Once it's up:

- Gateway GraphQL: http://localhost:3000/graphql
- Core GraphQL (direct): http://localhost:3001/graphql
- Payment: TCP-only and not published, reachable from `core` on port 3004
- Chat (Socket.io): ws://localhost:3005
- AI service (translation): http://localhost:8000 (this machine only)

To run a service without Docker, copy its `apps/<name>/.env.example`. The
services need Node 22.12 or newer, the tests of `core` need Node 24.9 or newer
(Jest cannot load NestJS 12, which is published as ES modules, before that).

Databases start empty. To seed fixture accounts (a verified clinic + a
patient) for manual testing:

```bash
docker compose exec core npx ts-node -r tsconfig-paths/register src/seed/seed-fixtures.ts
```

## Before going to production

- `NODE_ENV=production` — turns GraphiQL, introspection, stack traces and
  "any origin" CORS off. `core` and `chat` then refuse to start with the
  example `JWT_SECRET` or one shorter than 32 characters.
- `CORS_ORIGINS` — the web app's address. Empty means no browser may call the
  API in production.
- `TRUST_PROXY_HOPS` — the number of proxies in front (nginx = 1). Left at 0
  behind a proxy, all visitors share one IP in the rate limits; set too high,
  clients can fake their IP.
- `SMTP_*`, `MAIL_FROM`, `SITE_URL` — without them nobody can reset a password
  or confirm an email. Turn click tracking off at the mail provider: it routes
  the links in mails, which let their holder set a password, through its
  servers.
- **`/files` next to `/graphql`** — documents go through `core`, so a proxy in
  front has to pass `/files` on too and allow request bodies of 11 MB (nginx:
  `client_max_body_size 11m`).
- `TCP_HOST` — `core` and `payment` listen for internal messages on loopback
  by default. Those messages carry no authentication (Payment's move money),
  so use `0.0.0.0` only inside a private network and never publish the ports.

## Security

Login is hardened against brute-force and enumeration:

- **No user enumeration.** "No such email" and "wrong password" return the
  same `Invalid credentials` message, and a nonexistent-email login still
  pays for a `bcrypt.compare()` against a dummy hash — so a real account and
  a fake one take the same time to reject, closing the timing side-channel
  too.
- **Exponential-backoff lockout, scoped to email+IP** (not email alone) — a
  `LoginAttempt` record (no Redis needed) locks out further attempts for
  30s → 2m → 8m → up to 30m as failures pile up. Scoping to the IP pair
  means an attacker hammering one account from one IP can't lock the real
  owner out from logging in elsewhere. The email is normalized first and the
  IP is `req.ip`, never the raw `X-Forwarded-For` header, so neither
  `User@x.com` spellings nor a forged header give fresh attempts.
- **Adaptive hCaptcha.** After 3 failures on the same email+IP, the next
  login attempt requires a verified hCaptcha token (checked server-side
  against hCaptcha's `siteverify` API) — real users essentially never see
  it, since 1-2 mistyped passwords are unpunished.

Other rules the code relies on:

- **Public queries never carry contact details.** A review's `patient` is a
  `ReviewAuthor` (nick, image, country, language), and `Clinic.owner` resolves
  only for an admin or the owner.
- **Status and role come from the database on every request**, not from the
  30-day token. Chat asks Core the same question at the handshake.
- **Socket payloads are checked to be plain id strings** before any query — an
  object such as `{ "$gte": "..." }` would run as a MongoDB operator.
- **Money moves only on the exact status that was read.** Cancelling and
  paying at the same moment can end in one of two states: paid and held, or
  cancelled and refunded.

## Password reset and email confirmation

Core sends the mails over plain SMTP (any provider, see `.env.example`), in the
4 languages of the site. To try it without a provider, catch the mails locally
and read them at http://localhost:8025:

```bash
docker run -p 1025:1025 -p 8025:8025 axllent/mailpit
# apps/core/.env: SMTP_HOST=localhost SMTP_PORT=1025 MAIL_FROM=test@medibridge.example
```

**What an unconfirmed member can do.** Log in, browse, edit their profile and
chat, but not request a booking or list a clinic (`EmailVerifiedGuard`). Two
groups are never restricted: accounts older than this feature (they have no
`memberEmailVerified` value), and everyone while mail is not configured.
Changing the email address asks for confirmation again. To restrict more or
less, add the guard to a resolver or remove it.

The rules behind it:

- **Links work once and expire** — after 30 minutes (reset) or 24 hours
  (confirmation). Only the SHA-256 of a token is stored. Using a reset link
  ends the member's other links.
- **The token sits behind a `#` in the address**, which browsers send to no
  server, so it reaches neither access logs nor the `Referer` header. The page
  removes it from the address bar at once.
- **The links are built from `SITE_URL`**, never from the request's headers.
- **Asking for a reset answers the same, equally fast, for any address.** The
  lookup and the mail happen after the answer. (Signing up still says when an
  address is taken.)
- **Limits**: 3 mails per address and 10 reset requests per IP in 30 minutes,
  kept in MongoDB, on top of the 5 requests per minute per IP.
- **A new password ends every login.** Tokens carry the member's
  `memberTokenVersion`, which a reset raises. Open chat connections are checked
  again every minute.
- **Changing the email needs the current password.** Whoever controls the
  address can reset the password, so a stolen login token must not be enough.
- **Confirming takes a button press**, because mail programs open links by
  themselves to scan them.

Tests for these rules need a MongoDB on `localhost:27017` (they use and drop
their own database) and send no mail: `cd apps/core && npm run test:e2e -- account`.

## Translation

Chat messages are translated by a small FastAPI service (`apps/ai`) calling
Gemini. Two deliberate design choices:

- **Never blocks sending.** A message is saved and broadcast (`newMessage`)
  immediately; translation happens afterward, best-effort, and patches the
  message in place with a follow-up `messageTranslated` event once (if) it
  succeeds. A slow or fully-down AI service never adds latency to sending a
  message — same failure-open philosophy as the Payment integration (core
  flow first, auxiliary service optional).
- **Per-message translation direction, not a single room language.** Each
  chat room has two independent sides (patient, clinic owner — or admin,
  clinic owner for support rooms), and their `memberLang` values are
  fetched from Core once and frozen onto the room (`roomPatientLang`,
  `roomClinicOwnerLang`) when it's opened — denormalized on purpose to
  avoid a live TCP round-trip to Core on every single message. Translation
  target is resolved per-message from `messageSenderId`: a patient's
  message is translated into the clinic's language and vice versa. Admin
  messages are assumed English (the panel's working language) rather than
  stored per-admin, since an `ADMIN_CLINIC` room is a shared inbox any
  admin can post in — there's no single admin to freeze a language for.

## SEO / Internationalization

The public route tree (`app/[locale]/...`) is served in 4 languages —
English, Chinese, Korean, Japanese — via `next-intl`, chosen deliberately in
that priority order: Google doesn't operate in China, so Chinese is the one
market standard SEO can't reach at all; Korean matters for local (Naver)
search; Japanese is lower priority since Google already indexes English
content reasonably well there.

- **`localePrefix: "as-needed"`** — the default locale (English) gets no URL
  prefix (`/clinics`, not `/en/clinics`), so every hardcoded `href="/clinics"`
  already in the codebase keeps working unchanged. Only non-default locales
  need a prefix (`/zh/clinics`). `/en/...` itself 307-redirects to the
  unprefixed path to avoid duplicate-content SEO issues.
- **`/clinics` is server-rendered**, not client-fetched — this was the
  highest-priority fix, since Baidu (the search engine that actually matters
  for the Chinese market) doesn't reliably execute JavaScript the way Google
  does. A client-rendered page is effectively invisible to it. Verified via
  plain `curl` (no JS) returning real clinic names in the HTML.
- **Root layout stays singular** — `app/layout.tsx` (fonts, Apollo
  `Providers`, global CSS) was deliberately *not* duplicated into a second
  "root layout" under `[locale]/`. It reads the locale itself via
  `getLocale()`/`getMessages()` (`next-intl/server`), which resolves to the
  default locale automatically for every route outside `[locale]`
  (dashboard, admin — English-only, unprefixed, unaffected).
- Internal links/pagination on translated pages use `@/i18n/navigation`'s
  `Link`/`useRouter` (not `next/navigation`'s) — the locale prefix is added
  automatically, so page code never manually threads a locale through a URL.
- Checkbox/filter state (specialty, language) is keyed on the backend enum
  value (e.g. `PLASTIC_SURGERY`), never on the displayed label — the label
  is resolved per-locale from `messages/*.json`. This was a deliberate fix:
  the original filter UI used the English label itself as the filter's
  identity, which would have silently broken filtering on every non-English
  page.

## Listing a clinic

`/clinics/new` (header "For Clinics", footer "List your clinic", and the empty
My Clinic dashboard) lets a `CLINIC` account add its clinic, in all 4
languages. The clinic starts as `PENDING`, and the same page then shows its
status until an admin approves it in the review queue. Photos and license
documents are optional and need the Cloudinary keys; an admin sees in the queue
whether there are licenses and decides.

## Reviews

The clinic page shows the clinic's real reviews. A patient writes one in My
Page, only for their own completed booking and once per booking (1,000
characters at most). Its author or an admin can delete it on the clinic page
(`deleteReview`); the rating is then counted again, and the booking is free for
a new review. The clinic itself can't delete reviews.

The rating and review count of the clinics from `seed:fixtures` are invented,
so those pages can say "312 reviews" above an empty list.

Tests (real MongoDB, own database): `cd apps/core && npm run test:e2e -- review`.

## License and medical documents

Clinics add license documents while listing the clinic, or later on the same
page or in the clinic profile. Patients add medical documents to a booking
request. PDF, JPG and PNG, 10 MB each, 5 per clinic or booking.

| | Who can open it |
| --- | --- |
| License | the clinic's owner and admins |
| Medical document | the patient who uploaded it and the clinic of that booking |

Everyone else gets "not found", admins included for medical documents. The
clinic loses access when the booking is cancelled or the clinic is not verified
(any more). Only whoever uploaded a file can delete it. All of these rules are
in `FileService` (`apps/core/src/components/file`).

- **There is no link to a document.** The browser asks `core` (`GET /files/:id`)
  with the login in a header, `core` checks the rules at every request and passes
  the content on. It fetches it from Cloudinary with a signed address that is
  valid for one minute and never leaves the server.
- **In Cloudinary** they are `raw` files of the type `authenticated` with a
  random name. Free accounts block the delivery of PDF files by default: if PDFs
  can be uploaded but not opened, allow them under Settings > Security. Everyone
  who can log in to the Cloudinary account can see the files, so keep that
  account to as few people as possible.
- **The type is read from the first bytes**, not from the name, and the saved
  name always gets the matching extension. Documents are only ever downloaded,
  never shown inside the site. They are not scanned for viruses.
- **Limits**: 30 uploads per member and hour, 15 files that belong to no
  submitted form.
- **How long they are kept** (`file-cleanup.service.ts`, runs every hour): files
  of a form that was never submitted 1 day; documents of a cancelled booking
  until the next run; other medical documents until 90 days after the preferred
  date or the last change of the booking, whichever is later; licenses until the
  owner removes them.

Tests for these rules need a MongoDB on `localhost:27017` and use a stand-in for
Cloudinary: `cd apps/core && npm run test:e2e -- file`.

## Known limitations / tech debt

### Backend

- **Cloudinary uses the Root API key's secret**, not a scoped key — a
  scoped key was created but its dashboard role never granted upload
  permissions in the time available. Must be swapped for a properly scoped
  key before production; the Root key has unrestricted account access.
- **hCaptcha is running on the official public test site key + secret**
  (`10000000-ffff-ffff-ffff-000000000001` / a fixed test secret), which
  always passes verification. Must be swapped for real dashboard keys
  before production — right now the captcha step is a no-op against real
  attackers.
- **Rate limiting / login lockout state is in-memory**, per Node process
  (NestJS's default `ThrottlerModule` storage, and the `LoginAttempt`
  Mongo collection is per-document but the guard's own counters aren't
  distributed). Fine for a single instance; horizontally scaling `core`
  would need a shared store (Redis) so limits apply across all instances
  instead of resetting per-process.
- **~~A clinic owner with multiple clinics is not fully supported~~ —
  fixed at the source.** `createClinic` now rejects a second clinic for an
  owner that already has one, so the `getMyClinic` "which one?" ambiguity
  can't arise for any new account. A unique index on `clinicOwnerId` (PENDING
  clinics only) also stops two simultaneous requests; MongoDB doesn't build it
  while an owner still has two PENDING clinics. Existing fixture data (one
  owner with ~25 clinics, from earlier testing) still has the old duplicates —
  harmless test artifact, not a live bug, left as-is.
- **`overrides` in `apps/payment/package.json`.** The Prisma 7 CLI pins
  versions of `mysql2` and `effect` with known vulnerabilities, and no stable
  Prisma release has the fixed ones yet. The overrides install the fixed
  versions. Remove them once `npm audit` stays clean without them.
- **Orphaned Cloudinary files.** Replacing or removing an uploaded image
  (gallery photo, procedure image, avatar) never deletes the old file from
  Cloudinary — accepted as an MVP tradeoff, no delete-asset flow exists yet.
- **Dashboard stat cards are computed client-side from a capped fetch**
  (`limit: 50`, the backend's `@Max(50)` DoS guard) rather than a true
  backend aggregation — accurate for any account with 50 or fewer bookings,
  approximate beyond that. Real scale needs a `$count`/`$sum` aggregation
  query instead.
- **`Booking` has no separate `paymentStatus` (HELD/RELEASED).** A
  `COMPLETED` booking doesn't distinguish "escrow released" from "patient
  hasn't confirmed yet" — the distinction currently lives only in whether
  `confirmCompletion` has been called, not in a queryable field.
- **Room languages are denormalized at room-creation time, not live.** If a
  member changes their `memberLang` after a chat room already exists, that
  room keeps translating into the old language — same staleness trade-off
  as booking price locking, made for the same reason (avoid a live Core
  round-trip per message). A settings change doesn't retroactively fix
  open rooms.
- **A failed translation is silently dropped, with no retry.** If Gemini
  times out or errors once, that message just never gets a
  `messageTranslatedText` — there's no retry queue or dead-letter handling.
  Acceptable for a best-effort feature; would need a job queue (which is
  exactly what RabbitMQ, below, would be for) to do better.

### Frontend

- **Clinic-initiated chat isn't supported** — a clinic can reply inside an
  existing room but can't start a new conversation with a patient; only the
  patient (or an admin) can open the first message.

### SEO / Internationalization — next concrete steps

`/clinics/[id]`, `/clinics/new`, `/login`, `/signup`, the password and email pages, and `/booking/new` are now translated
(EN/ZH/KO/JA) alongside Landing and `/clinics`, using the same `useTranslations`
/`getTranslations` pattern. Checkbox/filter identity vs. display-label
separation, and cross-page navigation via `@/i18n/navigation` (not
`next/navigation`) so the locale prefix survives client-side pushes, both
carried over from `/clinics`.

- **Not every string in these three pages has a translation yet** — only
  the keys the translation files actually define were wired (e.g. auth's
  "Remember me", booking's "Date of birth" label, and
  several `auth.signup.*` keys with no corresponding form field —
  `fullNameLabel`, `countryLabel`, `languageLabel` — stay English). Expected
  and deliberate: translating what exists, not inventing new form fields or
  copy to fill out an in-progress message catalog.
- **`booking.success`** (the "your request was submitted" banner) has a
  translation key but is never wired — it lives in `dashboard-screen.tsx`,
  which is deliberately outside `[locale]` (dashboard/admin stay English by
  design). Translating one string there without translating the rest of the
  dashboard would be inconsistent, so left as-is.
- **~~Mixed-target client navigation (`useRouter().push()`) is a latent
  trap~~ — resolved.** Two explicit navigation utilities now exist:
  `@/i18n/navigation` (locale-prefixed, for paths under `[locale]` —
  `/`, `/clinics`, `/clinics/new`, `/login`, `/signup`, `/booking/new`) and
  `@/lib/plain-navigation.ts` (plain Next.js navigation, for
  `/dashboard/*` and `/admin/*`, which live outside `[locale]`). Every
  `useRouter`/`Link`/`usePathname` import in the app was audited and routed
  to the correct one; components that genuinely mix both target types
  (`auth-screen.tsx`, `booking-flow.tsx`, `site-header.tsx`,
  `nav-auth-links.tsx`) hold two router/Link instances side by side, one per
  scope. Verified live across all 4 locales: direct loads and rendered
  `<a href>` targets on `/`, `/clinics`, `/login`, `/booking/new`,
  `/dashboard/*`, `/admin`, and the 404 page all resolve correctly with no
  404s or lost locale prefixes.
1. **Deploy phase (domain, VPS/hosting, SSL, swap every test credential for
   real ones — Cloudinary, hCaptcha, Gemini)** — not started. Blocks and is
   blocked by (2): search engines can't index what isn't live at a real
   domain.
2. **Search console registration — Baidu Webmaster Tools, Naver Search
   Advisor** (plus Google Search Console) — not started, depends on (1)
   being done first.

`sitemap.ts`/`robots.ts`/JSON-LD are now built (see below) — that closes out
Phase 2 entirely; only the two items above remain.

### Content translation (clinic/procedure names & descriptions)

Static UI strings are translated via message files (above); *content*
(`clinicName`, `clinicDesc`, `procedureName`, `procedureDesc` — typed in by a
clinic owner, always in English today) is a separate problem, solved
separately: `getClinic`/`getClinics`/`getProceduresByClinic` all take an
optional `locale` argument. English (or no `locale` at all — existing
callers are unaffected) returns content exactly as authored; any other
supported locale returns an AI-translated version, cached in a new
`ContentTranslation` collection (`{ entityType, entityId, locale, fields,
sources }`, unique per triple) so the AI service is only called when a field's
original text is new or was edited, not once per page view.

- **Fail-open, and only caches on full success.** If the AI service errors
  or times out, the field falls back to its original English text for that
  request — and the result is deliberately **not** cached, so the next
  request retries instead of a transient outage (confirmed live during
  testing — Gemini returned a real `503 UNAVAILABLE` "high demand" twice)
  freezing a clinic in English forever.
- **Sequential per-entity, not batched.** A `/clinics` listing page
  translates each clinic's name one request at a time; the first visitor to
  hit an untranslated locale for a given page pays for that (a few seconds,
  confirmed live: ~2-5s cold vs. ~0.1s once cached). Acceptable for a demo;
  a production version would add a `/translate-batch` endpoint to the AI
  service (one Gemini call for N strings) or a pre-warm script that
  populates the cache for all clinics/locales ahead of time.
- **Source language is hardcoded to English** — there's no clinic-facing
  UI for entering content in another language, so there's nothing to
  detect.

### Sitemap, robots.txt, structured data

- **`app/robots.ts`** — allows everything except `/dashboard/`, `/admin/`,
  `/booking/` (private or login-gated, not SEO targets), points crawlers at
  the sitemap.
- **`app/sitemap.ts`** — every static public path (`/`, `/clinics`, `/login`,
  `/signup`) × all 4 locales, plus every VERIFIED clinic's profile page ×
  all 4 locales, each with `alternates.languages` — Next.js's built-in way
  to emit `hreflang` annotations directly in the sitemap XML (Google's
  documented preferred method over per-page `<link rel="alternate">` tags
  for a multi-page site), including `x-default` pointing at the unprefixed
  English URL. Paginates through `getClinics` in batches of 50 (the
  backend's `@Max(50)` cap) rather than assuming everything fits in one
  request — correct at today's fixture size (27 clinics) and beyond it.
  Confirmed live: 124 `<loc>` entries = (4 static + 27 clinics) × 4 locales,
  each with all 4 `hreflang` alternates plus `x-default`.
- **JSON-LD (`MedicalBusiness` schema)** on `/clinics/[id]` — `name`/
  `description` reflect whatever this request's locale already resolved
  them to (English or AI-translated), so the structured data always matches
  what's actually displayed, not a separate/stale copy. Adds
  `aggregateRating` (rating stars in Google search results, a real
  click-through driver) when a clinic has reviews.
  - **Real security fix during implementation**: `clinicDesc` is
    clinic-owner-authored freeform text, and `JSON.stringify()` does *not*
    escape `</script>` — embedding it unescaped inside
    `dangerouslySetInnerHTML` would let a malicious clinic description break
    out of the `<script>` tag and inject arbitrary HTML/JS into every
    visitor's page (stored XSS). Fixed by escaping `<` to its Unicode form
    before embedding — same JSON-LD, safe either way.
- Not built: `BreadcrumbList` and `Organization`/`WebSite` structured data
  (lower-value, explicitly deferred), and `changeFrequency`/`priority`
  tuning beyond reasonable defaults.

### Deliberately not built

- **AI clinic recommendation** — matching a patient's stated needs (budget,
  procedure, language) to relevant clinics via the AI service. Chat
  translation was prioritized first since it serves the platform's core
  promise (the language barrier) directly and had a ready-made hook
  (`Message.messageTranslatedText`, already in the schema, unused until
  now); recommendation needs its own new UI surface (a results view) and
  is a separate, larger pass.
- **AI medical Q&A chatbot** — same reasoning: a new chat-like UI surface
  of its own, out of scope for this pass.
- **RabbitMQ** — no async message queue between services yet; everything
  is synchronous TCP (Gateway ↔ Core/Payment) or direct GraphQL/HTTP (Chat
  ↔ AI). Would matter most for retrying failed translations (see above).

### Chat

- **No "new message" notification outside a joined room.** A member only
  receives `newMessage` events for rooms they've explicitly `joinRoom`'d in
  the current socket session — there's no unread-message signal for rooms
  they haven't joined yet. Plan: auto-join a member to all of their rooms
  (from `getMyRooms`) right after `handleConnection` authenticates them, so
  they get live updates across all their conversations without an explicit
  join per room.
