'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { App, Button, Input, Segmented, Switch, Tooltip } from 'antd';
import { SendOutlined, RobotOutlined, ThunderboltOutlined, CustomerServiceOutlined, CheckOutlined, ExclamationCircleFilled, UserOutlined, LockOutlined } from '@ant-design/icons';
import { AnimatePresence, motion } from 'motion/react';
import { addNoteAction, sendWhatsAppAction, setAiPausedAction, simulateLeadMessageAction } from '@/app/actions/leads';
import type { Activity, Lead, Message } from '@/lib/types';
import { cn } from '@/lib/cn';
import { clock } from '../leadUi';

function Ticks({ m }: { m: Message }) {
  if (m.status === 'failed') return <Tooltip title={m.error}><ExclamationCircleFilled className="text-coral" /></Tooltip>;
  if (m.status === 'queued') return <span className="text-faint">🕓</span>;
  const double = m.status === 'delivered' || m.status === 'read';
  return (
    <span className={cn('inline-flex text-[11px]', m.status === 'read' ? 'text-[#34b7f1]' : 'text-faint')}>
      <CheckOutlined />{double && <CheckOutlined className="-ml-[7px]" />}
    </span>
  );
}

const BY: Record<Message['by'], { label: string; icon: React.ReactNode; cls: string }> = {
  automation: { label: 'Automation', icon: <ThunderboltOutlined />, cls: 'text-lime-deep' },
  ai: { label: 'AI assistant', icon: <RobotOutlined />, cls: 'text-lilac-deep' },
  staff: { label: 'Staff', icon: <UserOutlined />, cls: 'text-[#0b6b3a]' },
  lead: { label: '', icon: null, cls: '' },
};

/** Canned replies (Sprinklr-style macros). {name} and {property} are filled in. */
export const QUICK_REPLIES = [
  { label: 'Greeting', text: 'Hi {name} 👋 Thanks for reaching out to North Campus Stays. How can I help?' },
  { label: 'Visit slots', text: 'We can show you {property} on Saturday 11 am or Sunday 4 pm. Which works for you?' },
  { label: 'Pricing', text: 'Rooms at {property} start at ₹12,000/month with 3 meals, Wi-Fi, laundry and housekeeping. Deposit is one month’s rent.' },
  { label: 'Location', text: 'Here is the location of {property}: https://maps.google.com/?q={property}+North+Campus+Delhi. It is a short walk from the metro.' },
  { label: 'Parents welcome', text: 'Parents are welcome to visit with you. We can also do a video call walkthrough if they are out of town.' },
  { label: 'Follow-up', text: 'Hi {name}, just checking in. Are you still looking for a room near North Campus?' },
];

export default function WhatsAppChat({ lead, messages, typing, live, via = 'meta', notes = [], quickReplies = false, onChange, className }: {
  lead: Lead; messages: Message[]; typing: boolean; live: boolean; via?: string; notes?: Activity[]; quickReplies?: boolean; onChange: () => void; className?: string;
}) {
  const [text, setText] = useState('');
  const [as, setAs] = useState<'staff' | 'lead' | 'note'>('staff');
  const fill = (t: string) => t.replace(/\{name\}/g, lead.name.split(' ')[0]).replace(/\{property\}/g, lead.property || 'our PG');
  type Row = { k: 'm'; at: string; m: Message } | { k: 'n'; at: string; n: Activity };
  const rows: Row[] = [...messages.map(m => ({ k: 'm' as const, at: m.at, m })), ...notes.map(n => ({ k: 'n' as const, at: n.at, n }))].sort((a, b) => a.at.localeCompare(b.at));
  const [pending, start] = useTransition();
  const { message } = App.useApp();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages.length, typing]);

  const send = () => start(async () => {
    if (!text.trim()) return;
    const r = as === 'staff' ? await sendWhatsAppAction(lead.id, text) : as === 'note' ? await addNoteAction(lead.id, text) : await simulateLeadMessageAction(lead.id, text);
    if (!r.ok) { message.error(r.error); return; }
    setText('');
    onChange();
  });

  return (
    <div className={cn('flex flex-col overflow-hidden', className)}>
      {lead.needsHuman && (
        <div className="flex items-center gap-2 bg-coral-soft px-4 py-2 text-[13px] text-[#9d2418]">
          <CustomerServiceOutlined /> The AI handed this chat to staff. Reply below to take over.
        </div>
      )}
      <div className="wa-wall scroll-thin flex-1 space-y-2 overflow-y-auto px-4 py-4">
        <div className="mx-auto w-fit rounded-lg bg-[#fff5c4] px-3 py-1 text-center text-[11.5px] text-[#54471b]">
          {live ? `Live WhatsApp via ${via === 'openwa' ? 'OpenWA' : 'Meta Cloud API'}` : 'Simulated WhatsApp · connect WhatsApp on the Integrations page to send for real'}
        </div>
        <AnimatePresence initial={false}>
          {rows.map(row => {
            if (row.k === 'n') return (
              <motion.div key={row.n.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center">
                <div className="max-w-[80%] rounded-[12px] border border-dashed border-[#d9b64a] bg-[#fff8dc] px-3 py-1.5 text-[12.5px] text-[#5c4a12]">
                  <LockOutlined className="mr-1" /><b>{row.n.by}</b> · internal note: {row.n.text}<span className="ml-2 text-[10.5px] text-[#9c8a4a]">{clock(row.n.at)}</span>
                </div>
              </motion.div>
            );
            const m = row.m;
            const out = m.dir === 'out';
            const who = BY[m.by];
            return (
              <motion.div key={m.id} layout initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                className={cn('flex', out ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[82%] rounded-[14px] px-3 py-2 text-[13.5px] leading-snug shadow-[0_1px_0_rgba(0,0,0,.08)]', out ? 'rounded-tr-[4px] bg-[#d9fdd3]' : 'rounded-tl-[4px] bg-white')}>
                  {out && <div className={cn('mb-0.5 flex items-center gap-1 text-[11px] font-semibold', who.cls)}>{who.icon} {m.by === 'staff' ? m.byName ?? 'Staff' : who.label}{m.template && <span className="font-normal text-faint">· template {m.template}</span>}</div>}
                  <div className="whitespace-pre-wrap break-words">{m.text}</div>
                  {m.card && (
                    <div className="mt-2 overflow-hidden rounded-[10px] bg-white/80">
                      <div className="h-16 bg-gradient-to-br from-sun to-lime" />
                      <div className="p-2.5">
                        <div className="text-[12.5px] font-semibold">{m.card.title}</div>
                        {m.card.lines.map(l => <div key={l} className="truncate text-[12px] text-muted">{l}</div>)}
                      </div>
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-end gap-1.5 text-[10.5px] text-faint">
                    {m.mode === 'live' && <span className="rounded bg-wa/15 px-1 text-[#0b6b3a]">live</span>}
                    {clock(m.at)} {out && <Ticks m={m} />}
                  </div>
                </div>
              </motion.div>
            );
          })}
          {typing && (
            <motion.div key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex justify-end">
              <div className="flex items-center gap-1 rounded-[14px] bg-[#d9fdd3] px-3 py-2.5">
                {[0, 1, 2].map(i => <motion.span key={i} className="size-1.5 rounded-full bg-[#5a8a55]" animate={{ y: [0, -3, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }} />)}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={end} />
      </div>
      <div className={cn('border-t border-line p-3', as === 'note' ? 'bg-[#fffbea]' : 'bg-white')}>
        {quickReplies && as === 'staff' && (
          <div className="scroll-thin mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {QUICK_REPLIES.map(q => (
              <button key={q.label} type="button" onClick={() => setText(fill(q.text))}
                className="shrink-0 rounded-full border border-line bg-soft px-2.5 py-1 text-[11.5px] font-medium text-ink-2 hover:border-ink hover:bg-white">
                ⚡ {q.label}
              </button>
            ))}
          </div>
        )}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <Segmented size="small" value={as} onChange={v => setAs(v as typeof as)}
            options={[{ value: 'staff', label: 'Reply' }, ...(quickReplies ? [{ value: 'note', label: 'Internal note' }] : []), ...(!live ? [{ value: 'lead', label: `Type as ${lead.name.split(' ')[0]} (demo)` }] : [])]} />
          <label className="flex items-center gap-2 text-xs text-muted">
            AI auto-replies
            <Switch size="small" checked={!lead.aiPaused} onChange={on => start(async () => { await setAiPausedAction(lead.id, !on); onChange(); })} />
          </label>
        </div>
        <div className="flex gap-2">
          <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} value={text} onChange={e => setText(e.target.value)}
            placeholder={as === 'staff' ? 'Write a WhatsApp reply…' : as === 'note' ? 'Only your team sees this note…' : 'e.g. “Is food included?” or “Can parents stay?”'}
            onPressEnter={e => { if (!e.shiftKey) { e.preventDefault(); send(); } }} className="!rounded-[18px]" />
          <Button type="primary" shape="circle" size="large" icon={<SendOutlined />} loading={pending} onClick={send}
            className={as === 'lead' ? '!bg-wa' : as === 'note' ? '!bg-[#c99a1c]' : ''} aria-label="Send" />
        </div>
      </div>
    </div>
  );
}
