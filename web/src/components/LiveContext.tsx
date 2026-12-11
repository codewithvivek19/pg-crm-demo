'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { FeedItem } from '@/lib/store';

type Counts = { attention: number; inbox: number; liveCalls: number; leads: number };
type LiveCall = { id: string; leadId: string; lead: string; status: string };
type Live = { feed: FeedItem[]; counts: Counts; live: LiveCall[]; now: number; refresh: () => void; openNewLead: () => void };

const Ctx = createContext<Live | null>(null);
export const useLive = () => useContext(Ctx)!;

/** Polls the automation feed. Each poll also advances due automation on the server. */
export function LiveProvider({ initial, openNewLead, children }: { initial: Counts; openNewLead: () => void; children: ReactNode }) {
  const [state, setState] = useState<Omit<Live, 'refresh' | 'openNewLead'>>({ feed: [], counts: initial, live: [], now: 0 });
  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/feed', { cache: 'no-store' });
      if (r.ok) setState(await r.json());
    } catch { /* offline: try again next tick */ }
  }, []);
  useEffect(() => {
    let alive = true;
    const loop = async () => { if (!alive) return; await refresh(); setTimeout(loop, document.hidden ? 8000 : 2500); };
    loop();
    return () => { alive = false; };
  }, [refresh]);
  return <Ctx.Provider value={{ ...state, refresh, openNewLead }}>{children}</Ctx.Provider>;
}
