// OpenWA webhook (message.received). Registered automatically on OpenWA once WhatsApp is linked.
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { inbound, tick } from '@/lib/automation';
import { createLead } from '@/lib/store';
import { integrations } from '@/lib/integrations';
import { normalizePhone } from '@/lib/providers/config';
import { parseWebhook } from '@/lib/providers/openwa';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (new URL(req.url).searchParams.get('token') !== integrations().whatsapp.openwa.webhookToken) {
    return NextResponse.json({ error: 'Bad token' }, { status: 401 });
  }
  const m = parseWebhook(await req.json().catch(() => null));
  const phone = m ? normalizePhone(m.from) : '';
  if (m && phone && !(m.id && db().messages.some(x => x.providerId === m.id))) {
    let lead = db().leads.find(l => l.phone === phone);
    if (!lead) lead = createLead({ name: m.name || `WhatsApp ${phone.slice(-4)}`, phone, source: 'WhatsApp', consent: false, consentChannel: 'whatsapp' }, 'WhatsApp').lead;
    if (m.chatId && !m.chatId.endsWith('@c.us')) lead.waChatId = m.chatId;
    inbound(lead, m.text, 'live', m.id || undefined);
  }
  await tick();
  return NextResponse.json({ ok: true });
}
