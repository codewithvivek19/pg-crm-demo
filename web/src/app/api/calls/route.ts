import { NextResponse } from 'next/server';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { callsList } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  await tick();
  return NextResponse.json({ calls: callsList(user), now: Date.now() });
}
