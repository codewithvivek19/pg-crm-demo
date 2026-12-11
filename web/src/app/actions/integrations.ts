'use server';
// Integrations page: save keys, test connections, link WhatsApp (OpenWA), run a live test.
import { getUser } from '@/lib/session';
import { integrations, saveIntegrations, type DeepPartial, type IntegrationConfig } from '@/lib/integrations';
import { integrationView } from '@/lib/integrationsView';
import { normalizePhone, waProvider } from '@/lib/providers/config';
import * as wa from '@/lib/providers/whatsapp';
import * as owa from '@/lib/providers/openwa';
import * as bolna from '@/lib/providers/bolna';
import { createLead } from '@/lib/store';
import { tick } from '@/lib/automation';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
async function admin() {
  const u = await getUser();
  if (!u || !['Owner', 'Manager'].includes(u.role)) throw new Error('Only the owner or manager can change integrations');
  return u;
}
async function guard<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try { await admin(); return { ok: true, ...(await fn()) }; }
  catch (e) { return { ok: false, error: (e as Error).message }; }
}

const SECRET = new Set(['token', 'apiKey']);
/** Drop blank secrets (blank = keep the saved one) and trim strings. */
function clean(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = clean(v as Record<string, unknown>);
    else if (typeof v === 'string') { const t = v.trim(); if (!(SECRET.has(k) && !t)) out[k] = t; }
    else out[k] = v;
  }
  return out;
}

export async function saveIntegrationsAction(patch: DeepPartial<IntegrationConfig>) {
  return guard(async () => {
    const p = clean(patch as Record<string, unknown>) as DeepPartial<IntegrationConfig>;
    if (p.demoPhones) p.demoPhones = Array.from(new Set(p.demoPhones.map(normalizePhone).filter(Boolean)));
    if (p.bolna?.agentId && !/^[0-9a-f-]{36}$/i.test(p.bolna.agentId)) throw new Error('Bolna agent ID should be the long ID from the agent page, like 123e4567-e89b-…');
    if (p.bolna?.fromNumber && !normalizePhone(p.bolna.fromNumber)) throw new Error('Caller number should be in +91… format');
    if (p.bolna?.fromNumber) p.bolna.fromNumber = normalizePhone(p.bolna.fromNumber);
    saveIntegrations(p);
    return { view: integrationView() };
  });
}

export async function clearSecretAction(which: 'meta' | 'openwa' | 'bolna') {
  return guard(async () => {
    if (which === 'meta') saveIntegrations({ whatsapp: { meta: { token: '' } } });
    if (which === 'openwa') saveIntegrations({ whatsapp: { openwa: { apiKey: '', sessionId: '' } } });
    if (which === 'bolna') saveIntegrations({ bolna: { apiKey: '' } });
    return { view: integrationView() };
  });
}

export async function testWhatsAppAction() {
  return guard(async () => {
    const w = integrations().whatsapp;
    if (w.provider === 'meta') {
      if (!w.meta.token || !w.meta.phoneNumberId) throw new Error('Add the access token and phone number ID first');
      const info = await wa.check();
      const templates = await wa.templates().catch(e => { throw new Error(`Number OK, but templates failed: ${(e as Error).message}`); });
      return { meta: info, templates };
    }
    if (w.provider === 'openwa') {
      if (!w.openwa.apiKey) throw new Error('Add the OpenWA API key first');
      return { openwa: await owa.status() };
    }
    throw new Error('Choose Meta Cloud API or OpenWA first');
  });
}

export async function openwaConnectAction() { return guard(async () => ({ openwa: await owa.connect() })); }
export async function openwaStatusAction() { return guard(async () => ({ openwa: await owa.status() })); }
export async function openwaDisconnectAction() { return guard(async () => ({ openwa: await owa.disconnect() })); }

/** Send one WhatsApp to a number (Meta: the acknowledgement template; OpenWA: a text). */
export async function sendTestWhatsAppAction(phone: string) {
  return guard(async () => {
    const to = normalizePhone(phone);
    if (!to) throw new Error('Enter a valid mobile number');
    const p = waProvider();
    if (p === 'off') throw new Error('WhatsApp is not connected yet');
    const r = p === 'meta' ? await wa.sendTemplate(to) : await owa.sendText(to, 'Hi 👋 This is a test message from the North Campus Stays CRM. WhatsApp is connected.');
    if (!r.ok) throw new Error(r.error);
    return { id: r.id ?? '' };
  });
}

export async function testBolnaAction() {
  return guard(async () => {
    const b = integrations().bolna;
    if (!b.apiKey) throw new Error('Add the Bolna API key first');
    const [account, agents, numbers] = await Promise.all([
      bolna.me(),
      bolna.listAgents().catch(() => [] as bolna.BolnaAgent[]),
      bolna.listNumbers().catch(() => [] as bolna.BolnaNumber[]),
    ]);
    const agent = b.agentId ? agents.find(a => a.id === b.agentId) ?? (await bolna.getAgent(b.agentId).catch(() => null)) : null;
    const prompt = agent?.agent_prompts ? Object.values(agent.agent_prompts)[0]?.system_prompt ?? '' : '';
    return {
      account: { name: account.name ?? '', wallet: account.wallet ?? null, concurrency: account.concurrency ?? null },
      agents: (Array.isArray(agents) ? agents : []).map(a => ({ id: a.id, name: a.agent_name ?? a.id, status: a.agent_status ?? '', summary: a.call_summary_enabled ?? null })),
      numbers: (Array.isArray(numbers) ? numbers : []).map(n => ({ phone: n.phone_number, provider: n.telephony_provider ?? '', agentId: n.agent_id ?? null })),
      agent: agent ? {
        name: agent.agent_name ?? '', summary: agent.call_summary_enabled ?? null, welcome: agent.agent_config?.agent_welcome_message ?? '',
        promptVars: Array.from(new Set((prompt.match(/\{\{?\s*(\w+)\s*\}?\}/g) ?? []).map(v => v.replace(/[{}\s]/g, '')))),
      } : null,
    };
  });
}

/** Recent calls from the Bolna account (any source: CRM, dashboard, batches). */
export async function bolnaCallLogAction() {
  return guard(async () => {
    const b = integrations().bolna;
    if (!b.apiKey || !b.agentId) throw new Error('Add the Bolna API key and agent first');
    const r = await bolna.listExecutions(b.agentId, 7);
    return {
      total: r.total ?? (r.data ?? []).length,
      calls: (r.data ?? []).map(e => {
        const m = bolna.mapExecution(e);
        return { id: String(e.id ?? ''), at: e.created_at ?? '', to: e.user_number ?? e.telephony_data?.to_number ?? '', status: String(e.status ?? ''), duration: m.duration ?? 0, summary: m.summary ?? '', cost: m.cost ?? null, recording: m.recordingUrl ?? '', batch: e.batch_id ?? '' };
      }),
    };
  });
}

/** Full live test: create a lead for this number (WhatsApp + AI call). Adds it to the demo list. */
export async function runLiveTestAction(input: { name: string; phone: string; property?: string }) {
  return guard(async () => {
    const u = await admin();
    const phone = normalizePhone(input.phone);
    if (!phone) throw new Error('Enter a valid mobile number');
    const c = integrations();
    if (c.liveFor === 'demo' && !c.demoPhones.map(normalizePhone).includes(phone)) saveIntegrations({ demoPhones: [...c.demoPhones, phone] });
    const { lead } = createLead({
      name: input.name.trim() || 'Live test', phone, source: 'Manual', property: input.property || 'Kamla Nagar',
      stayFor: 'Student', roomPref: 'Twin sharing', budget: 15000, moveIn: 'This month', consent: true,
    }, u.name);
    await tick();
    return { id: lead.id };
  });
}
