'use server';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/session';
import { logWalkIn } from '@/lib/store';

export async function logVisitor(input: { name: string; phone: string; visitingFor: string; consent: boolean }) {
  const user = await getUser();
  if (!user || !['Warden', 'Owner', 'Manager'].includes(user.role)) return { ok: false as const, error: 'Not allowed' };
  try {
    const { lead, merged } = logWalkIn(user, input);
    revalidatePath('/');
    revalidatePath('/leads');
    return { ok: true as const, merged, name: lead.name, property: lead.property };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}
