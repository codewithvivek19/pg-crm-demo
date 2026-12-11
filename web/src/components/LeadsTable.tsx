'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { App, Button, Input, Segmented, Select, Table, Tooltip } from 'antd';
import { AnimatePresence, motion } from 'motion/react';
import { bulkCallAction } from '@/app/actions/leads';
import type { ColumnsType } from 'antd/es/table';
import { DownloadOutlined, SafetyCertificateOutlined, WarningOutlined, UnorderedListOutlined, ProjectOutlined, PlusOutlined, SearchOutlined, PhoneOutlined, CloseOutlined } from '@ant-design/icons';
import { OPEN_STAGES, SOURCES, STAGES, type Lead, type Stage } from '@/lib/types';
import { PageHeader } from './AppShell';
import { Initials, SourceTag, StageTag, money, relTime } from './leadUi';
import { useLive } from './LiveContext';
import PipelineBoard from './PipelineBoard';

type View = 'all' | 'attention' | 'today' | 'visits' | 'won' | 'lost';
const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'today', label: 'New today' },
  { value: 'visits', label: 'Visits' },
  { value: 'won', label: 'Booked' },
  { value: 'lost', label: 'Lost' },
];

const isOverdue = (l: Lead, now: number) => OPEN_STAGES.includes(l.stage) && !!l.nextActionDue && Date.parse(l.nextActionDue) < now;

function toCsv(rows: Lead[], owners: Record<string, string>) {
  const head = ['Name', 'Phone', 'Source', 'All sources', 'Campaign', 'Ad', 'Property', 'Stage', 'Lost reason', 'Owner', 'Budget', 'Room', 'Move-in', 'Created', 'Next step', 'Due', 'Consent'];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map(l => [l.name, l.phone, l.source, l.sources.join(' | '), l.campaign, l.ad, l.property, l.stage, l.lostReason, owners[l.ownerId], l.budget, l.roomPref, l.moveIn,
    l.createdAt, l.nextAction, l.nextActionDue, l.consent ? `yes (${l.consent.channel}, ${l.consent.at})` : 'no'].map(esc).join(','));
  return [head.map(esc).join(','), ...lines].join('\n');
}

export default function LeadsTable({ leads, owners, properties, initialQuery, initialView, initialMode = 'table', now }: {
  leads: Lead[]; owners: Record<string, string>; properties: string[]; initialQuery: string; initialView: View; initialMode?: 'table' | 'board'; now: number;
}) {
  const router = useRouter();
  const { openNewLead } = useLive();
  const [mode, setMode] = useState(initialMode);
  const [view, setView] = useState<View>(initialView);
  const [q, setQ] = useState(initialQuery);
  const [prop, setProp] = useState<string | undefined>();
  const [src, setSrc] = useState<string | undefined>();
  const [stage, setStage] = useState<Stage | undefined>();
  const [picked, setPicked] = useState<React.Key[]>([]);
  const [calling, setCalling] = useState(false);
  const { message } = App.useApp();
  const pickedLeads = leads.filter(l => picked.includes(l.id));
  const callable = pickedLeads.filter(l => l.consent && !l.consent.revokedAt && !l.optedOut);
  const bulkCall = async () => {
    setCalling(true);
    const r = await bulkCallAction(callable.map(l => l.id));
    setCalling(false);
    if (!r.ok) { message.error({ content: r.error, duration: 7 }); return; }
    const parts = [r.live && `${r.live} real call${r.live > 1 ? 's' : ''} scheduled on Bolna (starting in about 2 minutes)`, r.simulated && `${r.simulated} simulated call${r.simulated > 1 ? 's' : ''} starting now`, r.skipped && `${r.skipped} skipped (no consent)`].filter(Boolean);
    message.success({ content: parts.join(' · ') || 'Nothing to call', duration: 6 });
    if (r.error) message.warning({ content: `Bolna batch failed: ${r.error}`, duration: 8 });
    setPicked([]);
    router.refresh();
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return leads.filter(l => {
      if (view === 'attention' && !(isOverdue(l, now) || l.stage === 'New' || l.stage === 'Not reachable' || l.needsHuman)) return false;
      if (view === 'today' && now - Date.parse(l.createdAt) > 86_400_000) return false;
      if (view === 'visits' && l.stage !== 'Visit scheduled') return false;
      if (view === 'won' && !['Booked', 'Tenant'].includes(l.stage)) return false;
      if (view === 'lost' && l.stage !== 'Lost') return false;
      if (prop && l.property !== prop) return false;
      if (src && !l.sources.includes(src as Lead['source'])) return false;
      if (stage && l.stage !== stage) return false;
      if (needle && !`${l.name} ${l.phone} ${l.property} ${l.college} ${l.campaign}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [leads, view, q, prop, src, stage, now]);

  const columns: ColumnsType<Lead> = [
    {
      title: 'Lead', key: 'name', fixed: 'left', width: 230, sorter: (a, b) => a.name.localeCompare(b.name),
      render: (_, l) => (
        <div className="flex items-center gap-3">
          <Initials name={l.name} size={34} />
          <div className="min-w-0">
            <div className="truncate font-semibold">{l.name}{l.needsHuman && <Tooltip title="AI handed this chat to staff"><span className="ml-1.5 inline-block size-2 rounded-full bg-coral align-middle" /></Tooltip>}</div>
            <div className="text-xs text-muted tabular">{l.phone}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Source', key: 'source', width: 220,
      render: (_, l) => (
        <div>
          <div className="flex items-center gap-1">
            <SourceTag source={l.source} />
            {l.sources.length > 1 && <Tooltip title={`Also enquired via ${l.sources.filter(s => s !== l.source).join(', ')} (merged on phone number)`}><span className="rounded-full bg-soft px-1.5 text-[11px] text-muted">+{l.sources.length - 1}</span></Tooltip>}
          </div>
          {l.campaign && <div className="mt-1 truncate text-xs text-muted">{l.campaign}</div>}
        </div>
      ),
    },
    { title: 'Property', dataIndex: 'property', width: 150, render: (p: string) => p || <span className="text-faint">Not chosen</span> },
    { title: 'Stage', dataIndex: 'stage', width: 150, sorter: (a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage), render: (s: Stage) => <StageTag stage={s} /> },
    {
      title: 'Next step', key: 'next', width: 240, sorter: (a, b) => (a.nextActionDue ?? '9').localeCompare(b.nextActionDue ?? '9'),
      render: (_, l) => (
        <div>
          <div className="truncate">{l.nextAction}</div>
          {l.nextActionDue && <div className={`text-xs ${isOverdue(l, now) ? 'font-medium text-coral' : 'text-muted'}`}>{isOverdue(l, now) && <WarningOutlined />} due {relTime(l.nextActionDue, now)}</div>}
        </div>
      ),
    },
    { title: 'Budget', dataIndex: 'budget', width: 100, align: 'right', sorter: (a, b) => (a.budget ?? 0) - (b.budget ?? 0), render: (b: number | null) => <span className="tabular">{money(b)}</span> },
    { title: 'Owner', dataIndex: 'ownerId', width: 130, render: (id: string) => owners[id] },
    { title: 'Created', dataIndex: 'createdAt', width: 110, defaultSortOrder: 'descend', sorter: (a, b) => a.createdAt.localeCompare(b.createdAt), render: (d: string) => <span className="text-muted">{relTime(d, now)}</span> },
    {
      title: 'Consent', key: 'consent', width: 84, align: 'center',
      render: (_, l) => l.consent && !l.consent.revokedAt
        ? <Tooltip title={`Consent via ${l.consent.channel}, notice ${l.consent.noticeVersion}`}><SafetyCertificateOutlined className="text-lime-deep" /></Tooltip>
        : <Tooltip title={l.optedOut ? 'Opted out' : 'No calling consent: WhatsApp replies only'}><span className="inline-block size-2 rounded-full bg-sun" /></Tooltip>,
    },
  ];

  const exportCsv = () => {
    const blob = new Blob([toCsv(rows, owners)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader
        eyebrow={mode === 'board' ? 'Pipeline' : 'Leads'}
        title={mode === 'board' ? 'Pipeline board' : 'All leads'}
        subtitle={mode === 'board' ? 'Drag a card to move its stage. Lost needs a reason.' : `${rows.length} of ${leads.length} leads · every source, merged on phone number`}
        extra={<>
          <Segmented value={mode} onChange={v => setMode(v as 'table' | 'board')} options={[{ value: 'table', icon: <UnorderedListOutlined />, label: 'Table' }, { value: 'board', icon: <ProjectOutlined />, label: 'Board' }]} />
          <Button icon={<DownloadOutlined />} onClick={exportCsv}>Export CSV</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openNewLead}>New lead</Button>
        </>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<View> options={VIEWS} value={view} onChange={setView} />
        <Input prefix={<SearchOutlined className="text-muted" />} placeholder="Name, phone, college, campaign" allowClear value={q} onChange={e => setQ(e.target.value)} className="!w-[260px] !rounded-full" />
        <Select allowClear placeholder="Property" className="w-[160px]" value={prop} onChange={setProp} options={properties.map(p => ({ value: p, label: p }))} />
        <Select allowClear placeholder="Source" className="w-[140px]" value={src} onChange={setSrc} options={SOURCES.map(s => ({ value: s, label: s }))} />
        {mode === 'table' && <Select allowClear placeholder="Stage" className="w-[150px]" value={stage} onChange={setStage} options={STAGES.map(s => ({ value: s, label: s }))} />}
      </div>
      {mode === 'board' ? (
        <PipelineBoard key={rows.map(r => r.id).join()} leads={rows} owners={owners} now={now} />
      ) : (
        <div className="overflow-hidden rounded-[24px] border border-line/70 bg-white shadow-card">
          <Table<Lead>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            scroll={{ x: 1400 }}
            pagination={{ pageSize: 15, showSizeChanger: false, className: '!px-5' }}
            onRow={l => ({ onClick: () => router.push(`/leads/${l.id}`) })}
            rowClassName={l => (isOverdue(l, now) ? 'row-overdue' : '')}
            rowSelection={{ selectedRowKeys: picked, onChange: setPicked, columnWidth: 44 }}
          />
        </div>
      )}
      <AnimatePresence>
        {picked.length > 0 && mode === 'table' && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink py-2 pl-5 pr-2 text-white shadow-2xl">
            <span className="text-[13.5px]"><b>{picked.length}</b> selected{callable.length !== picked.length && <span className="text-white/50"> · {callable.length} with calling consent</span>}</span>
            <Button shape="round" icon={<PhoneOutlined />} loading={calling} disabled={!callable.length} onClick={bulkCall} className="!border-0 !bg-lime !text-ink">AI call {callable.length}</Button>
            <Button shape="circle" type="text" icon={<CloseOutlined />} onClick={() => setPicked([])} className="!text-white/70" />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
