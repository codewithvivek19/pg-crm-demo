'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { App, Modal, Select } from 'antd';
import { WarningOutlined, HolderOutlined } from '@ant-design/icons';
import { motion } from 'motion/react';
import { moveStageAction } from '@/app/actions/leads';
import { LOST_REASONS, OPEN_STAGES, STAGES, type Lead, type Stage } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Initials, SourceTag, STAGE_DOT, money, relTime } from './leadUi';



export default function PipelineBoard({ leads: initial, owners, now }: { leads: Lead[]; owners: Record<string, string>; now: number }) {
  const [leads, setLeads] = useState(initial);
  const [over, setOver] = useState<Stage | null>(null);
  const [lost, setLost] = useState<{ id: string; reason?: string } | null>(null);
  const { message } = App.useApp();
  const router = useRouter();

  const move = async (id: string, stage: Stage, reason?: string) => {
    const before = leads;
    setLeads(ls => ls.map(l => (l.id === id ? { ...l, stage, lostReason: reason } : l)));
    const r = await moveStageAction(id, stage, reason);
    if (!r.ok) { setLeads(before); message.error(r.error); return; }
    message.success(`Moved to ${stage}`);
    router.refresh();
  };

  const onDrop = (stage: Stage, id: string) => {
    setOver(null);
    const lead = leads.find(l => l.id === id);
    if (!lead || lead.stage === stage) return;
    if (stage === 'Lost') setLost({ id });
    else move(id, stage);
  };

  return (
    <>
      <div className="scroll-thin -mx-5 flex gap-3 overflow-x-auto px-5 pb-4 lg:-mx-8 lg:px-8">
        {STAGES.map(stage => {
          const col = leads.filter(l => l.stage === stage);
          return (
            <div
              key={stage}
              onDragOver={e => { e.preventDefault(); setOver(stage); }}
              onDragLeave={() => setOver(s => (s === stage ? null : s))}
              onDrop={e => onDrop(stage, e.dataTransfer.getData('text/lead'))}
              className={cn('flex w-[272px] shrink-0 flex-col rounded-[22px] bg-soft p-2 transition-colors', over === stage && 'bg-lime-soft ring-2 ring-lime')}
            >
              <div className="flex items-center gap-2 px-2 pt-1.5 pb-2.5 text-[13px] font-semibold">
                <span className="size-2 rounded-full" style={{ background: STAGE_DOT[stage] }} />
                {stage}
                <span className="ml-auto rounded-full bg-white px-2 text-[11px] font-medium text-muted">{col.length}</span>
              </div>
              <div className="scroll-thin flex max-h-[calc(100vh-270px)] min-h-24 flex-col gap-2 overflow-y-auto">
                {col.map(l => {
                  const overdue = OPEN_STAGES.includes(l.stage) && !!l.nextActionDue && Date.parse(l.nextActionDue) < now;
                  return (
                    <motion.div
                      layout
                      key={l.id}
                      draggable
                      onDragStart={e => (e as unknown as React.DragEvent).dataTransfer.setData('text/lead', l.id)}
                      onClick={() => router.push(`/leads/${l.id}`)}
                      className="group cursor-grab rounded-[16px] border border-line/60 bg-white p-3 shadow-card transition-shadow hover:shadow-float active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2.5">
                        <Initials name={l.name} size={30} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-semibold">{l.name}</div>
                          <div className="truncate text-[11.5px] text-muted">{l.property || 'Property not chosen'} · {money(l.budget)}</div>
                        </div>
                        <HolderOutlined className="text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <SourceTag source={l.source} className="!text-[11px]" />
                        <span className="truncate text-[11px] text-muted">{owners[l.ownerId]?.split(' ')[0]}</span>
                      </div>
                      {l.stage !== 'Tenant' && l.stage !== 'Lost' && (
                        <div className={cn('mt-2 truncate rounded-[10px] px-2 py-1 text-[11.5px]', overdue ? 'bg-coral-soft text-[#b3261e]' : 'bg-soft text-ink-2')}>
                          {overdue && <WarningOutlined className="mr-1" />}{l.nextAction}{l.nextActionDue ? ` · ${relTime(l.nextActionDue, now)}` : ''}
                        </div>
                      )}
                      {l.lostReason && <div className="mt-2 text-[11.5px] text-muted">{l.lostReason}</div>}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <Modal open={!!lost} title="Why was this lead lost?" okText="Mark as lost" okButtonProps={{ disabled: !lost?.reason }}
        onCancel={() => setLost(null)} onOk={() => { if (lost?.reason) move(lost.id, 'Lost', lost.reason); setLost(null); }}>
        <p className="mb-3 text-muted">A reason is required, so reports can show why leads drop out.</p>
        <Select className="w-full" placeholder="Pick a reason" value={lost?.reason} onChange={reason => setLost(s => (s ? { ...s, reason } : s))}
          options={LOST_REASONS.map(r => ({ value: r, label: r }))} />
      </Modal>
    </>
  );
}
