// PG Lead CRM — demo server
// Zero dependencies: needs only Node.js 18 or newer. Run: node server.js
// Every new lead gets an instant WhatsApp message and an AI voice call.
// With no API keys in .env it runs in Demo mode and simulates both.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// ---------- config ----------
loadEnv(path.join(__dirname, '.env'));
const env = (k, d = '') => (process.env[k] ?? d).toString().trim();

const PORT = Number(env('PORT', '3000'));
const BRAND = env('BRAND_NAME', 'North Campus Stays');
const OWNER_NAME = env('OWNER_NAME', '');
// The WhatsApp number leads can message (shown as "Chat on WhatsApp" on the form and QR page)
const WA_NUMBER_RAW = env('WHATSAPP_NUMBER');
const WA_NUMBER = (() => { const d = WA_NUMBER_RAW.replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? '+' + d : d.length === 10 ? '+91' + d : ''; })();
const PROPERTIES = env('PROPERTIES', 'Kamla Nagar,Hudson Lane,GTB Nagar,Vijay Nagar,Mukherjee Nagar,Shakti Nagar,Malka Ganj,Outram Lines')
  .split(',').map(s => s.trim()).filter(Boolean);
const AUTO_WHATSAPP = env('AUTO_WHATSAPP', 'true') !== 'false';
const AUTO_CALL = env('AUTO_CALL', 'true') !== 'false';
const AUTO_CALL_DELAY_SEC = Number(env('AUTO_CALL_DELAY_SEC', '10'));
const CALL_HOURS_START = Number(env('CALL_HOURS_START', '9'));   // IST, 24h
const CALL_HOURS_END = Number(env('CALL_HOURS_END', '21'));
const ENFORCE_CALL_HOURS = env('ENFORCE_CALL_HOURS', 'true') !== 'false';

const WA = {
  token: env('WHATSAPP_TOKEN'),
  phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'),
  version: env('WHATSAPP_API_VERSION', 'v23.0'),
  template: env('WHATSAPP_TEMPLATE_NAME', 'hello_world'),
  lang: env('WHATSAPP_TEMPLATE_LANG', 'en_US'),
  // comma list of lead fields filled into the template body {{1}}, {{2}}...
  params: env('WHATSAPP_TEMPLATE_PARAMS', '').split(',').map(s => s.trim()).filter(Boolean),
};
const OPENWA = {
  url: env('OPENWA_URL', 'http://localhost:2785').replace(/\/$/, ''),
  apiKey: env('OPENWA_API_KEY'),
  sessionId: env('OPENWA_SESSION_ID'),
  ackImageUrl: env('OPENWA_ACK_IMAGE_URL'),       // optional property photo sent with the welcome
  webhookUrl: env('OPENWA_WEBHOOK_URL'),          // public URL of this CRM, for leads' replies
  sessionName: env('OPENWA_SESSION_NAME', 'pg-crm'),  // used when OPENWA_SESSION_ID is empty
  webhookToken: env('OPENWA_WEBHOOK_TOKEN', 'change-me-' + crypto.createHash('sha1').update(__dirname).digest('hex').slice(0, 10)),
};
// Which WhatsApp sender is used: openwa | meta | simulated
const WA_PROVIDER = env('WHATSAPP_PROVIDER', '').toLowerCase();
const WA_MODE =
  (WA_PROVIDER === 'openwa' || !WA_PROVIDER) && OPENWA.apiKey ? 'openwa'
  : (WA_PROVIDER !== 'openwa' && WA.token && WA.phoneNumberId) ? 'meta'
  : 'simulated';
const WA_LIVE = WA_MODE !== 'simulated';
// Dashboard password (recommended whenever the CRM is on the internet). The enquiry form stays public.
const DASH_PASS = env('DASHBOARD_PASSWORD');
// "Reset to sample leads" deletes every lead. Allowed by default only when nothing is live.

const VOICE = {
  provider: env('VOICE_PROVIDER', '').toLowerCase(), // vapi | bolna
  vapiKey: env('VAPI_API_KEY'),
  vapiAssistantId: env('VAPI_ASSISTANT_ID'),
  vapiPhoneNumberId: env('VAPI_PHONE_NUMBER_ID'),
  bolnaKey: env('BOLNA_API_KEY'),
  bolnaAgentId: env('BOLNA_AGENT_ID'),
  bolnaFromNumber: env('BOLNA_FROM_NUMBER'),
};
const VOICE_LIVE =
  (VOICE.provider === 'vapi' && VOICE.vapiKey && VOICE.vapiAssistantId && VOICE.vapiPhoneNumberId) ||
  (VOICE.provider === 'bolna' && VOICE.bolnaKey && VOICE.bolnaAgentId);
const ALLOW_RESET = env('ALLOW_RESET', !WA_LIVE && !VOICE_LIVE ? 'true' : 'false') === 'true';

// API base URLs (override only for testing)
const WA_BASE = env('WHATSAPP_API_BASE', 'https://graph.facebook.com');
const VAPI_BASE = env('VAPI_API_BASE', 'https://api.vapi.ai');
const BOLNA_BASE = env('BOLNA_API_BASE', 'https://api.bolna.ai');

const STAGES = ['New', 'Contacted', 'Qualified', 'Visit scheduled', 'Visited', 'Booked', 'Tenant', 'Not reachable', 'Lost'];

// ---------- storage ----------
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { leads: [] };

function loadDb() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { db = { leads: seedLeads() }; saveDb(); }
}
function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const findLead = id => db.leads.find(l => l.id === id);

// ---------- helpers ----------
const uid = () => crypto.randomBytes(6).toString('hex');
const nowIso = () => new Date().toISOString();
const minsAgo = m => new Date(Date.now() - m * 60000).toISOString();

function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) return '+91' + d;
  if (d.length === 12 && d.startsWith('91')) return '+' + d;
  if (d.length >= 8) return '+' + d;
  return '';
}

function istHour(date = new Date()) {
  const ist = new Date(date.getTime() + 5.5 * 3600000);
  return ist.getUTCHours() + ist.getUTCMinutes() / 60;
}
const withinCallHours = () => { const h = istHour(); return h >= CALL_HOURS_START && h < CALL_HOURS_END; };

function addEvent(lead, ev) {
  const e = { id: uid(), at: nowIso(), ...ev };
  lead.events.push(e);
  lead.updatedAt = e.at;
  return e;
}
function updateEvent(lead, evId, patch) {
  const e = lead.events.find(x => x.id === evId);
  if (e) Object.assign(e, patch);
  lead.updatedAt = nowIso();
  return e;
}
// Automation (WhatsApp, AI calls, system) may only move a lead forward. Staff can move it anywhere.
const STAGE_RANK = { New: 0, Contacted: 1, 'Not reachable': 1, Qualified: 2, 'Visit scheduled': 3, Visited: 4, Booked: 5, Tenant: 6, Lost: -1 };
function automationMayMove(from, to) {
  if (from === 'Booked' || from === 'Tenant') return false;     // never undo a booking automatically
  if (from === 'Lost') return false;                            // reopening a lost lead is a person's call
  if (to === 'Lost') return true;                               // a clear "not interested" closes any open lead
  if (to === 'Not reachable') return STAGE_RANK[from] <= 1;     // a missed call doesn't undo a booked visit
  return STAGE_RANK[to] > STAGE_RANK[from];
}
// Returns true if the stage changed
function setStage(lead, stage, by = 'system', reason = '') {
  if (!STAGES.includes(stage) || lead.stage === stage) return false;
  if (by !== 'staff' && !automationMayMove(lead.stage, stage)) {
    addEvent(lead, { type: 'note', by, text: `Kept stage "${lead.stage}" (automation wanted "${stage}": ${reason || 'no reason'}).` });
    return false;
  }
  addEvent(lead, { type: 'stage', from: lead.stage, to: stage, by, reason });
  lead.stage = stage;
  return true;
}
const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'there';

// Never quote a price here: the lead's budget is what they want to pay, not what we charge.
function ackText(lead) {
  if (!lead.property) {
    const verb = lead.source === 'WhatsApp' ? 'messaging' : 'your enquiry with';
    return `Hi${lead.nameUnknown ? '' : ' ' + firstName(lead.name)}! Thanks for ${verb} ${BRAND}. ` +
      `We have PGs at ${PROPERTIES.slice(0, -1).join(', ')} and ${PROPERTIES.slice(-1)}. ` +
      `Which area, room type (single / twin / triple) and budget are you looking for? Our team will help you right away.`;
  }
  return `Hi ${firstName(lead.name)}! Thanks for your enquiry about our ${lead.property} PG. ` +
    `Our team will reach out shortly with ${lead.roomPref ? lead.roomPref.toLowerCase() + ' ' : ''}room options and current prices. ` +
    `Meals, Wi-Fi and housekeeping are included. Reply here with any question.`;
}
const propertyLabel = lead => lead.property ? `our ${lead.property} PG` : 'our PG';

// ---------- live updates (server-sent events) ----------
const clients = new Set();
function broadcast(type, payload) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) res.write(msg);
}
function changed(lead, note) {
  if (findLead(lead.id) !== lead) return;   // lead was removed (e.g. by a reset) while a timer still held it
  saveDb();
  broadcast('lead', { lead, note: note || null });
}

// ---------- WhatsApp ----------
async function sendWhatsApp(lead, { text, by = 'automation', force = false } = {}) {
  if (lead.optedOut && !force) {
    addEvent(lead, { type: 'whatsapp', direction: 'out', by, status: 'blocked', text: text || '(welcome message)', note: 'Lead opted out. Not sent.' });
    return changed(lead, `WhatsApp not sent: ${firstName(lead.name)} opted out`);
  }
  const isAck = !text;
  const body = text || ackText(lead);
  const ev = addEvent(lead, {
    type: 'whatsapp', direction: 'out', by, text: body, status: 'sending',
    mode: WA_LIVE ? 'live' : 'simulated',
    template: WA_MODE === 'meta' && isAck ? WA.template : null,
  });
  changed(lead);

  if (!WA_LIVE) {
    await sleep(900);
    updateEvent(lead, ev.id, { status: 'delivered' });
    if (lead.stage === 'New') setStage(lead, 'Contacted', 'automation', 'WhatsApp acknowledgement sent');
    return changed(lead, `WhatsApp sent to ${firstName(lead.name)}`);
  }

  if (WA_MODE === 'openwa') return sendViaOpenWA(lead, ev.id, body, isAck);

  try {
    let payload;
    if (isAck) {
      const template = { name: WA.template, language: { code: WA.lang } };
      if (WA.params.length) {
        template.components = [{
          type: 'body',
          parameters: WA.params.map(f => ({ type: 'text', text: (f === 'name' ? firstName(lead.name) : String(lead[f] ?? '')) || '-' })),
        }];
      }
      payload = { messaging_product: 'whatsapp', to: lead.phone.replace('+', ''), type: 'template', template };
    } else {
      // free text works only within 24 hours of the lead's last message to you
      payload = { messaging_product: 'whatsapp', to: lead.phone.replace('+', ''), type: 'text', text: { body } };
    }
    const r = await fetch(`${WA_BASE}/${WA.version}/${WA.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
    updateEvent(lead, ev.id, { status: 'sent', providerId: j?.messages?.[0]?.id || null });
    if (lead.stage === 'New') setStage(lead, 'Contacted', 'automation', 'WhatsApp acknowledgement sent');
    changed(lead, `WhatsApp sent to ${firstName(lead.name)}`);
  } catch (err) {
    updateEvent(lead, ev.id, { status: 'failed', error: String(err.message || err) });
    changed(lead, `WhatsApp failed: ${err.message}`);
  }
}

// ---------- OpenWA session handling ----------
let owaSessionId = OPENWA.sessionId || '';
let owaWebhookDone = false;
async function owa(path, opts = {}) {
  const r = await fetch(`${OPENWA.url}/api${path}`, {
    ...opts, headers: { 'X-API-Key': OPENWA.apiKey, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error([].concat(j?.message || j?.error || `OpenWA HTTP ${r.status}`).join('; ')), { status: r.status });
  return j;
}
async function resolveSession({ create = false } = {}) {
  if (owaSessionId) return owaSessionId;
  const list = await owa(`/sessions?name=${encodeURIComponent(OPENWA.sessionName)}`);
  const found = (Array.isArray(list) ? list : (list.data || []))[0];
  if (found) return (owaSessionId = found.id);
  if (!create) throw new Error(`No WhatsApp session yet. Open /whatsapp in the CRM and connect.`);
  const made = await owa('/sessions', { method: 'POST', body: JSON.stringify({ name: OPENWA.sessionName }) });
  return (owaSessionId = made.id);
}
async function whatsappStatus() {
  if (WA_MODE !== 'openwa') return { mode: WA_MODE };
  try {
    const id = await resolveSession();
    const s = await owa(`/sessions/${encodeURIComponent(id)}`);
    const out = { mode: 'openwa', id, status: s.status, phone: s.phone || null };
    if (s.status === 'qr_ready') {
      try { out.qr = (await owa(`/sessions/${encodeURIComponent(id)}/qr`)).qrCode; } catch { /* QR not ready yet */ }
    }
    if (s.status === 'ready' && !owaWebhookDone) registerOpenWAWebhook();
    return out;
  } catch (e) {
    return { mode: 'openwa', status: /No WhatsApp session/.test(e.message) ? 'none' : 'error', error: e.message };
  }
}
async function whatsappConnect() {
  const id = await resolveSession({ create: true });
  const s = await owa(`/sessions/${encodeURIComponent(id)}`);
  if (!['ready', 'qr_ready', 'initializing', 'authenticating'].includes(s.status)) {
    await owa(`/sessions/${encodeURIComponent(id)}/start`, { method: 'POST' });
  }
  return whatsappStatus();
}

// OpenWA (self-hosted, unofficial WhatsApp Web gateway): free text any time, no templates
async function sendViaOpenWA(lead, evId, text, isAck) {
  const chatId = lead.waChatId || (lead.phone.replace(/\D/g, '') + '@c.us');
  const withImage = !!(isAck && OPENWA.ackImageUrl);
  try {
    const sid = await resolveSession();
    const r = await fetch(`${OPENWA.url}/api/sessions/${encodeURIComponent(sid)}/messages/${withImage ? 'send-image' : 'send-text'}`, {
      method: 'POST',
      headers: { 'X-API-Key': OPENWA.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(withImage ? { chatId, url: OPENWA.ackImageUrl, caption: text } : { chatId, text }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error([].concat(j?.message || j?.error || `HTTP ${r.status}`).join('; '));
    updateEvent(lead, evId, { status: 'sent', providerId: j?.messageId || null, image: withImage ? OPENWA.ackImageUrl : null });
    if (lead.stage === 'New') setStage(lead, 'Contacted', 'automation', 'WhatsApp acknowledgement sent');
    changed(lead, `WhatsApp sent to ${firstName(lead.name)}`);
  } catch (err) {
    const msg = /fetch failed|ECONNREFUSED/.test(String(err.message)) ? `Can't reach OpenWA at ${OPENWA.url}. Is it running?` : String(err.message || err);
    updateEvent(lead, evId, { status: 'failed', error: msg });
    changed(lead, `WhatsApp failed: ${msg}`);
  }
}

// Incoming WhatsApp messages from OpenWA (event: message.received)
function handleOpenWAWebhook(payload) {
  if (!payload || payload.event !== 'message.received') return;
  const d = payload.data || {};
  if (d.fromMe || d.isGroup) return;
  const from = d.senderPhone || (String(d.from || '').endsWith('@c.us') ? d.from.split('@')[0] : '');
  const phone = normalizePhone(from);
  if (!phone) return console.log('  OpenWA: message from a hidden number (@lid). Set RESOLVE_LID_TO_PHONE=true in OpenWA.');
  const text = d.body || (d.media ? '[photo / file]' : '[message]');
  let lead = db.leads.find(l => l.phone === phone);
  if (!lead) {
    // a new person messaged the WhatsApp number: that is a new lead (click-to-chat)
    const pushName = d.contact?.pushName || d.contact?.pushname || d.contact?.name || d.notifyName || d.pushName || '';
    lead = createLead({ name: pushName || `WhatsApp lead ${phone.slice(-4)}`, nameUnknown: !pushName, phone, source: 'WhatsApp', waOptIn: true }).lead;
  }
  if (d.from && !String(d.from).endsWith('@c.us')) lead.waChatId = d.from;
  addEvent(lead, { type: 'whatsapp', direction: 'in', by: 'lead', text: String(text).slice(0, 2000), status: 'received', mode: 'live' });
  changed(lead, `WhatsApp from ${firstName(lead.name)}: ${String(text).slice(0, 40)}`);
  handleOptKeywords(lead, String(d.body || ''));
}

// ---------- opt-out ----------
const STOP_RE = /^\s*(stop|stop all|unsubscribe|opt ?out|cancel|end|quit|band karo|band kar do|mat bhejo|message mat karo|call mat karo)\s*[.!]*\s*$/i;
const START_RE = /^\s*(start|unstop|resume|subscribe)\s*[.!]*\s*$/i;
function optOut(lead, via, text = '') {
  if (lead.optedOut) return false;
  lead.optedOut = { at: nowIso(), via, text: text.slice(0, 100) };
  lead.waOptIn = false;
  if (lead.consent) lead.consent.revokedAt = lead.optedOut.at;
  lead.nextAction = 'None — opted out of WhatsApp and calls';
  addEvent(lead, { type: 'note', by: 'lead', text: `Opted out via ${via}${text ? ` ("${text.slice(0, 40)}")` : ''}. All automation stopped.` });
  return true;
}
function handleOptKeywords(lead, body) {
  if (STOP_RE.test(body) && optOut(lead, 'WhatsApp reply', body.trim())) {
    changed(lead, `${firstName(lead.name)} opted out`);
    sendWhatsApp(lead, { by: 'automation', force: true,
      text: `You won't get any more messages or calls from ${BRAND}. Reply START if you change your mind.` });
  } else if (START_RE.test(body) && lead.optedOut) {
    // Re-enables WhatsApp only. Calls need fresh consent (the enquiry form).
    lead.optedOut = null; lead.waOptIn = true;
    lead.nextAction = 'Reply on WhatsApp, ask before calling';
    addEvent(lead, { type: 'note', by: 'lead', text: 'Opted back in to WhatsApp (START). Calls still need fresh consent.' });
    changed(lead, `${firstName(lead.name)} opted back in to WhatsApp`);
  }
}

async function registerOpenWAWebhook() {
  if (WA_MODE !== 'openwa' || !OPENWA.webhookUrl || owaWebhookDone) return;
  let sid; try { sid = await resolveSession(); } catch { return; }
  const target = `${OPENWA.webhookUrl.replace(/\/$/, '').replace(/\/webhooks\/openwa$/, '')}/webhooks/openwa?token=${OPENWA.webhookToken}`;
  const base = `${OPENWA.url}/api/sessions/${encodeURIComponent(sid)}/webhooks`;
  const headers = { 'X-API-Key': OPENWA.apiKey, 'Content-Type': 'application/json' };
  try {
    const list = await (await fetch(base, { headers })).json().catch(() => []);
    const hooks = Array.isArray(list) ? list : (list.data || list.items || []);
    if (hooks.some(h => h.url === target)) { owaWebhookDone = true; return console.log('  OpenWA webhook: already registered'); }
    const r = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ url: target, events: ['message.received'] }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) owaWebhookDone = true;
    console.log(r.ok ? `  OpenWA webhook: registered, leads' replies will show in the CRM` : `  OpenWA webhook: failed (${[].concat(j.message || r.status).join('; ')})`);
  } catch (e) { console.log(`  OpenWA webhook: could not reach OpenWA (${e.message})`); }
}

// ---------- AI voice call ----------
async function placeCall(lead, { by = 'automation' } = {}) {
  if (VOICE_LIVE && ENFORCE_CALL_HOURS && !withinCallHours()) {
    const ev = addEvent(lead, {
      type: 'call', by, status: 'blocked', mode: 'live',
      note: `Outside calling hours (${CALL_HOURS_START}:00–${CALL_HOURS_END}:00 IST). Not dialled.`,
    });
    changed(lead, 'Call not placed: outside calling hours');
    return ev;
  }
  if (lead.optedOut || lead.consent?.revokedAt) {
    addEvent(lead, { type: 'call', by, status: 'blocked', note: 'Lead opted out. Not dialled.' });
    return changed(lead, 'Call not placed: lead opted out');
  }
  if (!lead.consent) {
    addEvent(lead, { type: 'call', by, status: 'blocked', note: 'No calling consent on record. Not dialled.' });
    return changed(lead, 'Call not placed: no consent');
  }
  const ev = addEvent(lead, {
    type: 'call', by, status: 'queued', mode: VOICE_LIVE ? 'live' : 'simulated',
    provider: VOICE_LIVE ? VOICE.provider : null,
  });
  changed(lead, `AI calling ${firstName(lead.name)}…`);

  if (!VOICE_LIVE) return simulateCall(lead, ev.id);

  try {
    const vars = {
      name: firstName(lead.name), full_name: lead.name, property: lead.property || 'not chosen yet',
      budget: String(lead.budget || ''), room_preference: lead.roomPref || '',
      move_in: lead.moveIn || '', stay_for: lead.stayFor || '', college: lead.college || '', brand: BRAND,
    };
    let callId;
    if (VOICE.provider === 'vapi') {
      const r = await fetch(`${VAPI_BASE}/call`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${VOICE.vapiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assistantId: VOICE.vapiAssistantId,
          phoneNumberId: VOICE.vapiPhoneNumberId,
          customer: { number: lead.phone, name: lead.name },
          assistantOverrides: { variableValues: vars },
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message ? [].concat(j.message).join('; ') : `HTTP ${r.status}`);
      callId = j.id;
    } else {
      const body = { agent_id: VOICE.bolnaAgentId, recipient_phone_number: lead.phone, user_data: vars };
      if (VOICE.bolnaFromNumber) body.from_phone_number = VOICE.bolnaFromNumber;
      const r = await fetch(`${BOLNA_BASE}/call`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${VOICE.bolnaKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || j?.detail || `HTTP ${r.status}`);
      callId = j.execution_id;
    }
    updateEvent(lead, ev.id, { status: 'ringing', providerId: callId });
    changed(lead);
    pollCall(lead.id, ev.id, callId);
  } catch (err) {
    updateEvent(lead, ev.id, { status: 'failed', error: String(err.message || err) });
    changed(lead, `Call failed: ${err.message}`);
  }
}

const BOLNA_DONE = ['completed', 'call-disconnected', 'busy', 'no-answer', 'canceled', 'failed', 'stopped', 'error', 'balance-low'];

async function pollCall(leadId, evId, callId, tries = 0) {
  const lead = findLead(leadId);
  if (!lead || tries > 180) return; // ~15 minutes
  try {
    let done = false, patch = {};
    if (VOICE.provider === 'vapi') {
      const r = await fetch(`${VAPI_BASE}/call/${callId}`, { headers: { Authorization: `Bearer ${VOICE.vapiKey}` } });
      const j = await r.json();
      const status = j.status === 'in-progress' ? 'in-progress' : j.status;
      done = j.status === 'ended';
      patch = { status: done ? 'completed' : (status || 'ringing') };
      if (done) {
        const dur = j.startedAt && j.endedAt ? Math.round((new Date(j.endedAt) - new Date(j.startedAt)) / 1000) : null;
        patch = {
          status: noAnswer(j.endedReason) ? 'no-answer' : 'completed',
          duration: dur, endedReason: j.endedReason || null,
          transcript: j.artifact?.transcript || j.transcript || '',
          summary: j.analysis?.summary || j.summary || '',
          recordingUrl: j.artifact?.recordingUrl || j.recordingUrl || null,
          extracted: j.analysis?.structuredData || null,
        };
      }
    } else {
      const r = await fetch(`${BOLNA_BASE}/executions/${callId}`, { headers: { Authorization: `Bearer ${VOICE.bolnaKey}` } });
      const j = await r.json();
      done = BOLNA_DONE.includes(j.status);
      patch = { status: done ? (['busy', 'no-answer'].includes(j.status) ? 'no-answer' : (j.status === 'completed' || j.status === 'call-disconnected' ? 'completed' : 'failed')) : (j.status || 'ringing') };
      if (done) Object.assign(patch, {
        duration: j.conversation_duration ? Math.round(j.conversation_duration) : null,
        endedReason: j.telephony_data?.hangup_reason || j.status,
        transcript: j.transcript || '',
        summary: j.summary || j.extracted_data?.['General']?.['Call Summary'] || '',
        recordingUrl: j.telephony_data?.recording_url || null,
        extracted: j.extracted_data || null,
      });
    }
    const prev = lead.events.find(e => e.id === evId)?.status;
    updateEvent(lead, evId, patch);
    if (done) { applyCallOutcome(lead, evId); return; }
    if (prev !== patch.status) changed(lead);
  } catch (err) { /* network blip: keep polling */ }
  setTimeout(() => pollCall(leadId, evId, callId, tries + 1), 5000);
}
const noAnswer = reason => /no-answer|did-not-answer|busy|voicemail|failed-to-connect/i.test(reason || '');

// ---------- call outcome ----------
// The outcome comes from the agent's summary and extracted fields only, never the transcript:
// the transcript contains the AI's own lines ("site visit ke liye aana chahenge?"), which matched every call.
const REFUSAL_RE = new RegExp([
  'not interested', 'no longer (looking|interested)', 'already (found|booked|taken|got|has)', 'not looking',
  "do ?n[o']?t (call|contact|want)", 'stop calling', '(declined|refused) (to talk|the call|further|any)', 'not (want|need) (a |the )?(pg|room)',
  'nahi?n? chahiye', 'nahi?n? chaiye', 'zaru?o?rat nahi?n?', 'interest(ed)? nahi?n?', 'mat (karo|kijiye|kariye|karna)', 'call mat',
].join('|'), 'i');
const VISIT_NO_RE = /\b(no|not|didn'?t|did not|won'?t|will not|without|declined|refused)\b(\s+\w+){0,4}\s+visit/i;
const VISIT_YES_RE = /\b(agreed|agrees|confirmed|booked|scheduled|fixed|planned|will (come|visit)|wants to visit|coming)\b(\s+\w+){0,4}\s+visit|\bvisit\s+(is |was |has been )?(booked|scheduled|confirmed|fixed|planned)/i;
const CALLBACK_RE = /call ?back|callback|busy|call (me |him |her |them )?later|baad mein/i;
const EMPTY_RE = /^(|null|none|n\/?a|no|false|not (booked|scheduled|mentioned|discussed)|-|unknown)$/i;

// Bolna nests extracted fields ({ General: { "Visit booked": "yes" } }); flatten to [key, value] pairs
function flatPairs(obj, prefix = '') {
  if (!obj || typeof obj !== 'object') return [];
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? flatPairs(v, `${prefix}${k} `) : [[`${prefix}${k}`, String(v ?? '').trim()]]);
}

function readCallOutcome(ev) {
  const pairs = flatPairs(ev.extracted);
  const field = re => pairs.find(([k, v]) => re.test(k) && v)?.[1] || '';
  const bookedRaw = field(/visit.*(book|schedul|agree|confirm)|^(\w+ )?(site )?visit$/i);
  const visitBooked = /^(yes|y|true|haan|ha|booked|scheduled|confirmed)\b/i.test(bookedRaw) ? true
    : /^(no|n|false|nahi|not)\b/i.test(bookedRaw) ? false : null;
  const timeRaw = field(/visit.*(time|date|day|slot|when)|(time|date|day|slot).*visit/i);
  const visitAt = EMPTY_RE.test(timeRaw) ? '' : timeRaw.slice(0, 80);
  // values only: a key such as "Not interested" must not read as a refusal
  const text = [ev.summary || '', ...pairs.map(([, v]) => v)].join('\n');
  const property = PROPERTIES.find(p => p.toLowerCase() === field(/property|area|location/i).toLowerCase()) || '';

  if (ev.status === 'no-answer') return { kind: 'no-answer' };
  if (ev.status !== 'completed') return { kind: 'failed' };
  if (!text.trim()) return { kind: 'unknown' };
  // An explicit "visit booked: yes" from the agent's extraction beats any wording in the summary
  if (visitBooked === true) return { kind: 'visit', visitAt, property };
  if (REFUSAL_RE.test(text)) return { kind: 'refused' };
  if (visitBooked !== false && VISIT_YES_RE.test(text) && !VISIT_NO_RE.test(text)) return { kind: 'visit', visitAt, property };
  if (CALLBACK_RE.test(text)) return { kind: 'callback', property };
  return { kind: 'qualified', property };
}

function applyCallOutcome(lead, evId) {
  const ev = lead.events.find(e => e.id === evId);
  if (!ev) return;
  const out = readCallOutcome(ev);
  ev.outcome = out.kind;
  if (out.property && !lead.property) lead.property = out.property;   // the lead picked an area on the call
  const by = 'ai-voice-agent';
  const n = firstName(lead.name);

  if (['Booked', 'Tenant', 'Lost'].includes(lead.stage)) {
    // Closed leads keep their stage and next step; the call result is on the timeline for staff to act on
    addEvent(lead, { type: 'note', by, text: `Call result "${out.kind}" not applied: lead is ${lead.stage}.` });
  } else if (out.kind === 'no-answer') {
    if (setStage(lead, 'Not reachable', by, 'Call not answered')) lead.nextAction = 'Call again later (no automatic retry yet)';
  } else if (out.kind === 'failed') {
    lead.nextAction = `AI call ${ev.status || 'failed'}: call manually or retry`;
  } else if (out.kind === 'unknown') {
    lead.nextAction = 'Listen to the call: no summary came back';
  } else if (out.kind === 'refused') {
    if (setStage(lead, 'Lost', by, 'Said not interested on call')) lead.nextAction = 'None — stop follow-ups';
  } else if (out.kind === 'visit') {
    if (setStage(lead, 'Visit scheduled', by, out.visitAt ? `Visit booked on call: ${out.visitAt}` : 'Agreed to a site visit on call')) {
      lead.visitAt = out.visitAt || null;
      if (!out.visitAt) {
        // Never invent a time: a confirmation with the wrong day is worse than none
        lead.nextAction = 'Call to fix the visit day and time';
      } else if (WA_MODE === 'meta' || !lead.waOptIn || lead.optedOut) {
        // Meta allows only templates outside the 24-hour window, so staff confirm by hand there
        lead.nextAction = `Confirm visit (${out.visitAt}) with the lead`;
      } else {
        lead.nextAction = `Visit ${out.visitAt} · confirmed on WhatsApp`;
        const text = `Hi ${n}, your visit to ${propertyLabel(lead)} is confirmed for ${out.visitAt}. We'll share the location pin here. Reply here to change the time.`;
        setTimeout(() => sendWhatsApp(lead, { text, by: 'automation' }), 1200);
      }
    }
  } else if (out.kind === 'callback') {
    setStage(lead, 'Contacted', by, 'Asked for a call back');
    lead.nextAction = 'Lead asked for a call back';
  } else {
    if (setStage(lead, 'Qualified', by, 'Qualified on call')) lead.nextAction = 'Manager to follow up';
  }
  changed(lead, `Call with ${n} ended — ${lead.stage}`);
}

// Demo mode: a believable Hinglish call, about 12 seconds end to end
async function simulateCall(lead, evId) {
  await sleep(1500); updateEvent(lead, evId, { status: 'ringing' }); changed(lead);
  await sleep(3000); updateEvent(lead, evId, { status: 'in-progress' }); changed(lead, `${firstName(lead.name)} picked up`);
  await sleep(7000);
  const n = firstName(lead.name);
  const budget = lead.budget ? `₹${Number(lead.budget).toLocaleString('en-IN')}` : '';
  const where = lead.property || PROPERTIES[0];
  const transcript = [
    `AI: Namaste ${n}! Main ${BRAND} se bol rahi hoon. Ye call quality ke liye record ho rahi hai. Aapne abhi ${lead.property ? lead.property + ' PG' : 'hamare PG'} ke baare mein enquiry ki thi — kya 2 minute baat kar sakte hain?`,
    `${n}: Haan, boliye.`,
    ...(lead.property ? [] : [`AI: Aapko kaunsa area pasand hai? Humare PG ${PROPERTIES.slice(0, 3).join(', ')} aur aas-paas hain.`, `${n}: ${where} theek rahega.`]),
    `AI: Thank you! PG aapke liye hai ya kisi aur ke liye?`,
    `${n}: ${lead.stayFor === 'Parent' ? 'Meri beti ke liye, woh first year mein hai.' : 'Mere liye, main ' + (lead.college || 'DU') + ' mein hoon.'}`,
    `AI: Bahut badhiya. ${lead.roomPref || 'Twin sharing'} rooms available hain, khana aur Wi-Fi included. ${budget ? 'Aapka budget ' + budget + ' note kar liya; exact rent manager confirm karenge.' : 'Exact rent manager confirm karenge.'} Move-in kab tak karna hai?`,
    `${n}: ${lead.moveIn ? lead.moveIn + ' tak' : 'Agle mahine tak'}.`,
    `AI: Perfect. Kya aap ek site visit ke liye aana chahenge? Saturday 11 baje ya Sunday 4 baje?`,
    `${n}: Saturday 11 baje theek hai.`,
    `AI: Done! Saturday 11 AM ki visit book kar di hai. WhatsApp pe location aur confirmation bhej rahi hoon. Thank you ${n}!`,
  ].join('\n');
  const summary = `${n} is looking for a ${(lead.roomPref || 'twin sharing').toLowerCase()} room at ${where}` +
    `${budget ? ', budget around ' + budget + '/month' : ''}, move-in ${lead.moveIn || 'next month'}` +
    `${lead.stayFor ? ' (for: ' + lead.stayFor.toLowerCase() + ')' : ''}. Agreed to a site visit on Saturday at 11 AM.`;
  // Same shape a real voice agent's extraction returns, so the outcome logic is identical in demo and live
  const extracted = { visit_booked: 'yes', visit_time: 'Saturday, 11:00 AM', property: where };
  updateEvent(lead, evId, { status: 'completed', duration: 74, transcript, summary, extracted, recordingUrl: null });
  applyCallOutcome(lead, evId);
}

// ---------- lead creation ----------
function createLead(input) {
  const phone = normalizePhone(input.phone);
  if (!input.name || !phone) throw Object.assign(new Error('Name and a valid phone number are required'), { status: 400 });
  // Unknown or missing property stays empty: guessing one would message the lead about a PG they never asked for
  const property = PROPERTIES.includes(input.property) ? input.property : '';
  const source = input.source || 'Website';

  const existing = db.leads.find(l => l.phone === phone);
  if (existing) {
    existing.sources = Array.from(new Set([...(existing.sources || [existing.source]), source]));
    if (input.consent && (existing.optedOut || !existing.consent || existing.consent.revokedAt)) {
      // Ticking the consent box on a new enquiry is fresh consent, even after an earlier opt-out
      existing.optedOut = null; existing.waOptIn = true;
      existing.consent = { at: nowIso(), text: 'Agreed to be contacted by WhatsApp and phone, including AI calls that are recorded.' };
      addEvent(existing, { type: 'note', by: 'lead', text: `Gave fresh consent on a new enquiry via ${source}.` });
    }
    addEvent(existing, { type: 'note', by: 'system', text: `Enquired again via ${source} — merged into existing lead (same phone number).` });
    changed(existing, `Duplicate merged: ${existing.name}`);
    return { lead: existing, merged: true };
  }

  const lead = {
    id: uid(), name: String(input.name).trim().slice(0, 80), phone,
    stayFor: input.stayFor || '', college: input.college || '', budget: Number(input.budget) || null,
    roomPref: input.roomPref || '', moveIn: input.moveIn || '', property,
    source, sources: [source], campaign: input.campaign || '', nameUnknown: !!input.nameUnknown,
    waOptIn: !!(input.consent || input.waOptIn),
    consent: input.consent ? { at: nowIso(), text: 'Agreed to be contacted by WhatsApp and phone, including AI calls that are recorded.' } : null,
    stage: 'New', nextAction: input.consent ? 'Auto WhatsApp + AI call' : (input.waOptIn ? 'Reply on WhatsApp, ask before calling' : 'Get consent before contacting'), createdAt: nowIso(), updatedAt: nowIso(), events: [],
  };
  addEvent(lead, { type: 'created', by: 'system', text: `Lead captured from ${source}${lead.campaign ? ' · ' + lead.campaign : ''}` });
  if (source === 'Walk-in') {
    setStage(lead, 'Visited', 'system', 'Walk-in at the guard desk (QR scan)');
  }
  db.leads.unshift(lead);
  changed(lead, `New lead: ${lead.name} (${source})`);

  // automation
  if (AUTO_WHATSAPP && lead.waOptIn) setTimeout(() => sendWhatsApp(lead), 600);
  if (AUTO_CALL && lead.consent && source !== 'Walk-in') {
    setTimeout(() => { if (findLead(lead.id)) placeCall(lead); }, AUTO_CALL_DELAY_SEC * 1000);
  }
  return { lead, merged: false };
}

// ---------- sample data ----------
function seedLeads() {
  const mk = (o) => ({
    id: uid(), stayFor: '', college: '', campaign: '', nextAction: '',
    consent: { at: minsAgo(o.ago), text: 'Agreed to be contacted by WhatsApp and phone, including AI calls that are recorded.' },
    createdAt: minsAgo(o.ago), updatedAt: minsAgo(o.ago - 3), sources: [o.source], sample: true, ...o,
  });
  const ev = (ago, e) => ({ id: uid(), at: minsAgo(ago), ...e });
  return [
    mk({
      name: 'Riya Sharma', phone: '+919811234501', stayFor: 'Student', college: 'Hindu College', budget: 14000,
      roomPref: 'Twin sharing', moveIn: '1 Jan', property: 'Kamla Nagar', source: 'Meta Ads', campaign: 'Winter Intake · Girls PG',
      stage: 'Visit scheduled', nextAction: 'Visit Sat 11:00 AM', ago: 42,
      events: [
        ev(42, { type: 'created', by: 'system', text: 'Lead captured from Meta Ads · Winter Intake · Girls PG' }),
        ev(42, { type: 'whatsapp', direction: 'out', by: 'automation', status: 'read', mode: 'sample', text: 'Hi Riya! Thanks for your enquiry about our Kamla Nagar PG. Our team will reach out shortly with twin sharing room options and current prices. Meals, Wi-Fi and housekeeping are included.' }),
        ev(41, { type: 'stage', from: 'New', to: 'Contacted', by: 'automation', reason: 'WhatsApp acknowledgement sent' }),
        ev(37, { type: 'call', by: 'automation', status: 'completed', mode: 'sample', duration: 96,
          summary: 'Riya is a first-year student at Hindu College looking for a twin sharing room near Kamla Nagar around ₹14,000, move-in 1 Jan. Asked about curfew and food. Agreed to a site visit on Saturday at 11 AM.',
          transcript: 'AI: Namaste Riya! Main North Campus Stays se bol rahi hoon. Ye call record ho rahi hai…\nRiya: Haan ji.\nAI: PG aapke liye hai?\nRiya: Haan, main Hindu College mein first year mein hoon…\nAI: Saturday 11 baje site visit theek rahega?\nRiya: Haan, theek hai.' }),
        ev(35, { type: 'stage', from: 'Contacted', to: 'Visit scheduled', by: 'ai-voice-agent', reason: 'Agreed to a site visit on call' }),
        ev(34, { type: 'whatsapp', direction: 'out', by: 'automation', status: 'read', mode: 'sample', text: 'Hi Riya, your visit to Kamla Nagar is confirmed for Saturday, 11:00 AM. Location pin below. See you then!' }),
      ],
    }),
    mk({
      name: 'Aman Verma', phone: '+919810098702', stayFor: 'Parent', college: 'Ramjas College', budget: 18000,
      roomPref: 'Single', moveIn: '15 Jan', property: 'Hudson Lane', source: '99acres', stage: 'Qualified',
      nextAction: 'Manager to call back about single-room availability', ago: 180,
      events: [
        ev(180, { type: 'created', by: 'system', text: 'Lead captured from 99acres (portal email)' }),
        ev(180, { type: 'whatsapp', direction: 'out', by: 'automation', status: 'delivered', mode: 'sample', text: 'Hi Aman! Thanks for your enquiry about our Hudson Lane PG. Our team will reach out shortly…' }),
        ev(176, { type: 'call', by: 'automation', status: 'completed', mode: 'sample', duration: 128,
          summary: 'Aman is a parent enquiring for his son starting at Ramjas College. Wants a single room under ₹18,000 with AC. Asked for a call back from the manager about single-room availability in January.',
          transcript: 'AI: Namaste Aman ji…\nAman: Mere bete ke liye chahiye, Ramjas mein admission hua hai…' }),
        ev(170, { type: 'stage', from: 'Contacted', to: 'Qualified', by: 'ai-voice-agent', reason: 'Qualified on call' }),
      ],
    }),
    mk({
      name: 'Sneha Kapoor', phone: '+919899123403', stayFor: 'Working professional', college: 'Works in Civil Lines',
      budget: 16000, roomPref: 'Twin sharing', moveIn: '1 Feb', property: 'GTB Nagar', source: 'Google Ads',
      campaign: 'PG near GTB Nagar metro', stage: 'Not reachable', nextAction: 'Retry AI call in 2 hours', ago: 95,
      events: [
        ev(95, { type: 'created', by: 'system', text: 'Lead captured from Google Ads · PG near GTB Nagar metro' }),
        ev(95, { type: 'whatsapp', direction: 'out', by: 'automation', status: 'delivered', mode: 'sample', text: 'Hi Sneha! Thanks for your enquiry about our GTB Nagar PG. Our team will reach out shortly…' }),
        ev(91, { type: 'call', by: 'automation', status: 'no-answer', mode: 'sample', note: 'No answer after 30 seconds.' }),
        ev(91, { type: 'stage', from: 'Contacted', to: 'Not reachable', by: 'ai-voice-agent', reason: 'Call not answered — retry scheduled' }),
      ],
    }),
    mk({
      name: 'Karan Mehta', phone: '+919871234504', stayFor: 'Student', college: 'SRCC', budget: 15000,
      roomPref: 'Triple sharing', moveIn: 'Immediately', property: 'Vijay Nagar', source: 'Walk-in', stage: 'Visited',
      nextAction: 'Send booking link on WhatsApp', ago: 20,
      events: [
        ev(20, { type: 'created', by: 'system', text: 'Lead captured from Walk-in (QR at guard desk)' }),
        ev(20, { type: 'stage', from: 'New', to: 'Visited', by: 'system', reason: 'Walk-in at the guard desk (QR scan)' }),
        ev(19, { type: 'whatsapp', direction: 'out', by: 'automation', status: 'read', mode: 'sample', text: 'Hi Karan! Thanks for visiting our Vijay Nagar PG today. Here are the room photos and prices we discussed…' }),
      ],
    }),
  ];
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function lanUrl() {
  for (const ifs of Object.values(os.networkInterfaces())) {
    for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) return `http://${i.address}:${PORT}`;
  }
  return `http://localhost:${PORT}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => {
      const ct = req.headers['content-type'] || '';
      try {
        if (ct.includes('application/json')) return resolve(data ? JSON.parse(data) : {});
        if (ct.includes('application/x-www-form-urlencoded')) return resolve(Object.fromEntries(new URLSearchParams(data)));
        resolve(data ? JSON.parse(data) : {});
      } catch (e) { reject(Object.assign(new Error('Bad request body'), { status: 400 })); }
    });
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function authed(req) {
  if (!DASH_PASS) return true;
  const m = /^Basic\s+(.+)$/i.exec(req.headers.authorization || '');
  if (!m) return false;
  const pass = Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':');
  const a = Buffer.from(pass), b = Buffer.from(DASH_PASS);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const isPublic = (p, method) =>
  ['/enquiry', '/enquire', '/enquiry.html', '/api/config', '/favicon.ico'].includes(p) ||
  (p === '/api/leads' && method === 'POST') || p.startsWith('/webhooks/');
const hits = new Map(); // public form rate limit: 8 submissions per 10 minutes per IP
function rateLimited(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 600000);
  list.push(now); hits.set(ip, list);
  return list.length > 8;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;
  const ok = authed(req);
  if (!ok && !isPublic(p, req.method)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Lead CRM", charset="UTF-8"', 'Content-Type': 'text/plain' });
    return res.end('Password required');
  }
  if (!ok && p === '/api/leads' && req.method === 'POST' && rateLimited(req)) {
    return json(res, 429, { error: 'Too many enquiries from this device. Please try again in a few minutes.' });
  }
  try {
    if (p === '/api/whatsapp' && req.method === 'GET') return json(res, 200, await whatsappStatus());
    if (p === '/api/whatsapp/connect' && req.method === 'POST') {
      if (WA_MODE !== 'openwa') return json(res, 400, { error: 'OpenWA is not set up. Add OPENWA_API_KEY in .env.' });
      try { return json(res, 200, await whatsappConnect()); } catch (e) { return json(res, 502, { error: e.message }); }
    }
    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }
    if (p === '/webhooks/openwa' && req.method === 'POST') {
      if (url.searchParams.get('token') !== OPENWA.webhookToken) return json(res, 401, { error: 'Bad token' });
      const body = await readBody(req);
      json(res, 200, { ok: true });
      try { handleOpenWAWebhook(body); } catch (e) { console.error('webhook error', e); }
      return;
    }
    if (p === '/api/config' && req.method === 'GET') {
      return json(res, 200, {
        brand: BRAND, ownerName: OWNER_NAME, whatsappNumber: WA_NUMBER, properties: PROPERTIES, stages: STAGES, lanUrl: lanUrl(),
        whatsapp: WA_MODE, voice: VOICE_LIVE ? VOICE.provider : 'simulated',
        autoCallDelaySec: AUTO_CALL_DELAY_SEC, callHours: `${CALL_HOURS_START}:00–${CALL_HOURS_END}:00 IST`,
        withinCallHours: withinCallHours(), allowReset: ALLOW_RESET,
      });
    }
    if (p === '/api/leads' && req.method === 'GET') return json(res, 200, { leads: db.leads });
    if (p === '/api/leads' && req.method === 'POST') {
      const body = await readBody(req);
      body.consent = body.consent === true || body.consent === 'on' || body.consent === 'true';
      const out = createLead(body);
      // The public form must never learn anything about existing leads (not even that one exists).
      // Only a logged-in dashboard (or the dashboard itself when no password is set) hears about merges.
      const staffView = ok && (DASH_PASS || body.staff === true);
      if (!staffView) return json(res, 201, { ok: true });
      return json(res, out.merged ? 200 : 201, { ok: true, merged: out.merged, id: out.lead.id });
    }
    if (p === '/api/reset' && req.method === 'POST') {
      if (!ALLOW_RESET) return json(res, 403, { error: 'Reset is turned off because WhatsApp or AI calls are live. Set ALLOW_RESET=true in .env to allow it.' });
      db = { leads: seedLeads() }; saveDb(); broadcast('reset', {});
      return json(res, 200, { ok: true });
    }
    const m = p.match(/^\/api\/leads\/([a-f0-9]+)(\/(whatsapp|call))?$/);
    if (m) {
      const lead = findLead(m[1]);
      if (!lead) return json(res, 404, { error: 'Lead not found' });
      if (!m[3] && req.method === 'GET') return json(res, 200, { lead });
      if (!m[3] && req.method === 'PATCH') {
        const body = await readBody(req);
        if (body.stage) setStage(lead, body.stage, 'staff', body.reason || 'Changed by staff');
        if (typeof body.nextAction === 'string') lead.nextAction = body.nextAction.slice(0, 200);
        if (body.note) addEvent(lead, { type: 'note', by: 'staff', text: String(body.note).slice(0, 1000) });
        changed(lead);
        return json(res, 200, { lead });
      }
      if (m[3] === 'whatsapp' && req.method === 'POST') {
        const body = await readBody(req);
        sendWhatsApp(lead, { text: body.text ? String(body.text).slice(0, 1000) : undefined, by: 'staff' });
        return json(res, 202, { ok: true });
      }
      if (m[3] === 'call' && req.method === 'POST') {
        placeCall(lead, { by: 'staff' });
        return json(res, 202, { ok: true });
      }
    }
    // static files
    let file = p === '/' ? '/index.html' : p;
    if (p === '/enquiry' || p === '/enquire') file = '/enquiry.html';
    if (p === '/qr') file = '/qr.html';
    if (p === '/whatsapp') file = '/whatsapp.html';
    const fp = path.normalize(path.join(__dirname, 'public', file));
    if (!fp.startsWith(path.join(__dirname, 'public'))) return json(res, 403, { error: 'Forbidden' });
    fs.readFile(fp, (err, buf) => {
      if (err) return json(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      res.end(buf);
    });
  } catch (err) {
    json(res, err.status || 500, { error: err.message || 'Server error' });
  }
});

// ---------- boot ----------
function loadEnv(file) {
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const mm = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (mm && !process.env[mm[1]]) process.env[mm[1]] = mm[2].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* no .env: demo mode */ }
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

loadDb();
server.listen(PORT, () => {
  console.log(`\n  ${BRAND} — Lead CRM demo`);
  console.log(`  Dashboard:     http://localhost:${PORT}`);
  console.log(`  Enquiry form:  ${lanUrl()}/enquiry   (open on a phone on the same Wi-Fi)`);
  console.log(`  QR codes:      http://localhost:${PORT}/qr`);
  if (!DASH_PASS) console.log('  Dashboard password: none (set DASHBOARD_PASSWORD before putting this online)');
  console.log(`  WhatsApp:      ${WA_MODE === 'openwa' ? 'LIVE via OpenWA (' + OPENWA.url + ') — connect at /whatsapp' : WA_MODE === 'meta' ? 'LIVE via Meta Cloud API (template: ' + WA.template + ')' : 'simulated — add OPENWA_* or WHATSAPP_* keys in .env to go live'}`);
  console.log(`  AI calls:      ${VOICE_LIVE ? 'LIVE via ' + VOICE.provider : 'simulated — add VAPI_* or BOLNA_* keys in .env to go live'}\n`);
  if (WA_NUMBER_RAW && !WA_NUMBER) console.log(`  ⚠ WHATSAPP_NUMBER "${WA_NUMBER_RAW}" is not a valid Indian mobile number (needs 10 digits after +91)\n`);
  if (VOICE.provider === 'bolna' && VOICE.bolnaAgentId && !/^[0-9a-f-]{36}$/i.test(VOICE.bolnaAgentId))
    console.log(`  ⚠ BOLNA_AGENT_ID "${VOICE.bolnaAgentId}" doesn't look like an agent ID. Copy the long ID (like 123e4567-e89b-...) from the agent's page URL in Bolna\n`);
  if (WA_MODE === 'openwa' && !OPENWA.webhookUrl) console.log(`  Tip: set OPENWA_WEBHOOK_URL to see leads' WhatsApp replies in the CRM\n`);
  registerOpenWAWebhook();
});
