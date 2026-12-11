// In-memory database for the demo (seeded on start). Supabase replaces this file's internals later.
import 'server-only';
import { seedHistory, seedLeads } from './seed';
import { PATH_STAGES, type Activity, type AutomationSettings, type Call, type Job, type Lead, type Message, type Stage } from './types';

export const DEFAULT_SETTINGS: AutomationSettings = {
  ackDelaySec: 3,
  callDelaySec: 10,
  retryDelaySec: 45,
  maxAttempts: 2,
  simulateReplies: true,
  aiFaq: true,
  simPlan: 'visit',
  callingHours: [9, 21],
  enforceCallingHours: true,
};

type Db = {
  v: 6;
  leads: Lead[];
  messages: Message[];
  calls: Call[];
  activities: Activity[];
  jobs: Job[];
  settings: AutomationSettings;
};

const g = globalThis as unknown as { __pgcrm?: Db };
export function db(): Db {
  if (!g.__pgcrm || g.__pgcrm.v !== 6) {
    const now = Date.now();
    // Starts with no leads: every lead is a real enquiry. SAMPLE_LEADS=on brings back the 64 sample leads.
    const leads = process.env.SAMPLE_LEADS === 'on' ? seedLeads(now) : [];
    const hist = seedHistory(leads, now);
    seedCases(leads, hist.messages, now);
    g.__pgcrm = { v: 6, leads, ...hist, jobs: [], settings: { ...DEFAULT_SETTINGS } };
  }
  return g.__pgcrm;
}

/** Every lead with a WhatsApp conversation gets an inbox case. */
function seedCases(leads: Lead[], messages: Message[], now: number) {
  const TAGS = ['pricing', 'food', 'visit', 'parent', 'location', 'ac-room'];
  leads.forEach((l, i) => {
    const mine = messages.filter(m => m.leadId === l.id);
    if (!mine.length) return;
    const lastIn = [...mine].reverse().find(m => m.dir === 'in');
    const last = mine[mine.length - 1];
    const waiting = !!lastIn && last.dir === 'in';
    const status = l.needsHuman || waiting ? 'open' : ['Booked', 'Tenant', 'Lost'].includes(l.stage) ? 'resolved' : i % 3 ? 'pending' : 'resolved';
    l.case = {
      status, priority: l.needsHuman ? (i % 2 ? 'urgent' : 'high') : i % 5 === 0 ? 'high' : i % 7 === 0 ? 'low' : 'normal',
      assigneeId: l.needsHuman && i % 3 === 0 ? undefined : l.ownerId,
      tags: i % 2 ? [TAGS[i % TAGS.length]] : [TAGS[i % TAGS.length], TAGS[(i + 2) % TAGS.length]],
      openedAt: mine[0].at, resolvedAt: status === 'resolved' ? new Date(Math.min(now, Date.parse(last.at) + 600_000)).toISOString() : undefined,
      // seeded chats are days old: put the reply timers in the last hour so the queue looks like today
      awaitingSince: l.needsHuman || waiting ? new Date(now - (4 + ((i * 7) % 38)) * 60_000).toISOString() : undefined,
    };
  });
}

export const uid = (p: string) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
export const nowIso = () => new Date().toISOString();
export const findLead = (id: string) => db().leads.find(l => l.id === id);

export function activity(leadId: string, kind: Activity['kind'], text: string, by = 'Automation', at = nowIso()) {
  const a: Activity = { id: uid('A'), leadId, at, kind, text, by };
  db().activities.push(a);
  return a;
}

const CLOSED: Stage[] = ['Booked', 'Tenant', 'Lost'];
const rank = (s: Stage) => (s === 'Not reachable' ? 0.5 : PATH_STAGES.indexOf(s));

/** Automation only moves leads forward and never reopens a closed lead. Staff can move anywhere. */
export function setStage(lead: Lead, to: Stage, by: string, reason: string, opts: { staff?: boolean } = {}) {
  if (lead.stage === to) return false;
  if (!opts.staff) {
    if (CLOSED.includes(lead.stage)) return false;
    if (to !== 'Lost' && to !== 'Not reachable' && rank(to) <= rank(lead.stage)) return false;
    if (to === 'Not reachable' && rank(lead.stage) > rank('Contacted')) return false;
  }
  const from = lead.stage;
  lead.stage = to;
  lead.updatedAt = nowIso();
  activity(lead.id, 'stage', `${from} → ${to}${reason ? ` · ${reason}` : ''}`, by);
  return true;
}
