'use client';
import { ACTIVE_CALL } from '@/lib/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LeadBundle } from '@/lib/store';

export type Bundle = LeadBundle & { now: number };
const ACTIVE: string[] = ACTIVE_CALL;

/** Keeps a lead's record fresh. Polls fast while automation is running, slowly otherwise. */
export function useLeadBundle(initial: Bundle) {
  const [b, setB] = useState(initial);
  const id = initial.lead.id;
  const fast = useRef(true);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/leads/${id}`, { cache: 'no-store' });
      if (!r.ok) return;
      const j: Bundle = await r.json();
      fast.current = j.pending.length > 0 || j.calls.some(c => ACTIVE.includes(c.status));
      setB(j);
    } catch { /* retry next tick */ }
  }, [id]);
  useEffect(() => {
    let alive = true, t: ReturnType<typeof setTimeout>;
    const loop = async () => { await load(); if (alive) t = setTimeout(loop, fast.current ? 900 : 4000); };
    t = setTimeout(loop, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [load]);
  return { b, reload: load };
}

/** A clock for countdowns and call timers. */
export function useNow(start: number, every = 500) {
  const [now, setNow] = useState(start);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), every); return () => clearInterval(i); }, [every]);
  return now;
}
