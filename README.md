# Pixworks

Pixworks is a Next.js image-generation and editing application based on the
product requirements in [PRD.md](./PRD.md) and the architecture in
[Technical Design.md](./Technical%20Design.md).

## Local setup

Requirements:

- Node.js 22 or newer
- PostgreSQL (Supabase-hosted in deployed environments)
- Google OAuth credentials for sign-in

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run dev
```

Configure `.env` before running the migrations. The migration command and
Next.js read both `.env` and `.env.local`, with existing process environment
variables taking precedence. Neither file should be committed.

Pixworks owns the `pixworks` PostgreSQL schema. Application tables, enums, and
the `pixworks.__drizzle_migrations` journal are schema-qualified, so other
applications can safely use the same database and keep their objects in
`public` or another schema.

Auth.js owns the
`users`, `auth_accounts`, and `auth_sessions` records; Supabase is used only as
hosted PostgreSQL.

## Environment variables

Start from [.env.example](./.env.example). Variables are validated by
[`lib/env.ts`](./lib/env.ts). Only `NEXT_PUBLIC_APP_URL` is safe to expose to
browser code; every other value is server-only and must not use a
`NEXT_PUBLIC_` prefix.

For Vercel deployments, add the same variables under **Project Settings →
Environment Variables** and give production, preview, and development
environments separate credentials where possible.

### Minimum configuration

The following variables are sufficient to run the current application,
authenticate users, apply migrations, and provision free credits:

| Variable              | Required           | Description                                                                                                                                                                                                   |
| --------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL` | Yes                | Application origin without a trailing slash. Use `http://localhost:3000` locally and `https://pixworks.io` in production. Production and preview search metadata use `https://pixworks.io`.                                                         |
| `DATABASE_URL`        | Yes                | Pooled PostgreSQL connection used by the running application. In Supabase, use the Supavisor transaction-pool connection string and require TLS in production.                                                |
| `DIRECT_DATABASE_URL` | Yes for migrations | Direct PostgreSQL connection used by Drizzle Kit. Use the Supabase direct/session connection rather than the transaction pool. If omitted locally, Drizzle falls back to its local PostgreSQL default.        |
| `AUTH_SECRET`         | Yes                | High-entropy Auth.js encryption/signing secret with at least 32 characters. Generate one with `openssl rand -base64 32`. Use a different value in every environment. Rotating it signs out existing sessions. |
| `AUTH_TRUST_HOST`     | Local/self-hosted  | Set to `true` only when requests arrive through a trusted host or reverse proxy. Vercel is trusted automatically by the application.                                                                          |
| `AUTH_GOOGLE_ID`      | Yes for sign-in    | OAuth 2.0 Web Application client ID from Google Cloud Console.                                                                                                                                                |
| `AUTH_GOOGLE_SECRET`  | Yes for sign-in    | Secret belonging to `AUTH_GOOGLE_ID`. Never expose it to the browser.                                                                                                                                         |
| `ADMIN_EMAILS`        | Admin console only | Comma-separated Google-account email allowlist for `/admin` and `/api/admin/*`. Email matching is case-insensitive.                                                                                           |

Configure these authorized Google redirect URIs:

```text
http://localhost:3000/api/auth/callback/google
https://<your-production-domain>/api/auth/callback/google
```

For Supabase, a typical division is:

```text
DATABASE_URL=postgresql://...pooler.supabase.com:6543/postgres?sslmode=require
DIRECT_DATABASE_URL=postgresql://...db.<project-ref>.supabase.co:5432/postgres?sslmode=require
```

Copy the exact connection strings from the Supabase dashboard rather than
constructing them manually. Keep database passwords URL-encoded.

### Vercel Blob storage

Pixworks uses two logically separate Vercel Blob stores. Create both stores and
copy each store's `BLOB_READ_WRITE_TOKEN` into the corresponding custom
variable:

| Variable                                 | Required when                               | Description                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN` | Uploads, outputs, and galleries are enabled | Token for the private canonical-asset store containing source images, normalized derivatives, generated PNGs, and thumbnails.               |
| `PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN`  | BytePlus image-input operations are enabled | Token for a public store containing short-lived provider input copies. BytePlus must be able to fetch these objects without authentication. |

The word `PUBLIC` describes the Blob store's object access mode; the token
itself remains a server secret. Never put either token in client code. Public
provider copies should be deleted by lifecycle cleanup after the provider no
longer needs them.

### BytePlus ModelArk

These variables are required when generation execution is enabled:

| Variable                 | Required | Description                                                                                                                                          |
| ------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BYTEPLUS_ARK_API_KEY`   | Yes      | Server API key from the BytePlus ModelArk console. Use separate keys for development and production.                                                 |
| `BYTEPLUS_ARK_BASE_URL`  | Yes      | ModelArk regional API base URL. The default is `https://ark.ap-southeast.bytepluses.com/api/v3`. Change it only when using another supported region. |
| `BYTEPLUS_LITE_MODEL_ID` | Yes      | Model or endpoint ID used for Seedream Lite generation operations.                                                                                   |
| `BYTEPLUS_PRO_MODEL_ID`  | Yes      | Model or endpoint ID used for Seedream Pro generation/editing operations.                                                                            |
| `VOLCENGINE_ARK_API_KEY` | For Pixworks AI 4.5 | Volcengine Ark key with access to Seedream 5.5. |
| `VOLCENGINE_ARK_BASE_URL` | Optional | The default is `https://ark.cn-beijing.volces.com/api/v3`. |
| `VOLCENGINE_SEEDREAM_55_MODEL_ID` | Optional | The default is `doubao-seedream-5-5-261028`. You can supply a dedicated Seedream 5.5 endpoint ID. |

The model IDs determine provider routing, not customer credit prices. Provider
cost baselines and Pixworks profit/discount rates belong in versioned database
price books so pricing changes are auditable.

Running `npm run db:migrate` installs the launch price book and its rules for
every supported model, operation, and resolution. The generator requests a
fresh server quote when any of those selections—or the reference-image
count—changes.

Pixworks AI 4.5 supports 1K, 1.5K, and 2K single-image generation with up
to 10 reference images. Its initial provider baselines use the
[Ark list price](https://ark.volcengine.com/region:cn-beijing/docs/model-pricing)
at an assumed exchange rate of ¥7 per USD. This gives 19 credits per 1K or
1.5K output, 33 per 2K output, and 8 per reference image before the active
price book applies its profit and discount rates.

Do not edit an active price book in place. To change a provider baseline,
profit rate, or discount rate, create a new immutable book and complete rules,
then retire the previous book and activate the new one in a single database
transaction. Rates use exact six-decimal values (`0.250000` means 25%). Global
defaults live on `price_books`; a `price_rules` row can override either rate for
one model/operation/resolution combination. See
[`Technical Design.md`](./Technical%20Design.md#112-configuration-changes) for
the activation workflow.

Allowlisted administrators can perform this workflow at `/admin`. The console
clones the active book into an editable draft, validates the complete rule
matrix, and atomically retires the current active book when the draft is
activated. The page and its mutation API both enforce `ADMIN_EMAILS`.

### Stripe credit purchases

These variables are required only when paid, one-time credit purchases are
enabled:

| Variable                  | Required | Description                                                                                                                    |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `STRIPE_SECRET_KEY`       | Yes      | Stripe server secret (`sk_test_...` locally and `sk_live_...` in production).                                                  |
| `STRIPE_WEBHOOK_SECRET`   | Yes      | Signing secret (`whsec_...`) for the Pixworks Stripe webhook endpoint. Test and live webhook endpoints have different secrets. |
| `STRIPE_STARTER_PRICE_ID` | Yes      | Stripe Price ID (`price_...`) for the USD 10 / 10,000-credit pack.                                                             |
| `STRIPE_PRO_PRICE_ID`     | Yes      | Stripe Price ID (`price_...`) for the USD 50 / 50,500-credit pack.                                                             |

The application webhook endpoint is:

```text
POST <NEXT_PUBLIC_APP_URL>/api/stripe/webhook
```

Examples:

```text
Local:      http://localhost:3000/api/stripe/webhook
Production: https://<your-production-domain>/api/stripe/webhook
```

If `NEXT_PUBLIC_APP_URL=https://pixworks.io`, register
`https://pixworks.io/api/stripe/webhook` as the Stripe production endpoint.
Subscribe it to:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

For local webhook testing with the Stripe CLI:

```bash
stripe listen --forward-to http://localhost:3000/api/stripe/webhook
```

Copy the `whsec_...` value printed by the CLI into
`STRIPE_WEBHOOK_SECRET` in `.env`. This local secret is different from the
secret created for the production endpoint in the Stripe Dashboard.

Do not grant credits from the browser redirect alone. Credit fulfilment must be
driven by a verified, idempotently processed Stripe webhook.

### Product controls

| Variable                    |               Default | Description                                                                                                                                                    |
| --------------------------- | --------------------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEW_USER_CREDITS`          |                 `200` | Non-negative integer number of one-time free credits granted during idempotent user provisioning. Changing it does not retroactively change existing balances. |
| `MAX_ACTIVE_TASKS_PER_USER` |                   `3` | Positive integer concurrency limit covering queued and running generation tasks.                                                                               |
| `MAX_UPLOAD_BYTES`          |            `25165824` | Positive integer maximum source-image size in bytes; the default is 24 MiB.                                                                                    |
| `MAX_IMAGE_PIXELS`          |            `36000000` | Positive integer decoded-pixel safety limit (`width × height`) used in addition to the byte-size limit.                                                        |
| `CONTACT_EMAIL`             | `contact@pixworks.io` | Valid support email shown in product and policy surfaces.                                                                                                      |

### Internal operations

| Variable          | Required when                                | Description                                                                                                                                       |
| ----------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CRON_SECRET`     | Production recovery/cleanup jobs are enabled | Random bearer secret protecting internal Vercel Cron handlers. Generate independently with `openssl rand -base64 32`; do not reuse `AUTH_SECRET`. |
| `LOG_HASH_SECRET` | Privacy-preserving identifiers are logged    | Independent HMAC key used to hash identifiers before logging. Rotating it changes log correlation values but must not affect user data.           |

### Feature readiness

| Feature                              | Variables required                                               |
| ------------------------------------ | ---------------------------------------------------------------- |
| Public UI only                       | `NEXT_PUBLIC_APP_URL`                                            |
| Google sign-in and database sessions | Database variables plus all `AUTH_*` variables                   |
| Free-credit provisioning             | Authentication variables plus `NEW_USER_CREDITS`                 |
| Upload and image generation          | Authentication, both Blob tokens, and all `BYTEPLUS_*` variables |
| One-time credit purchases            | Authentication and all `STRIPE_*` variables                      |
| Production recovery and cleanup      | `CRON_SECRET` and `LOG_HASH_SECRET`                              |

## Verification

```bash
npm run test
npm run lint
npm run db:check
npm run build
```

## Current implementation slice

- Responsive OpenDesign-derived generator, editor, pricing, task, auth, and
  legal route foundations
- Auth.js Google OAuth with database sessions and provider-token minimization
- Drizzle PostgreSQL schema and migrations for identity and credit accounting
- Idempotent free-credit provisioning with non-negative balance constraints
- Fixed-point pricing and editor coordinate helpers with unit coverage
- Stripe-hosted one-time Checkout with verified, idempotent webhook fulfillment

The remaining implementation work is tracked in the product delivery plan and
operational hardening checklist.
