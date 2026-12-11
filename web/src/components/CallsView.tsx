'use client';
import { ACTIVE_CALL } from '@/lib/types';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Drawer, Segmented, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PhoneOutlined, SoundOutlined, ArrowRightOutlined } from '@ant-design/icons';
import type { CallRow } from '@/lib/store';
import { cn } from '@/lib/cn';
import { PageHeader } from './AppShell';
import { CountUp, LiveDot, Waveform } from './fx';
import { Initials, clock, relTime } from './leadUi';
import { OUTCOME, Transcript } from './lead/CallPanel';

const ACTIVE: string[] = ACTIVE_CALL;
const mmss = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '—');

export default function CallsView({ initial, now: start }: { initial: CallRow[]; now: number }) {
  const [calls, setCalls] = useState(initial);
  const [now, setNow] = useState(start);
  const [filter, setFilter] = useState<'all' | 'visit' | 'attention'>('all');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true, t: ReturnType<typeof setTimeout>;
    const load = async () => {
      try { const r = await fetch('/api/calls', { cache: 'no-store' }); if (r.ok && alive) { const j = await r.json(); setCalls(j.calls); setNow(j.now); } } catch { /* retry */ }
      if (alive) t = setTimeout(load, 2000);
    };
    t = setTimeout(load, 1000);
    return () => { alive = false; clearTimeout(t); };
  }, []);

  const real = calls.filter(c => c.status !== 'blocked');
  const today = real.filter(c => now - Date.parse(c.createdAt) < 86_400_000);
  const answered = real.filter(c => c.status === 'completed');
  const visits = real.filter(c => c.outcome === 'visit');
  const avg = answered.length ? Math.round(answered.reduce((s, c) => s + (c.duration ?? 0), 0) / answered.length) : 0;
  const live = calls.filter(c => ACTIVE.includes(c.status));
  const rows = useMemo(() => calls.filter(c => filter === 'all' || (filter === 'visit' ? c.outcome === 'visit' : ['no-answer', 'failed', 'blocked'].includes(c.status) || c.outcome === 'callback')), [calls, filter]);
  const sel = calls.find(c => c.id === open);

  const columns: ColumnsType<CallRow> = [
    { title: 'Lead', key: 'lead', width: 220, render: (_, c) => <div className="flex items-center gap-3"><Initials name={c.lead} size={32} /><div><div className="font-semibold">{c.lead}</div><div className="text-xs text-muted">{c.property || '—'}</div></div></div> },
    { title: 'When', dataIndex: 'createdAt', width: 120, render: (d: string) => <span className="text-muted">{relTime(d, now)}</span> },
    {
      title: 'Result', key: 'result', width: 160,
      render: (_, c) => ACTIVE.includes(c.status)
        ? <span className="inline-flex items-center gap-2 rounded-full bg-ink px-2.5 py-0.5 text-xs font-medium text-lime"><LiveDot color="#d7f36a" className="size-2" /> {c.status.replace('-', ' ')}</span>
        : c.status === 'blocked' ? <span className="rounded-full bg-sun-soft px-2.5 py-0.5 text-xs text-[#7a5200]">Not dialled</span>
          : c.status === 'scheduled' ? <span className="rounded-full bg-lilac-soft px-2.5 py-0.5 text-xs font-medium text-lilac-deep">Scheduled</span>
          : c.outcome ? <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', OUTCOME[c.outcome].cls)}>{OUTCOME[c.outcome].label}</span> : c.status,
    },
    { title: 'Duration', dataIndex: 'duration', width: 90, render: (d?: number) => <span className="tabular">{mmss(d)}</span> },
    { title: 'Summary', key: 'summary', render: (_, c) => <span className="line-clamp-2 text-[13px] text-ink-2">{c.summary || c.note || c.error || '—'}</span> },
    { title: 'Mode', dataIndex: 'mode', width: 100, render: (m: string) => <span className={cn('rounded-full px-2 py-0.5 text-[11px]', m === 'live' ? 'bg-lime text-ink' : 'bg-soft text-muted')}>{m === 'live' ? 'Live · Bolna' : 'Simulated'}</span> },
  ];

  return (
    <>
      <PageHeader eyebrow="Engage" title="AI calls" subtitle="The Hinglish voice agent qualifies every lead, books visits and hands over when needed. Recordings and transcripts are kept on each lead."
        extra={<Link href="/leads"><Button icon={<PhoneOutlined />}>Call several leads</Button></Link>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 flex items-center justify-between rounded-[24px] bg-ink p-5 text-white lg:col-span-1">
          <div><div className="text-[13px] text-white/60">Live now</div><div className="mt-1 font-display text-[48px] leading-none">{live.length}</div></div>
          <Waveform active={live.length > 0} bars={12} color="#d7f36a" />
        </div>
        {[
          { l: 'Calls today', v: today.length, cls: 'bg-white border border-line/70' },
          { l: 'Answered', v: real.length ? Math.round((answered.length / real.length) * 100) : 0, s: '%', cls: 'bg-lilac' },
          { l: 'Visits booked by AI', v: visits.length, cls: 'bg-lime' },
          { l: 'Average talk time', v: avg, s: 's', cls: 'bg-sun-soft' },
        ].map(k => (
          <div key={k.l} className={cn('rounded-[24px] p-5 shadow-card', k.cls)}>
            <div className="text-[13px] opacity-70">{k.l}</div>
            <div className="mt-1 font-display text-[48px] leading-none"><CountUp value={k.v} suffix={k.s} /></div>
          </div>
        ))}
      </div>
      <div className="mb-3">
        <Segmented value={filter} onChange={v => setFilter(v as typeof filter)} options={[{ value: 'all', label: 'All calls' }, { value: 'visit', label: 'Visits booked' }, { value: 'attention', label: 'Needs follow-up' }]} />
      </div>
      <div className="overflow-hidden rounded-[24px] border border-line/70 bg-white shadow-card">
        <Table<CallRow> rowKey="id" columns={columns} dataSource={rows} scroll={{ x: 1000 }} pagination={{ pageSize: 12, showSizeChanger: false, className: '!px-5' }}
          onRow={c => ({ onClick: () => setOpen(c.id) })} />
      </div>
      <Drawer open={!!sel} onClose={() => setOpen(null)} size={520} title={sel && <span className="flex items-center gap-2"><PhoneOutlined /> Call with {sel.lead}</span>}
        extra={sel && <Link href={`/leads/${sel.leadId}`} className="text-[13px] font-medium">Open lead <ArrowRightOutlined /></Link>}>
        {sel && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-[12.5px] text-muted">
              <span>Attempt {sel.attempt}</span>·<span>{clock(sel.createdAt)}</span>·<span>{mmss(sel.duration)}</span>
              {sel.outcome && <span className={cn('rounded-full px-2 py-0.5 font-medium', OUTCOME[sel.outcome].cls)}>{OUTCOME[sel.outcome].label}</span>}
              {sel.cost != null && <span>· cost {sel.cost}</span>}
            </div>
            {sel.error && <div className="rounded-[14px] bg-coral-soft px-3 py-2 text-[13px] text-[#b3261e]">{sel.error}</div>}
            {sel.summary && <div className="rounded-[16px] bg-lime-soft p-3 text-[13.5px]"><b className="text-lime-deep">AI summary · </b>{sel.summary}</div>}
            {sel.recordingUrl && <div><div className="mb-1 text-[12px] text-muted"><SoundOutlined /> Recording</div><audio controls preload="metadata" src={sel.mode === 'live' ? `/api/calls/${sel.id}/recording` : sel.recordingUrl} className="w-full" /></div>}
            <div className="grid grid-cols-2 gap-1.5">
              {Object.entries(sel.extracted ?? {}).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="rounded-[12px] bg-soft px-2.5 py-1.5"><div className="text-[10.5px] uppercase tracking-wide text-faint">{k}</div><div className="truncate text-[13px] font-medium">{v}</div></div>
              ))}
            </div>
            <div>
              <div className="mb-2 text-[13px] font-semibold">Transcript</div>
              {sel.transcript.length || sel.rawTranscript ? <Transcript call={sel} stream={ACTIVE.includes(sel.status)} /> : <div className="text-[13px] text-muted">{sel.note ?? 'No transcript for this call'}</div>}
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
