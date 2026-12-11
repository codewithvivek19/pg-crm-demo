'use server';
import { redirect } from 'next/navigation';
import { createSession, demoUserFor, destroySession, getUser } from '@/lib/session';
import { ROLES, type Role } from '@/lib/types';

const home = (role: Role) => (role === 'Warden' ? '/guard' : '/');

export async function loginAsDemo(formData: FormData) {
  const role = String(formData.get('role') || 'Owner') as Role;
  if (!ROLES.includes(role)) throw new Error('Unknown role');
  await createSession(demoUserFor(role).id);
  redirect(home(role));
}

export async function switchRole(role: Role) {
  if (!(await getUser())) redirect('/login');
  if (!ROLES.includes(role)) throw new Error('Unknown role');
  await createSession(demoUserFor(role).id);
  redirect(home(role));
}

export async function logout() {
  await destroySession();
  redirect('/login');
}
