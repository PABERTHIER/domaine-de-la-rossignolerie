# Contact Processing And Setup

## Cloudflare Services

The contact feature uses Cloudflare Email Service through the `CONTACT_EMAIL` binding.
A SQLite-backed `ContactGate` Durable Object replaces the former external rate-limit service and records delivery reservations.
No mail SDK, API token for email sending, or external database credentials are required by the application.
Sending stays disabled until the domain, recipient, private secret and runtime settings are configured.

[server/worker.ts](../../server/worker.ts) retains Nitro's SSR handler, bounds contact bodies before Nitro buffers them, and exports the Durable Object.
[wrangler.jsonc](../../wrangler.jsonc) declares the email binding, the Durable Object namespace and its initial SQLite migration.
The existing migration tag must remain in the file after deployment.
Preview deployments have a separate Durable Object binding, stay disabled, and deliberately have no email binding.
To test preview delivery later, explicitly add a preview email binding restricted to a verified test recipient.

## Sender And Recipient

Use `site@domainedelarossignolerie.com` as the dedicated sender after configuring its domain in Cloudflare Email Service.
This is the recommended configurable sender, not a claim that the address or domain is already verified.
A separate inbox is not required merely to send from this address.
The default recipient comes from the estate's existing public contact address in [site data](../../app/data/site.ts); confirm the receiving mailbox before activation.
The visitor's mandatory email goes into `Reply-To`, never `From`, so replying addresses the visitor without impersonating their email domain.
`NUXT_CONTACT_TO` is an optional server-side override of the receiving mailbox, not the visitor's email field.
Visitors cannot select the delivery recipient, sender, subject or HTML content.

The current `workers.dev` site URL is independent of the sending domain.
The sending domain must be configured in Cloudflare DNS and onboarded for Email Sending in the account that owns the Worker.
Owning `www.domainedelarossignolerie.com` does not by itself establish this account configuration.
Review the owner's existing mail setup before changing DNS; keep the incoming mailbox service intact.

## Activate Production Delivery

1. Onboard `domainedelarossignolerie.com` in Cloudflare Email Service > Email Sending.
   Follow [Cloudflare's setup instructions](https://developers.cloudflare.com/email-service/get-started/send-emails/) for the sending domain's authentication and bounce records.
2. Add and verify the estate's recipient address in Cloudflare.
   Sending to verified destination addresses is supported on Workers Free and Paid plans.
   Review the account's current [Email Sending limits](https://developers.cloudflare.com/email-service/platform/limits/) before activation.
3. Restrict the production `send_email` binding to the chosen recipient with `destination_address`, and optionally its sender with `allowed_sender_addresses`.
   See [binding restrictions](https://developers.cloudflare.com/email-service/configuration/send-bindings/).
4. Generate a private random secret and save it as the Worker secret `NUXT_CONTACT_RATE_LIMIT_SECRET`:

   ```sh
   node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
   yarn wrangler secret put NUXT_CONTACT_RATE_LIMIT_SECRET
   ```

   Paste the generated value into the interactive secret prompt.
   Do not commit it, expose it through `NUXT_PUBLIC_*`, or rotate it during the 24-hour retry window.
   Changing it changes the pseudonymous IP and submission identities.

5. Confirm the sender, recipient and exact site origin below.
   Keep `NUXT_CONTACT_ENABLED=false` until these settings and account setup are complete.
   Set production `vars.NUXT_CONTACT_ENABLED` to `"true"` in Wrangler when ready, then deploy.
   Leave preview delivery disabled.
6. Verify `GET /api/contact/status` after deployment.
   Availability confirms configuration and binding presence, not provider health or inbox arrival.
   A live delivery check requires an explicitly authorized test recipient; routine checks use mocks.

## Private Runtime Configuration

The settings belong to `runtimeConfig.contact` in [nuxt.config.ts](../../nuxt.config.ts).
Cloudflare runtime variables and secrets override them through Nuxt's matching `NUXT_CONTACT_*` environment names.
Wrangler's `vars` are runtime configuration, while Cloudflare build variables configure the build; they are separate.

| Variable                         | Default                             | Purpose                                                     |
| -------------------------------- | ----------------------------------- | ----------------------------------------------------------- |
| `NUXT_CONTACT_ENABLED`           | `false`                             | Exactly `true` enables attempts                             |
| `NUXT_CONTACT_ORIGIN`            | Resolved site origin                | Exact trusted origin with scheme, no path or trailing slash |
| `NUXT_CONTACT_FROM`              | `site@domainedelarossignolerie.com` | Address on the onboarded sending domain                     |
| `NUXT_CONTACT_TO`                | Estate public email from site data  | Explicitly reviewed receiving mailbox                       |
| `NUXT_CONTACT_RATE_LIMIT_SECRET` | Empty                               | 64 hexadecimal characters, stored as a Worker secret        |

Set the contact origin to the actual origin serving the form if it differs from the built site's default.
The website does not need to use the sending domain.
Never derive trusted origins from incoming forwarding or Host headers.
A hostname alias should redirect to the chosen origin before displaying the form.
HTTPS is required, except for explicit loopback origins in isolated local verification.
Former mail API, Redis and proxy-mode variables are no longer used.

## API Contract And Validation

`GET /api/contact/status` returns HTTP 200 with either `{ "available": false, "delivery": "disabled" }` or `{ "available": true, "delivery": "unverified" }`.
It makes no provider request and does not send an email.

`POST /api/contact` requires the exact configured `Origin` and JSON content type, optionally with UTF-8 charset.
Contradictory fetch-site headers, compressed bodies, malformed UTF-8/JSON, unknown fields and a nonempty honeypot are rejected.
The raw body is bounded to 24,000 bytes and a five-second reading deadline before Nitro's Workers adapter buffers it.
The handler also validates the bounded body, including in the Node development adapter.

| Field       | Required          | Maximum UTF-16 code units |
| ----------- | ----------------- | ------------------------- |
| `email`     | Yes               | 254                       |
| `message`   | Yes               | 5000                      |
| `name`      | No                | 120                       |
| `phone`     | No                | 60                        |
| `website`   | No; must be empty | 200                       |
| `requestId` | Yes; UUID v4      | 36                        |

Optional supplied fields must be strings.
Lengths are checked before trimming; unsafe control characters are rejected.
Messages allow tabs and line breaks, with line endings normalized to LF.
Phone and name remain optional.
The existing French/English form retains field errors, focus behavior, input after failure and native email/telephone alternatives.

Only a valid Email Service `messageId`, followed by recording acceptance in durable storage, produces HTTP 200 `{ "accepted": true }`.
Provider acceptance does not establish inbox arrival or a reservation.
Handled errors return `{ "accepted": false, "error": { "code": "...", "fields": {} } }`.
Validation may supply field-specific `required_error`, `length_error`, `characters_error` or `email_error` values.

| HTTP status           | Code          | Meaning                                                                                                |
| --------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| 400 / 408 / 413 / 415 | `invalid`     | Malformed body, read timeout, excessive size or unsupported encoding/type                              |
| 403                   | `failure`     | Origin or fetch-site mismatch                                                                          |
| 422                   | `invalid`     | Invalid fields, honeypot, UUID or changed payload under an existing UUID                               |
| 429                   | `rate`        | Shared allowance exhausted; `Retry-After` gives remaining seconds                                      |
| 502                   | `failure`     | Ambiguous delivery, pending duplicate or invalid provider acceptance                                   |
| 503                   | `unavailable` | Disabled/incomplete configuration, missing bindings/IP, storage failure or explicit provider rejection |

Infrastructure failures fail closed; no process-local limiter or direct-send fallback bypasses protection.
Known setup, quota and pre-acceptance provider errors return a safe 503 without leaking provider details.
Both endpoints use no-store, noindex/nofollow and nosniff headers, without CORS allowances or cookies.

## Shared Limits And Duplicate Protection

The server reads `CF-Connecting-IP` only from Nitro's original Cloudflare request context.
It never falls back to arbitrary forwarding headers or the proxy socket address.
Equivalent IPv6 spellings are normalized before HMAC hashing.
One Durable Object per configured origin atomically admits at most five requests per IP per 15 minutes, 30 per hour for the site, and 100 per day for the site.
Windows start with the first admitted request; malformed submissions and duplicate retries also consume allowance after admission.
Counters use HMAC-derived IP identities and contain no plain IPs or enquiry content.
Cloudflare's approximate per-location rate-limit binding is not used as a replacement for these shared limits.

Before sending, the same object commits a reservation keyed by an HMAC of the request UUID, with a fingerprint of the normalized payload and delivery addresses.
Accepted retries return the previous acceptance without sending again.
A different payload under the same retained identity is rejected.
Concurrent, pending and ambiguous attempts cannot start another email send.
Explicit pre-acceptance rejection allows a later manual retry with the same unchanged input.
The application never retries email automatically.

The send response has an eight-second deadline; an in-flight binding call cannot be canceled reliably.
A late result can still record acceptance through the Durable Object's `waitUntil`.
If the object stops after a send but before recording acceptance, the reservation remains uncertain and prevents a duplicate for its retention window.
This favors duplicate prevention over automatic recovery; it is not an exactly-once delivery guarantee.
The visitor can contact the estate directly to resolve an uncertain outcome.
Keep the same UUID for unchanged input during the 24-hour retry window; the client refuses automatic reuse of an expired enquiry.

Submission fingerprints and statuses expire after 24 hours.
IP and aggregate counters expire according to their windows.
An alarm cleans expired entries periodically, up to 15 minutes after expiry during normal operation.
Expired entries are ignored even before cleanup.
Durable Object recovery, backups and infrastructure logs have separate retention; counter expiry is not a promise of immediate backup deletion.

## Local Verification And Policy Review

`yarn test:contact` uses Node 24, the installed TypeScript compiler, isolated SQLite storage and mocked email delivery.
It covers validation, trusted IP context, shared quotas, concurrency, retries, provider rejection, uncertain acceptance and cleanup.
It makes no live email or external database requests.

For manual form testing, `yarn dev` loads `.env` followed by optional `.dev.vars` overrides.
Use the ignored root `.dev.vars` file to enable local contact processing:

```dotenv
NUXT_CONTACT_ENABLED=true
NUXT_CONTACT_ORIGIN=http://localhost:3000
NUXT_CONTACT_RATE_LIMIT_SECRET=0000000000000000000000000000000000000000000000000000000000000000
```

The all-zero secret is for isolated local simulation only; production requires the generated private secret described above.
The sender and recipient retain their application defaults unless `NUXT_CONTACT_FROM` and `NUXT_CONTACT_TO` override them.
Keep the configured origin aligned with the actual local URL, including its port.
Run `yarn dev`, open `/fr/contact` or `/en/contact`, and submit through the page.
No production build, deployment, sending-domain verification or Cloudflare login is required for simulated delivery.
Wrangler prints the sender, recipient and subject, with the path to a local text file containing the email body.
The hidden `website` field is a spam honeypot; an empty submitted value is expected.

[The development plugin](../../server/dev/contact-plugin.ts) starts Cloudflare's local runtime with the existing `ContactGate` class and simulated email binding.
It supplies those bindings only to the development contact endpoints, using the Node peer IP or a shared loopback identity when Nuxt proxies over a Unix socket.
It ignores visitor-supplied forwarding headers.
Normal Nuxt hot reload remains available, including changes to the Worker entry and Durable Object.
Development counters and delivery reservations are isolated and reset when the Nitro server reloads or restarts.
This plugin and Wrangler tooling are excluded from production output; production IP trust and storage behavior remain unchanged.

To send a real email from the local page, first complete Cloudflare Email Sending setup and verify an allowed test recipient.
Authenticate Wrangler with `yarn wrangler login`, then set these additional overrides in `.dev.vars` and restart `yarn dev`:

```dotenv
NUXT_CONTACT_DEV_REMOTE=true
NUXT_CONTACT_FROM=site@your-verified-domain.com
NUXT_CONTACT_TO=your-verified-test-mailbox@example.com
```

Replace the example sender and recipient with addresses configured in your Cloudflare account.
`NUXT_CONTACT_DEV_REMOTE` defaults to false and is consumed only by the Nuxt development plugin; enabling it sends real emails on manual form submission.
The local binding restricts delivery to the configured sender and recipient.
Use a private random secret for live testing and keep a test recipient override rather than sending test enquiries to the estate by default.
This uses [Cloudflare remote email bindings](https://developers.cloudflare.com/email-service/observability/local-development/sending/); it does not bypass sender-domain or recipient requirements.
Inspect the received email, Reply-To and spam folder to verify actual arrival.
Avoid replaying an uncertain live submission after a development restart, which clears local duplicate protection.
Routine automated verification continues to use mocked or simulated delivery.

For a final production-runtime check, `yarn build` followed by `yarn preview` still exercises the complete built Workers application.
That build compiles Nuxt's SSR application and Worker entry; it is no longer needed for everyday development form tests.
The development-only remote switch does not change `yarn preview` or production bindings.

Enquiry content is held in request memory and sent as plain text to Cloudflare Email Service and the selected mailbox when enabled.
The application stores only protection counters, technical fingerprints and delivery state, not the enquiry body or email address.
It adds no message analytics, automatic acknowledgement email or marketing subscription.
The provisional bilingual privacy text describes this implementation but remains a 503/noindex/no-store review document.
Account setup, domain verification, provider logs/backups, mailbox access/retention and final policy wording still require owner review.
