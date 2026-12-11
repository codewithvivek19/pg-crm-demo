import { NextResponse } from 'next/server';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { callsList, feed, navCounts } from '@/lib/store';
import { ACTIVE_CALL } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  await tick();
  const live = callsList(user).filter(c => ACTIVE_CALL.includes(c.status)).map(c => ({ id: c.id, leadId: c.leadId, lead: c.lead, status: c.status }));
  return NextResponse.json({ feed: feed(user), counts: navCounts(user), live, now: Date.now() });
}
