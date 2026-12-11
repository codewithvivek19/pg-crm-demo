// Demo login: a signed cookie that says which demo user and role is "logged in".
// No passwords are checked against a real identity provider; this is a demo environment.
import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { USERS } from './seed';
import type { Role, User } from './types';

export const SESSION_COOKIE = 'pgcrm_session';
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET || 'demo-only-secret-change-me-in-vercel-env');

export async function createSession(userId: string) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 12 * 3600,
  });
}

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return USERS.find(u => u.id === payload.uid) ?? null;
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export const demoUserFor = (role: Role) => USERS.find(u => u.role === role)!;
