# PG Lead CRM: Monday demo

> **Laptop can't run it?** Use `CODESPACES.md` (free, runs on GitHub) or `HOSTING.md` (always-on cloud server).

This is a working demo of the lead CRM.

- **4 sample leads:** one each from Meta Ads, 99acres, Google Ads and a walk-in, at different stages.
- **Instant follow-up:** every new lead gets a **WhatsApp message within about a second** and an **AI voice call about 10 seconds later**.
- **Call results on the lead:** the call summary, transcript and recording are saved on the lead, and the lead moves to the right stage.
- **Live screen:** new leads and call progress appear on the screen as they happen. Nobody needs to refresh.
- **Ways in:** a public enquiry form (the "website / ad" lead), walk-in QR codes for all 8 properties, and an "Add lead" button for staff.

It runs in two modes:

- **Demo mode (no setup):** WhatsApp and calls are simulated, including a realistic Hinglish call. Every simulated item is marked *Simulated*.
- **Live mode:** add your WhatsApp (OpenWA or Meta) and Bolna/Vapi keys to `.env`. Real messages go out and real calls are made to real phones.

---

## 1. Run it (5 minutes)

You need **Node.js 18 or newer** ([nodejs.org](https://nodejs.org)). There is nothing else to install.

```bash
cd pg-crm-demo
cp .env.example .env      # Windows: copy .env.example .env
node server.js
```

Then open:

- **Dashboard:** http://localhost:3000
- **Enquiry form:** http://localhost:3000/enquiry
- **QR codes:** http://localhost:3000/qr

The terminal also prints a `192.168…` address. Any phone **on the same Wi-Fi** can open the enquiry form on that address.

---

## 2. Go live with WhatsApp

### Option A: OpenWA (free, your own number, about 20 minutes)

[OpenWA](https://github.com/rmyndharis/OpenWA) links a normal WhatsApp number to the CRM, the same way WhatsApp Web does. You don't need Meta approval or templates, and you can send any message at any time. Leads' replies show in the CRM, and anyone who messages the number becomes a new lead automatically (source: WhatsApp).

> **Use a spare number, not the client's business number.** OpenWA is unofficial, so WhatsApp can restrict or ban a number that uses it. It is fine for the demo. The real launch should use Meta's official API (Option B), which is what the SOW specifies.

1. **Install Docker Desktop,** then run:
   ```bash
   git clone https://github.com/rmyndharis/OpenWA.git
   cd OpenWA
   docker compose -f docker-compose.dev.yml up -d
   docker exec openwa-api cat /app/data/.api-key      # prints your API key
   ```
2. **Create a session:** open http://localhost:2785, log in with the key, and create a session (for example `pg-crm`). Scan the QR code with the spare phone (WhatsApp → Linked devices → Link a device).
3. **Copy the session's ID** from the dashboard (or from `GET http://localhost:2785/api/sessions`).
4. **Fill in `.env`** in this CRM:
   ```
   WHATSAPP_PROVIDER=openwa
   OPENWA_URL=http://localhost:2785
   OPENWA_API_KEY=...the key from step 1...
   OPENWA_SESSION_ID=...the session ID...
   OPENWA_ACK_IMAGE_URL=https://.../room-photo.jpg   # optional: sends a photo with the welcome
   ```
5. **Restart** `node server.js`. The header should show **WhatsApp: Live · OpenWA**.

**To see leads' replies in the CRM** (optional, but it impresses):

- Start a tunnel with `npx ngrok http 3000`.
- Set `OPENWA_WEBHOOK_URL=https://<your-ngrok-link>` and `OPENWA_WEBHOOK_TOKEN=<any random word>` in `.env`, then restart. The CRM registers itself with OpenWA on start.
- In OpenWA's own `.env` (next to its `docker-compose` file), set `RESOLVE_LID_TO_PHONE=true` and run `docker compose -f docker-compose.dev.yml up -d` again. Some WhatsApp accounts hide their number behind a privacy ID, and this setting maps it back to the phone number so replies match the right lead.

Without the webhook, sending still works. You just won't see replies in the CRM.

### Option B: Meta WhatsApp Cloud API (official, about 30 minutes)

1. Go to [developers.facebook.com](https://developers.facebook.com) → **My Apps → Create app → Business**, then add the **WhatsApp** product.
2. Under **WhatsApp → API Setup**, Meta gives you a free **test number**.
   - Copy the **Phone number ID**.
   - Copy the **temporary access token**. It lasts 24 hours, so make a fresh one on Monday morning, or create a permanent System User token.
   - Under **"To"**, add and verify the phones you will demo on. The test number can message up to 5 verified numbers.
3. Put these in `.env`:
   ```
   WHATSAPP_TOKEN=EAAG...
   WHATSAPP_PHONE_NUMBER_ID=1234567890
   WHATSAPP_TEMPLATE_NAME=hello_world
   ```
4. Restart `node server.js`. The header should now show **WhatsApp: Live**.

**About templates:** the first message to a new lead must be an approved template. `hello_world` works straight away, but it says "Hello World".

To send a proper message, create a template in **WhatsApp Manager → Message templates**, category **Utility**, language English. For example:

> Hi {{1}}, thanks for your enquiry about our {{2}} PG near North Campus. Our team will call you in a few minutes with room options and prices.

Approval usually takes minutes to a few hours. Then set:

```
WHATSAPP_TEMPLATE_NAME=pg_enquiry_ack
WHATSAPP_TEMPLATE_PARAMS=name,property
```

**Free-text replies:** a typed message from the dashboard only delivers if the lead has messaged your number in the last 24 hours. That is a WhatsApp rule, not a bug. For the demo, send "Hi" from your phone to the test number first.

---

## 3. Go live with AI calls (about 30–45 minutes)

**Free credits:** Bolna gives $5 on signup, and Vapi gives starter credits. That is enough for dozens of short test calls. Vapi's free phone numbers can only call US numbers, so for Indian phones use **Bolna**, or import your own number into Vapi.

**Option A: Bolna** (recommended for India: Hindi and Hinglish, Indian numbers)

1. Sign up at [platform.bolna.ai](https://platform.bolna.ai) and create an agent.
2. Paste the prompt from `VOICE_AGENT_PROMPT.md`. Turn on **call summary** and pick a Hindi-capable voice.
3. Copy your **API key** and the **agent ID** into `.env`:
   ```
   VOICE_PROVIDER=bolna
   BOLNA_API_KEY=...
   BOLNA_AGENT_ID=...
   ```

**Option B: Vapi**

1. At [dashboard.vapi.ai](https://dashboard.vapi.ai), create an assistant using the prompt and a phone number.
2. Set these in `.env`:
   ```
   VOICE_PROVIDER=vapi
   VAPI_API_KEY=...            # the private key
   VAPI_ASSISTANT_ID=...
   VAPI_PHONE_NUMBER_ID=...
   ```

Restart the server. The header should show **AI calls: Live**.

Real calls only go out between **9 AM and 9 PM IST** (change this in `.env`). Calls only go to leads who ticked the consent box.

> **For the demo, only call your own phones and the client's phones, with their OK.**
> Before calling real leads in production, the client needs the TRAI A2P declaration and the right number series (see the SOW). The demo does not cover that.

---

## 4. Show the client from their phones (optional)

So that the client can scan a QR code or fill the form **from their own phone on their own network**, put the laptop online with a free tunnel:

```bash
npx ngrok http 3000     # or: cloudflared tunnel --url http://localhost:3000
```

Open the `https://…` link it prints, and paste that link into the box at the top of `/qr` to redraw the codes.

---

## 5. Demo script (about 5 minutes)

1. **Dashboard.** "Here are four leads, from Meta, 99acres, Google and a walk-in. Each one shows its source, property and stage."
2. **Open Riya.** Show the WhatsApp that went out, the AI call summary and transcript, and that the stage moved to *Visit scheduled* by itself.
3. **Hand the client your phone, or theirs,** with the enquiry form open. They fill it in and press **Get rooms on WhatsApp**.
4. **Watch the dashboard.** The new lead appears in about a second, then:
   - WhatsApp is sent, and the stage becomes *Contacted*;
   - about 10 seconds later **"AI calling…"** shows, and the phone rings;
   - after the call, the summary appears and the stage moves to *Visit scheduled* or *Qualified*, and a visit confirmation goes out on WhatsApp.
5. **Show the buttons.** Staff can press **WhatsApp** or **AI call** on any lead at any time.
6. **Show `/qr`.** "This goes on the guard desk at each property. A walk-in becomes a lead before they even leave."

Before the meeting, use **⋯ → Reset to sample leads** to start clean.

---

## What's in this demo vs the full build

| | Demo | Full build (SOW) |
|---|---|---|
| Lead sources | Form, QR, manual | + Meta/Google lead webhooks, portal email parsing, WhatsApp click-to-chat |
| WhatsApp | Auto message, staff send, replies show on the lead (OpenWA) | + official Meta API, shared inbox, AI answers, all templates |
| AI calls | Instant call, summary, transcript, recording, stage update | + retry rules, DND check, human handover |
| Storage | One file on the laptop (`data/db.json`) | Hosted database in India, backups, logins by role |
| Not yet | | Admin agent, tenants and rent, dashboards by source |

## Files

- `server.js`: everything on the server side (no dependencies)
- `public/index.html`: the CRM dashboard
- `public/enquiry.html`: the public enquiry and walk-in form
- `public/qr.html`: printable QR codes for each property
- `VOICE_AGENT_PROMPT.md`: the voice agent's script. **Replace the sample facts with the client's real prices and rules.**
- `data/db.json`: created on first run. Delete it to start fresh.
