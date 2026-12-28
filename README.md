# Dominion City Ado Road — Member App

A mobile-first web app for **Dominion City Ado Road**. It covers member registration, QR check-in for each service, first-timer follow-up, and an admin dashboard for attendance, services, announcements and roles.

> **Status:** the app has two backends. **Preview mode** uses in-memory sample data and needs no setup. The **Supabase backend** (database, Row Level Security, email codes, flyer storage) is used once the variables below are set and the migrations are applied. See [Supabase setup](#supabase-setup).

---

## Stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, Cache Components / Partial Prerendering) |
| UI | React 19, TypeScript (strict), Tailwind CSS 4, shadcn/ui on Radix, lucide-react, sonner |
| Forms & validation | react-hook-form + Zod 4. The same schemas run on the client and again in server actions |
| QR | `qrcode`, rendered server-side as SVG |
| Backend | Supabase: Postgres with RLS, Auth and Storage (`@supabase/ssr`, `@supabase/supabase-js`) |
| Tests | Vitest |

## Getting started

Requires Node.js 20.9+ (developed on Node 24).

```bash
npm install
npm run dev          # http://localhost:3000
```

With no Supabase variables set, the app starts in **preview mode** and shows a banner saying so.

### Preview accounts

Every account uses the password **`Preview2026`**. The sign-in page has quick-fill buttons for them.

| Email | Role |
|---|---|
| member@preview.local | Member (no admin role) |
| super@preview.local | Super admin |
| attendance@preview.local | Attendance admin |
| content@preview.local | Content admin |
| leader@preview.local | Leadership viewer (read-only reports) |
| volunteer@preview.local, volunteer2@preview.local | Follow-up volunteer |

You can also register a new account. In preview mode the 6-digit verification code is shown on the verify page, labelled "Preview mode", instead of being emailed.

Preview data lives in server memory. It **resets whenever the server restarts** and isn't shared between server instances.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit and data-layer tests |

## Environment variables

Copy `.env.example` to `.env.local`. **Never commit real values.**

| Variable | Exposure | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | public | Base URL encoded in QR codes. If it's empty, the URL comes from the incoming request |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL. Setting it switches the app out of preview mode |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon / publishable key (public by design; RLS protects the data). `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is accepted as an alias |
| `QR_TOKEN_SECRET` | **server only** | HMAC secret for QR tokens, at least 32 characters. Required once Supabase is configured |

The Supabase **service-role key must never** be put in a `NEXT_PUBLIC_` variable or imported into client code. This app doesn't use it at all.

Setting only one of the two Supabase variables is an error, so a misconfigured deployment can't quietly serve sample data. `NEXT_PUBLIC_` values are fixed at build time: rebuild after changing them.

## Supabase setup

1. **Apply the migrations** in `supabase/migrations/` (they only create new objects, and stop if a name is already taken):
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push --dry-run   # review first
   supabase db push
   ```
   Without the CLI, paste each file into the SQL editor in filename order and run it once. If the first four are already in place, run only `20261227090400_admin_update_member.sql`; it adds the function behind **Edit details** on the member page. Everything else works without it.
2. **Run the security checks:** paste `supabase/tests/security_checks.sql` into the SQL editor. It ends with "All security checks passed" and rolls back everything it creates.
3. **Auth settings** (dashboard > Authentication):
   - Email provider on, **Confirm email** on, OTP length **6**, OTP expiry **600** seconds, minimum password length 8.
   - "Confirm signup" email template: use `supabase/templates/confirmation.html`. The default template sends a link, but this app asks for the code (`{{ .Token }}`).
   - **Custom SMTP.** Supabase's built-in email sender is only meant for testing and is tightly limited.
   - Review the rate limits. Requests reach Supabase from the Next.js server, so many members can share one IP address.
4. **Set the variables** in `.env.local` (or your host's settings), including `QR_TOKEN_SECRET`, then restart or rebuild.
5. **Create the first super admin.** Register and verify in the app, then run this once in the SQL editor. Later roles are assigned at `/admin/roles`.
   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'super_admin' from public.people where email = 'you@example.org' and auth_user_id is not null;
   ```
6. Sign in as that admin and add the Sunday and midweek schedules at `/admin/services/schedules`. The database starts empty.

## Features

**Members**
- Register, verify email with a 6-digit code, sign in and sign out.
- Two-step profile completion. First-timers also answer: how they heard about the church, whether they'd like a follow-up, and the best time to contact them.
- Home page shows today's service and check-in status, a "you're checked in" confirmation, and the latest announcements.
- Announcements page (`/announcements`) shows the permanent Sunday service times, published announcements and the church location.
- Service times, address and social links live in `src/lib/church-info.ts`. They are not announcements and never create services or QR codes. Update the YouTube Live link there when the stream changes.
- Attendance history and profile editing.

**QR check-in**
- Each service has its own QR code. Scanning it opens `/c/<token>`.
- A visitor who isn't signed in sees the service details and can sign in or register. Once onboarding is done they're checked in automatically and returned with a welcome message.
- Check-in is **idempotent**: one record per person per service. Scanning again shows "already checked in" with the original time.
- Check-in follows each service's window (opens / closes). An admin can open a service early or close it.

**First-timers and follow-up**
- A person's first recorded check-in marks them as a first-time attendee and opens a follow-up case.
- The overview also lists people who attended the previous service of the same kind but haven't checked in to this one ("previous-service attendees not present").
- In the follow-up workspace, admins assign cases to volunteers, and volunteers record contact attempts (method, outcome, short operational note) and close cases. **Volunteers see only the cases assigned to them.**

**Admin dashboard** (`/admin`, by role)
- Overview KPIs for a chosen service: attendees, first-timers, returning attendees, not present, return rate and pending follow-up. Also an attendance trend chart with a table view.
- Attendance list for each service, manual add/remove, and **CSV export**. The export escapes values that could be read as spreadsheet formulas and needs the `attendance:export` capability.
- Services: create and edit, recurring schedules (Sunday and midweek by default), generating upcoming services, open/close/cancel, and a printable QR poster. You can regenerate a QR code, which revokes the old one.
- Members directory and duplicate-profile merge.
- Announcements: draft, schedule, publish, expire and pin, with optional images (JPEG, PNG or WebP, checked by magic bytes, max 3 MB).
- Roles: assign and revoke admin roles (super admin only). An admin can't remove their own super-admin role.

## Architecture

```
src/
  app/                 routes: (auth), (member), c/[token] check-in, admin/*
  components/          ui/ (shadcn), shared/, layout/, admin/, brand/
  features/<module>/   server actions and UI for each module
  lib/
    domain/            types, labels, pure business rules
    auth/              capabilities per role, session helpers
    data/              Repository + AuthService interfaces
      preview/         in-memory adapter
      supabase/        Supabase adapter
    validation/        Zod schemas shared by client and server
    qr/                token derivation/hashing, SVG rendering
    supabase/          server and signed-out client factories, cookie options
  proxy.ts             redirects signed-out users away from protected routes
tests/                 Vitest suites
supabase/
  migrations/          schema, security (RLS), functions, storage, admin member editing
  templates/           verification email
  tests/               SQL security checks
```

- **Data access goes through a single interface** (`src/lib/data/repository.ts`). Every method takes the acting user (`Actor`) and checks capabilities itself. Pages and actions never decide access on their own. `src/lib/data/index.ts` picks the adapter: preview when Supabase isn't configured, Supabase otherwise.
- **The database enforces access.** Members and admins get read-only table access filtered by RLS. Every write goes through a SQL function that identifies the caller from their session, checks the capability, and writes the audit log in the same transaction. `private.role_has_capability()` must stay in step with `permissions.ts`.
- **People and accounts.** `people` holds everyone the church has a record of. A person row is created when an email address is confirmed; imported records have no account and can be merged into one.
- **Roles never come from the client.** They're read from the store for the signed-in user. The capability map is in `src/lib/auth/permissions.ts`.
- **Server-first rendering.** Pages are server components, and request-specific data streams in behind Suspense (Partial Prerendering). Announcements are cached and invalidated by tag when they change.
- **Times** are stored as UTC and shown in **Africa/Lagos**.

### QR token design
- token = `base64url(HMAC-SHA256(QR_TOKEN_SECRET, "qr:v1:<random id>"))`, 43 characters. **Only `sha256(token)` is stored**, so a database leak can't produce working QR codes.
- QR codes contain **no personal data**, only the service token URL.
- A token works only for its service's check-in window. Regenerating it revokes the old one. Malformed tokens are rejected before any lookup.

## Security notes

- Passwords are hashed with scrypt in preview. Verification codes are stored hashed, expire after 10 minutes and allow 5 attempts. Sign-up, resend and sign-in responses don't reveal whether an email is registered.
- Sign-in, registration, code resend and check-in are rate-limited. *In preview the limiter is in memory, for each process. With Supabase, check-in is limited in the database and the rest by Supabase Auth.*
- Session cookies are httpOnly and SameSite=Lax in both modes. The proxy renews the Supabase session.
- Post-login redirects (`?next=`) are restricted to same-site relative paths.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS. The `X-Powered-By` header is disabled.
- Passwords, codes and tokens are never logged.
- Follow-up notes are capped at 280 characters, and the form tells volunteers not to record prayer requests, counselling or other sensitive matters.

## Privacy (Nigeria Data Protection Act 2023)

The app collects names, contact details, date of birth and attendance. **Before it goes live**, the church should:
- publish a privacy notice and link to it from registration (the copy is still to be supplied),
- set a retention policy for attendance and follow-up records,
- name who can access member data and review role assignments regularly,
- provide a way for members to request their data or have it deleted.

## Testing and verification

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

The Vitest suites cover domain rules, validation schemas, CSV escaping, safe redirects, QR tokens, and the preview data layer: check-in idempotency, first-visit detection, revoked tokens, role enforcement, follow-up privacy for volunteers, announcement expiry, role assignment, profile merge, and idempotent schedule generation. These tests run against the **preview adapter**. Database access rules are checked by `supabase/tests/security_checks.sql`.

On Windows, run the tests from a path with an uppercase drive letter (`C:\...`). From `c:\...` Vitest fails with "failed to find the runner".

## Known limitations

- Preview data is in memory: it resets on restart and isn't shared between instances, so it's unsuitable for real use.
- There's no "forgot password" flow yet.
- A service can't span midnight (Lagos time).
- A draft announcement's flyer is in a public bucket under a random name: it isn't listed anywhere, but anyone given the exact URL can open it.
- The logo is a 148×148 PNG (`public/brand/logo.png`, also `src/app/icon.png` and `apple-icon.png`). A larger or SVG version would look sharper on print posters.

## Not built yet

- Forgot-password flow, privacy notice page, and member data export/deletion requests.
