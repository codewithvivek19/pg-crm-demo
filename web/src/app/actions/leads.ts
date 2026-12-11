'use server';
import { getUser } from '@/lib/session';
import { activity, db, findLead } from '@/lib/db';
import { bulkCall, cancelCall, inbound, placeCall, schedule, sendOut, tick } from '@/lib/automation';
import { addNote, canSee, createLead, markRead, moveStage, updateSettings, type NewLeadInput } from '@/lib/store';
import { ACTIVE_CALL, type AutomationSettings, type LeadCase, type Stage } from '@/lib/types';
import { headers } from 'next/headers';
import { integrations } from '@/lib/integrations';
import { USERS } from '@/lib/seed';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function staff() {
  const user = await getUser();
  if (!user || user.role === 'Warden') throw new Error('Not allowed');
  return user;
}
async function guard<T>(fn: () => Promise<T> | T): Promise<Result<T extends object ? T : object>> {
  try { return { ok: true, ...((await fn()) as object) } as never; }
  catch (e) { return { ok: false, error: (e as Error).message }; }
}
async function ownLead(id: string) {
  const user = await staff();
  const lead = findLead(id);
  if (!lead || !canSee(user, lead)) throw new Error('Lead not found');
  return { user, lead };
}

export async function createLeadAction(input: NewLeadInput) {
  return guard(async () => {
    const user = await staff();
    const { lead, merged } = createLead({ ...input, consentChannel: 'staff' }, user.name);
    return { id: lead.id, merged };
  });
}

export async function moveStageAction(id: string, stage: Stage, lostReason?: string) {
  return guard(async () => { moveStage(await staff(), id, stage, lostReason); return {}; });
}

export async function addNoteAction(id: string, text: string) {
  return guard(async () => { addNote(await staff(), id, text); return {}; });
}

/** Staff reply on WhatsApp. Takes the chat over from the AI. */
export async function sendWhatsAppAction(id: string, text: string) {
  return guard(async () => {
    const { user, lead } = await ownLead(id);
    if (!text.trim()) throw new Error('Type a message');
    const m = await sendOut(lead, { by: 'staff', byName: user.name, text: text.trim().slice(0, 2000) });
    if (m.status === 'failed') throw new Error(m.error ?? 'Send failed');
    lead.needsHuman = false;
    lead.unread = 0;
    return {};
  });
}

/** Demo helper: type a message as if the lead sent it on WhatsApp. */
export async function simulateLeadMessageAction(id: string, text: string) {
  return guard(async () => {
    const { lead } = await ownLead(id);
    if (!text.trim()) throw new Error('Type a message');
    inbound(lead, text.trim(), 'simulated');
    await tick();
    return {};
  });
}

export async function callNowAction(id: string) {
  return guard(async () => {
    const { user, lead } = await ownLead(id);
    const active = db().calls.some(c => c.leadId === id && ACTIVE_CALL.includes(c.status));
    if (active) throw new Error('A call is already in progress');
    db().jobs = db().jobs.filter(j => !(j.leadId === id && j.kind === 'call'));
    schedule(lead.id, 'call', 0, { by: user.name });
    await tick();
    return {};
  });
}

export async function setAiPausedAction(id: string, paused: boolean) {
  return guard(async () => {
    const { user, lead } = await ownLead(id);
    lead.aiPaused = paused;
    activity(lead.id, 'system', paused ? 'AI replies paused: staff handle this chat' : 'AI replies resumed', user.name);
    return {};
  });
}

export async function markReadAction(id: string) {
  return guard(async () => { markRead(await staff(), id); return {}; });
}

export async function updateSettingsAction(patch: Partial<AutomationSettings>) {
  return guard(async () => {
    const user = await staff();
    if (!['Owner', 'Manager'].includes(user.role)) throw new Error('Only the owner or manager can change automation');
    return { settings: updateSettings(patch) };
  });
}

/** Schedule the AI call for later (live: Bolna schedules it; simulated: our job queue). */
export async function scheduleCallAction(id: string, atMs: number) {
  return guard(async () => {
    const { user, lead } = await ownLead(id);
    if (!(atMs > Date.now() + 30_000)) throw new Error('Pick a time at least a minute from now');
    const call = await placeCall(lead, user.name, { scheduleAt: atMs });
    if (call.mode === 'simulated' && call.status !== 'blocked') {
      // simulated calls start ringing straight away: undo, and queue a job instead
      db().calls = db().calls.filter(c => c.id !== call.id);
      schedule(lead.id, 'call', (atMs - Date.now()) / 1000, { by: user.name });
    }
    if (call.status === 'failed' || call.status === 'blocked') throw new Error(call.error || call.note || 'Could not schedule');
    activity(lead.id, 'call', `AI call scheduled for ${new Date(atMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' })}`, user.name);
    return {};
  });
}

export async function cancelCallAction(callId: string) {
  return guard(async () => {
    const call = db().calls.find(c => c.id === callId);
    if (!call) throw new Error('Call not found');
    const { user } = await ownLead(call.leadId);
    const err = await cancelCall(call, user.name);
    if (err) throw new Error(err);
    return {};
  });
}

async function origin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  return host ? `${h.get('x-forwarded-proto') ?? 'http'}://${host}` : '';
}

/** Call many leads at once (Bolna batch for live numbers). */
export async function bulkCallAction(ids: string[]) {
  return guard(async () => {
    const user = await staff();
    const leads = ids.map(findLead).filter((l): l is NonNullable<typeof l> => !!l && canSee(user, l)).slice(0, 200);
    if (!leads.length) throw new Error('Pick some leads');
    const o = await origin();
    const hook = o && !/localhost|127\.0\.0\.1/.test(o) ? `${o}/api/webhooks/bolna?secret=${integrations().bolna.webhookSecret}` : undefined;
    const r = await bulkCall(leads, user.name, hook);
    if (r.error && !r.simulated) throw new Error(r.error);
    await tick();
    return r;
  });
}

/** Inbox case: status, priority, assignee, tags. */
export async function updateCaseAction(id: string, patch: Partial<Pick<LeadCase, 'status' | 'priority' | 'assigneeId' | 'tags'>>) {
  return guard(async () => {
    const { user, lead } = await ownLead(id);
    const now = new Date().toISOString();
    lead.case ??= { status: 'open', priority: 'normal', openedAt: now, tags: [] };
    const c = lead.case;
    if (patch.status && patch.status !== c.status) {
      c.status = patch.status;
      if (patch.status === 'resolved') { c.resolvedAt = now; c.awaitingSince = undefined; lead.needsHuman = false; lead.unread = 0; }
      activity(lead.id, 'system', `Case ${patch.status === 'resolved' ? 'resolved' : patch.status === 'pending' ? 'set to waiting on customer' : 'reopened'}`, user.name);
    }
    if (patch.priority) c.priority = patch.priority;
    if (patch.tags) c.tags = patch.tags.map(t => t.trim()).filter(Boolean).slice(0, 8);
    if ('assigneeId' in patch && patch.assigneeId !== c.assigneeId) {
      c.assigneeId = patch.assigneeId;
      if (patch.assigneeId) lead.ownerId = patch.assigneeId;
      activity(lead.id, 'system', `Case assigned to ${patch.assigneeId ? (USERS.find(u => u.id === patch.assigneeId)?.name ?? 'a teammate') : 'nobody'}`, user.name);
    }
    lead.updatedAt = now;
    return {};
  });
}
