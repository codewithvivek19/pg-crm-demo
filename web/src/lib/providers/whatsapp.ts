// WhatsApp Business Cloud API (Meta). Official API, as the SOW requires.
import 'server-only';
import { integrations } from '../integrations';
import { waBase } from './config';

type SendResult = { ok: true; id: string | null } | { ok: false; error: string };
const cfg = () => integrations().whatsapp.meta;

async function graph(path: string, init: RequestInit = {}) {
  const c = cfg();
  const r = await fetch(`${waBase()}/${c.version}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(12_000), cache: 'no-store',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.error_user_msg || j?.error?.message || `HTTP ${r.status}`);
  return j;
}

async function post(payload: Record<string, unknown>): Promise<SendResult> {
  try {
    const j = await graph(`${cfg().phoneNumberId}/messages`, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }) });
    return { ok: true, id: j?.messages?.[0]?.id ?? null };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Business-initiated messages must be approved templates (outside the 24-hour window). */
export function sendTemplate(to: string, params: string[] = [], name?: string, lang?: string) {
  const c = cfg();
  const template: Record<string, unknown> = { name: name || c.ackTemplate, language: { code: lang || c.ackLang } };
  if (params.length) template.components = [{ type: 'body', parameters: params.map(text => ({ type: 'text', text: text || '-' })) }];
  return post({ to: to.replace(/\D/g, ''), type: 'template', template });
}

/** Free text: allowed within 24 hours of the lead's last message. */
export function sendText(to: string, body: string) {
  return post({ to: to.replace(/\D/g, ''), type: 'text', text: { body, preview_url: true } });
}

export const ackParamFields = () => cfg().ackParams.split(',').map(s => s.trim()).filter(Boolean);

/** Check the token and phone number id: returns the business number and its name. */
export async function check() {
  const j = await graph(`${cfg().phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,messaging_limit_tier`);
  return {
    number: String(j.display_phone_number ?? ''), name: String(j.verified_name ?? ''),
    quality: String(j.quality_rating ?? ''), verification: String(j.code_verification_status ?? ''), tier: String(j.messaging_limit_tier ?? ''),
  };
}

/** Approved templates (needs the WhatsApp Business Account id). */
export async function templates() {
  const c = cfg();
  if (!c.wabaId) return [];
  const j = await graph(`${c.wabaId}/message_templates?fields=name,status,language,category,components&limit=100`);
  return ((j.data ?? []) as { name: string; status: string; language: string; category: string; components?: { type: string; text?: string }[] }[])
    .map(t => ({ name: t.name, status: t.status, language: t.language, category: t.category, body: t.components?.find(x => x.type === 'BODY')?.text ?? '' }));
}

export interface InboundMessage { from: string; name: string; text: string; id: string; at: string }
export interface StatusUpdate { id: string; status: string; error?: string }

/** Parse a Meta webhook body into inbound messages and delivery statuses. */
export function parseWebhook(body: unknown): { messages: InboundMessage[]; statuses: StatusUpdate[] } {
  const messages: InboundMessage[] = [], statuses: StatusUpdate[] = [];
  const entries = (body as { entry?: unknown[] })?.entry ?? [];
  for (const e of entries as { changes?: { value?: Record<string, unknown> }[] }[]) {
    for (const ch of e.changes ?? []) {
      const v = ch.value ?? {};
      const contacts = (v.contacts as { wa_id: string; profile?: { name?: string } }[]) ?? [];
      for (const m of (v.messages as Record<string, unknown>[]) ?? []) {
        const from = String(m.from ?? '');
        const text = (m.text as { body?: string })?.body ?? (m.button as { text?: string })?.text
          ?? (m.interactive as { button_reply?: { title?: string } })?.button_reply?.title
          ?? ((m.image || m.document || m.audio || m.video) ? `[${m.type}]` : `[${m.type ?? 'message'}]`);
        messages.push({
          from, text, id: String(m.id ?? ''),
          name: contacts.find(c => c.wa_id === from)?.profile?.name ?? '',
          at: m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString(),
        });
      }
      for (const s of (v.statuses as Record<string, unknown>[]) ?? []) {
        const err = (s.errors as { title?: string; message?: string; error_data?: { details?: string } }[])?.[0];
        statuses.push({ id: String(s.id ?? ''), status: String(s.status ?? ''), error: err ? (err.error_data?.details || err.message || err.title) : undefined });
      }
    }
  }
  return { messages, statuses };
}
