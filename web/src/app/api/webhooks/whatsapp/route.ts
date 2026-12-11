// Meta WhatsApp Cloud API webhook: verification (GET), inbound messages and delivery statuses (POST).
// Callback URL: https://<your-app>/api/webhooks/whatsapp · Verify token: shown on the Integrations page
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { inbound, tick } from '@/lib/automation';
import { createLead } from '@/lib/store';
import { normalizePhone } from '@/lib/providers/config';
import { integrations } from '@/lib/integrations';
import { parseWebhook } from '@/lib/providers/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === integrations().whatsapp.meta.verifyToken) {
    return new Response(u.searchParams.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { messages, statuses } = parseWebhook(body);
  const order = ['queued', 'sent', 'delivered', 'read'];
  for (const s of statuses) {
    const m = db().messages.find(x => x.providerId === s.id);
    if (!m) continue;
    if (s.status === 'failed') {
      m.status = 'failed'; m.error = s.error ?? 'Failed';
      if (m.template === undefined && /24|window|re-engage/i.test(m.error)) m.error += ' (outside the 24-hour window: use a template)';
    }
    else if (order.indexOf(s.status) > order.indexOf(m.status)) m.status = s.status as typeof m.status;
  }
  for (const m of messages) {
    const phone = normalizePhone(m.from);
    if (!phone || db().messages.some(x => x.providerId === m.id)) continue;
    let lead = db().leads.find(l => l.phone === phone);
    // A new person messaging the number is a new lead (click-to-WhatsApp ads, QR)
    if (!lead) lead = createLead({ name: m.name || `WhatsApp ${phone.slice(-4)}`, phone, source: 'WhatsApp', consent: false, consentChannel: 'whatsapp' }, 'WhatsApp').lead;
    inbound(lead, m.text, 'live', m.id);
  }
  await tick();
  return NextResponse.json({ ok: true });
}
