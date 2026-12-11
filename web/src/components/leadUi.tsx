'use client';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { Source, Stage } from '@/lib/types';

const STAGE_STYLE: Record<Stage, string> = {
  New: 'bg-sky/70 text-[#0b4a78]',
  Contacted: 'bg-lilac-soft text-lilac-deep',
  Qualified: 'bg-lilac text-[#3b2a8f]',
  'Visit scheduled': 'bg-sun-soft text-[#7a5200]',
  Visited: 'bg-sun text-[#5c3d00]',
  Booked: 'bg-lime text-lime-deep',
  Tenant: 'bg-ink text-lime',
  'Not reachable': 'bg-coral-soft text-[#b3261e]',
  Lost: 'bg-soft text-muted',
};
export const STAGE_DOT: Record<Stage, string> = {
  New: '#5fb4f2', Contacted: '#9b87f5', Qualified: '#6e56cf', 'Visit scheduled': '#f2b53a', Visited: '#e39b00',
  Booked: '#9cc31f', Tenant: '#141414', 'Not reachable': '#ff6b57', Lost: '#b8b4ab',
};
export const StageTag = ({ stage, className }: { stage: Stage; className?: string }) => (
  <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', STAGE_STYLE[stage], className)}>{stage}</span>
);

export const SOURCE_COLOR: Partial<Record<Source, string>> = {
  'Meta Ads': '#1877f2', 'Google Ads': '#ea4335', WhatsApp: '#25d366', 'Walk-in': '#7b61ff', Website: '#141414',
  '99acres': '#0078db', Housing: '#6c2bd9', NoBroker: '#fd3752', HexaHome: '#00a39a', Justdial: '#ff7a00', Manual: '#8a8a8a',
};
export const SourceTag = ({ source, className }: { source: Source; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-white px-2.5 py-0.5 text-xs text-ink-2', className)}>
    <span className="size-1.5 rounded-full" style={{ background: SOURCE_COLOR[source] ?? '#8a8a8a' }} />
    {source}
  </span>
);

export const Chip = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/70 px-2.5 py-1 text-xs font-medium text-ink-2 backdrop-blur', className)}>{children}</span>
);

const AVATAR_BG = ['#d7f36a', '#d8cdfb', '#ffd668', '#bfe3ff', '#ffc9bd', '#c8f0d8', '#f5d0f0'];
export function Initials({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const init = ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-ink', className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: AVATAR_BG[h % AVATAR_BG.length] }}
    >
      {init}
    </span>
  );
}

export const money = (n: number | null | undefined) => (n ? '₹' + n.toLocaleString('en-IN') : '—');

export function relTime(iso: string, now = Date.now()) {
  const d = (Date.parse(iso) - now) / 1000, a = Math.abs(d);
  if (a < 45) return 'just now';
  const v = a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${Math.round(a / 3600)} h` : `${Math.round(a / 86400)} d`;
  return d < 0 ? `${v} ago` : `in ${v}`;
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export function Panel({ children, className, title, extra, icon }: { children: ReactNode; className?: string; title?: ReactNode; extra?: ReactNode; icon?: ReactNode }) {
  return (
    <section className={cn('rounded-[24px] border border-line/70 bg-white shadow-card', className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {icon && <span className="flex size-7 items-center justify-center rounded-full bg-soft text-[13px]">{icon}</span>}
            {title}
          </h3>
          {extra}
        </header>
      )}
      {children}
    </section>
  );
}
