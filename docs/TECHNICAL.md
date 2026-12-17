# SASS Website: Technical Guide

How the South Asian Sociological Society website works, for anyone who maintains it. To put the site live, follow [GO-LIVE.md](GO-LIVE.md) instead.

## What the site does

- Public pages: about, committees, conferences, journal, events, contact.
- Member accounts: sign-up with an emailed code, profile, profile photo.
- Paid membership through Razorpay, with an emailed certificate and receipt.
- Paid conference registration through Razorpay, open to guests.
- An admin panel at `/admin` to see, export, approve, remove and import members, and to see event registrations and payments.

The site expects 30 to 50 sign-ups a month, so everything is chosen to be cheap and simple rather than to scale.

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router) | Pages, server actions and API routes in one app |
| UI | React 19, Tailwind 4, Framer Motion | Forms use react-hook-form with Zod |
| Database | Postgres with Drizzle ORM | Neon Free (version 18) in production, Docker locally, PGlite in tests |
| Auth | Better Auth | Password plus emailed codes, no social logins |
| Payments | Razorpay Orders API and Checkout | Plain `fetch`, no SDK |
| Email | Resend | 3,000 a month and 100 a day on the free plan |
| PDFs | pdf-lib | Made on demand, nothing stored on disk |
| Hosting | Render Free | Runs `next start` as one long-lived Node process, set up by `render.yaml` |
| Keep-awake ping | cron-job.org | Calls `/api/ping` every 10 minutes |
| Scheduled jobs | GitHub Actions | Daily job and nightly backup |

## Folder map

```
src/
  app/            Routes only. Pages stay thin and call backend functions.
    admin/        Admin panel. Every page calls requireAdmin().
    api/          auth, webhooks/razorpay, cron/daily, health,
                  documents/receipt, documents/certificate, admin/export
  backend/        Server-only code.
    admin/        Member operations, reports, CSV import, admin actions
    auth/         Better Auth setup, requireSession(), requireAdmin()
    contact/      Contact form
    db/           Drizzle schema, sequential numbers
    documents/    Certificate and receipt PDFs, and who may download them
    email/        Sender and templates
    jobs/         Daily job
    members/      Membership rules and queries
    payments/     Orders, confirmation, webhook, Razorpay and fake gateways
    profiles/     Profiles and the members list
    test/         Test database and harness
    runtime.ts    Wires the real mailer and gateway together
  frontend/       Browser code.
    components/   UI by feature
    content/      Static page content, navigation, legal text
    lib/          Razorpay Checkout loader, photo resizing, auth client
  shared/         Used by both sides. Validation, plans, events, money, config.
drizzle/          Generated SQL migrations
e2e/              Playwright browser tests
scripts/          migrate.mjs and check-setup.mjs
.github/workflows Daily job and nightly backup
```

ESLint enforces the split. `src/frontend` can only import `@/backend/**/actions`, and `src/shared` can import neither side. `src/app` can import anything.

## Database

Schema is in `src/backend/db/schema/`.

| Table | Holds |
|---|---|
| `user`, `session`, `account`, `verification`, `rate_limit` | Better Auth. `user.banned` is how a member is removed. |
| `profiles` | Name, phone, designation, institution, country, bio, research interests, education, experience, publications, website, LinkedIn, X, Google Scholar/ORCID, photo, directory opt-out, email opt-in |
| `announcements`, `announcement_deliveries` | Emails written in Email Members, and who has been sent each one |
| `memberships` | Plan, status, member number, dates. A partial unique index allows one live membership per person. |
| `event_registrations` | One row per attempt. A partial unique index allows one confirmed registration per email per event. |
| `payments` | One row per Razorpay order, for either a membership or a registration |
| `counters` | Sequential numbers for members, receipts and registrations |
| `journal_papers` | Journal work: title, authors, abstract, status, who decided |
| `journal_files` | The uploaded files, kept apart so lists never load them |

Membership status moves like this:

```
                     (plan needs approval)
paid ──────────────► pending_approval ──approve──► active ──end date──► expired
  │                        │                         │
  │ (no approval)          └──reject + refund──► rejected
  └────────────────────────────────────────────► active ──remove──► removed
```

Profile photos are kept in the database as small data URLs, at most 400 KB. The browser crops and shrinks them first. The disk on Render is wiped on each deploy and restart, so nothing may be stored there.

Migrations: change the schema, run `npm run db:generate`, commit the file in `drizzle/`. Render applies it through `npm run db:deploy` at the end of each build, because its Free plan has no pre-deploy step.

## How the main flows work

### Signing up

1. `/signup` collects name, phone, email, designation and password in the browser.
2. Better Auth emails a 6-digit code. Nothing is saved yet.
3. The person enters the code on the same screen. `signIn.emailOtp` creates the account and signs them in.
4. `completeSignupAction` sets the password and creates the profile.
5. They return to the page in `?next=`, which is `/membership` by default.

Normal password sign-up is turned off (`disableSignUp`). An account can only come from proving the inbox, so nobody can register someone else's address and keep a password on it. Someone signing up again with an existing email is just logged in, and their password and profile do not change.

### Joining

1. `/membership` lists plans from `src/shared/plans.ts`. A signed-out visitor goes to `/signup?next=/membership?plan=<slug>` and comes back with that plan marked.
2. `JoinDialog` takes the eligibility tick-box and, for organisations, the organisation name.
3. `startMembershipCheckoutAction` creates a Razorpay order for the price in `plans.ts` plus the payment charge, and a `payments` row with status `created`. The browser never sends a price.
4. Razorpay Checkout opens. On success it returns a signed response.
5. `confirmPaymentAction` checks the signature against our stored order id, then calls `fulfilPayment`.
6. The browser plays the `Celebration` overlay and goes to the home page.

### Payment charges

The member pays exactly what Razorpay keeps, so the society receives exactly the fee. `withPaymentCharge` in `src/shared/payment-charges.ts` finds the smallest total, to the paisa, that still leaves the whole fee after Razorpay's cut (`razorpayCut`: 2% for Indian methods, 3% for international cards, plus 18% GST on that fee, each rounded up to the paisa because Razorpay does not document its rounding), e.g. INR 1,000 becomes INR 1,024.18. The rate was checked on 16 Dec 2026 against a past website payment (INR 10,000 by UPI: fee INR 200 + INR 36 GST). The Razorpay QR code costs this account more (2.2% to 2.25%), but only website payments use this charge. `payments.amount_minor` holds the total charged and `payments.charge_minor` the charge, so the receipt prints both lines. Rejecting an application refunds `amount_minor - charge_minor`; the charge is kept because Razorpay keeps its fee. The admin "Fees Collected" figure leaves the charges out. Rarer premium methods (EMI, corporate cards) may cost more, and the society covers that difference. If Razorpay changes its rates, change `RAZORPAY_FEE_BASIS_POINTS`.

### GST

SASS is not GST-registered (confirmed 16 Dec 2026), so this stays off. It is kept ready in case the society registers later. Off until `society.gstin` is set in `src/shared/client-config.ts`. Once set, `priceFor` in `src/shared/gst.ts` adds 18% GST on the fee plus the payment charge, since both are paid to the society for the same supply. The society claims back the GST on Razorpay's own fee as input tax credit, so the payment charge only covers Razorpay's 2%.

- **Place of supply.** Members give no address, so it is the society's state (Maharashtra, 27): CGST 9% + SGST 9%. An organisation plan can enter its GSTIN; if that is another state, it is IGST 18%, and the GSTIN is printed on its invoice.
- **Dollar payments** come from members abroad and are treated as exports of services under a Letter of Undertaking (`gst.exportUnderLut`): no GST. Set it to `false` to charge IGST on them instead.
- **Invoices.** A taxed payment is numbered `SASS/26-27/0001` (GST allows 16 characters, restarting each April) and its PDF is titled Tax Invoice, with the SAC code (`gst.sacMembership`, `gst.sacEvent`), taxable value, the tax lines, place of supply and "reverse charge: No".
- **Refunds.** Rejecting an application refunds the fee and the GST on it; the payment charge and its GST are kept. The accountant must issue a GST credit note for each refund; the admin is reminded.
- **Reports.** "Fees Collected" leaves out charges and GST. `/api/admin/export/payments` has fee, charge, taxable value, CGST, SGST, IGST, place of supply and buyer GSTIN for the GST returns.
- `payments.gst_minor`, `tax_regime` (`intra`, `inter`, `export`) and `buyer_gstin` record what was charged, so later setting changes never alter an old invoice.

To confirm with the society's accountant: that membership and conference fees are taxable at 18%; the SAC codes; that a LUT is filed for the year (or set `exportUnderLut` to `false`); how credit notes for refunds are raised; and, for conference registrations, whether the place of supply should be where the event is held rather than the society's state (the code uses the society's state for now).

`fulfilPayment` is the only code that marks anything paid. In one transaction it claims the row with `UPDATE ... WHERE status = 'created'`, gives out a receipt number, and creates the membership or confirms the registration. Only one caller can win that update, so the browser and the webhook can both arrive safely. If a payment cannot be applied, such as a second payment from someone who is already a member, it stays recorded as paid with a note asking an admin to refund it.

The emails go out after the transaction commits. If one fails, `emailSentAt` stays empty and the daily job retries it.

### Plans that need approval

Life Abroad and Ordinary plans go to `pending_approval` after payment, with a receipt but no certificate or member number. In `/admin/members/<id>`:

- **Approve** gives the member number and dates and emails the certificate.
- **Reject and Refund** refunds the membership fee (not the payment charge) through Razorpay and emails the person. If the refund call fails, the admin is told to refund from the Razorpay dashboard.

### Event registration

`/events/<id>/register` works for guests and prefills for logged-in members. The options and closing dates come from `src/shared/events.ts`, and the server re-checks the closing date. Fulfilment is the same as above, and the confirmation email carries a registration number such as `SASS/MU27/0001` and a receipt.

### Journal

Published work is listed at `/journal` (the latest three) and `/journal/archive` (everything). The lists are public, but opening a file needs a login: `src/proxy.ts` sends a signed-out reader to login, and they return to the file afterwards. Any logged-in account can read published work. Work that is not published can only be opened by its author or an admin.

Active members submit at `/journal/submit`. Files must be PDF or Word `.docx` and at most 10 MB, and `src/backend/journal/files.ts` checks the opening bytes as well as the extension. The older `.doc` format is refused because it can carry macros. Each member can have 5 works under review, and 5 submissions an hour. The society is emailed about each new submission.

Uploads go to the route handlers under `/api/uploads`, not server actions. Server actions keep the 1 MB limit, and `src/backend/journal/upload.ts` checks the session, membership and declared size before it reads the file. Opening files is limited to 30 reads a minute per account. `src/backend/journal/file-gate.ts` also holds at most 3 files in memory across the whole server, and answers 503 beyond that, because the Free server has 512 MB.

In `/admin/journal` an admin approves, rejects with an optional reason, or removes published work. The author is emailed the outcome. Rejecting deletes the file. Existing back issues are added on the same page and skip review.

Files are stored in Postgres, because Render's disk is wiped on every deploy. This also means the nightly backup covers them. Neon Free holds 0.5 GB, which is a couple of hundred papers, so move the files to object storage if the database nears that limit.

### Razorpay webhook

`POST /api/webhooks/razorpay` covers the case where a browser closes between paying and confirming. It verifies `X-Razorpay-Signature` over the raw body, then handles:

| Event | Action |
|---|---|
| `payment.authorized`, `payment.captured`, `order.paid` | Calls `fulfilPayment`, which captures the payment if needed |
| `refund.processed` | Marks the payment refunded, for refunds made in the dashboard |

A failed handler returns 500, so Razorpay retries it.

### Certificates and receipts

`src/backend/documents/` builds PDFs on demand with pdf-lib. Numbers are fixed when issued, so a document downloaded later matches the first one. Standard PDF fonts only cover Latin letters, so names are validated to Latin letters at sign-up. `/api/documents/*` only serves the owner or an admin, and answers 404 for anything else.

Signature images are read from `public/certificate/signature-1.png`, `signature-2.png` and `seal.png`. A missing file leaves a blank line for a wet signature.

### Daily job

A GitHub Action calls `POST /api/cron/daily` with `Authorization: Bearer $CRON_SECRET` at 06:00 India time. It marks lapsed memberships expired, sends renewal reminders 30 days before expiry, and retries unsent payment emails. A membership past its end date already shows as expired before this runs.

### Keeping the site awake

Render's Free plan sleeps after 15 minutes without a request, and the next visitor then waits about a minute. cron-job.org calls `/api/ping` every 10 minutes to prevent this. A 31-day month awake uses 744 of the workspace's 750 free hours, so this must be the only Free web service that stays awake there.

`/api/ping` never touches the database, and Render's health check uses the same path. Neon has to reach its 5 idle minutes and suspend to stay within its free compute, so `/api/health`, which runs a query, must not be polled.

Render's docs say the Free plan is not for production, and it may restart at any time. A restart clears the in-memory rate limits.

### Members directory and profile pages

`/membership/members` shows a photo card for every active, unexpired member who has not opted out of the directory, and each card opens their profile page at `/membership/members/<account id>`. Anyone can open these pages. They never show the phone number. The email appears only if the member ticked "Show my email address", and then only to visitors who are logged in, so it cannot be collected from the open page. A hidden, lapsed or removed member's page returns 404, and so does their photo at `/api/members/photo/<id>`.

Committee cards of people linked to a member account open the same profile page while that profile is public. Unlinked people's cards are not clickable.

The homepage shows the number of active members from the database, read at most once an hour. If the database cannot be reached, that figure is left out rather than guessed.

Phone numbers are saved as one value such as `+91 98765 43210`; the forms split it into a country code list (South Asia first, from `src/shared/countries.ts`) and the number.

### AI chat assistant
The chat button on every page except `/admin` (`src/frontend/components/chatbot/chat-widget.tsx`) posts to `POST /api/chat`. `src/backend/chatbot/` answers in two steps, built so the API costs nothing:

1. **Search** (`search.ts`): BM25 over `knowledge.ts`, which is built on each request from the site's own data (plans, events with live registration status, committees, contact details) plus written FAQs. No outside service is called.
2. **Wording** (`llm.ts`): only if `CHATBOT_API_KEY` is set, the top passages go to OpenRouter's free models ($0 a message) by default, trying `google/gemma-4-31b-it:free`, then `z-ai/glm-5.3:free`, then `openrouter/free` within one request. `CHATBOT_MODEL` (comma-separated list) and `CHATBOT_API_URL` switch to any other OpenAI-style chat completions endpoint, such as Groq or Google Gemini. Free model names change: check openrouter.ai/models with the Free filter. The prompt allows answers only from those passages.

If a free model sends back no text, it tries the next free model once within the same 20 s budget. Without a key, on any provider error or timeout (20 s), or after `CHATBOT_DAILY_LIMIT` AI calls in a day (default 45, under OpenRouter's 50 free requests a day; 1,000 a day after a one-time $10 credit purchase), it answers with the best passage itself, so it never stops working and never costs money. Greetings and questions the site cannot answer never reach the provider. Each visitor may send 8 messages a minute and 60 a day (in-memory limits, keyed by `CLIENT_IP_HEADER`). Messages are capped at 500 characters and the last 8 turns of history. It cannot see accounts, payments or the database. To teach it something new, add a FAQ entry in `knowledge.ts` and a search test in `search.test.ts`.

### Admin panel

Access comes from the `ADMIN_EMAILS` variable, and there are no admin roles in the database. To add an admin, the person signs up normally and you add their email to the variable.

- **Members**: search, filter, CSV export, and a detail page with every action.
- **Edit member**: on a member's page an admin corrects the name, email and phone (saved on both the account and the profile, so logins, documents and the members list agree; an email on file can be corrected but not cleared) and the membership's plan, number, joining and expiry dates (`src/backend/admin/member-edit.ts`). Changing the plan swaps the plan code in an unchanged number (SASS/ST/2026/0064 becomes SASS/OM/2026/0064). A blank expiry is worked out from the plan, and life plans never expire. A member with no membership can be given an active one with the next number. Applications waiting for approval and removed members keep their own buttons. The same page fills in the member's public profile and photo with the member's own profile form and uploader (`ProfileForm admin`, bound to `saveMemberProfileAction` and `saveMemberPhotoAction`), so office bearers' profiles can be completed without anyone knowing their password; name and phone stay with the member's details.
- **Remove member**: bans the account, deletes their sessions, and marks the membership `removed`. They drop off the members list and cannot log in by any route. No refund is made. **Reinstate** reverses it.
- **Events**: registrations per event with CSV export.
- **Payments**: every paid or refunded payment, notes that need review, and a button to send a stuck email.
- **Committees**: links each person on the committee pages to their member account, with a suggested match from the name. A linked person's cards show the name, photo, designation and institution from their own profile and change when they save it. Anyone not linked keeps the details in `src/shared/committees/`. Committee pages read profiles from Next's data cache, which saving a profile or a link clears, so visits do not keep Neon awake.
- **Welcome Emails**: a one-time email to active members who have never set a password, telling them their membership is online and linking to "Forgot password" with their address filled in. It shows a preview and can send a test copy to the signed-in admin. Sending goes 50 at a time, records each member so nobody gets it twice, and is refused until `WELCOME_EMAILS_ENABLED` is `true`. The list of what members can change is in `src/shared/client-config.ts`.
- **Email Members**: an admin writes a subject and message and chooses who gets it: active members, or everyone with an account. "Send a Test" sends one copy to the signed-in admin and saves nothing. Sending saves the email, then goes 50 at a time, records each person so nobody gets the same email twice, and lists past emails with how many were sent and how many are waiting, with a button for the next 50. Each email starts "Dear <name>," and replies go to the society's address. Resend's free plan allows 100 emails a day, so a list longer than that takes more than one day. Accounts without a real email are skipped.
- **Import**: adds existing members from a CSV, using `public/member-import-template.csv`. Rows with problems are listed and skipped. A blank email is allowed: the member joins the list, and an admin adds the address later on their member page, which is what lets them sign in. Nobody is emailed, and imported members use "Forgot password" to get in.

CSV exports have a BOM so Excel reads Indian names correctly, and formula-like cells are neutralised.

## Where to change things

| To change | Edit |
|---|---|
| Plan prices, names, eligibility | `src/shared/plans.ts` |
| Event details, fees, closing dates | `src/shared/events.ts`, `src/shared/mauritius-2027.ts` |
| Add an event | Add it to `upcomingEvents` with a `registration` block. The form and admin page appear by themselves. |
| Certificate wording and signatories, email text, GST number, membership term, first member number | `src/shared/client-config.ts` |
| Certificate images | `public/certificate/` |
| Journal article types | `src/shared/validation/journal.ts` |
| Gallery photos | `public/images/conferences/1st-conference/`, `2nd-conference/` and `3rd-conference/`, then redeploy. Files show in name order. |
| Achievement awards | `src/frontend/content/awards.ts` |
| Committee members | `src/shared/committees/`, one file per committee. Each card has an `id` naming the person, the same on every committee they sit on. Changing an `id` drops that person's link in `/admin/committees`. |
| Past conference pages | `src/shared/conferences/`. Each conference has a page at `/conferences/<id>`, and Save as PDF uses the browser's print window. Special lecture posters are in `public/images/lectures/`. |
| Homepage quick links | `src/frontend/components/home/quick-links.tsx` |
| Policies | `src/frontend/content/legal.ts`, and update `LEGAL_UPDATED_ON` |
| Society email, social links, footer credit | `src/shared/site-config.ts`. A social link set to `#` shows the icon but goes nowhere. |
| Scroll animation | `src/frontend/components/layout/scroll-reveal.tsx` runs on every page from the root layout. Anything using `ScrollAnimate`, or marked `data-scroll-animated`, is left alone. |
| Who is an admin | `ADMIN_EMAILS` on Render |

Past receipts keep their amount because the price and charge are copied to the `payments` row at the time of payment.

## Environment variables

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | Always | Postgres connection |
| `BETTER_AUTH_SECRET` | Always | Signs sessions. At least 32 characters. |
| `BETTER_AUTH_URL` | Always | Public site address. Must be https in production. |
| `CHATBOT_API_KEY` | Optional | Free OpenRouter key for the chat assistant. Blank: answers come straight from site content. |
| `CHATBOT_API_URL`, `CHATBOT_MODEL` | Optional | Another OpenAI-style endpoint; models as a comma-separated list. |
| `CHATBOT_DAILY_LIMIT` | Optional | AI calls a day before falling back to site-content answers. Default 45. |
| `ADMIN_EMAILS` | Production | Comma-separated admin emails |
| `RESEND_API_KEY`, `EMAIL_FROM` | Production | Email sending |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Production | Payments |
| `RAZORPAY_WEBHOOK_SECRET` | Production | Verifies webhooks |
| `CRON_SECRET` | Production | Protects the daily job |
| `CLIENT_IP_HEADER` | Optional | Header holding the visitor's address for rate limits: `cf-connecting-ip` (default, Render) or `x-real-ip` (Railway). Only ever a header the host's edge replaces. |
| `WELCOME_EMAILS_ENABLED` | Optional | `true` lets `/admin/invitations` send the welcome email. Leave it unset until the client approves the email. |
| `DEV_MAIL_FILE` | Development | Where emails are written when Resend is off |

`src/instrumentation.ts` validates these at boot and stops the server if one is wrong, so a bad deploy fails health checks and the old version keeps running.

The fake payment gateway is used only when Razorpay keys are absent, and production refuses to start without them.

## Local development

```bash
npm install
cp .env.example .env.local   # set BETTER_AUTH_SECRET
npm run db:up                # Postgres in Docker on port 5433
npm run db:migrate
npm run dev
```

Without Razorpay keys, the Pay button succeeds at once through the fake gateway. Without Resend, emails appear in the server log and in `.dev-mail.jsonl`, and attachments in `.dev-mail/`.

## Tests

| Command | Covers |
|---|---|
| `npm test` | Unit and integration tests. Real migrations run on in-memory PGlite. |
| `npm run test:coverage` | The same, with an 80% coverage gate |
| `npm run test:e2e` | Playwright against the dev server and Docker Postgres. Needs `ADMIN_EMAILS=admin@example.org` in `.env.local`. |
| `npm run lint` | ESLint, including the backend and frontend boundaries |

## Security notes

- Every private page and action calls `requireSession()` or `requireAdmin()`. `src/proxy.ts` only sends cookie-less visitors to login and is not a security check.
- Prices come from the server, and payment signatures are checked against our stored order id, never one sent by the browser.
- `src/backend/safe-log.ts` removes query strings and private fields from logs.
- Rate limits: Better Auth keeps login and code limits in the database. Guest checkout and the contact form use in-memory limits, which reset on restart.
- Client IPs come from `CF-Connecting-IP`, set by the Cloudflare edge in front of Render (`src/backend/client-ip.ts`). Render does not document this header, so repeat the rate limit check in GO-LIVE.md if login limits ever stop working. A second proxy in front of the site must stay off.
- The headers are in `next.config.ts`. Not done yet: CAPTCHA, a full script CSP, and HSTS `includeSubDomains`.

## Running costs

| Item | Cost |
|---|---|
| Render Free | Free: 0.1 CPU, 512 MB, 750 hours a month |
| cron-job.org | Free |
| Neon Free | Free: 0.5 GB and 100 compute hours a month, suspends after 5 idle minutes, first request after that takes about a second |
| Resend Free | Free up to 3,000 emails a month and 100 a day |
| GitHub Actions | Free within the plan's minutes |
| Domain | About $10 to $15 a year |
| Razorpay | 2% plus GST per domestic payment, up to 3% plus GST international. No setup fee. Paid by the member through the payment charge. |
