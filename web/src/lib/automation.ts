// Speed-to-lead automation (SOW modules 3 and 4).
// Jobs are stored with a run time and executed by tick(), which every API read calls.
// That keeps it working on serverless hosts (Vercel) without background timers.
import 'server-only';
import { activity, db, findLead, nowIso, setStage, uid } from './db';
import { PROPERTIES } from './seed';
import { ackMessage, callScript, faqAnswer, first, fmtWhen, SIM_QUESTIONS, visitConfirmMessage } from './script';
import { callLiveFor, normalizePhone, waLiveFor, waProvider } from './providers/config';
import * as wa from './providers/whatsapp';
import * as owa from './providers/openwa';
import * as bolna from './providers/bolna';
import { integrations } from './integrations';
import { ACTIVE_CALL, type Call, type CallOutcome, type Job, type JobKind, type Lead, type Message } from './types';

const propOf = (l: Lead) => PROPERTIES.find(p => p.name === l.property);
const ownerName = (l: Lead) => ({ 'u-caller-1': 'Pooja', 'u-caller-2': 'Arjun' } as Record<string, string>)[l.ownerId] ?? 'our team';

export function schedule(leadId: string, kind: JobKind, delaySec: number, data?: Job['data']) {
  const job: Job = { id: uid('J'), leadId, kind, runAt: Date.now() + delaySec * 1000, data };
  db().jobs.push(job);
  return job;
}

/** Called when a lead is created: WhatsApp acknowledgement, then the AI call. */
export function startAutomation(lead: Lead, opts: { call?: boolean } = {}) {
  const s = db().settings;
  if (lead.optedOut) return;
  schedule(lead.id, 'wa_ack', s.ackDelaySec);
  if (opts.call === false) return;
  if (lead.consent) schedule(lead.id, 'call', s.callDelaySec);
  else activity(lead.id, 'system', 'No calling consent: WhatsApp only, no AI call', 'Automation');
}

// ---------- WhatsApp ----------

export async function sendOut(lead: Lead, m: Pick<Message, 'by' | 'text'> & Partial<Pick<Message, 'card' | 'byName'>>, opts: { template?: boolean } = {}) {
  const live = waLiveFor(lead.phone);
  const provider = live ? waProvider() : 'off';
  // Templates exist only on the Meta API; OpenWA sends free text at any time
  const template = provider === 'meta' && opts.template;
  const msg: Message = {
    id: uid('M'), leadId: lead.id, dir: 'out', by: m.by, byName: m.byName, text: m.text, card: m.card,
    at: nowIso(), status: 'queued', mode: live ? 'live' : 'simulated', provider: provider === 'off' ? undefined : provider,
    template: template ? integrations().whatsapp.meta.ackTemplate : undefined,
  };
  db().messages.push(msg);
  if (lead.optedOut && m.by !== 'staff') { msg.status = 'failed'; msg.error = 'Lead opted out'; return msg; }
  if (!live) { msg.status = 'sent'; answered(lead, m.by); return msg; }
  const full = m.card ? `${m.text}\n\n*${m.card.title}*\n${m.card.lines.join('\n')}` : m.text;
  let r;
  if (provider === 'openwa') r = await owa.sendText(lead.phone, full, lead.waChatId);
  else if (template) {
    const params = wa.ackParamFields().map(f => (f === 'name' ? first(lead.name) : String((lead as unknown as Record<string, unknown>)[f] ?? '')));
    r = await wa.sendTemplate(lead.phone, params);
  } else r = await wa.sendText(lead.phone, full);
  if (r.ok) { msg.status = 'sent'; msg.providerId = r.id ?? undefined; answered(lead, m.by); }
  else { msg.status = 'failed'; msg.error = r.error; activity(lead.id, 'whatsapp', `WhatsApp failed: ${r.error}`); }
  return msg;
}

/** A reply from staff or the AI stops the case's reply timer; staff replies wait on the customer. */
function answered(lead: Lead, by: Message['by']) {
  if (!lead.case || (by !== 'staff' && by !== 'ai')) return;
  lead.case.awaitingSince = undefined;
  if (by === 'staff' && lead.case.status === 'open') lead.case.status = 'pending';
}

/** Meta allows free text only within 24 hours of the lead's last message; otherwise a template. */
export const windowOpen = (lead: Lead) => db().messages.some(m => m.leadId === lead.id && m.dir === 'in' && Date.now() - Date.parse(m.at) < 24 * 3600_000);
/** Only the Meta API needs a template, and only outside the window. */
export const needsTemplate = (lead: Lead) => waLiveFor(lead.phone) && waProvider() === 'meta' && !windowOpen(lead);

const STOP_RE = /^\s*(stop|stop all|unsubscribe|opt ?out|band karo|mat bhejo|call mat karo)\s*[.!]*\s*$/i;

/** A message from the lead (Meta webhook, or typed in the demo as the lead). */
export function inbound(lead: Lead, text: string, mode: Message['mode'], providerId?: string) {
  const msg: Message = { id: uid('M'), leadId: lead.id, dir: 'in', by: 'lead', text: text.slice(0, 2000), at: nowIso(), status: 'received', mode, providerId };
  db().messages.push(msg);
  lead.unread = (lead.unread ?? 0) + 1;
  lead.updatedAt = msg.at;
  reopenCase(lead, msg.at);
  activity(lead.id, 'whatsapp', `${first(lead.name)}: “${text.slice(0, 70)}”`, lead.name);
  if (STOP_RE.test(text)) {
    lead.optedOut = msg.at;
    if (lead.consent) lead.consent.revokedAt = msg.at;
    lead.nextAction = 'None: opted out of WhatsApp and calls';
    db().jobs = db().jobs.filter(j => j.leadId !== lead.id);
    activity(lead.id, 'system', 'Opted out. All automation stopped.', lead.name);
    return msg;
  }
  const s = db().settings;
  if (s.aiFaq && !lead.aiPaused) {
    // A brand-new WhatsApp lead gets the acknowledgement first, then the answer
    const ack = db().jobs.find(j => j.leadId === lead.id && j.kind === 'wa_ack');
    schedule(lead.id, 'bot_reply', ack ? Math.max(1.8, (ack.runAt - Date.now()) / 1000 + 2) : 1.8, { msgId: msg.id });
  }
  return msg;
}

// ---------- AI voice call ----------

function inCallingHours(now = Date.now()) {
  const [a, b] = db().settings.callingHours;
  const h = new Date(now + 5.5 * 3600_000).getUTCHours();
  return h >= a && h < b;
}

export async function placeCall(lead: Lead, by: string, opts: { scheduleAt?: number } = {}) {
  const s = db().settings;
  const attempt = db().calls.filter(c => c.leadId === lead.id && c.status !== 'blocked').length + 1;
  const live = callLiveFor(lead.phone);
  const call: Call = { id: uid('C'), leadId: lead.id, attempt, status: 'queued', mode: live ? 'live' : 'simulated', provider: live ? 'bolna' : null, by, createdAt: nowIso(), transcript: [] };
  db().calls.push(call);

  const block = (note: string) => { call.status = 'blocked'; call.note = note; activity(lead.id, 'call', `AI call not placed: ${note}`, by); return call; };
  if (lead.optedOut) return block('lead opted out');
  if (!lead.consent || lead.consent.revokedAt) return block('no calling consent on record');
  if (live && s.enforceCallingHours && !inCallingHours()) return block(`outside calling hours (${s.callingHours[0]}:00–${s.callingHours[1]}:00 IST)`);

  lead.firstCallAt ??= call.createdAt;
  activity(lead.id, 'call', `AI agent calling ${first(lead.name)}${attempt > 1 ? ` (attempt ${attempt})` : ''}${live ? ' · live via Bolna' : ''}`, by);

  if (!live) {
    const plan = s.simPlan;
    call.sim = { ringSec: plan === 'no-answer' ? 9 : 4, plan, script: callScript(lead, propOf(lead), plan).script };
    call.status = 'ringing';
    return call;
  }

  const r = await bolna.startCall(lead.phone, callVars(lead), { scheduleAt: opts.scheduleAt });
  if (!r.ok) { call.status = 'failed'; call.error = r.error; finishCall(lead, call); return call; }
  call.providerId = r.id;
  if (opts.scheduleAt) {
    call.status = 'scheduled';
    call.scheduledFor = new Date(opts.scheduleAt).toISOString();
    schedule(lead.id, 'call_poll', Math.max(5, (opts.scheduleAt - Date.now()) / 1000), { callId: call.id, tries: 0 });
  } else {
    call.status = 'queued';
    schedule(lead.id, 'call_poll', 3, { callId: call.id, tries: 0 });
  }
  return call;
}

/** Variables the Bolna agent prompt can use as {name}, {property}, ... */
export function callVars(lead: Lead): Record<string, string> {
  const p = propOf(lead);
  return {
    lead_id: lead.id, name: first(lead.name), full_name: lead.name, property: lead.property || 'not chosen yet', budget: String(lead.budget ?? ''),
    room_preference: lead.roomPref, move_in: lead.moveIn, stay_for: lead.stayFor, college: lead.college,
    rent_range: p ? `₹${p.rentFrom.toLocaleString('en-IN')}–₹${p.rentTo.toLocaleString('en-IN')}` : '', gender: p?.gender ?? '', brand: 'North Campus Stays',
  };
}

/** Cancel a scheduled or queued call. */
export async function cancelCall(call: Call, by: string) {
  if (!['scheduled', 'queued'].includes(call.status)) return 'Only a queued or scheduled call can be cancelled';
  if (call.mode === 'live' && call.providerId) {
    try { await bolna.stopCall(call.providerId); } catch (e) { return (e as Error).message; }
  }
  call.status = 'failed'; call.error = 'Cancelled'; call.endedAt = nowIso(); call.outcome = 'failed';
  db().jobs = db().jobs.filter(j => !(j.kind === 'call_poll' && j.data?.callId === call.id));
  activity(call.leadId, 'call', 'AI call cancelled', by);
  return null;
}

/** Call several leads. Live: one Bolna batch (dials from Bolna's queue). Simulated: staggered calls. */
export async function bulkCall(leads: Lead[], by: string, webhookUrl?: string) {
  const ok = leads.filter(l => l.consent && !l.consent.revokedAt && !l.optedOut);
  const live = ok.filter(l => callLiveFor(l.phone)), sim = ok.filter(l => !callLiveFor(l.phone));
  sim.forEach((l, i) => schedule(l.id, 'call', 1 + i * 4, { by }));
  let batchId: string | undefined, error: string | undefined;
  if (live.length) {
    try {
      const b = await bolna.createBatch(live.map(l => ({ contact_number: normalizePhone(l.phone), ...callVars(l) })), webhookUrl);
      batchId = b.batch_id;
      const at = Date.now() + 150_000; // Bolna needs at least 2 minutes' notice
      await bolna.scheduleBatch(batchId, at);
      for (const l of live) {
        const attempt = db().calls.filter(c => c.leadId === l.id && c.status !== 'blocked').length + 1;
        db().calls.push({ id: uid('C'), leadId: l.id, attempt, status: 'scheduled', mode: 'live', provider: 'bolna', by, createdAt: nowIso(), transcript: [], batchId, scheduledFor: new Date(at).toISOString() });
        activity(l.id, 'call', `AI call scheduled in a Bolna batch for ${fmtWhen(new Date(at).toISOString())}`, by);
      }
      schedule(live[0].id, 'batch_poll', 150, { batchId, tries: 0 });
    } catch (e) { error = (e as Error).message; }
  }
  return { simulated: sim.length, live: error ? 0 : live.length, skipped: leads.length - ok.length, batchId, error };
}

/** Match a Bolna execution to our call: by execution id, else by batch + lead id. */
export function callForExecution(exec: bolna.BolnaExecution) {
  const id = String(exec.id ?? exec.execution_id ?? '');
  const d = db();
  let call = d.calls.find(c => c.providerId && c.providerId === id);
  if (!call && exec.batch_id) {
    const leadId = exec.context_details?.recipient_data?.lead_id;
    const phone = normalizePhone(exec.user_number ?? exec.telephony_data?.to_number ?? '');
    call = d.calls.find(c => c.batchId === exec.batch_id && !c.providerId && (c.leadId === leadId || normalizePhone(findLead(c.leadId)?.phone ?? '') === phone));
    if (call) call.providerId = id;
  }
  return call;
}

// Outcome from a live call: summary and extracted fields only, never the transcript (the AI's own lines mention visits)
const REFUSAL_RE = /not interested|no longer (looking|interested)|already (found|booked|taken|got)|not looking|do ?n[o']?t (call|want)|stop calling|nahi?n? chahiye|zaru?o?rat nahi?n?|call mat/i;
const VISIT_NO_RE = /\b(no|not|didn'?t|won'?t|declined|refused)\b(\s+\w+){0,4}\s+visit/i;
const VISIT_YES_RE = /\b(agreed|confirmed|booked|scheduled|fixed|will (come|visit)|wants to visit)\b(\s+\w+){0,4}\s+visit|\bvisit\s+(is |was |has been )?(booked|scheduled|confirmed|fixed)/i;
const CALLBACK_RE = /call ?back|callback|busy|call (me |him |her )?later|baad mein/i;

function readOutcome(call: Call): { kind: CallOutcome; visitText?: string } {
  if (call.status === 'no-answer') return { kind: 'no-answer' };
  if (call.status !== 'completed') return { kind: 'failed' };
  const pairs = Object.entries(call.extracted ?? {});
  const field = (re: RegExp) => pairs.find(([k, v]) => re.test(k) && v)?.[1] ?? '';
  const booked = field(/visit.*(book|schedul|agree|confirm)|^(\w+ )?(site )?visit$/i);
  const visitText = field(/visit.*(time|date|day|slot|when)/i).replace(/^(null|none|n\/a|-|no)$/i, '');
  const text = [call.summary ?? '', ...pairs.map(([, v]) => v)].join('\n');
  if (!text.trim()) return { kind: 'unknown' };
  if (/^(yes|y|true|haan|ha|booked|scheduled|confirmed)\b/i.test(booked)) return { kind: 'visit', visitText };
  if (REFUSAL_RE.test(text)) return { kind: 'refused' };
  if (!/^(no|false|nahi)/i.test(booked) && VISIT_YES_RE.test(text) && !VISIT_NO_RE.test(text)) return { kind: 'visit', visitText };
  if (CALLBACK_RE.test(text)) return { kind: 'callback' };
  return { kind: 'qualified' };
}

const todayAt = (hour: number) => {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hour, 0) - 5.5 * 3600_000).toISOString();
};

function finishCall(lead: Lead, call: Call) {
  call.endedAt ??= nowIso();
  const s = db().settings;
  const out = call.sim
    ? { kind: (call.status === 'no-answer' ? 'no-answer' : call.sim.plan) as CallOutcome, visitText: '' }
    : readOutcome(call);
  call.outcome = out.kind;
  const by = 'AI voice agent';
  const n = first(lead.name);
  if (['Booked', 'Tenant', 'Lost'].includes(lead.stage)) {
    activity(lead.id, 'call', `Call result “${out.kind}” not applied: lead is ${lead.stage}`, by);
    return;
  }
  switch (out.kind) {
    case 'visit': {
      const visitAt = call.sim ? callScript(lead, propOf(lead), 'visit').visitAt : null;
      setStage(lead, 'Visit scheduled', by, 'Visit booked on the call');
      lead.visitAt = visitAt;
      const when = visitAt ? fmtWhen(visitAt) : out.visitText || '';
      lead.nextAction = when ? `Visit ${when} · reminder 2 h before` : 'Call to fix the visit day and time';
      lead.nextActionDue = visitAt ? new Date(Date.parse(visitAt) - 2 * 3600_000).toISOString() : new Date(Date.now() + 2 * 3600_000).toISOString();
      activity(lead.id, 'visit', when ? `Site visit booked for ${when}` : 'Agreed to a site visit (time not fixed)', by);
      if (when) schedule(lead.id, 'visit_confirm', 1.5, { when });
      break;
    }
    case 'callback':
      setStage(lead, 'Contacted', by, 'Asked for a call back');
      lead.nextAction = `${n} asked for a call back at 6 pm`;
      lead.nextActionDue = todayAt(18);
      break;
    case 'qualified':
      setStage(lead, 'Qualified', by, 'Requirements captured on the call');
      lead.nextAction = 'Offer a site visit';
      lead.nextActionDue = new Date(Date.now() + 4 * 3600_000).toISOString();
      break;
    case 'refused':
      setStage(lead, 'Lost', by, 'Not interested on the call');
      lead.lostReason = 'Not interested on call';
      lead.nextAction = 'None';
      lead.nextActionDue = null;
      break;
    case 'no-answer':
      setStage(lead, 'Not reachable', by, `Call ${call.attempt} not answered`);
      if (call.attempt < s.maxAttempts) {
        schedule(lead.id, 'call', s.retryDelaySec);
        lead.nextAction = `AI retries the call (attempt ${call.attempt + 1})`;
        lead.nextActionDue = new Date(Date.now() + s.retryDelaySec * 1000).toISOString();
      } else {
        lead.nextAction = `Call manually: ${s.maxAttempts} AI attempts unanswered`;
        lead.nextActionDue = new Date(Date.now() + 3600_000).toISOString();
      }
      break;
    default:
      lead.nextAction = out.kind === 'unknown' ? 'Listen to the call: no summary came back' : 'AI call failed: call manually';
      lead.nextActionDue = new Date(Date.now() + 1800_000).toISOString();
  }
  lead.updatedAt = nowIso();
  const label: Record<CallOutcome, string> = { visit: 'visit booked', callback: 'call back requested', qualified: 'qualified', refused: 'not interested', 'no-answer': 'no answer', failed: 'failed', unknown: 'no summary' };
  activity(lead.id, 'call', `AI call ended: ${label[out.kind]}${call.duration ? ` · ${call.duration}s` : ''}${call.summary ? ` · ${call.summary}` : ''}`, by);
}

/** Apply a Bolna execution (from polling or the webhook). */
export function applyExecution(call: Call, exec: bolna.BolnaExecution) {
  const lead = findLead(call.leadId);
  if (!lead || ['completed', 'no-answer', 'failed'].includes(call.status)) return;
  const m = bolna.mapExecution(exec);
  if (m.status === 'in-progress' && !call.startedAt) call.startedAt = nowIso();
  if (['ringing', 'in-progress'].includes(m.status) && !lead.firstCallAt) lead.firstCallAt = nowIso();
  call.status = m.status;
  if (m.rawTranscript) { call.rawTranscript = m.rawTranscript; call.transcript = bolna.splitTranscript(m.rawTranscript); }
  if (!m.done) return;
  Object.assign(call, {
    duration: m.duration, summary: m.summary, extracted: m.extracted, recordingUrl: m.recordingUrl,
    error: m.error, cost: m.cost, endedBy: m.endedBy,
  });
  finishCall(lead, call);
}

// ---------- the clock ----------

function advanceSimulated(now: number) {
  const d = db();
  for (const m of d.messages) {
    if (m.mode !== 'simulated' || m.dir !== 'out') continue;
    const age = now - Date.parse(m.at);
    if (m.status === 'sent' && age > 1500) m.status = 'delivered';
    if (m.status === 'delivered' && age > 4500) m.status = 'read';
  }
  for (const c of d.calls) {
    if (!c.sim || ['completed', 'no-answer', 'failed', 'blocked'].includes(c.status)) continue;
    const lead = findLead(c.leadId);
    if (!lead) continue;
    const elapsed = (now - Date.parse(c.createdAt)) / 1000;
    if (elapsed < c.sim.ringSec) { c.status = 'ringing'; continue; }
    if (c.sim.plan === 'no-answer') {
      c.status = 'no-answer'; c.endedAt = new Date(Date.parse(c.createdAt) + c.sim.ringSec * 1000).toISOString();
      finishCall(lead, c);
      continue;
    }
    const talk = elapsed - c.sim.ringSec;
    c.startedAt ??= new Date(Date.parse(c.createdAt) + c.sim.ringSec * 1000).toISOString();
    c.transcript = c.sim.script.filter(l => l.t <= talk);
    const full = callScript(lead, propOf(lead), c.sim.plan);
    if (talk >= full.duration) {
      Object.assign(c, { status: 'completed', duration: full.duration, transcript: c.sim.script, summary: full.summary, extracted: full.extracted, endedAt: new Date(Date.parse(c.startedAt) + full.duration * 1000).toISOString() });
      finishCall(lead, c);
    } else c.status = 'in-progress';
  }
}

async function runJob(job: Job) {
  const lead = findLead(job.leadId);
  if (!lead) return;
  const s = db().settings;
  switch (job.kind) {
    case 'wa_ack': {
      if (lead.optedOut) return;
      const ack = ackMessage(lead, propOf(lead));
      const msg = await sendOut(lead, { by: 'automation', ...ack }, { template: needsTemplate(lead) });
      if (msg.status === 'failed') return;
      lead.firstWhatsAppAt ??= msg.at;
      const secs = Math.round((Date.parse(msg.at) - Date.parse(lead.createdAt)) / 1000);
      activity(lead.id, 'whatsapp', `WhatsApp acknowledgement sent in ${secs}s${msg.mode === 'live' ? ` · live via ${msg.provider === 'openwa' ? 'OpenWA' : 'Meta'}${msg.template ? ` (template ${msg.template})` : ''}` : ''}`);
      if (lead.stage === 'New') setStage(lead, 'Contacted', 'Automation', 'WhatsApp acknowledgement sent');
      if (lead.nextAction.startsWith('Auto')) lead.nextAction = lead.consent ? 'AI call in progress' : 'Reply on WhatsApp';
      if (s.simulateReplies && msg.mode === 'simulated') schedule(lead.id, 'sim_reply', 8, { q: 0 });
      return;
    }
    case 'sim_reply': {
      if (lead.optedOut) return;
      inbound(lead, SIM_QUESTIONS[Number(job.data?.q ?? 0)] ?? SIM_QUESTIONS[0], 'simulated');
      return;
    }
    case 'bot_reply': {
      const q = db().messages.find(m => m.id === job.data?.msgId);
      if (!q || lead.aiPaused || lead.optedOut) return;
      const a = faqAnswer(q.text, lead, propOf(lead));
      if (a) {
        await sendOut(lead, { by: 'ai', text: a.text });
        activity(lead.id, 'whatsapp', 'AI answered on WhatsApp', 'AI assistant');
      } else {
        lead.needsHuman = true;
        await sendOut(lead, { by: 'ai', text: `Good question! Let me get ${ownerName(lead)} from our team to answer that. They'll reply here shortly 🙏` });
        activity(lead.id, 'handover', `AI handed the chat to ${ownerName(lead)}: question needs a person`, 'AI assistant');
      }
      return;
    }
    case 'call':
      await placeCall(lead, String(job.data?.by ?? 'Automation'));
      return;
    case 'call_poll': {
      const call = db().calls.find(c => c.id === job.data?.callId);
      if (!call?.providerId) return;
      const tries = Number(job.data?.tries ?? 0);
      try { applyExecution(call, await bolna.getExecution(call.providerId)); } catch { /* network blip: poll again */ }
      // every 3 s while the call is live, then slower; stop after ~40 minutes
      const wait = call.status === 'scheduled' ? 30 : tries < 200 ? 3 : 15;
      if (!['completed', 'no-answer', 'failed'].includes(call.status) && tries < 400) schedule(lead.id, 'call_poll', wait, { callId: call.id, tries: tries + 1 });
      return;
    }
    case 'batch_poll': {
      const batchId = String(job.data?.batchId ?? '');
      const tries = Number(job.data?.tries ?? 0);
      const open = () => db().calls.filter(c => c.batchId === batchId && !['completed', 'no-answer', 'failed'].includes(c.status));
      try {
        const res = await bolna.listExecutions(integrations().bolna.agentId, 1);
        for (const ex of res.data ?? []) {
          if (ex.batch_id !== batchId) continue;
          const call = callForExecution(ex);
          if (call) applyExecution(call, ex);
        }
      } catch { /* try again */ }
      if (open().length && tries < 240) schedule(lead.id, 'batch_poll', 10, { batchId, tries: tries + 1 });
      return;
    }
    case 'visit_confirm':
      if (needsTemplate(lead)) {
        lead.nextAction = `Confirm the visit (${job.data?.when}) on WhatsApp: needs an approved template`;
        activity(lead.id, 'system', 'Visit confirmation not sent: WhatsApp 24-hour window is closed (needs a template)');
        return;
      }
      await sendOut(lead, { by: 'automation', ...visitConfirmMessage(lead, String(job.data?.when ?? '')) });
      activity(lead.id, 'whatsapp', 'Visit confirmation sent on WhatsApp');
      return;
  }
}

let running: Promise<void> | null = null;
async function runDue() {
  for (let pass = 0; pass < 3; pass++) {
    const now = Date.now();
    advanceSimulated(now);
    const d = db();
    const due = d.jobs.filter(j => j.runAt <= now).sort((a, b) => a.runAt - b.runAt);
    if (!due.length) break;
    d.jobs = d.jobs.filter(j => j.runAt > now);
    for (const j of due) await runJob(j);
  }
}
/** Run everything that is due. Safe to call often; concurrent callers share one run. */
export function tick() {
  if (!running) running = runDue().finally(() => { running = null; });
  return running;
}

export const pendingFor = (leadId: string) => db().jobs.filter(j => j.leadId === leadId).map(j => ({ kind: j.kind, runAt: j.runAt }));

/** A new message from the lead reopens their case. */
export function reopenCase(lead: Lead, at: string) {
  const c = lead.case;
  if (!c) { lead.case = { status: 'open', priority: 'normal', openedAt: at, tags: [] }; return; }
  if (c.status !== 'open') { c.status = 'open'; c.openedAt = at; c.resolvedAt = undefined; }
  c.awaitingSince ??= at;
}
export const isActiveCall = (c: Call) => ACTIVE_CALL.includes(c.status);
