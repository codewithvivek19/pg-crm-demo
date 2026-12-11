// A call's recording, streamed through the CRM (so the Bolna key never reaches the browser).
import { db } from '@/lib/db';
import { getUser } from '@/lib/session';
import { canSee } from '@/lib/store';
import { streamRecording } from '@/lib/recording';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response('Sign in', { status: 401 });
  const { id } = await ctx.params;
  const call = db().calls.find(c => c.id === id);
  const lead = call && db().leads.find(l => l.id === call.leadId);
  if (!call?.recordingUrl || !lead || !canSee(user, lead)) return new Response('Not found', { status: 404 });
  return streamRecording(call.recordingUrl, req);
}
