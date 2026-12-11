// Realistic sample data so the dashboard looks lived-in on first open.
// Deterministic (fixed random seed) but dated relative to "now", so it always looks current.
import type { Activity, Call, Lead, Message, Property, RoomType, SimPlan, Source, Stage, StayFor, User } from './types';
import { ackMessage, callScript, faqAnswer, fmtWhen, visitConfirmMessage } from './script';

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PROPERTIES: Property[] = [
  { id: 'kn', name: 'Kamla Nagar', gender: 'Girls', beds: 64, occupied: 57, rentFrom: 12000, rentTo: 19000 },
  { id: 'hl', name: 'Hudson Lane', gender: 'Boys', beds: 48, occupied: 41, rentFrom: 13000, rentTo: 21000 },
  { id: 'gtb', name: 'GTB Nagar', gender: 'Co-living', beds: 72, occupied: 60, rentFrom: 11000, rentTo: 18000 },
  { id: 'vn', name: 'Vijay Nagar', gender: 'Boys', beds: 40, occupied: 36, rentFrom: 12000, rentTo: 17000 },
  { id: 'mn', name: 'Mukherjee Nagar', gender: 'Girls', beds: 56, occupied: 44, rentFrom: 10000, rentTo: 16000 },
  { id: 'sn', name: 'Shakti Nagar', gender: 'Girls', beds: 36, occupied: 33, rentFrom: 12500, rentTo: 18500 },
  { id: 'mg', name: 'Malka Ganj', gender: 'Boys', beds: 30, occupied: 22, rentFrom: 11500, rentTo: 16500 },
  { id: 'ol', name: 'Outram Lines', gender: 'Co-living', beds: 44, occupied: 38, rentFrom: 12000, rentTo: 20000 },
];

export const USERS: User[] = [
  { id: 'u-owner', name: 'Rakesh Gupta', role: 'Owner', properties: [] },
  { id: 'u-manager', name: 'Neha Arora', role: 'Manager', properties: [] },
  { id: 'u-caller-1', name: 'Pooja Verma', role: 'Calling staff', properties: ['Kamla Nagar', 'Shakti Nagar', 'Mukherjee Nagar', 'GTB Nagar'] },
  { id: 'u-caller-2', name: 'Arjun Singh', role: 'Calling staff', properties: ['Hudson Lane', 'Vijay Nagar', 'Malka Ganj', 'Outram Lines'] },
  { id: 'u-warden', name: 'Ramesh (Guard)', role: 'Warden', properties: ['Kamla Nagar'] },
];

const FIRST = ['Riya', 'Aman', 'Sneha', 'Karan', 'Ananya', 'Rohit', 'Ishita', 'Aditya', 'Priya', 'Vikram', 'Meera', 'Arnav',
  'Tanya', 'Siddharth', 'Kavya', 'Harsh', 'Nidhi', 'Yash', 'Simran', 'Dev', 'Aisha', 'Kunal', 'Pallavi', 'Rahul',
  'Shreya', 'Manav', 'Diya', 'Aryan', 'Sakshi', 'Varun'];
const LAST = ['Sharma', 'Verma', 'Kapoor', 'Mehta', 'Singh', 'Gupta', 'Jain', 'Agarwal', 'Malhotra', 'Bansal', 'Chopra',
  'Khanna', 'Saxena', 'Arora', 'Yadav', 'Mishra', 'Bhatia', 'Sethi'];
const COLLEGES = ['Hindu College', 'Ramjas College', 'SRCC', 'Hansraj College', 'Kirori Mal College', 'Miranda House',
  'St. Stephen\'s College', 'Daulat Ram College', 'Khalsa College', 'Delhi School of Economics'];
const WORKPLACES = ['Works in Civil Lines', 'Works at Connaught Place', 'Works in Gurugram (metro)', 'Coaching at Mukherjee Nagar'];

const CAMPAIGNS: Partial<Record<Source, { campaign: string; ads: string[] }[]>> = {
  'Meta Ads': [
    { campaign: 'Winter Intake · Girls PG', ads: ['Carousel · rooms', 'Reel · campus walk', 'Lead form · twin sharing'] },
    { campaign: 'Boys PG near North Campus', ads: ['Single image · Hudson Lane', 'Video · food tour'] },
  ],
  'Google Ads': [
    { campaign: 'PG near GTB Nagar metro', ads: ['Search · "pg near gtb nagar"', 'Lead form extension'] },
    { campaign: 'PG North Campus (brand)', ads: ['Search · brand', 'Performance Max'] },
  ],
};

// Weighted lead sources (paid ads and portals dominate)
const SOURCE_WEIGHTS: [Source, number][] = [
  ['Meta Ads', 26], ['Google Ads', 18], ['Website', 9], ['WhatsApp', 10], ['Walk-in', 8],
  ['99acres', 9], ['Housing', 6], ['NoBroker', 6], ['HexaHome', 3], ['Justdial', 3], ['Manual', 2],
];
const STAGE_WEIGHTS: [Stage, number][] = [
  ['New', 6], ['Contacted', 12], ['Qualified', 12], ['Visit scheduled', 10], ['Visited', 8],
  ['Booked', 7], ['Tenant', 5], ['Not reachable', 8], ['Lost', 9],
];
const LOST_REASONS = ['Budget too low', 'Found another PG', 'Wanted a different area', 'Plans changed', 'Not interested on call'];

function pick<T>(r: () => number, arr: readonly T[]): T { return arr[Math.floor(r() * arr.length)]; }
function weighted<T>(r: () => number, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) { if ((x -= w) < 0) return v; }
  return items[items.length - 1][0];
}

const NEXT_ACTION: Record<Stage, string> = {
  New: 'Auto WhatsApp + AI call',
  Contacted: 'Follow up on WhatsApp',
  Qualified: 'Offer a site visit',
  'Visit scheduled': 'Visit reminder 2 h before',
  Visited: 'Send booking link',
  Booked: 'Collect deposit and documents',
  Tenant: 'None',
  'Not reachable': 'Retry AI call',
  Lost: 'None',
};

export function seedLeads(now = Date.now()): Lead[] {
  const r = rng(20261211);
  const leads: Lead[] = [];
  const minute = 60_000, hour = 60 * minute, day = 24 * hour;

  for (let i = 0; i < 64; i++) {
    const name = `${pick(r, FIRST)} ${pick(r, LAST)}`;
    const source = weighted(r, SOURCE_WEIGHTS);
    // Newer leads are more likely to still be early in the funnel
    const ageDays = Math.pow(r(), 1.6) * 30;
    const createdAt = now - ageDays * day - r() * hour;
    let stage = weighted(r, STAGE_WEIGHTS);
    if (ageDays < 0.3 && r() < 0.6) stage = r() < 0.5 ? 'New' : 'Contacted';
    if (ageDays < 3 && (stage === 'Tenant' || stage === 'Booked')) stage = 'Visit scheduled';
    if (source === 'Walk-in' && ['New', 'Contacted', 'Qualified', 'Visit scheduled', 'Not reachable'].includes(stage)) stage = 'Visited';

    const property = pick(r, PROPERTIES).name;
    const stayFor: StayFor = weighted(r, [['Student', 6], ['Parent', 3], ['Working professional', 2]]);
    const camp = CAMPAIGNS[source];
    const c = camp ? pick(r, camp) : null;
    const owner = USERS.find(u => u.role === 'Calling staff' && u.properties.includes(property))!;
    const isOpen = !['Booked', 'Tenant', 'Lost'].includes(stage);
    // About 1 in 6 open leads is overdue, so the "needs attention" list has something to show
    const due = isOpen ? (r() < 0.17 ? now - (0.1 + r() * 2) * day : now + (0.1 + r() * 2.5) * day) : null;
    const ackSec = 8 + Math.floor(r() * 40);          // WhatsApp ack: seconds
    const callMin = 1 + Math.floor(r() * 8);          // first AI call: minutes
    const consented = source !== 'WhatsApp' || r() < 0.4;

    leads.push({
      id: `L${String(1001 + i)}`,
      name,
      phone: `+9198${String(10000000 + Math.floor(r() * 89999999)).slice(0, 8)}`,
      stayFor,
      college: stayFor === 'Working professional' ? pick(r, WORKPLACES) : pick(r, COLLEGES),
      budget: Math.round((10 + r() * 10) * 2) * 500,
      roomPref: weighted<RoomType>(r, [['Twin sharing', 5], ['Single', 3], ['Triple sharing', 2]]),
      moveIn: pick(r, ['Immediately', 'This month', '1 Jan', '15 Jan', '1 Feb', 'Next semester']),
      property: source === 'WhatsApp' && r() < 0.3 ? '' : property,
      source,
      sources: r() < 0.08 ? [source, 'WhatsApp'] : [source],
      campaign: c?.campaign ?? '',
      ad: c ? pick(r, c.ads) : '',
      stage,
      lostReason: stage === 'Lost' ? pick(r, LOST_REASONS) : undefined,
      ownerId: owner.id,
      nextAction: NEXT_ACTION[stage],
      nextActionDue: due ? new Date(due).toISOString() : null,
      createdAt: new Date(createdAt).toISOString(),
      updatedAt: new Date(Math.min(now, createdAt + r() * ageDays * day)).toISOString(),
      firstWhatsAppAt: consented ? new Date(createdAt + ackSec * 1000).toISOString() : null,
      firstCallAt: consented && source !== 'Walk-in' && stage !== 'New' ? new Date(createdAt + callMin * minute).toISOString() : null,
      consent: consented ? { at: new Date(createdAt).toISOString(), channel: source === 'Walk-in' ? 'qr' : source === 'WhatsApp' ? 'whatsapp' : ['99acres', 'Housing', 'NoBroker', 'HexaHome', 'Justdial'].includes(source) ? 'portal' : 'form', noticeVersion: 'v1.0' } : null,
      visitAt: stage === 'Visit scheduled' ? new Date(now + (0.5 + r() * 4) * day).toISOString() : null,
    });
  }
  return leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const WA_FIRST = ['Hi, is a room available near North Campus?', 'Hello, I saw your ad on Instagram. Rooms available?', 'Need PG for my daughter, DU admission'];
const HANDOVER_Q = ['Can my parents stay for 2 days when they visit?', 'Do you allow a refundable token for 3 days?'];

/** Past WhatsApp messages, AI calls and activity for the seeded leads. */
export function seedHistory(leads: Lead[], now = Date.now()) {
  const r = rng(77);
  const messages: Message[] = [], calls: Call[] = [], activities: Activity[] = [];
  const iso = (t: number) => new Date(Math.min(t, now - 1000)).toISOString();
  let n = 0;
  const act = (leadId: string, at: number, kind: Activity['kind'], text: string, by = 'Automation') =>
    activities.push({ id: `A${++n}`, leadId, at: iso(at), kind, text, by });
  const msg = (m: Omit<Message, 'id' | 'mode' | 'at'> & { at: number }) => messages.push({ ...m, id: `M${++n}`, mode: 'simulated', at: iso(m.at) });

  for (const l of leads) {
    const c = Date.parse(l.createdAt);
    const prop = PROPERTIES.find(p => p.name === l.property);
    act(l.id, c, 'created', `Enquiry from ${l.source}${l.campaign ? ` · ${l.campaign}` : ''}`, l.source === 'Manual' ? 'Pooja Verma' : 'System');
    if (l.source === 'WhatsApp') msg({ leadId: l.id, dir: 'in', by: 'lead', text: pick(r, WA_FIRST), at: c, status: 'received' });
    if (l.firstWhatsAppAt) {
      const t = Date.parse(l.firstWhatsAppAt);
      msg({ leadId: l.id, dir: 'out', by: 'automation', ...ackMessage(l, prop), at: t, status: 'read' });
      act(l.id, t, 'whatsapp', `WhatsApp acknowledgement sent in ${Math.round((t - c) / 1000)}s`);
      // Some leads asked a question that the AI answered, a few needed a person
      if (r() < 0.45) {
        const handover = r() < 0.18 && ['Contacted', 'Qualified', 'New'].includes(l.stage);
        const q = handover ? pick(r, HANDOVER_Q) : pick(r, ['What is the rent for twin sharing?', 'Food included?', 'Kitna door hai metro se?', 'Is there AC?']);
        msg({ leadId: l.id, dir: 'in', by: 'lead', text: q, at: t + 90_000, status: 'received' });
        const a = faqAnswer(q, l, prop);
        msg({ leadId: l.id, dir: 'out', by: 'ai', text: a?.text ?? 'Good question! Let me get our team to answer that. They\'ll reply here shortly 🙏', at: t + 95_000, status: 'read' });
        if (!a) { l.needsHuman = true; l.unread = 1; act(l.id, t + 95_000, 'handover', 'AI handed the chat to staff: question needs a person', 'AI assistant'); }
      }
    }
    if (l.firstCallAt) {
      const t = Date.parse(l.firstCallAt);
      const plan: SimPlan | 'qualified' = l.stage === 'Not reachable' ? 'no-answer' : l.stage === 'Lost' && l.lostReason === 'Not interested on call' ? 'refused'
        : l.stage === 'Contacted' ? 'callback' : l.stage === 'Qualified' ? 'qualified' : 'visit';
      const sp: SimPlan = plan === 'qualified' ? 'visit' : plan;
      const s = callScript(l, prop, sp, t);
      const answered = plan !== 'no-answer';
      const script = plan === 'qualified' ? s.script.slice(0, 7) : s.script;
      calls.push({
        id: `C${++n}`, leadId: l.id, attempt: 1, status: answered ? 'completed' : 'no-answer', mode: 'simulated', provider: null, by: 'Automation',
        createdAt: iso(t), startedAt: answered ? iso(t + 5000) : undefined, endedAt: iso(t + (answered ? s.duration * 1000 + 5000 : 9000)),
        duration: answered ? (plan === 'qualified' ? Math.round(s.duration * 0.6) : s.duration) : undefined,
        transcript: answered ? script : [],
        summary: plan === 'qualified' ? `${l.name.split(' ')[0]} shared budget and move-in date; wants to think before visiting.` : s.summary || undefined,
        extracted: plan === 'qualified' ? { 'Visit booked': 'no', Budget: String(l.budget ?? ''), 'Room type': l.roomPref, 'Move-in': l.moveIn } : s.extracted,
        outcome: plan === 'no-answer' ? 'no-answer' : plan,
      });
      act(l.id, t, 'call', 'AI agent calling');
      act(l.id, t + s.duration * 1000, 'call', answered ? `AI call ended · ${plan === 'visit' ? 'visit booked' : plan}` : 'AI call ended: no answer', 'AI voice agent');
    }
    if (l.stage !== 'New') act(l.id, Date.parse(l.updatedAt), 'stage', `Stage is now ${l.stage}${l.lostReason ? ` · ${l.lostReason}` : ''}`, 'Automation');
    if (l.stage === 'Visit scheduled' && l.visitAt) {
      const t = Date.parse(l.updatedAt);
      msg({ leadId: l.id, dir: 'out', by: 'automation', ...visitConfirmMessage(l, fmtWhen(l.visitAt)), at: t, status: 'read' });
      act(l.id, t, 'visit', `Site visit booked for ${fmtWhen(l.visitAt)}`, 'AI voice agent');
    }
  }
  return { messages, calls, activities };
}
