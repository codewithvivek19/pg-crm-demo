import { NextResponse } from 'next/server';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { leadBundle } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: RouteContext<'/api/leads/[id]'>) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  await tick();
  const b = leadBundle(user, (await ctx.params).id);
  return b ? NextResponse.json({ ...b, now: Date.now() }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
