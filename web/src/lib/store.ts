// Data access for the demo. Data lives in server memory (lib/db.ts, seeded on start);
// Supabase replaces db.ts later without changing these callers.
import 'server-only';
import { PROPERTIES, USERS } from './seed';
import { activity, db, findLead, nowIso, setStage, uid } from './db';
import { pendingFor, startAutomation } from './automation';
import { callLiveFor, normalizePhone, waLiveFor, waProvider } from './providers/config';
import { ACTIVE_CALL, OPEN_STAGES, SOURCES, STAGES, type Lead, type RoomType, type Source, type Stage, type StayFor, type User } from './types';

/** Request time, read once per request on the server (kept out of render for React's purity rules). */
export const requestTime = () => Date.now();

export const properties = () => PROPERTIES;
export const users = () => USERS;
export const userById = (id: string) => USERS.find(u => u.id === id);

/** Property-level access from the SOW: staff only see the properties they handle. */
export function canSee(user: User, lead: Pick<Lead, 'property'>) {
  return user.properties.length === 0 || !lead.property || user.properties.includes(lead.property);
}

export function walkInsToday(user: User, property: string, now = Date.now()) {
  return listLeads(user).filter(l => l.source === 'Walk-in' && l.property === property && now - Date.parse(l.createdAt) < 86_400_000);
}

export function listLeads(user: User): Lead[] {
  return db().leads.filter(l => canSee(user, l));
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface DashboardStats {
  ackMedianSec: number | null;
  callMedianMin: number | null;
  sourcePct: number;
  overdue: number;
  newToday: number;
  newWeek: number;
  visitsUpcoming: number;
  bookedMonth: number;
  bySource: { source: Source; leads: number; booked: number }[];
  funnel: { stage: string; count: number }[];
  occupancy: { name: string; beds: number; occupied: number }[];
  attention: Lead[];
}

export function dashboardStats(user: User, now = Date.now()): DashboardStats {
  const leads = listLeads(user);
  const day = 86_400_000;
  const ack = leads.filter(l => l.firstWhatsAppAt).map(l => (Date.parse(l.firstWhatsAppAt!) - Date.parse(l.createdAt)) / 1000);
  const call = leads.filter(l => l.firstCallAt).map(l => (Date.parse(l.firstCallAt!) - Date.parse(l.createdAt)) / 60000);
  const isOverdue = (l: Lead) => OPEN_STAGES.includes(l.stage) && !!l.nextActionDue && Date.parse(l.nextActionDue) < now;
  const reached = (stages: Stage[]) => leads.filter(l => stages.includes(l.stage)).length;

  const bySourceMap = new Map<Source, { leads: number; booked: number }>();
  for (const l of leads) {
    const s = bySourceMap.get(l.source) ?? { leads: 0, booked: 0 };
    s.leads++; if (l.stage === 'Booked' || l.stage === 'Tenant') s.booked++;
    bySourceMap.set(l.source, s);
  }

  const visible = PROPERTIES.filter(p => user.properties.length === 0 || user.properties.includes(p.name));
  return {
    ackMedianSec: median(ack),
    callMedianMin: median(call),
    sourcePct: leads.length ? Math.round((leads.filter(l => l.source).length / leads.length) * 100) : 100,
    overdue: leads.filter(isOverdue).length,
    newToday: leads.filter(l => now - Date.parse(l.createdAt) < day).length,
    newWeek: leads.filter(l => now - Date.parse(l.createdAt) < 7 * day).length,
    visitsUpcoming: leads.filter(l => l.stage === 'Visit scheduled').length,
    bookedMonth: leads.filter(l => (l.stage === 'Booked' || l.stage === 'Tenant') && now - Date.parse(l.updatedAt) < 30 * day).length,
    bySource: [...bySourceMap].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.leads - a.leads),
    funnel: [
      { stage: 'Leads', count: leads.length },
      { stage: 'Contacted', count: reached(['Contacted', 'Qualified', 'Visit scheduled', 'Visited', 'Booked', 'Tenant']) },
      { stage: 'Qualified', count: reached(['Qualified', 'Visit scheduled', 'Visited', 'Booked', 'Tenant']) },
      { stage: 'Visit', count: reached(['Visit scheduled', 'Visited', 'Booked', 'Tenant']) },
      { stage: 'Booked', count: reached(['Booked', 'Tenant']) },
    ],
    occupancy: visible.map(p => ({ name: p.name, beds: p.beds, occupied: p.occupied })),
    attention: leads.filter(l => isOverdue(l) || l.stage === 'New' || l.stage === 'Not reachable')
      .sort((a, b) => (a.nextActionDue ?? a.createdAt).localeCompare(b.nextActionDue ?? b.createdAt))
      .slice(0, 8),
  };
}

/** Guard desk: log a walk-in visitor (SOW module 2 fallback for visitors who won't scan). */
export function logWalkIn(user: User, input: { name: string; phone: string; visitingFor: string; consent: boolean }) {
  const phone = normalizePhone(input.phone);
  if (!input.name.trim() || !phone) throw new Error('Enter a name and a 10-digit mobile number');
  const property = user.properties[0] ?? PROPERTIES[0].name;
  const now = new Date().toISOString();
  const existing = db().leads.find(l => l.phone === phone);
  if (existing) {
    existing.sources = Array.from(new Set([...existing.sources, 'Walk-in' as Source]));
    existing.updatedAt = now;
    activity(existing.id, 'note', `Walked in at ${property}`, user.name);
    return { lead: existing, merged: true };
  }
  const owner = USERS.find(u => u.role === 'Calling staff' && u.properties.includes(property)) ?? USERS[0];
  const lead: Lead = {
    id: 'L' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    name: input.name.trim().slice(0, 80), phone,
    stayFor: input.visitingFor === 'Parent' ? 'Parent' : input.visitingFor === 'Working professional' ? 'Working professional' : 'Student',
    college: '', budget: null, roomPref: 'Twin sharing', moveIn: '', property,
    source: 'Walk-in', sources: ['Walk-in'], campaign: '', ad: '',
    stage: 'Visited', ownerId: owner.id, nextAction: 'Send booking link', nextActionDue: new Date(Date.now() + 86_400_000).toISOString(),
    createdAt: now, updatedAt: now, firstWhatsAppAt: null, firstCallAt: null,
    consent: input.consent ? { at: now, channel: 'staff', noticeVersion: 'v1.0' } : null, visitAt: now,
  };
  db().leads.unshift(lead);
  activity(lead.id, 'created', `Walk-in at ${property}, logged by the guard`, user.name);
  startAutomation(lead, { call: false });
  return { lead, merged: false };
}

// ---------- M2 ----------

export interface NewLeadInput {
  name: string; phone: string; source: Source; property?: string; stayFor?: StayFor; roomPref?: RoomType;
  budget?: number | null; moveIn?: string; college?: string; consent: boolean; campaign?: string; ad?: string;
  consentChannel?: 'form' | 'qr' | 'staff' | 'whatsapp' | 'portal';
}

/** Create a lead (staff form, public enquiry, QR, WhatsApp). Merges on phone number, never duplicates. */
export function createLead(input: NewLeadInput, by: string) {
  const phone = normalizePhone(input.phone);
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error('Enter a name');
  if (!phone) throw new Error('Enter a valid 10-digit mobile number');
  const source: Source = SOURCES.includes(input.source) ? input.source : 'Manual';
  const property = PROPERTIES.some(p => p.name === input.property) ? input.property! : '';
  const now = nowIso();
  const existing = db().leads.find(l => l.phone === phone);
  if (existing) {
    existing.sources = Array.from(new Set([...existing.sources, source]));
    if (!existing.property && property) existing.property = property;
    if (!existing.consent && input.consent) existing.consent = { at: now, channel: input.consentChannel ?? 'form', noticeVersion: 'v1.0' };
    existing.updatedAt = now;
    activity(existing.id, 'note', `Enquired again via ${source} (merged on phone number)`, by);
    return { lead: existing, merged: true };
  }
  const owner = USERS.find(u => u.role === 'Calling staff' && (!property || u.properties.includes(property))) ?? USERS[2];
  const lead: Lead = {
    id: 'L' + (2000 + db().leads.length) + Math.random().toString(36).slice(2, 4).toUpperCase(),
    name, phone, stayFor: input.stayFor ?? 'Student', college: (input.college ?? '').slice(0, 80),
    budget: input.budget ?? null, roomPref: input.roomPref ?? 'Twin sharing', moveIn: (input.moveIn ?? '').slice(0, 40), property,
    source, sources: [source], campaign: input.campaign ?? '', ad: input.ad ?? '',
    stage: 'New', ownerId: owner.id, nextAction: 'Auto WhatsApp + AI call', nextActionDue: new Date(Date.now() + 10 * 60_000).toISOString(),
    createdAt: now, updatedAt: now, firstWhatsAppAt: null, firstCallAt: null,
    consent: input.consent ? { at: now, channel: input.consentChannel ?? 'form', noticeVersion: 'v1.0' } : null, visitAt: null,
  };
  db().leads.unshift(lead);
  activity(lead.id, 'created', `Enquiry from ${source}${lead.campaign ? ` · ${lead.campaign}` : ''}`, by);
  startAutomation(lead);
  return { lead, merged: false };
}

export function leadFor(user: User, id: string) {
  const l = findLead(id);
  return l && canSee(user, l) ? l : null;
}

export function leadBundle(user: User, id: string) {
  const lead = leadFor(user, id);
  if (!lead) return null;
  const d = db();
  return {
    lead: { ...lead },
    owner: userById(lead.ownerId)?.name ?? '',
    messages: d.messages.filter(m => m.leadId === id).sort((a, b) => a.at.localeCompare(b.at)),
    calls: d.calls.filter(c => c.leadId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ sim, ...c }) => ({ ...c, planned: sim?.script.length ?? 0 })),
    activities: d.activities.filter(a => a.leadId === id).sort((a, b) => b.at.localeCompare(a.at)),
    pending: pendingFor(id),
    live: { whatsapp: waLiveFor(lead.phone), call: callLiveFor(lead.phone), via: waLiveFor(lead.phone) ? waProvider() : 'off' },
    caseNo: caseNo(lead.id),
    property: PROPERTIES.find(p => p.name === lead.property) ?? null,
  };
}
export type LeadBundle = NonNullable<ReturnType<typeof leadBundle>>;

export function moveStage(user: User, id: string, stage: Stage, lostReason?: string) {
  const lead = leadFor(user, id);
  if (!lead || !STAGES.includes(stage)) throw new Error('Lead not found');
  if (stage === 'Lost' && !lostReason) throw new Error('Pick a lost reason');
  if (setStage(lead, stage, user.name, stage === 'Lost' ? lostReason! : 'moved by staff', { staff: true })) {
    lead.lostReason = stage === 'Lost' ? lostReason : undefined;
    const next: Partial<Record<Stage, string>> = { Qualified: 'Offer a site visit', 'Visit scheduled': 'Visit reminder 2 h before', Visited: 'Send booking link', Booked: 'Collect deposit and documents', Tenant: 'None', Lost: 'None' };
    if (next[stage]) lead.nextAction = next[stage]!;
    if (['Tenant', 'Lost'].includes(stage)) lead.nextActionDue = null;
    if (stage === 'Lost') db().jobs = db().jobs.filter(j => j.leadId !== id);
  }
  return lead;
}

export function addNote(user: User, id: string, text: string) {
  const lead = leadFor(user, id);
  if (!lead || !text.trim()) throw new Error('Nothing to save');
  activity(lead.id, 'note', text.trim().slice(0, 1000), user.name);
  lead.updatedAt = nowIso();
}

export function markRead(user: User, id: string) {
  const lead = leadFor(user, id);
  if (lead) lead.unread = 0;
}

/** Short, stable case number for a lead's conversation. */
export const caseNo = (leadId: string) => 'CS-' + String([...leadId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 90000, 7) + 10000);
/** Reply target for a waiting customer (minutes). */
export const SLA_MIN = 15;

export function conversations(user: User) {
  const d = db();
  const byLead = new Map<string, { last: string; at: string; dir: 'in' | 'out'; by: string; count: number }>();
  for (const m of d.messages) {
    const cur = byLead.get(m.leadId);
    if (!cur || m.at > cur.at) byLead.set(m.leadId, { last: m.text, at: m.at, dir: m.dir, by: m.by, count: (cur?.count ?? 0) + 1 });
    else cur.count++;
  }
  return listLeads(user).filter(l => byLead.has(l.id)).map(l => ({
    id: l.id, name: l.name, phone: l.phone, property: l.property, stage: l.stage, source: l.source,
    needsHuman: !!l.needsHuman, unread: l.unread ?? 0, aiPaused: !!l.aiPaused, optedOut: !!l.optedOut, ...byLead.get(l.id)!,
    ownerId: l.ownerId, caseNo: caseNo(l.id), case: l.case ?? { status: 'open' as const, priority: 'normal' as const, tags: [], openedAt: l.createdAt },
  })).sort((a, b) => b.at.localeCompare(a.at));
}

export function callsList(user: User) {
  const seen = new Set(listLeads(user).map(l => l.id));
  return db().calls.filter(c => seen.has(c.leadId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ sim, ...c }) => ({ ...c, planned: sim?.script.length ?? 0, lead: findLead(c.leadId)!.name, property: findLead(c.leadId)!.property }));
}
export type CallRow = ReturnType<typeof callsList>[number];

export function feed(user: User, limit = 14) {
  const seen = new Set(listLeads(user).map(l => l.id));
  return db().activities.filter(a => seen.has(a.leadId))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
    .map(a => ({ ...a, lead: findLead(a.leadId)?.name ?? '' }));
}
export type FeedItem = ReturnType<typeof feed>[number];

export const getSettings = () => db().settings;
export function updateSettings(patch: Partial<ReturnType<typeof getSettings>>) {
  Object.assign(db().settings, patch);
  return db().settings;
}

export function navCounts(user: User) {
  const leads = listLeads(user);
  return {
    attention: dashboardStats(user).attention.length,
    inbox: leads.filter(l => l.needsHuman || (l.unread ?? 0) > 0).length,
    liveCalls: db().calls.filter(c => ACTIVE_CALL.includes(c.status) && leads.some(l => l.id === c.leadId)).length,
    leads: leads.length,
  };
}
export { uid };
