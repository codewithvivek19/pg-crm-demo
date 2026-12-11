// OpenWA: self-hosted, open-source WhatsApp Web gateway (what the first version of this CRM used).
// Link a normal WhatsApp number by scanning a QR code. Free text at any time, no templates.
// Unofficial: fine for demos and pilots; use the Meta Cloud API for production volume.
import 'server-only';
import { integrations, saveIntegrations } from '../integrations';

const cfg = () => integrations().whatsapp.openwa;
const base = () => cfg().url.replace(/\/$/, '');

async function owa(path: string, init: RequestInit = {}) {
  let r: Response;
  try {
    r = await fetch(`${base()}/api${path}`, {
      ...init, cache: 'no-store', signal: AbortSignal.timeout(12_000),
      headers: { 'X-API-Key': cfg().apiKey, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new Error(`Can't reach OpenWA at ${base()}. Is it running and reachable from this server?`);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error([].concat(j?.message || j?.error || `OpenWA HTTP ${r.status}`).join('; '));
  return j;
}

async function sessionId(create = false): Promise<string> {
  const c = cfg();
  if (c.sessionId) return c.sessionId;
  const list = await owa(`/sessions?name=${encodeURIComponent(c.sessionName)}`);
  const found = (Array.isArray(list) ? list : list.data ?? [])[0];
  if (found?.id) { saveIntegrations({ whatsapp: { openwa: { sessionId: found.id } } }); return found.id; }
  if (!create) throw new Error('No WhatsApp session yet: press Connect and scan the QR code.');
  const made = await owa('/sessions', { method: 'POST', body: JSON.stringify({ name: c.sessionName }) });
  saveIntegrations({ whatsapp: { openwa: { sessionId: made.id } } });
  return made.id;
}

export interface OwaStatus { status: string; phone?: string | null; qr?: string; error?: string; webhook?: string }

export async function status(): Promise<OwaStatus> {
  try {
    const id = await sessionId();
    const s = await owa(`/sessions/${encodeURIComponent(id)}`);
    const out: OwaStatus = { status: String(s.status ?? 'unknown'), phone: s.phone ?? null };
    if (out.status === 'qr_ready') {
      try { out.qr = (await owa(`/sessions/${encodeURIComponent(id)}/qr`)).qrCode; } catch { /* not ready yet */ }
    }
    if (out.status === 'ready') out.webhook = await registerWebhook(id).catch(e => `failed: ${(e as Error).message}`);
    return out;
  } catch (e) {
    const msg = (e as Error).message;
    return { status: /No WhatsApp session/.test(msg) ? 'none' : 'error', error: msg };
  }
}

export async function connect() {
  const id = await sessionId(true);
  const s = await owa(`/sessions/${encodeURIComponent(id)}`);
  if (!['ready', 'qr_ready', 'initializing', 'authenticating'].includes(s.status)) {
    await owa(`/sessions/${encodeURIComponent(id)}/start`, { method: 'POST' });
  }
  return status();
}

export async function disconnect() {
  const id = await sessionId();
  await owa(`/sessions/${encodeURIComponent(id)}/stop`, { method: 'POST' }).catch(() => owa(`/sessions/${encodeURIComponent(id)}/logout`, { method: 'POST' }));
  return status();
}

export const webhookTarget = () => {
  const c = cfg();
  return c.publicUrl ? `${c.publicUrl.replace(/\/$/, '')}/api/webhooks/openwa?token=${c.webhookToken}` : '';
};

const registered = new Set<string>();
async function registerWebhook(id: string) {
  const target = webhookTarget();
  if (!target) return 'not set: add the CRM’s public URL to receive replies';
  if (registered.has(target)) return 'registered';
  const path = `/sessions/${encodeURIComponent(id)}/webhooks`;
  const list = await owa(path).catch(() => []);
  const hooks = (Array.isArray(list) ? list : list.data ?? list.items ?? []) as { url: string }[];
  if (!hooks.some(h => h.url === target)) await owa(path, { method: 'POST', body: JSON.stringify({ url: target, events: ['message.received'] }) });
  registered.add(target);
  return 'registered';
}

export async function sendText(phone: string, text: string, chatId?: string) {
  try {
    const id = await sessionId();
    const j = await owa(`/sessions/${encodeURIComponent(id)}/messages/send-text`, {
      method: 'POST', body: JSON.stringify({ chatId: chatId || `${phone.replace(/\D/g, '')}@c.us`, text }),
    });
    return { ok: true as const, id: (j?.messageId ?? j?.id ?? null) as string | null };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}

/** OpenWA webhook (event message.received) → an inbound message, or null to ignore. */
export function parseWebhook(payload: unknown) {
  const p = payload as { event?: string; data?: Record<string, unknown> };
  if (p?.event !== 'message.received') return null;
  const d = p.data ?? {};
  if (d.fromMe || d.isGroup) return null;
  const from = String(d.senderPhone || (String(d.from ?? '').endsWith('@c.us') ? String(d.from).split('@')[0] : ''));
  const contact = (d.contact ?? {}) as Record<string, string>;
  return {
    from, chatId: String(d.from ?? ''), id: String(d.id ?? d.messageId ?? ''),
    text: String(d.body || (d.media ? '[photo / file]' : '[message]')),
    name: contact.pushName || contact.pushname || contact.name || String(d.notifyName ?? d.pushName ?? ''),
  };
}
