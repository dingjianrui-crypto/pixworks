# Pixworks AI — Product Requirements Document

| Field | Value |
| --- | --- |
| Status | Aligned for implementation |
| Version | 0.6 |
| Date | 2026-07-24 |
| Product | Pixworks AI |
| Target release | MVP |
| Inputs | `requirements.md`, OpenDesign `pixworks` prototype, BytePlus ModelArk documentation |

## 1. Purpose

Pixworks AI is a responsive web application for creating and editing images with AI. It supports:

1. Text-to-image generation.
2. Generation from one reference image.
3. Fusion of multiple reference images.
4. Interactive image editing using point, rectangular, and freehand brush annotations.
5. A persistent, filterable creation history.
6. Credit purchases through Stripe.

This PRD defines the MVP product behavior. It intentionally separates product requirements from implementation details; architecture, schemas, APIs, and operational design will be specified in `Technical Design.md` after this PRD is approved.

## 2. Source-of-truth and reconciliation rules

The following precedence applies for MVP:

1. Explicit decisions approved in this PRD.
2. Written requirements in `requirements.md`.
3. OpenDesign prototype behavior and visual direction.
4. Current vendor capability constraints.

The prototype is a high-fidelity interaction reference, not a complete functional specification. Prototype copy, sample prices, sample credit costs, local-storage behavior, and sample tasks are not production requirements unless this PRD explicitly adopts them.

## 3. Product summary

### 3.1 Problem

Creators, marketers, e-commerce teams, and individual users need a quick way to generate polished images and make targeted edits without learning professional image-editing software or managing model APIs directly.

### 3.2 Value proposition

Pixworks AI provides one browser-based workflow for prompt-driven creation, multi-image fusion, precise point/area edits, and retrieval of previous results.

### 3.3 Target users

- E-commerce operators creating product imagery and backgrounds.
- Marketing and social teams producing campaign variations.
- Creators producing portraits, posts, and concept images.
- Individuals retouching or transforming personal images.

## 4. Goals and success metrics

### 4.1 MVP goals

- A new user can understand the product and reach a generation action from the landing page.
- An authenticated user can create an image from text, one image, or multiple images.
- An authenticated user can perform a targeted edit with a point or bounding box.
- Every submitted generation becomes a durable task with visible status and output.
- A user can buy credits and see the balance updated exactly once after successful payment.
- The primary workflows are usable on desktop and mobile web.

### 4.2 Product metrics

The MVP must instrument:

- Landing page to sign-in conversion.
- Sign-in to first-generation conversion.
- Generation submission and success rates by model, mode, and resolution.
- Median and p95 generation duration.
- Failed-generation rate and failure category.
- Percentage of successful outputs downloaded.
- Pricing page to checkout conversion.
- Checkout completion and credit-fulfillment success.
- 7-day returning creator rate.

Targets will be set after baseline traffic and vendor latency are measured.

## 5. Scope

### 5.1 In scope

- Public landing/generator page.
- Google authentication.
- Single-output image generation from text or an optional reference image.
- Single-output multi-image fusion.
- Interactive editor with point, rectangular, and freehand brush annotations.
- Asynchronous task processing and status display.
- User-specific creation history with model filtering and 20-item pagination.
- User-owned task and asset deletion.
- Credit balance, configurable generation costs, and insufficient-credit handling.
- Stripe-hosted checkout for self-service credit packs.
- Enterprise contact path.
- Responsive layouts, accessible core controls, error states, and analytics.
- Public Terms, Privacy, Contact, and Pricing pages.

### 5.2 Out of scope for MVP

- Native iOS or Android applications.
- Team workspaces, shared libraries, or role-based access control.
- Self-service enterprise checkout.
- An enterprise administration console.
- Social login providers other than Google.
- Video generation.
- User-trained models or custom fine-tuning.
- Advanced painting features such as layers, erasers, brush hardness/custom shapes, or Photoshop-style editing.
- Public galleries or social sharing.
- Batch/multi-output generation in one task.
- Recurring subscription billing.

## 6. Key product decisions and assumptions

These decisions are the approved MVP baseline.

### 6.1 Billing interpretation

The MVP uses **one-time credit-pack purchases**, not recurring subscriptions:

- Starter: USD 1 for 1,000 credits.
- Pro: USD 50 for 50,500 credits, including 500 bonus credits.
- Enterprise: custom plan; contact sales only at `contact@pixworks.io`.

### 6.2 Authentication gates

- Pixworks uses Auth.js with Google as the only identity provider and database-backed sessions stored in the Pixworks PostgreSQL schema.
- Supabase is the PostgreSQL hosting provider only; Pixworks does not depend on Supabase Auth.
- The application owns its canonical user, linked Google account, and session records. Product authorization remains in the Pixworks backend.
- Public users may browse the landing page, examples, pricing, and legal/support pages.
- Public users may compose a prompt and preview local uploads.
- Generate, editor submission, creation history, checkout, and credit balance require Google sign-in.
- When a public user selects a gated action, the application preserves the current draft where practical, completes sign-in, and returns the user to the originating workflow.

### 6.3 Output count

Every MVP generation task produces one final output image. This keeps Pixworks AI 4.0 and Pixworks AI 4.0 Pro behavior consistent even though the underlying Lite model supports multi-output generation.

### 6.4 Credit charging

One credit represents USD 0.001 of reference provider cost. The MVP uses the following provider-cost baselines, derived from the BytePlus list price:

| Product model and operation | Output tier | Provider-cost baseline |
| --- | --- | ---: |
| Pixworks AI 4.0 — text, single-reference, or fusion | 2K, 3K, or 4K | 35 credits |
| Pixworks AI 4.0 Pro — text, single-reference, or editor | Up to 2.36 million output pixels; currently 1K | 45 credits |
| Pixworks AI 4.0 Pro — text, single-reference, or editor | Above 2.36 million output pixels; currently 2K | 90 credits |
| Pixworks AI 4.0 Pro — multi-image fusion | Up to 2.36 million output pixels; currently 1K | `45 + 3 × (N − 1)` credits |
| Pixworks AI 4.0 Pro — multi-image fusion | Above 2.36 million output pixels; currently 2K | `90 + 3 × (N − 1)` credits |

`N` is the number of Pro input reference images. The first Pro input image is free; every additional input image costs 3 credits. Lite input images are free. Only successfully generated output images are charged.

Pixworks applies configurable profit and discount rates to the baseline:

`final charge = ceil(provider-cost baseline × (1 + profit rate) × (1 − discount rate))`

- Profit rate defaults to 0% and must be zero or greater.
- Discount rate defaults to 0% and must be between 0% and 100%.
- Rates are server-side configuration and may have global defaults with explicit per-model, operation, or resolution overrides.
- Discount is applied after profit.
- The final result is rounded up to a whole credit.
- The applicable price-book version, baseline, profit rate, discount rate, and final charge are snapshotted on every task.

The UI shows the exact final charge before submission and refreshes the quote whenever the selected model, operation, resolution, reference-image count, or applicable rate changes. The prototype’s “2 credits” label is not used. A vendor price or rate change requires a new versioned pricing configuration and does not retroactively alter existing tasks or ledger entries.

### 6.5 New-user credits

Each newly created Google-authenticated Pixworks user receives a one-time grant of **200 free credits** by default. The amount is server configuration so it can be changed without a deployment. The grant must be idempotent, recorded in the credit ledger, and protected against repeated grants to the same Pixworks account.

### 6.6 Model mapping

| Product name | Vendor model family | Intended use |
| --- | --- | --- |
| Pixworks AI 4.0 | Seedream 5.0 Lite | General text, reference, and fusion generation |
| Pixworks AI 4.0 Pro | Seedream 5.0 Pro | Higher-precision generation and interactive editing |

Vendor model identifiers must be configuration, not user-visible or hard-coded product copy.

### 6.7 Fusion limits

Pixworks does not impose a lower custom cap than the active provider:

- Pixworks AI 4.0 accepts 2–14 fusion images.
- Pixworks AI 4.0 Pro accepts 2–10 fusion images.

The UI shows the current count and selected-model limit. Switching to a model with a lower limit requires the user to remove excess images before submission.

### 6.8 Assets, output, and language

- Canonical source/reference images and generated outputs are retained in private Vercel Blob storage while their task exists.
- Before an uploaded image is passed to the model by URL, Pixworks creates a temporary public Vercel Blob copy that the provider can fetch without authentication.
- Temporary model-input copies use high-entropy, non-user-derived object keys and are not exposed in product pages, analytics, logs, or sitemaps.
- A task keeps its public model-input copies only until it reaches Succeeded, Failed, or a pre-success deletion/cancellation state; cleanup then removes them asynchronously.
- Failure to create a required public model-input copy fails the task and triggers a full credit refund.
- Users can permanently delete their own tasks and associated source, derivative, and output assets.
- Generated output format is PNG.
- Vendor watermarking is disabled.
- The MVP user interface, legal pages, marketing content, and support content are English first.
- Model inference uses the configured BytePlus AP Southeast region for MVP.

### 6.9 Content enforcement

Pixworks adopts provider content-policy enforcement. The product presents a concise Pixworks acceptable-use explanation, a non-sensitive rejection message, and the support path `contact@pixworks.io`. A content-policy rejection makes the task fail and refunds its full pre-charge.

## 7. Information architecture

| Route | Audience | Purpose |
| --- | --- | --- |
| `/` | Public/authenticated | Landing page and image generator |
| `/editor` | Public to view; authenticated to submit | Interactive image editor |
| `/tasks` | Authenticated | All user creations |
| `/pricing` | Public | Credit packs and enterprise contact |
| `/contact` | Public | Customer support and enterprise contact |
| `/terms` | Public | Terms and conditions |
| `/privacy` | Public | Privacy policy |
| `/auth/*` | Public | Google sign-in and callback |
| `/checkout/success` | Authenticated | Payment confirmation and credit status |
| `/checkout/cancel` | Authenticated | Canceled checkout recovery |

The authenticated header must expose the current credit balance and an account menu with sign-out. The public header must expose a clear Google sign-in action. On narrow screens, navigation must collapse or otherwise remain legible; the prototype’s compressed five-item header is not the desired final mobile behavior.

## 8. Functional requirements

### 8.1 Landing page and generator

#### FR-GEN-01 — Generation modes

The generator provides a segmented control with:

- **AI Image Generation**: text-only generation or generation from zero or one reference image.
- **Multi Image Fusion**: generation from two or more reference images.

Switching modes must preserve the prompt but must not silently submit invalid uploads. If switching to single-image mode with multiple files selected, the user must choose one image or clear the set.

#### FR-GEN-02 — Model selection

The user can choose:

- Pixworks AI 4.0.
- Pixworks AI 4.0 Pro.

The control shows concise, product-facing descriptions. Available resolutions and reference-image limits update to match the selected model.

#### FR-GEN-03 — Reference image upload

- Supported application formats: JPEG, PNG, and WebP.
- Maximum application upload size: 24 MB per image.
- AI Image Generation accepts at most one reference image.
- Multi Image Fusion accepts at least two images and no more than the selected model supports.
- Each image displays a thumbnail, filename or accessible label, remove action, and validation state.
- In single-image mode, uploading another valid image replaces the existing image after clear user feedback.
- Drag-and-drop and file-picker upload are supported.
- Invalid type, size, count, or unreadable-file errors are shown before submission.
- The canonical upload remains private; submission creates a temporary public Vercel Blob copy for every image the model must fetch by URL.

The 24 MB limit intentionally leaves processing headroom below the vendor’s current 30 MB limit.

#### FR-GEN-04 — Prompt

- Prompt is required at submission.
- Maximum application length is 1,000 characters.
- A live character counter is shown.
- “Try these examples” buttons insert a useful prompt template into the text area.
- Templates may contain clearly marked placeholders for the user to replace.
- Selecting an example never automatically submits a generation.

#### FR-GEN-05 — Aspect ratio

The generator offers:

- Default/Auto.
- 1:1.
- 4:3.
- 3:4.
- 3:2.
- 2:3.
- 9:16.
- 16:9.
- 21:9.

The selected ratio must be represented in the vendor request using a supported size or prompt instruction. Unsupported combinations must not be selectable.

#### FR-GEN-06 — Resolution

Resolution options are model-dependent and must reflect the active provider capability:

- Pixworks AI 4.0: 2K, 3K, and 4K where enabled by the configured model endpoint.
- Pixworks AI 4.0 Pro: 1K and 2K.

The application must not present a model/resolution combination that the configured endpoint cannot fulfill. Changing models moves an invalid current selection to the nearest supported default and informs the user.

#### FR-GEN-07 — Submission

Before enabling Generate, the application validates:

- Authenticated user.
- Required prompt.
- Valid mode-specific image count.
- Supported model, ratio, and resolution.
- Sufficient available credits for the final charge after configured profit and discount rates.
- No identical submission already being processed from the same client action.

On submission:

1. The exact displayed charge is snapshotted and debited atomically before generation.
2. The durable task and pre-charge ledger entry are created in the same transaction.
3. External generation is not called unless the pre-charge succeeds.
4. The UI immediately shows a queued state and task link.
5. Processing continues asynchronously if the browser closes.
6. A successful task keeps the pre-charge.
7. A failed task receives a full refund of the exact pre-charged amount, including moderation, vendor, workflow, or durable-output failures.

Repeated clicks, retries, or workflow delivery must not create duplicate charges or tasks.

#### FR-GEN-08 — Result behavior

For a successful task, the user can:

- View the output at a useful resolution.
- Download the output as PNG.
- Open the creation in the editor as a new edit source.
- Navigate to the task in My Creations.

Provider-hosted temporary URLs must never be the only durable copy of the result.

#### FR-GEN-09 — Recent Tasks

For authenticated users, the landing page shows their latest successful or in-progress tasks in descending creation order, with a link to all creations.

For public users, the area shows a curated example carousel that:

- Advances automatically.
- Supports previous/next arrows.
- Shows pagination dots and the current slide.
- Pauses when the user interacts with it.
- Respects reduced-motion preferences.

### 8.2 Interactive editor

#### FR-EDT-01 — Input image

- The editor starts with an empty state unless a task/image was intentionally passed into it.
- The user can drag and drop one image onto the canvas or use the open-file tool.
- Supported formats and file-size validation match FR-GEN-03.
- A new upload replaces the current source only after confirmation if unsaved annotations exist.
- The image initially scales to fit within the canvas without changing its aspect ratio.
- Editor submission uses the same private-canonical/temporary-public model-input asset flow as the generator.

#### FR-EDT-02 — Canvas navigation

- Zoom in, zoom out, reset/fit, and current zoom percentage are provided.
- The hand tool pans an image when it is larger than the visible canvas.
- Zoom and pan affect only the view, not the selected source pixels or annotation coordinates.
- Reasonable zoom limits must prevent losing the image entirely.

#### FR-EDT-03 — Point annotations

- Activating the point tool lets the user place one or more colored point tags.
- Tags are numbered automatically in creation order.
- The chosen color and opacity are visually reflected.
- Tags can be selected and removed.
- Points are stored relative to the source image rather than the viewport.

#### FR-EDT-04 — Rectangle annotations

- Activating the rectangle tool lets the user drag one or more bounding boxes over the source image.
- Boxes use the selected color and opacity.
- A box can be selected and removed.
- Very small or zero-area boxes are rejected.
- Boxes are stored relative to the source image rather than the viewport.

#### FR-EDT-05 — Brush annotations

- Activating the brush tool lets the user draw freehand strokes directly over the source image with mouse, stylus, or touch input.
- Brush strokes use the selected annotation color and opacity from the shared mark-settings panel.
- Strokes are clipped to the source-image bounds and cannot mark the surrounding canvas.
- Stroke geometry and width are stored relative to the source image so the visual target remains stable across fit, zoom, pan, and responsive resizing.
- Each continuous pointer-down-to-pointer-up gesture is stored as one brush stroke and one undoable action.
- Brush drawing must feel continuous rather than appearing as disconnected pointer samples.
- Brush strokes are annotation data and never destructively modify the canonical source image.
- At submission, visible brush strokes are rasterized at source-image resolution into an annotated model-input derivative.

#### FR-EDT-06 — Undo and redo

- Undo and redo cover point creation/removal, box creation/removal, each complete brush stroke, and other reversible annotation changes.
- A new action after undo clears the redo branch.
- Buttons expose disabled states when no action is available.

#### FR-EDT-07 — Edit instruction and model

- A natural-language edit instruction is required and limited to 1,000 characters.
- Interactive submissions use Pixworks AI 4.0 Pro because the mapped Pro model supports precise point/bounding-box edits and free-form marked-area editing.
- The editor shows supported 1K and 2K resolution options and common aspect ratios.
- The request combines the source or annotated derivative, user instruction, and applicable annotation locations.
- Visible editor annotations must not remain in the final generated image unless explicitly requested.

Point, box, and brush locations must retain accuracy after image fit, zoom, pan, and responsive layout changes.

For product purposes, the written requirement to send the “overlayed image” means the backend must receive an unambiguous representation of every visible tag, rectangle, and brush stroke. Point and box selections may use normalized coordinate markers; brush input requires a rasterized annotation derivative. Any derivative sent by URL uses the temporary public Vercel Blob model-input lifecycle. The original source asset must not be destructively modified.

#### FR-EDT-08 — Editor submission and result

Submission follows the same task, idempotency, credit pre-charge/refund, status, persistence, and failure behavior as FR-GEN-07.

The editor exposes:

- Queued/processing feedback.
- Original/generated comparison after success.
- Download and open-as-new-edit actions.
- A recent-tasks section containing the latest 10 task outputs in descending order.

### 8.3 My Creations

#### FR-TSK-01 — Access and ownership

- My Creations requires authentication.
- A user can access only tasks they own.
- Direct requests for another user’s task must not reveal its existence or assets.

#### FR-TSK-02 — Task states

Tasks use these user-visible states:

- Queued.
- Processing.
- Succeeded.
- Failed.

Internal retry states may exist but must map to one of these product states. Failed tasks display a useful, non-sensitive reason and retry path when retry is valid.

#### FR-TSK-03 — Default list and ordering

- The page shows 20 task images per page and opens on page 1 with no model filter.
- Tasks are ordered by creation time descending.
- The page provides explicit Previous, Next, and page-number controls where applicable.
- The current page is visually and programmatically indicated.
- Pagination state is reflected in the URL so refresh and browser navigation preserve it.
- Loading, empty, first-page, last-page, and recoverable-error states are present.
- Server-side ordering uses creation time plus a unique tie-breaker so a page does not contain duplicate tasks.
- Infinite scrolling is not used.

#### FR-TSK-04 — Filtering

- Filters include All, Pixworks AI 4.0, and Pixworks AI 4.0 Pro.
- Changing a filter resets pagination to page 1 and loads the newest 20 matching tasks.
- The active filter is visually and programmatically indicated.

#### FR-TSK-05 — Task cards and details

Each task representation includes:

- Output thumbnail, or a status placeholder while unavailable.
- Model.
- Mode/operation.
- Status.
- Creation time.
- Truncated prompt or edit instruction.

The task detail exposes the full prompt, selected settings, output, download action, and failure information. Sensitive vendor diagnostics are never displayed.

#### FR-TSK-06 — Task deletion

- A user can delete only a task they own.
- Deletion requires an explicit confirmation that it is permanent.
- The task disappears from the user interface immediately after the request is accepted.
- Source images, annotation derivatives, generated outputs, and other task-owned blobs are deleted asynchronously from Vercel Blob.
- Any remaining temporary public model-input copies are included in the same cleanup.
- Minimal task tombstones and immutable credit/payment ledger records may remain for integrity, fraud prevention, and financial audit, but must not retain the prompt or image assets.
- If a queued or processing task is deleted, Pixworks attempts cancellation. If the task never reached Succeeded, its output is discarded and the full pre-charge is refunded exactly once. Deleting an already succeeded task does not refund its generation charge.
- Asset-deletion failure is retried and operationally visible.

### 8.4 Authentication and account

#### FR-AUTH-01 — Google sign-in

- Google is the only MVP identity provider.
- Auth.js completes the Google OAuth/OIDC flow and links the Google identity to a Pixworks-owned user record.
- On first successful sign-in, a Pixworks user record and credit account are provisioned idempotently.
- The account receives the configured one-time new-user credit grant, defaulting to 200 credits.
- Returning users retain their task ownership and balance.
- Authentication errors provide a retry route without discarding a draft prompt where practical.

#### FR-AUTH-02 — Session and sign-out

- Sessions are database-backed, revocable, and represented in the browser by secure, HTTP-only cookies.
- Pixworks owns the user, linked-account, and session tables in PostgreSQL.
- Protected routes return the user to the intended destination after sign-in.
- Sign-out ends the application session and returns the user to a public page.

#### FR-AUTH-03 — Credit balance

- Authenticated users can see their available credit balance.
- A successful pre-charge immediately reduces the spendable balance, preventing concurrent overspending.
- The displayed balance updates after a pre-charge, refund, or checkout fulfillment.
- The ledger, not a mutable balance field alone, is the auditable source for credit changes.

### 8.5 Pricing and Stripe

#### FR-PAY-01 — Pricing cards

The pricing page displays:

| Plan | Price | Credits | CTA |
| --- | ---: | ---: | --- |
| Starter | USD 1 one time | 1,000 | Buy Starter |
| Pro | USD 50 one time | 50,500 total | Buy Pro |
| Enterprise | Custom | Custom | Contact Sales |

The Pro card must clearly identify the included 500 bonus credits.

#### FR-PAY-02 — Checkout

- Starter and Pro use Stripe-hosted Checkout.
- Checkout requires authentication so credits can be assigned to a user.
- The server, not the browser, determines Stripe price identifiers and credit amounts.
- The user sees the selected pack and amount before leaving Pixworks AI.
- Cancel returns to Pricing without changing credits.

#### FR-PAY-03 — Fulfillment

- Only a verified successful Stripe event grants credits.
- Replayed or duplicate events must not grant credits twice.
- The success page may show “payment received, credits updating” while fulfillment completes.
- Failed fulfillment is retried and operationally visible.
- Stripe sends the receipt to the billing email when configured.

#### FR-PAY-04 — Enterprise

- Enterprise cannot be purchased self-service.
- Contact Sales routes to the Contact page and clearly exposes the configured enterprise contact method.
- Team allocation, shared history, invoice support, and other enterprise features are marketing statements only until separately specified.

### 8.6 Public content and support

#### FR-PUB-01 — Marketing sections

The public landing page uses the default marketing examples and assets from the OpenDesign `pixworks` project, including its feature comparisons, use cases, benefits, how-it-works content, testimonials, FAQ, and model descriptions. Copy must not imply unsupported functionality.

#### FR-PUB-02 — Legal and contact

- Footer links include Terms, Privacy, Pricing, and Contact.
- Contact exposes `contact@pixworks.io` for customer support and enterprise inquiries, with the prototype’s 24–48 hour expected response time.
- Terms and Privacy use the standard English legal copy supplied for launch. This PRD requires no additional bespoke legal-language section.

## 9. Task and credit business rules

### 9.1 Task lifecycle

`Queued → Processing → Succeeded`

or

`Queued/Processing → Failed`

- A task is created before external generation begins.
- A task can be retried internally without changing its public identity or charging twice.
- A user-initiated retry after a terminal failure creates a new task linked to the original.
- A succeeded task must have at least one durable output asset.
- A deleted task is hidden immediately and its owned blob assets enter an asynchronous deletion workflow.

### 9.2 Credit lifecycle

Successful task:

`Available → Pre-charged → Retained`

Failed or pre-success canceled/deleted task:

`Available → Pre-charged → Refunded`

- The final charge is calculated from the versioned provider baseline, profit rate, and discount rate before task creation.
- The task and pre-charge debit are created atomically before any external generation call.
- Credit deductions and refunds must each be idempotent.
- Every terminal Failed task receives one full refund equal to its snapshotted pre-charge, even if Pixworks incurred a provider cost.
- A task deleted before success receives the same full refund; deleting a succeeded task does not.
- Internal workflow retries reuse the original pre-charge and never debit again.
- The MVP does not issue partial generation refunds.
- Insufficient credit prevents submission and links to Pricing.
- Charges follow the baseline and configurable-rate formula in section 6.4.
- Changes to future prices must not retroactively alter completed ledger entries.

## 10. Delivery constraints

The following workspace requirements constrain the later technical design:

| Area | Required direction |
| --- | --- |
| Web application and backend API | Next.js |
| Hosting | Vercel |
| Primary database | PostgreSQL on Supabase |
| ORM | Drizzle or Prisma; select one in `Technical Design.md` |
| Authentication | Auth.js with Google login and Pixworks-owned database sessions |
| Asynchronous generation | Vercel Workflow |
| Object storage | Vercel Blob: private canonical assets plus temporary public model-input copies |
| UI implementation | Tailwind CSS and shadcn/ui |
| Payments | Stripe |

These are architecture constraints, not a substitute for the product behavior and acceptance criteria in this PRD.

## 11. Vendor capability constraints

As verified on 2026-07-23:

- Seedream 5.0 Pro supports text-to-image, one or multiple reference images, interactive editing using point and bounding-box coordinates, and free-form marked-area editing suitable for brush annotations.
- Pro point and box coordinates use a normalized 0–999 coordinate system in `<point>` and `<bbox>` prompt markers.
- Pro supports up to 10 reference images and 1K/2K output tiers.
- Seedream 5.0 Lite supports text, single-image, and multi-image generation, with up to 14 reference images and model-dependent 2K/3K/4K output.
- Vendor input images may be up to 30 MB, but Pixworks applies a 24 MB product limit.
- Vendor result URLs are temporary and currently retained for 24 hours, so outputs must be copied to durable Pixworks storage promptly.
- Seedream 5.0 Lite costs USD 0.035 per successful output image.
- Seedream 5.0 Pro output costs USD 0.045 at or below 2.36 million pixels and USD 0.09 above 2.36 million pixels.
- The first Pro input image is free and each additional Pro input image costs USD 0.003.
- Images without a successful output, including content-moderation rejections, are not provider-billed.

References:

- [BytePlus Image generation API](https://docs.byteplus.com/en/docs/ModelArk/1541523)
- [BytePlus Image generation tutorial](https://docs.byteplus.com/api/docs/ModelArk/1824121)
- [Seedream 5.0 Pro interactive editing guide](https://docs.byteplus.com/en/docs/ModelArk/2582775)
- [BytePlus ModelArk pricing](https://docs.byteplus.com/en/docs/ModelArk/1544106)

Vendor capabilities can change. The implementation must keep model identifiers and allowed settings configurable.

## 12. Error and edge-case requirements

The product must handle:

- Unsupported, oversized, corrupt, or unreadable images.
- Too few or too many images for the selected mode/model.
- Prompt missing or over the limit.
- User session expiring before submission.
- Insufficient credits or concurrent submissions consuming the remaining balance.
- Duplicate clicks and client retries.
- Vendor throttling, timeout, content-policy rejection, malformed output, or temporary outage.
- Workflow retries and duplicate event delivery.
- Output copy failure before a provider URL expires.
- Failure to create or fetch a public model-input Blob URL.
- Failure to rasterize brush strokes into the annotated model-input derivative.
- Partial or delayed cleanup of temporary public model-input copies.
- Stripe cancellation, failure, delayed success, duplicate webhook delivery, and credit-fulfillment retry.
- Tasks that complete while the user is on another page or offline.
- Empty history and filter results.
- User-requested task deletion while queued, processing, or complete.
- Partial or delayed deletion of task-owned Vercel Blob assets.

Errors must state what happened in plain language, whether credits were charged, and the next valid action. Internal credentials, stack traces, vendor payloads, and moderation details must not be exposed.

## 13. Non-functional requirements

### 13.1 Performance

- Public landing page LCP: target ≤ 2.5 seconds at p75 on supported mobile connections, excluding intentionally lazy-loaded gallery assets.
- Non-generation application requests: target ≤ 500 ms p95 under normal load.
- Generation submission acknowledgement and task creation: target ≤ 2 seconds p95, excluding upload transfer time.
- Active task status becomes visible within 5 seconds of a backend state change.
- Images below the fold use responsive sizing and lazy loading.

Generation completion time is vendor-dependent and must be measured separately from application responsiveness.

### 13.2 Reliability

- Monthly application availability target: 99.5%, excluding documented third-party outages.
- No accepted task may exist only in browser memory.
- Generation, credit, and payment side effects must be idempotent.
- Failed asynchronous work must be retryable and observable.

### 13.3 Security and privacy

- Vendor, Stripe, storage, database, and auth secrets remain server-side.
- All protected resources enforce server-side ownership checks.
- Canonical uploads use randomized object keys and private storage access.
- Provider-facing model-input copies are public only because the model must fetch them without authentication; they use separate high-entropy keys and the shortest task-bounded lifetime.
- Public model-input URLs are treated as sensitive capability URLs and must not be logged, analyzed, indexed, or returned outside the minimum task flow.
- Download/view access uses authorized application routes or short-lived signed URLs.
- Canonical source/output blobs and temporary public model-input copies are deleted according to their lifecycle, with retryable asynchronous cleanup.
- File content is validated, not trusted from extension or MIME header alone.
- Stripe webhook signatures are verified.
- OAuth and session protections follow framework and provider guidance.
- Logs avoid raw prompts, private image URLs, auth tokens, and payment details by default.

### 13.4 Accessibility

- Target WCAG 2.2 AA for primary workflows.
- All controls have programmatic names, focus states, and keyboard access.
- Selection tools provide non-color identification and a keyboard-operable removal/list interface.
- Status changes are announced without stealing focus.
- Carousels can be paused and respect reduced-motion preferences.
- Text and control contrast meet AA requirements.

### 13.5 Responsive behavior

- Public pages support modern mobile, tablet, and desktop widths.
- The editor remains functional on mobile, with touch-compatible pan, point, box, and zoom interactions.
- Mobile navigation must not rely on compressed labels that become difficult to read or tap.
- The image coordinate system remains correct across responsive resizing.

### 13.6 Compatibility

Support the latest two major versions of Chrome, Safari, Firefox, and Edge. Mobile support covers current Safari on iOS and Chrome on Android.

### 13.7 Observability

Operational telemetry must include:

- Task state transitions and duration.
- Vendor request correlation without exposing secrets.
- Workflow attempts and terminal failures.
- Pricing inputs and version, credit pre-charges, and refunds.
- Stripe checkout and fulfillment correlation.
- Durable asset-copy success/failure.
- Public model-input copy creation and cleanup, without recording the public URL.

## 14. Analytics events

Minimum events:

- `generator_mode_selected`
- `model_selected`
- `reference_upload_succeeded`
- `reference_upload_failed`
- `example_prompt_selected`
- `generation_submitted`
- `generation_credits_precharged`
- `generation_succeeded`
- `generation_failed`
- `generation_credits_refunded`
- `generation_content_rejected`
- `editor_annotation_added`
- `editor_brush_stroke_added`
- `editor_generation_submitted`
- `task_filter_changed`
- `task_output_downloaded`
- `task_delete_requested`
- `task_assets_deleted`
- `sign_in_started`
- `sign_in_succeeded`
- `new_user_credit_granted`
- `pricing_pack_selected`
- `checkout_started`
- `checkout_completed`
- `credit_fulfillment_completed`

Events must avoid sending raw prompts or image contents to analytics.

## 15. MVP acceptance criteria

The MVP is product-complete when:

1. A public user can browse all public pages and curated examples.
2. A Google user can sign in and return to the workflow that initiated sign-in.
3. Text-only, single-reference, and multi-reference single-output tasks succeed with both allowed product models where the model supports the mode.
4. Mode-specific upload limits and all prompt/model/resolution validation are enforced.
5. An editor user can upload, fit, pan, zoom, add numbered points, draw boxes, paint freehand brush strokes, undo/redo each complete stroke, and submit a precise Pro edit.
6. Point, rectangle, and brush annotations target the same source pixels after zoom, pan, and responsive resizing.
7. A submitted task remains visible and completes even after the originating browser page closes.
8. Every successful output is copied to durable storage before relying on a temporary provider URL.
9. Every uploaded image sent to the model by URL has a provider-accessible temporary public Blob copy, while its canonical source remains private.
10. Temporary public model-input copies are removed after the task reaches a terminal state, with retry and operational visibility for cleanup failures.
11. My Creations shows 20 task images per page, filters by model, preserves page state in the URL, and provides explicit pagination controls without infinite scroll.
12. The editor displays the latest 10 task outputs.
13. An atomic pre-charge before generation prevents overspending during concurrent submissions.
14. Every terminal failed task refunds the exact pre-charged amount once, including when the provider incurred a billable cost.
15. Starter and Pro Stripe checkouts grant exactly the configured credits once.
16. Enterprise has no self-service purchase path.
17. A new Google-authenticated account receives the configured trial grant exactly once; the launch default is 200 credits.
18. Lite, Pro 1K, Pro 2K, and Pro multi-reference tasks calculate the exact section 6.4 baseline, profit rate, discount rate, rounded final charge, and price-book version.
19. Generation is never called until the exact final charge has been successfully pre-charged.
20. A user can permanently delete an owned task, and all task-owned Vercel Blob assets are removed by the deletion workflow.
21. Generated outputs are PNG and have vendor watermarking disabled.
22. Core flows pass desktop and mobile responsive checks, keyboard checks, and automated accessibility checks.
23. Production copy does not present the prototype’s conflicting $10/1,000 or $50/5,500 prices.

## 16. Prototype alignment notes

### Adopt from the prototype

- Editor-first landing page.
- Two-column desktop generator with recent work beside the form.
- Segmented generation modes.
- Model, upload, prompt, aspect-ratio, resolution, and Generate hierarchy.
- Public recent-example carousel.
- Canvas tool rail with open, hand, brush, point, rectangle, undo, and redo.
- Annotation color/opacity controls.
- Original/generated result switch.
- Filter-chip creation gallery.
- Light visual system with blue primary actions, rounded cards, and responsive stacking.
- Pricing, contact, terms, and marketing/SEO content structure.

### Correct or extend for production

- Add sign-in, account menu, and credit balance states.
- Replace compressed mobile header navigation with a mobile navigation pattern.
- Make mode switching enforce single versus multiple upload behavior.
- Implement real point, box, and brush interactions, source-coordinate accuracy, brush rasterization, zoom/pan, undo/redo, and drag/drop.
- Pin interactive editing to Pixworks AI 4.0 Pro.
- Make resolution options model-aware.
- Replace local-storage sample tasks with authenticated persistent tasks.
- Show 10 recent editor tasks and 20 initial tasks on My Creations.
- Add queued, processing, failed, empty, and retry states.
- Implement 20-item server-side pagination and model filtering.
- Correct pricing to the approved credit packs.
- Add real Google authentication and Stripe Checkout.
- Add task deletion and Vercel Blob asset cleanup.
- Use the approved OpenDesign marketing examples.
- Add English Privacy and legal/support content with `contact@pixworks.io`.

## 17. MVP decision log

| ID | Approved decision |
| --- | --- |
| OD-01 | Use one-time credit purchases, not recurring subscriptions. |
| OD-02 | Use the section 6.4 BytePlus-derived baseline with configurable profit and discount rates. Pre-charge the final amount before generation and fully refund failed tasks. |
| OD-03 | Grant configurable free credits once per new Google-authenticated user; launch default is 200 credits. |
| OD-04 | Retain canonical source/reference images in private Vercel Blob storage while their task exists; create temporary public Blob copies for provider model input and delete those copies at task completion. |
| OD-05 | Let users permanently delete their own tasks and associated blob assets. |
| OD-06 | Show 20 task images per explicit page with page controls and no infinite scroll. Fusion upload limits remain provider-based: 14 for Lite and 10 for Pro. |
| OD-07 | Generate PNG outputs with vendor watermarking disabled. |
| OD-08 | Launch in English first using the configured AP Southeast ModelArk region. |
| OD-09 | Adopt provider content enforcement with a concise Pixworks policy and support path. |
| OD-10 | Use `contact@pixworks.io` for customer support and enterprise inquiries. |
| OD-11 | Use the default marketing examples and assets from the OpenDesign `pixworks` project. |
| OD-12 | Use standard English Terms and Privacy copy; this PRD adds no bespoke legal-language section. |
| OD-13 | Add a freehand brush to the editor; strokes are non-destructive annotations, share color/opacity controls, are undoable by complete stroke, and are rasterized into the annotated model-input derivative. |
| OD-14 | Use Auth.js with Google and Pixworks-owned database sessions. Reuse the canonical application user table and add linked-account and session tables; Supabase provides PostgreSQL hosting only, not authentication. |

## 18. Delivery status and next deliverables

1. `PRD.md` is aligned for implementation, including Auth.js with Pixworks-owned database sessions.
2. `Technical Design.md` version 0.2 defines the architecture, data model, workflows, APIs, security, operations, and deployment design.
3. Next, scaffold the Next.js codebase and development environment.
4. Implement vertical slices in this order: auth/account, task/asset foundation, generator, creation history, editor, credits/payments, public content, hardening.
