# Client demo on Vercel: detailed plan

**Goal:** one link the client opens on a laptop or phone. They click **Log in as demo**, and they can try every module in the SOW themselves: create a lead, watch the WhatsApp arrive, hear the AI call happen, see the lead move through the pipeline, convert it to a tenant, and see the dashboards. No setup, no technical steps, nothing that can break in front of them.

This is a **demo environment**, not the production build. The SOW itself says acceptance happens "on live accounts, not in a demo environment", so this demo is for winning confidence and sign-off on the workflow and design, not for acceptance testing.

---

## 1. What the demo must prove (from the SOW)

| SOW module | What the client must be able to do in the demo | Live or simulated |
|---|---|---|
| 1. Lead capture & CRM core | Create a lead from every source (form, Meta ad, Google ad, 99acres/Housing/NoBroker/HexaHome/Justdial, WhatsApp, walk-in, manual). See duplicate merge on phone, campaign/ad tracking, all 9 stages incl. Lost with reason. Switch roles (Owner, Manager, Calling staff, Warden/guard) and see access change, including per-property limits. | Sources simulated with realistic payloads; everything else real |
| 2. Walk-in QR | Scan a property's QR with their phone, submit, and see it appear on the dashboard as a completed walk-in in seconds. Guard fallback screen. | Real |
| 3. WhatsApp automation | Auto-acknowledgement with property photos, price range and location, based on room preference. Templates (visit confirmation, reminder, missed call, booking, rent due, renewal). Shared inbox. AI answering FAQs (price, food, rules, location) and handing over when unsure. | **Live** to pre-registered demo phones, simulated (lifelike phone mockup) for everyone else |
| 4. AI voice agent | Call within seconds; Hindi/English/Hinglish; qualification; visit slot offered and booked; human handover; recording, transcript, summary; outcome written back; retries; consent + DND + calling-hours checks shown. | **Live** call via Bolna to pre-registered demo phones; scripted simulation with real audio for everyone else |
| 5. AI admin agent | Ask "how many visits this week?" in plain language. See flagged overdue leads, escalations, the owner's daily summary, every agent change in the audit log, and the agent refusing to delete records (approval request instead). | Real (Claude API on demo data) |
| 6. Tenant lifecycle | Convert a booked lead to a tenant (room, bed, rent, deposit, dates, ID upload). Rent-due reminder with a UPI payment link that actually opens a checkout. Renewal reminders. Notice/exit returning the bed to inventory. | Real data flow; Razorpay **test mode** checkout; reminders triggered by the demo clock |
| 7. Dashboards | Funnel by source and campaign incl. cost per booking, occupancy by property, voice agent performance, staff activity, SOW success measures (WhatsApp < 1 min, call < 10 min), CSV/Excel export. | Real, computed from demo data |
| Compliance | Consent record on every lead, data-rights requests (see/correct/delete), recording retention setting, audit log, template categories, TRAI number series shown in settings, 2FA step for Owner/Manager. | Real UI; DND check and TRAI registration simulated |

Out of scope for the demo (same as the SOW): native apps, accounting/GST, mess/maintenance, smart locks, police verification filing.

---

## 2. The key design idea: a "demo that cannot fail"

Non-technical clients judge by what happens on screen in the meeting. So:

1. **Every feature works with zero setup** (simulated mode), and looks real: a phone mockup shows the WhatsApp chat as the lead sees it, the call plays real recorded audio with the transcript appearing line by line.
2. **Real WhatsApp and real calls are a bonus**, not a dependency. In Settings → Demo phones, we register 3–5 numbers (yours, the client's). Leads created with those numbers get the real WhatsApp and the real AI call on that phone. Any other number gets the simulation. A badge on each event says *Live* or *Simulated*.
3. **A Demo Control Center** (floating button, bottom right) lets the presenter or client trigger what would otherwise need waiting or outside systems:
   - Simulate a lead from Meta / Google / 99acres email / website / WhatsApp click-to-chat
   - Reply as the lead on WhatsApp ("What's the food like?", "Can I get a discount?", "STOP")
   - Choose how the next simulated call goes: *Books a visit*, *Not interested*, *No answer*, *Asks for a human*, *Call me later*
   - **Demo clock:** fast-forward +2 hours, +1 day, +1 week, +1 month. Retries, overdue follow-ups, escalations, visit reminders, rent-due and renewal reminders all fire as if time had passed.
   - Reset demo data (with confirmation)
4. **A guided tour** (Ant Design `Tour`) on first login: 8 short steps that walk the client through the story. They can skip it or restart it from the help menu.
5. **Safe to share the link:** real calls and WhatsApp only ever go to the registered demo phones, with a daily cap. A leaked link cannot spam strangers or run up a bill.

---

## 3. Login and roles (dummy, but convincing)

- Login page with the client's brand, a short value line, and a big **Log in as demo** button. Email and password fields are prefilled (`owner@demo.pg` / `demo1234`) so it also works as a normal login.
- After login, a **role switcher** in the top bar: Owner, Manager, Calling staff, Warden/guard. Each role sees what the SOW says:
  - **Owner:** everything, daily summary, settings, audit log, tenant ID documents.
  - **Manager:** everything except settings; ID documents visible.
  - **Calling staff:** leads and inbox for their assigned properties only; no tenant documents.
  - **Warden/guard:** one mobile screen: "Log a visitor" (name, phone, visiting whom), plus today's visits at their property.
- **2FA demo:** Owner and Manager see an OTP step; the demo code is shown on screen ("Demo code: 246810").
- Implementation: a signed session cookie (no real identity provider). Middleware protects every page except the login, public enquiry form and walk-in QR form.

---

## 4. Screens (Salesforce-style UX)

Pattern borrowed from Salesforce Lightning: app shell with left navigation, global search, list views, a record page with a **Path** (stage stepper), a **Highlights panel**, an **Activity timeline** and **Related lists**.

### 4.1 App shell
- Left nav: Home, Leads, Pipeline, Inbox, Calls, Visits, Tenants, Properties & beds, Reports, AI assistant, Settings.
- Top bar: global search (⌘K: leads, tenants, phone numbers, properties), "New lead" button, notifications bell (new lead, overdue, escalations, handovers), role switcher, demo clock indicator.
- Live updates everywhere: new leads slide in, call status pulses, toasts announce events.

### 4.2 Home dashboard
- **SOW success-measure tiles** with green/red status: WhatsApp ack time (target < 1 min), first AI call time (target < 10 min), leads with recorded source (100%), overdue follow-ups (target 0), reminders sent on schedule (100%).
- Today: new leads, calls made and connected, visits booked, bookings.
- "Needs attention" list: overdue, escalated, handover requests, Not reachable.
- Live activity feed (what the automation and AI agents just did).

### 4.3 Leads (list views)
- Ant Design Pro `ProTable` with saved views: All, My leads, New today, Overdue, Visit scheduled, by property, by source.
- Columns: name, phone, source + campaign, property, stage, owner, next step + due, last activity, consent icons.
- Inline stage change, bulk assign, CSV/Excel export.

### 4.4 Pipeline (Kanban)
- One column per stage, drag-and-drop with forward-only rules for automation and free moves for staff. Moving to Lost requires a reason.
- Card shows source icon, property, budget, next step, SLA timer.

### 4.5 Lead record page (the heart of the demo)
- **Path:** New → Contacted → Qualified → Visit scheduled → Visited → Booked → Tenant, with Lost / Not reachable off-path. "Mark as current stage" button, guidance text per stage.
- **Highlights panel:** name, phone, source & campaign, property, budget, move-in, owner; quick actions: WhatsApp, AI call, log call, schedule visit, convert to tenant.
- **Compliance strip:** Consent ✓ (time, channel, notice version) · DND clear ✓ · Calling hours ✓ · Opted out ✗.
- **Activity timeline:** created, every WhatsApp in and out (with delivery ticks), every call (player, transcript, summary, extracted fields), stage changes with who/what changed them, notes, tasks, visits.
- **Related lists:** source touches (shows duplicate merges), visits, calls, messages, tasks, audit history (field, old value, new value, actor, time).
- **Phone mockup panel** (toggle): what the lead sees on WhatsApp and the call screen.

### 4.6 AI call experience
- When a call starts: a call card with *Dialling → Ringing → Talking → Ended*. The transcript streams in line by line; the **qualification card** fills in live (who it's for, college, budget, room type, move-in); the visit slot gets booked and appears on the visits calendar.
- After the call: audio player, summary, outcome, next step, stage change, and the WhatsApp visit confirmation going out with the real date and time.
- Handover scenario: call shows "Transferred to calling staff", a task appears for the assigned person, and their notification bell rings.
- No-answer scenario: retry plan shown (+2 h, next morning, then hand to a human after 3 attempts); the demo clock makes the retries happen.

### 4.7 Shared WhatsApp inbox
- Three panes like WhatsApp Web: chat list (filters: unassigned, mine, needs human), conversation, lead details.
- AI replies are marked "AI", with confidence; "Handed to staff" banner when the AI is unsure.
- Template picker with category labels (Utility / Marketing) and preview.
- 24-hour window indicator per chat.

### 4.8 Visits
- Calendar (week view) per property; visit cards with lead, slot, status; reminder status; "Mark visited / no-show".

### 4.9 Tenants and beds
- **Convert to tenant** wizard: pick property → room → bed (visual bed grid), rent, deposit, agreement dates, upload ID and references (Owner/Manager only).
- Tenant page: rent schedule, payment status, reminders sent, renewal date, notice/exit.
- **Beds grid** per property: occupied, vacant, on notice, held; vacated beds return automatically.
- Rent reminder sends a WhatsApp/email with a **Razorpay test-mode UPI link**; paying it in test mode marks the rent paid live on screen.

### 4.10 AI assistant (admin agent)
- Chat panel (Ant Design X) on every page plus a full page.
- Answers pipeline questions from the live demo data, e.g. "How many visits are booked this week?", "Which leads from Meta are overdue?", "Show Hudson Lane occupancy". Answers include small tables or charts and links to records.
- **Agent activity log:** what it flagged, escalated or updated, with reasons. Every change also appears in the audit log.
- **Guardrails shown live:** "Delete Riya" or "Change rent to 9000" creates an approval request instead of acting.
- **Daily summary:** a "Send me today's summary" button sends the owner summary (WhatsApp to a demo phone, plus an in-app preview).

### 4.11 Reports
- Funnel by source and by campaign (leads → contacted → visits → bookings), cost per booking using sample ad spend.
- Occupancy by property (filled, vacant, upcoming exits).
- Voice agent performance (calls, connect rate, visits booked, handovers).
- Staff activity (follow-ups done vs overdue).
- Every report: date range, property filter, export to CSV/Excel.

### 4.12 Settings
- Properties, rooms, beds, rent and deposit (demo inventory for the 8 properties).
- Workflow rules: calling hours, retry limits and intervals, follow-up SLAs, escalation rules.
- Templates library; FAQ answers the AI uses; call script (read-only view of the voice prompt).
- Compliance: consent notice text and version, recording retention period, data-rights requests queue, TRAI number series (140 / 1600) and A2P declaration status (shown as "pending — client KYC").
- Demo phones and live-mode switches.

### 4.13 Public pages (no login)
- **Enquiry form** (mobile-first, client brand): name, phone, who it's for, college/workplace, budget, room, move-in, property (or "Not sure yet"), consent notice and checkbox.
- **Walk-in QR form** per property, and the printable QR sheet.
- **Guard screen** for visitors who won't scan.

---

## 5. Technical architecture (fits Vercel)

The current `server.js` can't run on Vercel as is: it keeps timers in memory, holds live connections open (server-sent events), writes to a local JSON file, and uses OpenWA, which needs Docker and Chromium. The demo is rebuilt as a Next.js app with these pieces:

| Need | Choice | Why |
|---|---|---|
| App framework | **Next.js (App Router) + TypeScript** on Vercel | Native to Vercel; API routes and UI in one project |
| UI components | **Ant Design 6** + **Ant Design X** (AI chat) + **Ant Design Charts** + `@ant-design/nextjs-registry`. (Ant Design Pro Components only supports Ant Design 5, so the shell, tables and forms use Ant Design 6's own `Layout`, `Table`, `Form` and `Steps`.) | Most complete enterprise component set; closest to Salesforce density and polish out of the box |
| "Wow" components | **21st.dev** components (shadcn/Tailwind/Framer Motion), used only for the login hero, animated lead-journey beam, number tickers, shimmer buttons and the phone mockup | Adds visual polish where it shows most. Tailwind runs with `preflight: false` so it doesn't fight Ant Design's styles |
| Theme | Ant Design tokens tuned to a Lightning-like look: primary `#0176D3`, 8px grid, compact tables, light and dark mode, client logo and colours | One place to brand everything |
| Database | **Supabase Postgres** (Mumbai region) via Drizzle ORM | Hosted, free tier, India region matches the SOW; also gives Realtime and Storage |
| Live updates | **Supabase Realtime** on the leads/events tables | Works with serverless; no long-lived connections on Vercel |
| File storage | Supabase Storage (call recordings, ID documents, property photos) with signed URLs | Role-restricted access for ID documents |
| Delayed / scheduled work | `jobs` table + **Upstash QStash** to call `/api/jobs/run` at the right time; the demo clock runs due jobs instantly | Survives restarts; no in-memory timers |
| Voice calls | **Bolna** API (Hindi/Hinglish, Indian numbers) with a webhook back to `/api/webhooks/bolna`; extraction fields `visit_booked`, `visit_time`, `property`, `budget`, `room_type`, `move_in` | Already used in the current demo; works from serverless |
| WhatsApp (live) | **Meta WhatsApp Cloud API** test number (up to 5 verified recipients = the demo phones) with webhook for replies and delivery ticks | Free, official, serverless-friendly. OpenWA can't run on Vercel |
| AI (FAQ replies, admin agent) | **Claude API** via `@anthropic-ai/sdk`, model `claude-opus-5-5`; FAQ replies at low effort with structured output (`answer`, `confidence`, `handover`); admin agent with Tool Runner and read-only tools (`count_leads`, `list_overdue`, `occupancy`, `visits_between`, `propose_change`) | Strong Hinglish understanding; tools keep answers grounded in real data. Server-side refusal fallbacks enabled. `claude-haiku-5-5` is a cheaper option for FAQ replies if you prefer |
| Payments | **Razorpay test mode** payment links + webhook | Real checkout screen without real money |
| Email (rent/renewal) | Resend (test domain) | Simple, serverless |
| Auth | Signed cookie session (`jose`), role in the session | Dummy login, as requested |

Note on the admin agent: Anthropic's own default for agents is Managed Agents (Anthropic hosts the loop and a sandbox; beta; bills session time on top of tokens). Here the agent only needs a handful of read-only database tools inside our app, and speed matters in a live meeting, so the plan runs the loop ourselves with the SDK's Tool Runner in a Vercel route. We can switch to Managed Agents later if the production admin agent grows (scheduled daily summaries, long investigations).

### 5.1 Data model (demo)
`users`, `properties`, `rooms`, `beds`, `leads`, `lead_sources` (touches), `activities` (whatsapp, call, note, task, visit, stage_change), `calls` (recording, transcript, summary, extracted), `visits`, `tenants`, `rent_invoices`, `payments`, `templates`, `faqs`, `consents`, `data_requests`, `approvals`, `audit_log`, `jobs`, `settings` (including `demo_clock_offset` and demo phones).

### 5.2 What we carry over from the current code
- Phase 0 logic: call-outcome reading from extracted fields, forward-only stage rules, opt-out handling, no budget-as-price, empty property handling.
- The Hinglish call script, ack messages, sample leads and the voice agent prompt.
- Ported to TypeScript modules with unit tests (the 25 Phase 0 checks become the first test suite).

### 5.3 Safety for a shareable link
- Live WhatsApp and calls only to numbers in Demo phones; at most 20 live calls and 50 live messages per day.
- Rate limits on the public forms; no lead data in any public response.
- AI assistant cannot write except through approvals; token cap per session.
- Nightly reset to clean sample data (optional, on by default), plus the manual Reset button.

---

## 6. Sample data (so it feels real on first open)

- 8 properties (Kamla Nagar, Hudson Lane, GTB Nagar, Vijay Nagar, Mukherjee Nagar, Shakti Nagar, Malka Ganj, Outram Lines), each with rooms, beds, photos, rent ranges and a map pin. Clearly labelled sample prices until the client sends real inventory.
- About 60 leads across all sources and stages over the last 30 days, so the funnel, charts and Kanban look full.
- 25 tenants with rent schedules: some paid, some due, two overdue, one on notice, two renewals coming up.
- 4 staff users with property assignments.
- 3 recorded sample calls (one per main outcome) for the simulated call audio.

---

## 7. Build plan

Each milestone ends with a working link on Vercel, so you can show progress at any point.

| # | Milestone | Contents | Est. |
|---|---|---|---|
| M1 | Foundation and login | Next.js project, Ant Design theme, app shell, demo login, role switcher, Supabase schema and seed data, deploy to Vercel | 3 days |
| M2 | CRM core | Lead list views, Kanban, lead record page (path, highlights, timeline, related lists), new-lead form, enquiry form, duplicate merge, source simulators, audit log | 5 days |
| M3 | WhatsApp | Auto-ack with photos/price/location, templates, shared inbox, phone mockup, AI FAQ replies with handover, STOP/START, live Meta test number for demo phones | 4 days |
| M4 | AI voice | Simulated call with audio and streaming transcript, scenario picker, live Bolna calls for demo phones, webhook, outcome write-back, retries, handover, compliance checks | 4 days |
| M5 | Demo control center and tour | Demo clock with jobs, event simulators, reset, guided tour | 2 days |
| M6 | Visits and tenants | Visits calendar and reminders, convert-to-tenant wizard, bed grid, rent reminders with Razorpay test links, renewals, notice/exit | 4 days |
| M7 | AI admin agent | Chat with tools, flagged/overdue feed, escalations, daily summary, approvals, guardrails | 3 days |
| M8 | Reports | Funnel, occupancy, voice performance, staff activity, SOW measure tiles, exports | 3 days |
| M9 | Polish and QA | Responsive pass (phone and laptop), empty/loading/error states, performance, copy review, rehearsal of the demo script, bug fixes | 3 days |

**Total: about 31 working days for one developer** (roughly 6 weeks), or about 3–4 weeks with two developers working on separate modules after M1–M2. A thinner first link (M1–M5: CRM, WhatsApp, calls, demo controls) is ready in about 18 days if the meeting is sooner.

---

## 8. Demo script for the meeting (10 minutes)

1. **Log in as demo** (Owner). Home shows today's numbers and the SOW targets in green.
2. **Create a lead** on the client's own phone using the enquiry form (scan the QR on screen). The lead appears on the dashboard instantly.
3. **WhatsApp arrives** on their phone within seconds: photos, price range for their room choice, location.
4. **Their phone rings:** Priya, the AI agent, speaks Hinglish, qualifies them, offers Saturday 11 or Sunday 4. They pick a slot. On screen, the transcript and qualification card fill in live.
5. **Call ends:** summary, recording, stage moves to *Visit scheduled*, visit confirmation arrives on WhatsApp with the exact slot.
6. **They reply on WhatsApp** "Is food included?": the AI answers. "Can I get a discount?": it hands over to staff, shown in the inbox.
7. **Fast-forward the clock** one day: visit reminder goes out; a lead nobody touched gets escalated to the manager.
8. **Mark visited → Booked → Convert to tenant:** pick a bed, upload ID. Fast-forward a month: rent reminder with a UPI link; pay it in test mode and watch it turn Paid.
9. **Ask the AI assistant:** "How many visits are booked this week?" Then "Delete this lead" and show it ask for approval.
10. **Reports:** funnel by source, occupancy by property, call performance. Export to Excel.
11. **Switch role to Warden:** show the simple guard screen.

---

## 9. What I need from you before building

1. **Client name, logo and colours** (or keep "North Campus Stays").
2. **Demo phones:** the 3–5 numbers that should receive real WhatsApp and calls, with the owners' OK.
3. **Accounts:** a Vercel account, a Supabase project (free), the existing Bolna key and agent, a Meta developer app with the WhatsApp test number, a Claude API key, Razorpay test keys, an Upstash account (free). I can set these up with you step by step.
4. **Meeting date**, so we know whether to aim for the full build or the thinner first link.
5. **Real inventory** (rooms, rents) if the client can share it; otherwise clearly labelled sample prices.

## 10. Risks and how the plan handles them

| Risk | Handling |
|---|---|
| Live call fails or network drops in the meeting | Every scenario also runs in simulated mode with real audio; one click to switch |
| Meta test number only reaches 5 verified phones | Those are the demo phones; everyone else sees the phone mockup |
| Meta free-text only within 24 hours of the lead's message | Ack uses an approved template; ask the demo phones to send "Hi" once before the meeting |
| Calling hours (TRAI) during an evening demo | Calling-hours check is shown; demo phones can override with a visible "Demo override" tag |
| Link shared further than intended | Live actions only to demo phones, daily caps, nightly reset |
| Client mistakes the demo for the final product | Banner "Demo environment · sample data"; the plan and SOW phases stay the reference for production |
