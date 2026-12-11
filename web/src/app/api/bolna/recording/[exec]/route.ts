// Recording of any execution in the Bolna account (Integrations → call log). Owner/Manager only.
import { getUser } from '@/lib/session';
import { getExecution } from '@/lib/providers/bolna';
import { streamRecording } from '@/lib/recording';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ exec: string }> }) {
  const user = await getUser();
  if (!user || !['Owner', 'Manager'].includes(user.role)) return new Response('Not allowed', { status: 403 });
  const { exec } = await ctx.params;
  const e = await getExecution(exec).catch(() => null);
  const src = e?.telephony_data?.recording_url;
  if (!src) return new Response('No recording', { status: 404 });
  return streamRecording(src, req);
}
