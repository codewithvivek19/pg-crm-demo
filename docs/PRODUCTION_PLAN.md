# PG Lead CRM: from demo to production

Scope: single business (multi-tenancy deliberately out of scope for now). Goal: a CRM you can run a real PG business on, with Salesforce-grade data model, automation, auditability and integrations.

---

## Part 1. Root-level logic problems in the current demo

These are not polish issues. Each one is a wrong assumption baked into the design, so it has to be fixed in the model, not patched in the UI. Items marked **verified** were reproduced against a running copy.

### 1. One object does every job
A "lead" is the person, the enquiry, the deal, the visit, the booking and the tenant, all in one JSON object with an embedded `events` array.
- A parent enquiring for two children, or a student who enquires again next semester, can't be represented.
- Re-enquiries are "merged" by phone and only append a note. The new property, budget, source and campaign are thrown away, and a lead marked *Lost* stays *Lost* with no automation ([server.js:485](../server.js#L485)).
- There is nothing to report on: conversion per source, per property, per campaign, or time-to-first-contact can't be computed reliably.

**Fix:** separate Lead → Contact / Account (household) → Opportunity (one per enquiry/booking attempt), with Activities, Visits and Bookings as their own records. (Part 2.)

### 2. Stage is a free-for-all, and machines overwrite people
- `setStage` accepts any jump from any stage to any stage ([server.js:128](../server.js#L128)).
- `applyCallOutcome` sets the stage regardless of where the lead is. A *Booked* lead that staff call again can be pushed back to *Not reachable* or *Lost*.
- "Stage" mixes pipeline progress (Contacted → Visit → Booked) with contactability (Not reachable) and close reason (Lost). These are three different fields.

**Fix:** a real state machine with allowed transitions, separate `status` / `stage` / `lost_reason` fields, and a rule that automation can only move a record forward, never override a human change.

### 3. Call outcomes are guessed from free text (**verified**)
Stage after a call is chosen by regex over `summary + transcript` ([server.js:426](../server.js#L426)).
- The transcript includes the AI's own lines. The AI always offers a visit, so `/visit/` matches on almost every call. A lead who says "nahi, abhi nahi chahiye" gets *Visit scheduled* and a WhatsApp saying their visit is confirmed.
- Hindi/Hinglish refusals are not recognised at all; only "not interested" in English is.
- There is no visit date/time captured, so the confirmation message invents "Saturday, 11:00 AM" (simulated) or says nothing (live).

**Fix:** structured outputs from the voice agent (Bolna `extracted_data` / Vapi structured outputs or a `book_visit` tool call) with a fixed schema: `outcome`, `visit_at`, `budget`, `room_type`, `move_in`, `objections`, `callback_at`. Stage changes run off those fields only. Low-confidence or missing fields go to a human review queue.

### 4. The CRM quotes the customer's budget back as our price (**verified**)
The welcome WhatsApp and the AI call say rooms are available "around ₹{lead's budget}/month". A lead who types ₹5,000 is told rooms are ₹5,000. There is no inventory or price list anywhere.

**Fix:** Property → Room type → Bed inventory with real prices and availability. Messages quote from inventory, never from the lead's input.

### 5. Missing data silently becomes wrong data (**verified**)
A lead with no or unknown property is assigned to the first property in the list (Kamla Nagar) ([server.js:482](../server.js#L482)). That lead then gets a message and a call about a PG they never asked about.

**Fix:** keep `property` empty and route to a "needs property" queue; the AI's first question is which area.

### 6. Public endpoint leaks private records (**verified**)
The enquiry form's `POST /api/leads` is public. Submitting any existing phone number returns the full existing record: name, college, budget, call transcript and the whole timeline. Anyone can look up anyone.

**Fix:** public intake returns only `{ ok: true }`. All lead data behind authenticated, role-checked APIs.

### 7. All scheduled work lives in memory
Auto-WhatsApp, the 10-second auto-call, call-status polling and the visit confirmation are all `setTimeout` ([server.js:510](../server.js#L510), [:419](../server.js#L419), [:444](../server.js#L444)). A restart or deploy:
- drops every pending call,
- loses the result of every in-progress call (it is never fetched again),
- forgets the "Retry AI call in 2 hours" promise, which was never scheduled in the first place.

Also, calls outside calling hours are *blocked*, not *rescheduled* for the next window, so a 10 PM lead is simply never called.

**Fix:** a durable job queue (pg-boss or BullMQ) for every delayed or retried action, plus provider webhooks instead of polling.

### 8. Storage cannot be trusted with a business
The whole database is one JSON file rewritten synchronously on every change, including every poll tick. No concurrency control, no history, no backups, no query ability. `GET /api/leads` returns every lead with every event. `POST /api/reset` wipes all data with one request.

**Fix:** Postgres (hosted in India), migrations, backups, paginated APIs, and no destructive endpoint outside a dev build.

### 9. No users, no ownership, no accountability
One shared password. Every action is "staff" or "automation". No lead owner, no assignment, no SLA, no audit of who changed what.

**Fix:** users, roles, record ownership, assignment rules and field-level audit history.

### 10. Consent is a single checkbox with no lifecycle
- One boolean covers WhatsApp, calls and recording.
- There is no opt-out: a lead replying "STOP" keeps getting messages and calls.
- Staff can send WhatsApp to a lead who never opted in (only calls check consent).
- No DND/NCPR scrubbing before calls; `ENFORCE_CALL_HOURS=false` in the Codespaces config.

**Fix:** a Consent record per channel and purpose, with source, timestamp, text version and revocation; opt-out keywords handled on inbound; DND check before any call; calling-hours rule not switchable off in production. Needed for the DPDP Act 2023 and TRAI rules.

### 11. Channel logic ignores WhatsApp's own rules
- Meta's 24-hour customer-service window isn't tracked, so free-text sends fail silently outside it.
- No inbound handling or delivery/read receipts for Meta at all.
- OpenWA (unofficial) is the default provider. It can get the number banned and must not be used in production.

### 12. Smaller correctness issues
- After `/api/reset`, timers still hold the old lead objects and push them back onto the dashboard.
- The rate limit trusts `X-Forwarded-For`, so it is trivially bypassed.
- Webhook auth is a token in the query string (logged by every proxy). Meta/Bolna/Vapi requests should be verified by signature.
- `normalizePhone` accepts any 8+ digit string as a valid number.

---

## Part 2. Target design

### 2.1 First decision: build on Salesforce, or build Salesforce-grade?

| | A. Salesforce as system of record | B. Own CRM, Salesforce-grade |
|---|---|---|
| What we build | Automation layer (WhatsApp, AI calls, intake, inventory) that reads and writes Salesforce via API | Everything, including users, pipeline, reports |
| Cost | Salesforce licences per seat + integration work | Hosting + more engineering |
| Time to production | Faster for core CRM features | Slower |
| Fit for a PG business | Generic; beds/rent/tenants need custom objects | Built for the domain |
| Lock-in | High | None |

**Recommendation:** B, but designed so that A is a connector away. Use Salesforce's object model and naming (Lead, Contact, Account, Opportunity, Task, Event, Campaign) so a two-way Salesforce sync (Phase 5) is a mapping exercise rather than a rewrite. Confirm with the client before Phase 1 starts, because it changes what gets built.

### 2.2 Data model

```
User ── Role ── Team/Queue
Property ── RoomType (price, sharing, gender, amenities) ── Bed (status: free/held/occupied)
Campaign ── CampaignMember
Lead  (raw enquiry: source, UTM, campaign, raw payload, status)
  └─ converts to ─► Contact (person) ── Account (household: student + parent)
                     └─ Opportunity (one booking attempt: property, room type, move-in,
                                     budget, stage, amount, close date, lost_reason, owner)
                          ├─ Visit (scheduled_at, property, status, attended?, feedback)
                          ├─ Quote / Hold (bed, price, expiry)
                          └─ Booking ─► Tenancy (bed, rent, deposit, start/end)
Activity (polymorphic: Call, WhatsAppMessage, Email, Note, Task) ─ linked to Lead/Contact/Opportunity
Consent (contact, channel, purpose, granted_at, source, text_version, revoked_at)
FieldHistory (record, field, old, new, by, at)      — audit
Job (type, run_at, attempts, status, payload)        — durable scheduler
```

Rules:
- Dedup on normalised phone (E.164) + email, with a match score and a merge UI, not silent merging.
- A re-enquiry creates a new Lead linked to the existing Contact, and can reopen or create an Opportunity.
- Every automated change carries `source = automation | ai | staff:<user>` and a reason.

### 2.3 Pipeline (Opportunity stages)

`New → Contacted → Qualified → Visit scheduled → Visited → Negotiation → Booked → Moved in (Tenant)` and `Closed lost` with a required `lost_reason`.

- Allowed transitions are defined in one place and enforced by the API.
- Contactability (`reachable`, `attempts`, `next_attempt_at`) is separate from stage.
- Automation may only advance a stage and never overrides a human edit made in the last N hours.

### 2.4 Automation engine (Salesforce "Flow" equivalent)

- **Triggers:** record created/updated, field changed, time-based (X hours after Y), inbound message, call completed.
- **Actions:** send WhatsApp template, place AI call, create task, assign owner, update field, notify on Slack/WhatsApp to staff.
- **Durability:** every action is a queued job with retries, backoff and idempotency keys. Nothing uses in-memory timers.
- **Built-in flows to start with:**
  1. New lead → WhatsApp ack (template) → AI call within calling hours, else first slot of the next window.
  2. No answer → retry at +2h, +next day morning, then hand to a human; max 3 attempts.
  3. Visit booked → confirmation with time and map pin → reminder 2h before → "did they come?" task to property manager.
  4. Visited, no booking after 48h → follow-up call/WhatsApp.
  5. SLA: lead untouched by a human for 30 min in working hours → escalate to manager.

### 2.5 AI voice and WhatsApp, done properly

- Voice agent returns a structured result (schema above) via webhook. Stage changes are driven by those fields, with confidence thresholds and a human review queue.
- The agent quotes prices and availability from the inventory API (tool call), not from the lead's own budget.
- Visits are booked through a `book_visit` tool against real property slots, so the time in the confirmation is the real time.
- Webhooks (Bolna/Vapi/Meta) verified by signature; polling only as a fallback reconciler.
- WhatsApp production provider: Meta Cloud API (or a BSP such as Gupshup/Interakt). Track the 24-hour window; use approved templates outside it. Store delivery/read receipts.
- Shared inbox: conversations assigned to users, with AI-suggested replies.

### 2.6 Security, access and compliance

- Login per user (email OTP / Google), roles: Admin, Sales manager, Sales agent, Property manager (sees only own properties), Read-only.
- Record-level access: agents see their own and their queue's records; property managers see their properties.
- Field history on every important field; immutable audit log of exports and deletions.
- DPDP: consent records, purpose limitation, data export and erasure on request, retention policy for call recordings.
- TRAI: calling hours enforced in production, DND/NCPR check, registered headers/number series for calls.
- Public intake: captcha/Turnstile, real rate limiting, returns no data.

### 2.7 Integrations (the "Salesforce-level" part)

| Integration | How |
|---|---|
| Meta Lead Ads | Webhook + Graph API fetch of lead fields; map form → Lead with campaign/ad IDs |
| Google Ads lead forms | Webhook with key; capture GCLID for offline conversion upload |
| 99acres / MagicBricks / Housing | Parse portal emails (inbound mail parser) or partner APIs where available |
| Website / landing pages | Embeddable form + UTM capture; server-side API with key |
| WhatsApp click-to-chat ads | Inbound message creates Lead with the ad referral data Meta sends |
| Calendar | Visit slots and staff calendars (Google Calendar) |
| Payments | Razorpay links for booking token / deposit; payment status updates the Opportunity |
| Accounting | Export or sync rent and deposits (Tally/Zoho Books) |
| Salesforce (optional) | Two-way sync of Lead/Contact/Opportunity/Task via REST + Change Data Capture, external IDs on both sides |
| Outbound | Public REST API with API keys and outbound webhooks on record events, so others can integrate with us |

### 2.8 Reporting

- Funnel by source, campaign, property and owner (lead → contacted → visit → booked).
- Speed to lead (first contact time), call connect rate, visit show rate, cost per booking (with ad spend import).
- Occupancy and vacancy by property and room type; expected move-ins.
- Saved reports and dashboards per role; CSV export (audited).

### 2.9 Platform

- TypeScript, Node (Fastify or NestJS), Postgres with migrations (Prisma/Drizzle), pg-boss for jobs.
- React front end (Next.js); keep server-sent events for live updates.
- Hosted in an India region (AWS Mumbai / GCP Mumbai), daily backups with point-in-time recovery.
- Observability: structured logs, error tracking (Sentry), uptime checks, alerts on failed jobs and failed sends.
- CI with tests: unit tests on the state machine and flows, contract tests on each provider webhook.

---

## Part 3. Phased plan

Each phase ends with something usable.

**Phase 0: stop the bleeding (in the current code, ~2–3 days)**
- Public intake returns no lead data.
- Unknown property stays empty; prices never come from the lead's budget.
- Call outcome: use only the summary/extracted data, check refusals first (Hindi/Hinglish too), and never send a visit confirmation without a real time.
- Automation can't move a stage backwards from Booked/Tenant.
- Remove `/api/reset` outside demo mode; opt-out keywords stop all automation.

**Phase 1: foundation (~3–4 weeks)**
- New stack, Postgres schema from 2.2, migrations, users/roles/login, audit history.
- Migrate the demo's features onto it: intake, lead list, detail page, WhatsApp, AI call.
- Durable job queue; webhooks for Bolna/Vapi; calling-hours rescheduling.

**Phase 2: real pipeline (~3 weeks)**
- Lead conversion to Contact/Account/Opportunity, dedup and merge UI.
- Stage state machine, lost reasons, tasks, assignment rules (round-robin by property), SLAs.
- Property/room/bed inventory with prices; visits with slots and reminders.

**Phase 3: channels and AI (~3 weeks)**
- Meta Cloud API with templates, 24-hour window, receipts, shared inbox.
- Structured voice outcomes, inventory and booking tools for the agent, human review queue.
- Consent records, DND check, retention policy.

**Phase 4: lead sources and reporting (~3 weeks)**
- Meta Lead Ads, Google Ads, portal email parsing, website API, click-to-chat referral data.
- Funnel, speed-to-lead and occupancy dashboards.

**Phase 5: money and ecosystem (~3–4 weeks)**
- Razorpay booking/deposit, Booking → Tenancy, rent schedule.
- Public API + outbound webhooks; optional Salesforce two-way sync; accounting export.

Estimates assume one to two full-time developers and need re-checking once the Part 2.1 decision is made.
