'use client';
// Sprinklr-style care desk: queues → case list with reply timers → conversation → customer 360.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { App, Button, Input, Select, Spin, Tooltip } from 'antd';
import {
  SearchOutlined, CustomerServiceOutlined, ArrowRightOutlined, WhatsAppOutlined, InboxOutlined, UserOutlined, TeamOutlined,
  ClockCircleOutlined, CheckCircleOutlined, FireOutlined, HourglassOutlined, CheckOutlined, RobotOutlined, PhoneOutlined, SoundOutlined,
  TagOutlined, SafetyCertificateOutlined,
} from '@ant-design/icons';
import { AnimatePresence, motion } from 'motion/react';
import type { conversations as Conversations } from '@/lib/store';
import type { CaseStatus, Priority } from '@/lib/types';
import { cn } from '@/lib/cn';
import { PageHeader } from './AppShell';
import { Initials, StageTag, money, relTime } from './leadUi';
import WhatsAppChat from './lead/WhatsAppChat';
import type { Bundle } from './lead/useLeadBundle';
import { useNow } from './lead/useLeadBundle';
import { markReadAction, updateCaseAction } from '@/app/actions/leads';
import { OUTCOME } from './lead/CallPanel';

type Conv = ReturnType<typeof Conversations>[number];
type Agent = { id: string; name: string };
type Queue = 'mine' | 'unassigned' | 'open' | 'handover' | 'breach' | 'pending' | 'resolved' | 'all';

const PRIORITY: Record<Priority, { label: string; bar: string; chip: string }> = {
  urgent: { label: 'Urgent', bar: 'bg-coral', chip: 'bg-coral-soft text-[#b3261e]' },
  high: { label: 'High', bar: 'bg-sun', chip: 'bg-sun-soft text-[#7a5200]' },
  normal: { label: 'Normal', bar: 'bg-lilac', chip: 'bg-lilac-soft text-lilac-deep' },
  low: { label: 'Low', bar: 'bg-line', chip: 'bg-soft text-muted' },
};
const STATUS: Record<CaseStatus, { label: string; chip: string }> = {
  open: { label: 'Open', chip: 'bg-ink text-lime' },
  pending: { label: 'Waiting on customer', chip: 'bg-sky/60 text-[#0b4a7a]' },
  resolved: { label: 'Resolved', chip: 'bg-lime-soft text-lime-deep' },
};

/** Minutes left before the reply target is missed (negative = breached). */
const slaLeft = (c: Conv, now: number, slaMin: number) =>
  c.case.awaitingSince && c.case.status !== 'resolved' ? slaMin - (now - Date.parse(c.case.awaitingSince)) / 60_000 : null;

function Sla({ left }: { left: number | null }) {
  if (left == null) return null;
  const breached = left < 0;
  const txt = breached ? `${fmtMin(-left)} over` : `${fmtMin(left)} left`;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-1.5 py-[1px] text-[10.5px] font-semibold tabular',
      breached ? 'bg-coral text-white' : left < 5 ? 'bg-sun text-ink' : 'bg-lime-soft text-lime-deep')}>
      <ClockCircleOutlined /> {txt}
    </span>
  );
}
const fmtMin = (m: number) => (m < 60 ? `${Math.max(1, Math.round(m))}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`);

function Pane({ id, agents, onCaseChange }: { id: string; agents: Agent[]; onCaseChange: () => void }) {
  const [b, setB] = useState<Bundle | null>(null);
  const now = useNow(0, 1000);
  const { message } = App.useApp();
  useEffect(() => {
    let alive = true, t: ReturnType<typeof setTimeout>;
    const load = async () => {
      try { const r = await fetch(`/api/leads/${id}`, { cache: 'no-store' }); if (r.ok && alive) setB(await r.json()); } catch { /* retry */ }
      if (alive) t = setTimeout(load, 1500);
    };
    load();
    markReadAction(id);
    return () => { alive = false; clearTimeout(t); };
  }, [id]);
  if (!b || b.lead.id !== id) return <div className="flex flex-1 items-center justify-center"><Spin /></div>;

  const reload = async () => { const r = await fetch(`/api/leads/${id}`, { cache: 'no-store' }); if (r.ok) setB(await r.json()); onCaseChange(); };
  const update = async (patch: Parameters<typeof updateCaseAction>[1], ok?: string) => {
    const r = await updateCaseAction(id, patch);
    if (!r.ok) message.error(r.error); else { if (ok) message.success(ok); reload(); }
  };
  const l = b.lead;
  const c = l.case ?? { status: 'open' as CaseStatus, priority: 'normal' as Priority, tags: [], openedAt: l.createdAt };
  const typing = b.pending.some(p => ['bot_reply', 'wa_ack', 'visit_confirm'].includes(p.kind) && p.runAt - now < 2500);
  const notes = b.activities.filter(a => a.kind === 'note');
  const call = b.calls.find(x => x.status !== 'blocked');
  const firstReply = b.messages.find(m => m.dir === 'out' && (m.by === 'staff' || m.by === 'ai'));

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-line px-5 py-3">
          <div className="flex items-center gap-3">
            <Initials name={l.name} size={38} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[15px] font-semibold">{l.name}</span>
                <span className="rounded-md bg-soft px-1.5 font-mono text-[11px] text-muted">{b.caseNo}</span>
              </div>
              <div className="text-xs text-muted tabular">{l.phone} · {b.live.whatsapp ? `live via ${b.live.via === 'openwa' ? 'OpenWA' : 'Meta'}` : 'simulated WhatsApp'}</div>
            </div>
            {c.status !== 'resolved'
              ? <Button type="primary" icon={<CheckOutlined />} onClick={() => update({ status: 'resolved' }, `${b.caseNo} resolved`)}>Resolve</Button>
              : <Button onClick={() => update({ status: 'open' }, 'Case reopened')}>Reopen</Button>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Select size="small" variant="filled" className="w-[170px]" value={c.status} onChange={v => update({ status: v })}
              options={(Object.keys(STATUS) as CaseStatus[]).map(k => ({ value: k, label: STATUS[k].label }))} />
            <Select size="small" variant="filled" className="w-[120px]" value={c.priority} onChange={v => update({ priority: v })}
              options={(Object.keys(PRIORITY) as Priority[]).map(k => ({ value: k, label: <span className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', PRIORITY[k].bar)} />{PRIORITY[k].label}</span> }))} />
            <Select size="small" variant="filled" className="w-[160px]" value={c.assigneeId ?? '__none'} onChange={v => update({ assigneeId: v === '__none' ? undefined : v })}
              options={[{ value: '__none', label: 'Unassigned' }, ...agents.map(a => ({ value: a.id, label: a.name }))]} />
            <Select size="small" variant="filled" mode="tags" className="min-w-[180px] flex-1" value={c.tags} placeholder="Add tags" suffix={<TagOutlined />}
              onChange={v => update({ tags: v })} options={['pricing', 'food', 'visit', 'parent', 'location', 'ac-room', 'complaint', 'vip'].map(t => ({ value: t, label: t }))} />
          </div>
        </div>
        <WhatsAppChat lead={l} messages={b.messages} notes={notes} quickReplies typing={typing} live={b.live.whatsapp} via={b.live.via} onChange={reload} className="min-h-0 flex-1" />
      </div>

      <aside className="scroll-thin hidden w-[290px] shrink-0 space-y-3 overflow-y-auto border-l border-line bg-panel p-4 2xl:block">
        <div className="rounded-[20px] bg-lilac-soft p-4">
          <div className="flex items-center justify-between"><span className="text-[12px] font-semibold uppercase tracking-wide text-lilac-deep">Customer</span><StageTag stage={l.stage} /></div>
          <div className="mt-2 font-display text-[26px] leading-tight">{l.name}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
            <div><div className="text-muted">Property</div><div className="font-medium">{l.property || '—'}</div></div>
            <div><div className="text-muted">Budget</div><div className="font-medium">{money(l.budget)}</div></div>
            <div><div className="text-muted">Room</div><div className="font-medium">{l.roomPref}</div></div>
            <div><div className="text-muted">Move-in</div><div className="font-medium">{l.moveIn}</div></div>
            <div><div className="text-muted">Source</div><div className="font-medium">{l.source}</div></div>
            <div><div className="text-muted">For</div><div className="font-medium">{l.stayFor}</div></div>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[12px] text-muted"><SafetyCertificateOutlined /> {l.optedOut ? 'Opted out' : l.consent ? `Consent via ${l.consent.channel}` : 'No calling consent'}</div>
          <Link href={`/leads/${l.id}`} className="mt-3 flex items-center justify-center gap-1.5 rounded-full bg-ink py-2 text-[13px] font-medium text-white hover:text-lime">Open full record <ArrowRightOutlined /></Link>
        </div>

        <div className="rounded-[20px] border border-line/70 bg-white p-4 text-[12.5px]">
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Case {b.caseNo}</div>
          <div className="flex justify-between py-0.5"><span className="text-muted">Status</span><span className={cn('rounded-full px-2 text-[11px] font-semibold', STATUS[c.status].chip)}>{STATUS[c.status].label}</span></div>
          <div className="flex justify-between py-0.5"><span className="text-muted">Opened</span><span>{relTime(c.openedAt, now)}</span></div>
          <div className="flex justify-between py-0.5"><span className="text-muted">First reply</span><span>{firstReply ? `${fmtMin(Math.max(0, (Date.parse(firstReply.at) - Date.parse(b.messages[0]?.at ?? firstReply.at)) / 60_000))} after` : '—'}</span></div>
          <div className="flex justify-between py-0.5"><span className="text-muted">Messages</span><span>{b.messages.length}</span></div>
          <div className="flex justify-between py-0.5"><span className="text-muted">AI replies</span><span>{b.messages.filter(m => m.by === 'ai').length}</span></div>
          {c.resolvedAt && <div className="flex justify-between py-0.5"><span className="text-muted">Resolved</span><span>{relTime(c.resolvedAt, now)}</span></div>}
        </div>

        {call && (
          <div className="rounded-[20px] bg-ink p-4 text-white">
            <div className="flex items-center justify-between text-[12px] text-white/60"><span><PhoneOutlined /> Last AI call</span>{call.outcome && <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', OUTCOME[call.outcome].cls)}>{OUTCOME[call.outcome].label}</span>}</div>
            <p className="mt-2 text-[13px] leading-snug text-white/90">{call.summary || call.note || call.error || 'No summary'}</p>
            {call.recordingUrl && (
              <div className="mt-2">
                <div className="mb-1 text-[11px] text-white/50"><SoundOutlined /> Recording</div>
                <audio controls preload="none" className="h-8 w-full" src={call.mode === 'live' ? `/api/calls/${call.id}/recording` : call.recordingUrl} />
              </div>
            )}
          </div>
        )}

        <div className="rounded-[20px] border border-line/70 bg-white p-4">
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Recent activity</div>
          <ol className="space-y-2">
            {b.activities.slice(0, 6).map(a => (
              <li key={a.id} className="flex gap-2 text-[12px]"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ink/40" /><span><span className="text-ink-2">{a.text}</span><span className="block text-faint">{relTime(a.at, now)} · {a.by}</span></span></li>
            ))}
          </ol>
        </div>
      </aside>
    </>
  );
}

export default function Inbox({ initial, initialId, agents, me, slaMin, now: start }: { initial: Conv[]; initialId?: string; agents: Agent[]; me: string; slaMin: number; now: number }) {
  const [list, setList] = useState(initial);
  const now = useNow(start, 5000);
  const [queue, setQueue] = useState<Queue>('open');
  const [sel, setSel] = useState<string | undefined>(initialId ?? initial.find(c => c.needsHuman)?.id ?? initial[0]?.id);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<'sla' | 'new'>('sla');

  const load = async () => {
    try { const r = await fetch('/api/inbox', { cache: 'no-store' }); if (r.ok) setList((await r.json()).conversations); } catch { /* retry */ }
  };
  useEffect(() => {
    let alive = true, t: ReturnType<typeof setTimeout>;
    const loop = async () => { await load(); if (alive) t = setTimeout(loop, 3000); };
    t = setTimeout(loop, 1500);
    return () => { alive = false; clearTimeout(t); };
  }, []);

  const inQueue = (c: Conv, k: Queue) => {
    const s = c.case.status;
    switch (k) {
      case 'mine': return s !== 'resolved' && c.case.assigneeId === me;
      case 'unassigned': return s !== 'resolved' && !c.case.assigneeId;
      case 'open': return s === 'open';
      case 'handover': return s !== 'resolved' && c.needsHuman;
      case 'breach': return (slaLeft(c, now, slaMin) ?? 1) < 0;
      case 'pending': return s === 'pending';
      case 'resolved': return s === 'resolved';
      default: return true;
    }
  };
  const QUEUES: { k: Queue; label: string; icon: React.ReactNode }[] = [
    { k: 'mine', label: 'My cases', icon: <UserOutlined /> },
    { k: 'unassigned', label: 'Unassigned', icon: <TeamOutlined /> },
    { k: 'open', label: 'All open', icon: <InboxOutlined /> },
    { k: 'handover', label: 'AI handed over', icon: <CustomerServiceOutlined /> },
    { k: 'breach', label: 'Reply overdue', icon: <FireOutlined /> },
    { k: 'pending', label: 'Waiting on customer', icon: <HourglassOutlined /> },
    { k: 'resolved', label: 'Resolved', icon: <CheckCircleOutlined /> },
  ];
  const tags = useMemo(() => {
    const m = new Map<string, number>();
    list.filter(c => c.case.status !== 'resolved').forEach(c => c.case.tags.forEach(t => m.set(t, (m.get(t) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [list]);

  const shown = useMemo(() => {
    const rows = list.filter(c => inQueue(c, queue) && (!tag || c.case.tags.includes(tag)) &&
      (!q || `${c.name} ${c.phone} ${c.property} ${c.caseNo} ${c.last}`.toLowerCase().includes(q.toLowerCase())));
    const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
    return rows.sort((a, b) => sort === 'new' ? b.at.localeCompare(a.at)
      : ((slaLeft(a, now, slaMin) ?? 1e9) - (slaLeft(b, now, slaMin) ?? 1e9)) || rank[a.case.priority] - rank[b.case.priority] || b.at.localeCompare(a.at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, queue, tag, q, sort, now, slaMin]);

  const breached = list.filter(c => inQueue(c, 'breach')).length;
  const openCount = list.filter(c => c.case.status === 'open').length;
  const aiHandled = list.filter(c => c.by === 'ai' && !c.needsHuman).length;

  return (
    <>
      <PageHeader eyebrow="Engage" title="WhatsApp inbox"
        subtitle={`Every chat is a case with an owner, a priority and a ${slaMin}-minute reply target. The AI answers common questions and hands over when unsure.`}
        extra={
          <div className="flex gap-2">
            {[{ l: 'Open', v: openCount, cls: 'bg-ink text-lime' }, { l: 'Overdue', v: breached, cls: breached ? 'bg-coral text-white' : 'bg-soft text-muted' }, { l: 'AI handled', v: aiHandled, cls: 'bg-lilac text-lilac-deep' }].map(k => (
              <span key={k.l} className={cn('flex items-baseline gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium', k.cls)}><b className="text-[15px] tabular">{k.v}</b>{k.l}</span>
            ))}
          </div>
        } />
      <div className="flex h-[calc(100vh-230px)] min-h-[600px] overflow-hidden rounded-[24px] border border-line/70 bg-white shadow-card">
        {/* queues */}
        <nav className="hidden w-[190px] shrink-0 flex-col border-r border-line bg-panel p-2.5 xl:flex">
          <div className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Queues</div>
          {QUEUES.map(x => {
            const n = list.filter(c => inQueue(c, x.k)).length;
            return (
              <button key={x.k} type="button" onClick={() => setQueue(x.k)}
                className={cn('mb-0.5 flex items-center gap-2 rounded-[12px] px-2.5 py-2 text-left text-[13px] transition-colors',
                  queue === x.k ? 'bg-ink font-medium text-white' : 'text-ink-2 hover:bg-soft')}>
                <span className={cn(queue === x.k ? 'text-lime' : x.k === 'breach' && n ? 'text-coral' : 'text-muted')}>{x.icon}</span>
                <span className="flex-1 truncate">{x.label}</span>
                <span className={cn('rounded-full px-1.5 text-[11px] tabular', queue === x.k ? 'bg-white/15' : x.k === 'breach' && n ? 'bg-coral text-white' : 'text-faint')}>{n}</span>
              </button>
            );
          })}
          {tags.length > 0 && (
            <>
              <div className="px-2 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-faint">Tags</div>
              <div className="flex flex-wrap gap-1 px-1">
                {tags.map(([t, n]) => (
                  <button key={t} type="button" onClick={() => setTag(tag === t ? null : t)}
                    className={cn('rounded-full border px-2 py-0.5 text-[11.5px]', tag === t ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:border-ink')}>#{t} <span className="opacity-60">{n}</span></button>
                ))}
              </div>
            </>
          )}
          <div className="mt-auto rounded-[14px] bg-lime-soft p-3 text-[11.5px] leading-snug text-lime-deep"><RobotOutlined /> The AI replies first. Cases it can&apos;t answer land in <b>AI handed over</b>.</div>
        </nav>

        {/* case list */}
        <div className="flex w-[300px] shrink-0 flex-col border-r border-line 2xl:w-[340px]">
          <div className="space-y-2 border-b border-line p-3">
            <Input prefix={<SearchOutlined className="text-muted" />} placeholder="Search name, phone, case #" allowClear value={q} onChange={e => setQ(e.target.value)} className="!rounded-full" />
            <div className="flex items-center justify-between text-[12px] text-muted">
              <span><b className="text-ink">{shown.length}</b> cases</span>
              <span className="flex gap-1">
                {(['sla', 'new'] as const).map(k => (
                  <button key={k} type="button" onClick={() => setSort(k)} className={cn('rounded-full px-2 py-0.5', sort === k ? 'bg-ink text-white' : 'hover:bg-soft')}>{k === 'sla' ? 'Due first' : 'Newest'}</button>
                ))}
              </span>
            </div>
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto">
            <AnimatePresence initial={false}>
              {shown.map(c => {
                const left = slaLeft(c, now, slaMin);
                const who = agents.find(a => a.id === c.case.assigneeId);
                return (
                  <motion.button layout key={c.id} type="button" onClick={() => setSel(c.id)}
                    initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                    className={cn('relative flex w-full gap-3 border-b border-line/60 py-3 pl-4 pr-3 text-left transition-colors', sel === c.id ? 'bg-soft' : 'hover:bg-soft/50')}>
                    <span className={cn('absolute inset-y-2 left-1.5 w-[3px] rounded-full', PRIORITY[c.case.priority].bar)} />
                    <span className="relative shrink-0">
                      <Initials name={c.name} size={38} />
                      <WhatsAppOutlined className="absolute -bottom-1 -right-1 rounded-full bg-white p-[2px] text-[11px] text-wa" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold">{c.name}</span>
                        {c.needsHuman && <Tooltip title="AI handed over"><CustomerServiceOutlined className="text-coral" /></Tooltip>}
                        <span className="ml-auto shrink-0 text-[11px] text-faint">{now ? relTime(c.at, now) : ''}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-muted">{c.dir === 'out' ? (c.by === 'ai' ? '🤖 ' : c.by === 'automation' ? '⚡ ' : 'You: ') : ''}{c.last}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1">
                        <span className="font-mono text-[10.5px] text-faint">{c.caseNo}</span>
                        <span className={cn('rounded-full px-1.5 text-[10.5px] font-semibold', STATUS[c.case.status].chip)}>{c.case.status === 'pending' ? 'Waiting' : STATUS[c.case.status].label}</span>
                        <Sla left={left} />
                        {c.case.tags.slice(0, 2).map(t => <span key={t} className="rounded-full bg-soft px-1.5 text-[10.5px] text-muted">#{t}</span>)}
                        <span className="ml-auto flex items-center gap-1">
                          {c.unread > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wa px-1 text-[10px] font-bold text-white">{c.unread}</span>}
                          {who ? <Tooltip title={who.name}><span><Initials name={who.name} size={20} /></span></Tooltip> : <span className="text-[10.5px] text-faint">—</span>}
                        </span>
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </AnimatePresence>
            {!shown.length && (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-[13px] text-muted">
                <CheckCircleOutlined className="text-[28px] text-lime-deep" /> Nothing here. Nice work.
              </div>
            )}
          </div>
        </div>
        {sel ? <Pane key={sel} id={sel} agents={agents} onCaseChange={load} /> : <div className="flex flex-1 items-center justify-center text-muted">Pick a case</div>}
      </div>
    </>
  );
}
