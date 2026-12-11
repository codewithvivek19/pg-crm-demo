'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { App, Button, Dropdown, Tooltip } from 'antd';
import { PhoneOutlined, AudioOutlined, CheckCircleFilled, ClockCircleOutlined, StopOutlined, SoundOutlined, DownOutlined, CalendarOutlined, CloseOutlined, LoadingOutlined } from '@ant-design/icons';
import { AnimatePresence, motion } from 'motion/react';
import { callNowAction, cancelCallAction, scheduleCallAction } from '@/app/actions/leads';
import { ACTIVE_CALL, type Call, type Lead } from '@/lib/types';
import { cn } from '@/lib/cn';
import { MovingBorder, TextStream, Waveform } from '../fx';
import { clock } from '../leadUi';

export type CallView = Omit<Call, 'sim'> & { planned: number };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;

export const OUTCOME: Record<string, { label: string; cls: string }> = {
  visit: { label: 'Visit booked', cls: 'bg-lime text-lime-deep' },
  callback: { label: 'Call back', cls: 'bg-sun-soft text-[#7a5200]' },
  qualified: { label: 'Qualified', cls: 'bg-lilac text-[#3b2a8f]' },
  refused: { label: 'Not interested', cls: 'bg-soft text-muted' },
  'no-answer': { label: 'No answer', cls: 'bg-coral-soft text-[#b3261e]' },
  failed: { label: 'Failed', cls: 'bg-coral-soft text-[#b3261e]' },
  unknown: { label: 'No summary', cls: 'bg-soft text-muted' },
};

export function Transcript({ call, stream }: { call: CallView; stream?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [call.transcript.length]);
  if (!call.transcript.length && call.rawTranscript) return <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-sans text-[13px]">{call.rawTranscript}</pre>;
  return (
    <div ref={box} className="scroll-thin max-h-72 space-y-2 overflow-y-auto pr-1">
      <AnimatePresence initial={false}>
        {call.transcript.map((l, i) => {
          const agent = l.who === 'agent';
          const last = stream && i === call.transcript.length - 1;
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex gap-2', !agent && 'flex-row-reverse')}>
              <span className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold', agent ? 'bg-ink text-lime' : 'bg-lilac text-lilac-deep')}>{agent ? 'AI' : 'L'}</span>
              <div className={cn('max-w-[85%] rounded-[14px] px-3 py-1.5 text-[13px] leading-snug', agent ? 'rounded-tl-[4px] bg-soft' : 'rounded-tr-[4px] bg-lilac-soft')}>
                {last ? <TextStream text={l.text} /> : l.text}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function Extracted({ data }: { data?: Record<string, string> }) {
  const entries = Object.entries(data ?? {}).filter(([, v]) => v);
  if (!entries.length) return null;
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {entries.map(([k, v]) => (
        <div key={k} className="rounded-[12px] bg-soft px-2.5 py-1.5">
          <div className="text-[10.5px] uppercase tracking-wide text-faint">{k}</div>
          <div className="truncate text-[13px] font-medium">{v}</div>
        </div>
      ))}
    </div>
  );
}

export default function CallPanel({ lead, calls, pendingCallAt, live, now, onChange }: {
  lead: Lead; calls: CallView[]; pendingCallAt: number | null; live: boolean; now: number; onChange: () => void;
}) {
  const { message } = App.useApp();
  const [pending, start] = useTransition();
  const [showOld, setShowOld] = useState(false);
  const real = calls.filter(c => c.status !== 'blocked');
  const current = real[0];
  const active = !!current && ACTIVE_CALL.includes(current.status);
  const scheduled = real.find(c => c.status === 'scheduled');
  const blocked = calls.find(c => c.status === 'blocked' && (!current || c.createdAt > current.createdAt));
  const talkSec = current?.startedAt ? ((current.endedAt ? Date.parse(current.endedAt) : now) - Date.parse(current.startedAt)) / 1000 : 0;

  const callNow = () => start(async () => {
    const r = await callNowAction(lead.id);
    if (!r.ok) message.error(r.error); else onChange();
  });

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) => start(async () => {
    const r = await fn();
    if (!r.ok) message.error({ content: (r as { error: string }).error, duration: 7 }); else { if (ok) message.success(ok); onChange(); }
  });
  const istHour = (h: number, dayOffset = 0) => {
    const ist = new Date(now + 5.5 * 3600_000);
    return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayOffset, h, 0) - 5.5 * 3600_000;
  };
  const slots = [
    { key: '15', label: 'In 15 minutes', at: now + 15 * 60_000 },
    { key: '60', label: 'In 1 hour', at: now + 3600_000 },
    { key: '18', label: 'Today, 6:00 pm', at: istHour(18) },
    { key: 't11', label: 'Tomorrow, 11:00 am', at: istHour(11, 1) },
    { key: 't17', label: 'Tomorrow, 5:00 pm', at: istHour(17, 1) },
  ].filter(s => s.at > now + 60_000);
  const whenLabel = (iso?: string) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';

  let status: React.ReactNode;
  if (active && current.status === 'processing') status = <span className="text-white">Call ended <span className="text-[15px] font-normal text-white/60"><LoadingOutlined /> getting transcript and recording…</span></span>;
  else if (active && current.status === 'in-progress') status = <><span className="text-lime">On call</span> <span className="tabular text-white/70">{mmss(talkSec)}</span></>;
  else if (active) status = <span className="text-white">{current.status === 'ringing' ? 'Ringing…' : 'Dialling…'}</span>;
  else if (scheduled) status = <span className="text-white">Scheduled · <span className="text-lime">{whenLabel(scheduled.scheduledFor)}</span></span>;
  else if (pendingCallAt) status = <span className="text-white">Calling in <span className="tabular text-lime">{Math.max(0, Math.ceil((pendingCallAt - now) / 1000))}s</span></span>;
  else if (current) status = <span className="text-white">Last call · <span className="tabular">{current.duration ? mmss(current.duration) : '—'}</span></span>;
  else status = <span className="text-white/80">No calls yet</span>;

  return (
    <MovingBorder active={active || !!pendingCallAt} radius={26}>
      <div className="overflow-hidden rounded-[24.5px] bg-white">
        <div className="relative overflow-hidden bg-ink p-5 text-white">
          <div className="absolute -top-16 -right-10 size-44 rounded-full bg-lime/25 blur-3xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[13px] text-white/60"><AudioOutlined /> AI voice agent · Ananya (Hinglish)</div>
              <div className="mt-2 text-[24px] font-semibold tracking-tight">{status}</div>
            </div>
            <Tooltip title={live ? 'Bolna dials this number for real' : 'Simulated call. Add Bolna keys on the Integrations page and this number to the test list to call for real.'}>
              <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-medium', live ? 'bg-lime text-ink' : 'bg-white/10 text-white/80')}>{live ? 'Live · Bolna' : 'Simulated'}</span>
            </Tooltip>
          </div>
          <div className="relative mt-4 flex items-center gap-3">
            <Waveform active={active && current.status === 'in-progress'} bars={34} color="#d7f36a" className="flex-1" />
            {active && current.status === 'queued' && (
              <Tooltip title="Cancel this call"><Button shape="circle" icon={<CloseOutlined />} onClick={() => act(() => cancelCallAction(current.id), 'Call cancelled')} className="!border-white/20 !bg-white/10 !text-white" /></Tooltip>
            )}
            <Dropdown disabled={active || !!lead.optedOut || !lead.consent} trigger={['click']}
              menu={{ items: slots.map(s => ({ key: s.key, label: s.label })), onClick: ({ key }) => { const s = slots.find(x => x.key === key); if (s) act(() => scheduleCallAction(lead.id, s.at), `AI call scheduled: ${s.label.toLowerCase()}`); } }}>
              <Tooltip title="Schedule the AI call"><Button shape="circle" icon={<CalendarOutlined />} className="!border-white/20 !bg-white/10 !text-white" /></Tooltip>
            </Dropdown>
            <Button shape="round" icon={<PhoneOutlined />} loading={pending} disabled={active || !!lead.optedOut} onClick={callNow} className="!border-0 !bg-lime !text-ink">
              {real.length ? 'Call again' : 'Call now'}
            </Button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {scheduled && (
            <div className="flex items-center justify-between gap-2 rounded-[14px] bg-lilac-soft px-3 py-2 text-[13px]">
              <span className="flex items-center gap-2"><CalendarOutlined /> AI call scheduled for <b>{whenLabel(scheduled.scheduledFor)}</b>{scheduled.mode === 'live' ? ' · Bolna will dial' : ''}</span>
              <Button size="small" type="text" danger onClick={() => act(() => cancelCallAction(scheduled.id), 'Scheduled call cancelled')}>Cancel</Button>
            </div>
          )}
          {blocked && (
            <div className="flex items-start gap-2 rounded-[14px] bg-sun-soft px-3 py-2 text-[13px] text-[#6b4a00]"><StopOutlined className="mt-0.5" /> Not dialled: {blocked.note}</div>
          )}
          {!current && !blocked && (
            <p className="text-[13px] text-muted">
              {pendingCallAt ? 'The AI agent will call after the WhatsApp acknowledgement. Its words appear here as it speaks.' : lead.consent ? 'Press “Call now” to have the AI agent call this lead.' : 'No calling consent on record, so the AI does not call this lead.'}
            </p>
          )}
          {current && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                <span>Attempt {current.attempt}</span>·<span>{clock(current.createdAt)}</span>
                {current.outcome && <span className={cn('rounded-full px-2 py-0.5 font-medium', OUTCOME[current.outcome].cls)}>{OUTCOME[current.outcome].label}</span>}
                {current.mode === 'live' && current.providerId && <Tooltip title="Bolna execution id"><span className="font-mono text-faint">{current.providerId.slice(0, 8)}</span></Tooltip>}
                {current.cost != null && <span>· cost {current.cost}</span>}
                {current.endedBy && <span>· ended by {current.endedBy.replace(/_/g, ' ')}</span>}
                {current.error && <span className="text-coral">{current.error}</span>}
              </div>
              {(current.transcript.length > 0 || current.rawTranscript) && <Transcript call={current} stream={active} />}
              {current.status === 'queued' && current.mode === 'live' && <div className="flex items-center gap-2 text-[13px] text-muted"><LoadingOutlined /> Bolna has the call in its queue: dialling in a moment…</div>}
              {current.status === 'ringing' && <div className="flex items-center gap-2 text-[13px] text-muted"><ClockCircleOutlined /> Waiting for {lead.name.split(' ')[0]} to pick up…</div>}
              {current.summary && (
                <div className="rounded-[16px] bg-lime-soft p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-lime-deep"><CheckCircleFilled /> AI summary</div>
                  <div className="text-[13.5px] leading-snug"><TextStream text={current.summary} /></div>
                </div>
              )}
              <Extracted data={current.extracted} />
              {current.recordingUrl && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-muted"><SoundOutlined /> Recording</div>
                  <audio controls preload="metadata" src={current.mode === 'live' ? `/api/calls/${current.id}/recording` : current.recordingUrl} className="h-9 w-full" />
                </div>
              )}
            </>
          )}
          {real.length > 1 && (
            <div>
              <button onClick={() => setShowOld(s => !s)} className="flex items-center gap-1.5 text-[12px] font-medium text-muted">
                <DownOutlined className={cn('text-[10px] transition-transform', showOld && 'rotate-180')} /> Earlier calls ({real.length - 1})
              </button>
              {showOld && real.slice(1).map(c => (
                <div key={c.id} className="mt-2 rounded-[14px] border border-line p-3 text-[12.5px]">
                  <div className="flex items-center justify-between"><span>Attempt {c.attempt} · {clock(c.createdAt)}</span>{c.outcome && <span className={cn('rounded-full px-2 py-0.5', OUTCOME[c.outcome].cls)}>{OUTCOME[c.outcome].label}</span>}</div>
                  {c.summary && <div className="mt-1 text-muted">{c.summary}</div>}
                  {c.error && <div className="mt-1 text-coral">{c.error}</div>}
                  {c.recordingUrl && <audio controls preload="none" src={c.mode === 'live' ? `/api/calls/${c.id}/recording` : c.recordingUrl} className="mt-2 h-8 w-full" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </MovingBorder>
  );
}
