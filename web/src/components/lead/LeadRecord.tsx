'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { App, Button, Dropdown, Input, Modal, Select, Tabs, Tooltip } from 'antd';
import {
  PhoneOutlined, WhatsAppOutlined, EditOutlined, SwapOutlined, CheckOutlined, CalendarOutlined, SafetyCertificateOutlined,
  ThunderboltOutlined, UserAddOutlined, SwapRightOutlined, RobotOutlined, CustomerServiceOutlined, RightOutlined, ClockCircleOutlined, WarningOutlined,
} from '@ant-design/icons';
import { addNoteAction, callNowAction, moveStageAction } from '@/app/actions/leads';
import { LOST_REASONS, PATH_STAGES, STAGES, type Activity, type Stage } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Chip, Initials, SourceTag, StageTag, clock, money, relTime } from '../leadUi';
import { LiveDot, Reveal } from '../fx';
import { useLeadBundle, useNow, type Bundle } from './useLeadBundle';
import WhatsAppChat from './WhatsAppChat';
import CallPanel from './CallPanel';

const ACT_ICON: Record<Activity['kind'], { icon: React.ReactNode; cls: string }> = {
  created: { icon: <UserAddOutlined />, cls: 'bg-sky text-[#0b4a78]' },
  whatsapp: { icon: <WhatsAppOutlined />, cls: 'bg-wa text-white' },
  call: { icon: <PhoneOutlined />, cls: 'bg-lime text-ink' },
  stage: { icon: <SwapRightOutlined />, cls: 'bg-lilac text-lilac-deep' },
  visit: { icon: <CalendarOutlined />, cls: 'bg-sun text-ink' },
  handover: { icon: <CustomerServiceOutlined />, cls: 'bg-coral text-white' },
  note: { icon: <EditOutlined />, cls: 'bg-soft text-ink' },
  system: { icon: <RobotOutlined />, cls: 'bg-soft text-ink' },
};

function Journey({ stage, activities }: { stage: Stage; activities: Activity[] }) {
  const idx = PATH_STAGES.indexOf(stage);
  const reachedAt = (s: Stage) => activities.filter(a => a.kind === 'stage' && a.text.includes(s)).at(-1)?.at;
  return (
    <div className="rounded-[24px] border border-line/70 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">Lead journey {idx < 0 && <StageTag stage={stage} />}</h3>
        <span className="text-xs text-muted">{idx >= 0 ? `Stage ${idx + 1} of ${PATH_STAGES.length}` : 'Off the main path'}</span>
      </div>
      <div className="flex items-start">
        {PATH_STAGES.map((s, i) => {
          const done = idx > i, cur = idx === i;
          const at = i === 0 ? undefined : reachedAt(s);
          return (
            <div key={s} className="relative flex flex-1 flex-col items-center text-center">
              {i > 0 && <div className={cn('absolute top-[17px] right-1/2 left-[-50%] h-[2px]', idx >= i ? 'bg-lime-deep/50' : 'border-t-2 border-dashed border-line')} />}
              <span className={cn('relative z-10 flex size-9 items-center justify-center rounded-full text-[14px] transition-all',
                done ? 'bg-lime text-lime-deep' : cur ? 'bg-ink text-lime ring-4 ring-lime/40' : 'border-2 border-line bg-white text-faint')}>
                {done ? <CheckOutlined /> : cur ? <LiveDot color="#d7f36a" /> : i + 1}
              </span>
              <span className={cn('mt-2 text-[12.5px] leading-tight', cur ? 'font-semibold text-ink' : done ? 'text-ink-2' : 'text-faint')}>{s}</span>
              {(done || cur) && at && <span className="mt-0.5 text-[10.5px] text-muted">{relTime(at)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AutomationSteps({ b, now }: { b: Bundle; now: number }) {
  const { lead, pending, calls, messages } = b;
  const ackJob = pending.find(p => p.kind === 'wa_ack');
  const callJob = pending.find(p => p.kind === 'call');
  const ack = messages.find(m => m.by === 'automation' && m.dir === 'out');
  const call = calls.find(c => c.status !== 'blocked');
  const blocked = calls.find(c => c.status === 'blocked');
  const created = Date.parse(lead.createdAt);
  const secs = (iso?: string | null) => (iso ? `${Math.max(0, Math.round((Date.parse(iso) - created) / 1000))}s after enquiry` : '');
  const steps: { label: string; state: 'done' | 'now' | 'wait' | 'skip'; note: string }[] = [
    { label: 'Lead captured', state: 'done', note: `${lead.source} · ${clock(lead.createdAt)}` },
    { label: 'WhatsApp acknowledgement', state: ack ? 'done' : ackJob ? 'now' : lead.optedOut ? 'skip' : 'wait', note: ack ? secs(ack.at) : ackJob ? `sending in ${Math.max(0, Math.ceil((ackJob.runAt - now) / 1000))}s` : '' },
    {
      label: 'AI voice call', state: call?.outcome ? 'done' : call || callJob ? 'now' : blocked || !lead.consent ? 'skip' : 'wait',
      note: call?.outcome ? `${secs(call.createdAt)}` : call ? call.status.replace('-', ' ') : callJob ? `in ${Math.max(0, Math.ceil((callJob.runAt - now) / 1000))}s` : blocked ? blocked.note ?? 'not dialled' : !lead.consent ? 'no calling consent' : '',
    },
    { label: 'Visit booked & confirmed', state: lead.visitAt ? 'done' : lead.stage === 'Visit scheduled' ? 'now' : 'wait', note: lead.visitAt ? new Date(lead.visitAt).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '' },
  ];
  return (
    <div className="rounded-[24px] border border-line/70 bg-white p-5 shadow-card">
      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-semibold"><ThunderboltOutlined className="text-lime-deep" /> Automation run</h3>
      <ol className="space-y-0">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className={cn('absolute top-7 bottom-0 left-[13px] w-[2px]', s.state === 'done' ? 'bg-lime' : 'bg-line')} />}
            <span className={cn('relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-[12px]',
              s.state === 'done' ? 'bg-lime text-lime-deep' : s.state === 'now' ? 'bg-ink text-lime' : s.state === 'skip' ? 'bg-soft text-faint' : 'border-2 border-line bg-white text-faint')}>
              {s.state === 'done' ? <CheckOutlined /> : s.state === 'now' ? <LiveDot color="#d7f36a" className="size-2" /> : i + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <div className={cn('text-[13.5px] font-medium', s.state === 'skip' && 'text-faint line-through')}>{s.label}</div>
              {s.note && <div className="text-[12px] text-muted">{s.note}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function LeadRecord({ initial }: { initial: Bundle }) {
  const { b, reload } = useLeadBundle(initial);
  const now = useNow(initial.now);
  const { lead, property } = b;
  const { message } = App.useApp();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState('whatsapp');
  const [note, setNote] = useState<string | null>(null);
  const [lost, setLost] = useState<string | null>(null);

  const typing = b.pending.some(p => (p.kind === 'bot_reply' || p.kind === 'wa_ack' || p.kind === 'visit_confirm') && p.runAt - now < 2500);
  const callJob = b.pending.find(p => p.kind === 'call');
  const [firstName, ...rest] = lead.name.split(' ');
  const overdue = !!lead.nextActionDue && Date.parse(lead.nextActionDue) < now && !['Booked', 'Tenant', 'Lost'].includes(lead.stage);
  const ackSec = lead.firstWhatsAppAt ? Math.round((Date.parse(lead.firstWhatsAppAt) - Date.parse(lead.createdAt)) / 1000) : null;
  const callSec = lead.firstCallAt ? Math.round((Date.parse(lead.firstCallAt) - Date.parse(lead.createdAt)) / 1000) : null;

  const move = (stage: Stage, reason?: string) => start(async () => {
    const r = await moveStageAction(lead.id, stage, reason);
    if (!r.ok) message.error(r.error); else { message.success(`Moved to ${stage}`); reload(); }
  });
  const stageMenu = {
    items: STAGES.filter(s => s !== lead.stage).map(s => ({ key: s, label: <span className="flex items-center gap-2"><StageTag stage={s} /></span> })),
    onClick: ({ key }: { key: string }) => (key === 'Lost' ? setLost('') : move(key as Stage)),
  };

  return (
    <div className="pt-1">
      <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
        <Link href="/leads" className="hover:text-ink">Leads</Link><RightOutlined className="text-[9px]" />
        <span className="text-ink">{lead.name}</span>
        <span className="mx-1">·</span> Lead since {new Date(lead.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Reveal className="xl:col-span-7">
          <div className="relative h-full overflow-hidden rounded-[28px] bg-gradient-to-br from-lilac via-[#e4dbfd] to-lilac-soft p-6">
            <div className="absolute -right-16 -bottom-20 size-64 rounded-full bg-white/40 blur-2xl" />
            <div className="relative flex flex-col gap-5 sm:flex-row">
              <Initials name={lead.name} size={112} className="!rounded-[28px] !text-[38px] shadow-card" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StageTag stage={lead.stage} className="!bg-ink !text-lime" />
                  <Chip>ID {lead.id}</Chip>
                  {lead.sources.map(s => <SourceTag key={s} source={s} className="!border-white/70 !bg-white/70" />)}
                </div>
                <h1 className="mt-2 font-display text-[44px] leading-[0.95] text-ink sm:text-[52px]">{firstName}<br /><em className="italic">{rest.join(' ')}</em></h1>
                <div className="mt-2 text-[13.5px] text-ink-2">{lead.stayFor} · {lead.college || '—'} · <span className="tabular">{lead.phone}</span></div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Tooltip title="AI voice agent calls now"><Button type="primary" icon={<PhoneOutlined />} loading={pending} disabled={!!lead.optedOut} onClick={() => start(async () => { const r = await callNowAction(lead.id); if (!r.ok) message.error(r.error); else reload(); })}>Call with AI</Button></Tooltip>
                  <Tooltip title="Open the WhatsApp chat"><Button shape="circle" icon={<WhatsAppOutlined />} onClick={() => setTab('whatsapp')} className="!border-white !bg-white/80" /></Tooltip>
                  <Tooltip title="Add a note"><Button shape="circle" icon={<EditOutlined />} onClick={() => setNote('')} className="!border-white !bg-white/80" /></Tooltip>
                  <Dropdown menu={stageMenu} trigger={['click']}><Button icon={<SwapOutlined />} className="!border-white !bg-white/80">Move stage</Button></Dropdown>
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.06} className="grid grid-cols-2 gap-3 xl:col-span-5">
          <div className="rounded-[22px] border border-line/70 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between text-[12.5px] text-muted">Speed to lead <ClockCircleOutlined /></div>
            <div className="mt-2 space-y-1 text-[13px]">
              <div className="flex justify-between"><span className="text-muted"><WhatsAppOutlined /> WhatsApp</span><b className="tabular">{ackSec != null ? `${ackSec}s` : '—'}</b></div>
              <div className="flex justify-between"><span className="text-muted"><PhoneOutlined /> AI call</span><b className="tabular">{callSec != null ? (callSec < 120 ? `${callSec}s` : `${Math.round(callSec / 60)} min`) : '—'}</b></div>
            </div>
          </div>
          <div className="rounded-[22px] border border-line/70 bg-white p-4 shadow-card">
            <div className="text-[12.5px] text-muted">Budget · {lead.roomPref}</div>
            <div className="mt-1 text-[26px] font-semibold tracking-tight tabular">{money(lead.budget)}</div>
            <div className="text-[12px] text-muted">{property ? `${lead.property}: ₹${property.rentFrom.toLocaleString('en-IN')}–${property.rentTo.toLocaleString('en-IN')}` : 'Property not chosen'}</div>
          </div>
          <div className={cn('rounded-[22px] p-4', lead.consent && !lead.consent.revokedAt ? 'bg-lime-soft' : 'bg-sun-soft')}>
            <div className="flex items-center justify-between text-[12.5px] text-ink-2">Consent <SafetyCertificateOutlined /></div>
            <div className="mt-1 text-[20px] font-semibold">{lead.optedOut ? 'Opted out' : lead.consent ? 'Given' : 'Not given'}</div>
            <div className="text-[12px] text-ink-2/80">{lead.consent ? `${lead.consent.channel} · notice ${lead.consent.noticeVersion}` : 'WhatsApp replies only'}</div>
          </div>
          <div className="rounded-[22px] bg-ink p-4 text-white">
            <div className="flex items-center justify-between text-[12.5px] text-white/60">Next step {overdue && <WarningOutlined className="text-coral" />}</div>
            <div className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug">{lead.nextAction}</div>
            <div className={cn('mt-1 text-[12px]', overdue ? 'text-coral' : 'text-white/60')}>{lead.nextActionDue ? `due ${relTime(lead.nextActionDue, now)}` : 'no due date'}</div>
          </div>
        </Reveal>
      </div>

      <Reveal delay={0.1} className="mt-4"><Journey stage={lead.stage} activities={b.activities} /></Reveal>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Reveal delay={0.14} className="xl:col-span-7">
          <div className="overflow-hidden rounded-[24px] border border-line/70 bg-white shadow-card">
            <Tabs activeKey={tab} onChange={setTab} className="[&_.ant-tabs-nav]:!mb-0 [&_.ant-tabs-nav]:px-5"
              items={[
                { key: 'whatsapp', label: <span className="flex items-center gap-1.5"><WhatsAppOutlined /> WhatsApp {b.messages.length > 0 && <span className="rounded-full bg-soft px-1.5 text-[11px]">{b.messages.length}</span>}</span>,
                  children: <WhatsAppChat lead={lead} messages={b.messages} typing={typing} live={b.live.whatsapp} onChange={reload} className="h-[560px]" /> },
                { key: 'timeline', label: 'Timeline',
                  children: (
                    <div className="scroll-thin h-[560px] overflow-y-auto px-5 py-4">
                      {b.activities.map((a, i) => (
                        <div key={a.id} className="relative flex gap-3 pb-4">
                          {i < b.activities.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-line" />}
                          <span className={cn('relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-[13px]', ACT_ICON[a.kind].cls)}>{ACT_ICON[a.kind].icon}</span>
                          <div className="min-w-0 flex-1 rounded-[16px] border border-line/70 px-3.5 py-2.5">
                            <div className="text-[13.5px] leading-snug">{a.text}</div>
                            <div className="mt-1 text-[11.5px] text-muted">{a.by} · {new Date(a.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) },
                { key: 'details', label: 'Details',
                  children: (
                    <div className="grid grid-cols-1 gap-x-6 px-5 py-4 sm:grid-cols-2">
                      {[
                        ['Phone', lead.phone], ['Owner', b.owner], ['Property', lead.property || 'Not chosen yet'], ['Room type', lead.roomPref],
                        ['Budget', money(lead.budget)], ['Move-in', lead.moveIn || '—'], ['Stay is for', lead.stayFor], ['College / work', lead.college || '—'],
                        ['Source', lead.sources.join(', ')], ['Campaign', lead.campaign || '—'], ['Ad', lead.ad || '—'], ['Lost reason', lead.lostReason || '—'],
                        ['Consent', lead.consent ? `${lead.consent.channel}, ${new Date(lead.consent.at).toLocaleString('en-IN')}${lead.consent.revokedAt ? ' (revoked)' : ''}` : 'None'],
                        ['Visit', lead.visitAt ? new Date(lead.visitAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-4 border-b border-line/70 py-2.5 text-[13.5px]"><span className="text-muted">{k}</span><span className="text-right font-medium">{v}</span></div>
                      ))}
                    </div>
                  ) },
              ]} />
          </div>
        </Reveal>

        <Reveal delay={0.18} className="space-y-4 xl:col-span-5">
          <CallPanel lead={lead} calls={b.calls} pendingCallAt={callJob?.runAt ?? null} live={b.live.call} now={now} onChange={reload} />
          <AutomationSteps b={b} now={now} />
          {!['Tenant', 'Lost'].includes(lead.stage) && (
            <div className="rounded-[24px] bg-lime p-5">
              <div className="text-[13px] font-semibold text-lime-deep">Task</div>
              <div className="mt-1 text-[17px] font-semibold leading-snug">{lead.nextAction}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {lead.stage === 'Visit scheduled' && <Button className="!border-0" onClick={() => move('Visited')}>Mark visited</Button>}
                {['Visited', 'Visit scheduled'].includes(lead.stage) && <Button type="primary" onClick={() => move('Booked')}>Mark booked</Button>}
                {lead.stage === 'Booked' && <Button type="primary" onClick={() => move('Tenant')}>Convert to tenant</Button>}
                <Button className="!border-0" onClick={() => setNote('')}>Add note</Button>
              </div>
            </div>
          )}
        </Reveal>
      </div>

      <Modal open={note !== null} title="Add a note" okText="Save note" onCancel={() => setNote(null)}
        onOk={() => start(async () => { const r = await addNoteAction(lead.id, note ?? ''); if (!r.ok) message.error(r.error); else { setNote(null); setTab('timeline'); reload(); } })}>
        <Input.TextArea autoFocus rows={4} value={note ?? ''} onChange={e => setNote(e.target.value)} placeholder="e.g. Parent will visit with her on Saturday" />
      </Modal>
      <Modal open={lost !== null} title="Why was this lead lost?" okText="Mark as lost" okButtonProps={{ disabled: !lost }}
        onCancel={() => setLost(null)} onOk={() => { move('Lost', lost!); setLost(null); }}>
        <Select className="w-full" placeholder="Pick a reason" value={lost || undefined} onChange={setLost} options={LOST_REASONS.map(r => ({ value: r, label: r }))} />
      </Modal>
    </div>
  );
}
