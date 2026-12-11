// Bolna execution webhook. Set it on the agent in Bolna (Analytics → Webhook URL) to
// https://<your-app>/api/webhooks/bolna?secret=<secret shown on the Integrations page>.
// Bolna posts the execution several times (call-disconnected, then completed). Polling also picks up results.
import { NextResponse } from 'next/server';
import { applyExecution, callForExecution, tick } from '@/lib/automation';
import { integrations } from '@/lib/integrations';
import type { BolnaExecution } from '@/lib/providers/bolna';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = integrations().bolna.webhookSecret;
  if (secret && new URL(req.url).searchParams.get('secret') !== secret) {
    return NextResponse.json({ error: 'Bad secret' }, { status: 403 });
  }
  const exec = (await req.json().catch(() => null)) as BolnaExecution | null;
  const call = exec ? callForExecution(exec) : undefined;
  if (exec && call) applyExecution(call, exec);
  await tick();
  return NextResponse.json({ ok: true, matched: !!call });
}
