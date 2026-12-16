# Moving the site from Render to Railway

Render's Free plan has 750 hours a month, which does not reliably cover a full month for this site. Railway's Hobby plan keeps it always on for about $5 to $8 a month. The database stays on Neon, email on Resend, and the domain stays registered at GoDaddy, so only the web service moves.

The site keeps running on Render until the last part. Allow about an hour of work, plus waiting for DNS.

## Why the domain's DNS moves to Cloudflare

Railway points a domain at the site with a `CNAME` record. A bare domain like `sass-socio.org` can only use one if the DNS provider supports CNAME flattening, and Railway's docs name GoDaddy as one that does not. The fix Railway recommends is moving the DNS (not the domain registration) to Cloudflare's free plan. GoDaddy still renews the domain.

Email is the part to be careful with. Every mail record (the inbox for `info@`, and Resend's sending records) has to exist in Cloudflare exactly as it is in GoDaddy before the nameservers change, or email stops.

## Part 1. Create the Railway service

1. [ ] Sign in at railway.com with the GitHub account that owns `Rohanxmalik/sash-society`, and choose the **Hobby** plan.
2. [ ] **New Project → Deploy from GitHub repo → `sash-society`**, branch `main`.
3. [ ] In the service's **Settings**:

| Setting | Value |
|---|---|
| Region | Southeast Asia (Singapore), next to the Neon database |
| Build command | `npm run build` |
| Pre-deploy command | `npm run db:deploy` (applies database changes before a new version goes live; if it fails, the deploy stops and the old version keeps running) |
| Start command | `npm start` |
| Healthcheck path | `/api/ping` |
| Healthcheck timeout | `300` |
| Restart policy | On failure, 10 retries |
| Public networking | **Generate Domain**, giving an address like `sass-website-production.up.railway.app` |

4. [ ] In **Variables**, copy these from Render's **Environment** tab with the same values. Keeping `BETTER_AUTH_SECRET` the same keeps everyone signed in, and keeping `CRON_SECRET` the same keeps the GitHub daily job working.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Same as Render |
| `BETTER_AUTH_SECRET` | Same as Render |
| `CRON_SECRET` | Same as Render |
| `ADMIN_EMAILS` | Same as Render |
| `EMAIL_FROM` | `SASS <info@sass-socio.org>` |
| `RESEND_API_KEY` | The new key, if you rotated it |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Same as Render |
| `BETTER_AUTH_URL` | **For now** the Railway address from step 3, e.g. `https://sass-website-production.up.railway.app`. Sign-in only works on the address this names. |
| `CLIENT_IP_HEADER` | `x-real-ip`. Railway's edge gives the visitor's address in this header. Part 2 checks a visitor cannot fake it. |
| `RAILPACK_NODE_NPM_INSTALL` | `npm ci --include=dev`. Railpack runs `npm install` by default, which re-resolves peer dependencies and fails (vitest 5 against `@types/node` 20). `npm ci` installs exactly what `package-lock.json` says, as Render does. |

Leave `WELCOME_EMAILS_ENABLED` unset.

Railway reads `render.yaml` when the service is created. It copies `BETTER_AUTH_URL` and `EMAIL_FROM`, and it **generates new random values** for `BETTER_AUTH_SECRET`, `CRON_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Overwrite all three with Render's values. It also copies Render's build command; replace it with the one above.

5. [ ] Deploy and wait for it to turn green. If it fails, the build or pre-deploy log names the problem, often a missing variable.
6. [ ] Open `<railway address>/api/ping` (should say `ok`) and `<railway address>/api/health` (should say the database is reachable).

## Part 2. Test on the Railway address

Render still serves `sass-socio.org` during this part.

- [ ] Log in as admin on the Railway address. Check `/admin`, the members list (64 imported members), `/admin/committees` and `/admin/invitations`.
- [ ] Send the Railway address to the developer, who checks that a visitor cannot fake their address: six wrong passwords, each sent with a different made-up `X-Real-IP`, must still be blocked on the sixth. **If this fails, stop here and do not move the domain.** Login and payment rate limits depend on it.
- [ ] Do not take real payments here. Razorpay's webhook still points at the live domain, which is Render until Part 4.

## Part 3. Move the DNS to Cloudflare

1. [ ] On GoDaddy's DNS page for `sass-socio.org`, take a full screenshot of every record. This is the backup.
2. [ ] Create a free Cloudflare account, **Add a site → `sass-socio.org` → Free plan**. Cloudflare scans the existing records.
3. [ ] Compare Cloudflare's list with the screenshot, line by line, and add anything missing. These matter most:
   - `MX` records for the inbox (GoDaddy mail, `secureserver.net`), which receive mail for `info@`
   - Resend's records: `TXT` at `resend._domainkey`, `MX` at `send`, `TXT` at `send`
   - any `TXT` starting `v=spf1` and any `_dmarc` record
   - any other `CNAME` or `TXT` (mail autodiscover, verification records)
4. [ ] Set every record to **DNS only** (grey cloud). Leave the website's records (the `A` record for `@` and the `CNAME` for `www`) pointing at Render for now.
5. [ ] Cloudflare shows two nameservers. In GoDaddy: **Domain → Nameservers → Change → I'll use my own nameservers**, and enter both.
6. [ ] Wait for Cloudflare's "your site is active" email (minutes to a few hours). Then check that `sass-socio.org` still opens (still Render), that an email to `info@sass-socio.org` arrives, and that Forgot password sends its email.

## Part 4. Point the website at Railway

1. [ ] Railway **Settings → Networking → Custom Domain**: add `sass-socio.org`, then `www.sass-socio.org`. For each, Railway shows a `CNAME` target and a `TXT` verification record. Both are needed.
2. [ ] In Cloudflare DNS: delete the old `A` record for `@` and the `CNAME` for `www` (Render's). Add the `CNAME` records Railway gave for `@` and `www`, and both `TXT` records. Keep them all **DNS only** (grey). Railway issues the https certificate itself. Cloudflare's orange proxy would hide visitors' addresses and can stop the certificate being issued.
3. [ ] Wait until Railway shows both domains verified with a certificate (usually under an hour).
4. [ ] In Railway **Variables**, set `BETTER_AUTH_URL` to `https://sass-socio.org`. It redeploys.
5. [ ] Check:
   - `https://sass-socio.org` opens, and `https://www.sass-socio.org` redirects to it
   - logging in works, and `/api/health` reports the database is reachable
   - the developer reruns the fake-address check on `sass-socio.org`
6. [ ] In Render, **suspend** the old service. Keep it for a week in case it is needed, then delete it.
7. [ ] In cron-job.org, switch off the job that pings `/api/ping`. Railway does not put the site to sleep.
8. [ ] Next morning, check that GitHub **Actions → Daily job** passed. Its `SITE_URL` secret stays `https://sass-socio.org`.

The Razorpay webhook keeps working, because it already points at `https://sass-socio.org/api/webhooks/razorpay`.

## If something goes wrong after the switch

In Cloudflare, put the `A` record for `@` and the `CNAME` for `www` back to the values Render shows on its **Custom Domains** page, and resume the Render service. With DNS-only records this takes effect within minutes.

## After the move

- [ ] When the client has approved the welcome email: Railway **Variables → `WELCOME_EMAILS_ENABLED` = `true`**, then **Admin → Welcome Emails → Send**. It sends 50 at a time.
- [ ] Update `GO-LIVE.md` and `TECHNICAL.md` where they still say Render.
