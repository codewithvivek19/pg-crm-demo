'use client';
import Link from 'next/link';
import { Button, Tooltip } from 'antd';
import {
  WhatsAppOutlined, PhoneOutlined, CheckCircleFilled, CloseCircleFilled, PlusOutlined, ArrowRightOutlined, ArrowUpOutlined,
  UserAddOutlined, SwapRightOutlined, CalendarOutlined, RobotOutlined, EditOutlined, CustomerServiceOutlined, LinkOutlined,
} from '@ant-design/icons';
import type { DashboardStats, FeedItem } from '@/lib/store';
import type { User } from '@/lib/types';
import { Aurora, AnimatedList, CountUp, LiveDot, Reveal, ShinyText, SpotlightCard } from './fx';
import { Initials, Panel, SourceTag, StageTag, SOURCE_COLOR, relTime } from './leadUi';
import { PageHeader } from './AppShell';
import { useLive } from './LiveContext';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

const FEED_ICON: Record<FeedItem['kind'], { icon: React.ReactNode; bg: string }> = {
  created: { icon: <UserAddOutlined />, bg: 'bg-sky text-[#0b4a78]' },
  whatsapp: { icon: <WhatsAppOutlined />, bg: 'bg-wa text-white' },
  call: { icon: <PhoneOutlined />, bg: 'bg-lime text-ink' },
  stage: { icon: <SwapRightOutlined />, bg: 'bg-lilac text-lilac-deep' },
  visit: { icon: <CalendarOutlined />, bg: 'bg-sun text-ink' },
  handover: { icon: <CustomerServiceOutlined />, bg: 'bg-coral text-white' },
  note: { icon: <EditOutlined />, bg: 'bg-white/15 text-white' },
  system: { icon: <RobotOutlined />, bg: 'bg-white/15 text-white' },
};

function Measure({ ok, label, value, target }: { ok: boolean; label: string; value: string; target: string }) {
  return (
    <Tooltip title={`Target: ${target}`}>
      <div className="rounded-[18px] border border-white/60 bg-white/55 px-3.5 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 text-[12px] text-ink-2">
          {label}
          {ok ? <CheckCircleFilled className="text-lime-deep" /> : <CloseCircleFilled className="text-coral" />}
        </div>
        <div className="mt-1 text-[22px] font-semibold tracking-tight tabular">{value}</div>
      </div>
    </Tooltip>
  );
}

export default function HomeDashboard({ user, stats }: { user: User; stats: DashboardStats }) {
  const { feed, now, openNewLead } = useLive();
  const ack = stats.ackMedianSec, call = stats.callMedianMin;
  const funnelMax = stats.funnel[0]?.count || 1;
  const srcMax = Math.max(1, ...stats.bySource.map(s => s.leads));
  const scope = user.properties.length ? user.properties.join(', ') : 'All 8 properties';

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={<>{greet()}, <em className="italic">{user.name.split(' ')[0]}</em></>}
        subtitle={`${scope} · your leads, automation and occupancy in one place`}
        extra={<>
          <Link href="/enquire" target="_blank"><Button size="large" icon={<LinkOutlined />}>Public enquiry form</Button></Link>
          <Button size="large" type="primary" icon={<PlusOutlined />} onClick={openNewLead}>Try it: create a lead</Button>
        </>}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Reveal className="xl:col-span-7">
          <div className="relative h-full min-h-[320px] overflow-hidden rounded-[28px] bg-[#fff6dc] p-7">
            <Aurora />
            <div className="relative flex h-full flex-col">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-ink px-3 py-1 text-xs font-medium text-white"><LiveDot color="#d7f36a" /> Speed to lead · live data</span>
              </div>
              <h2 className="mt-6 max-w-[560px] font-display text-[46px] leading-[1.02] text-ink sm:text-[54px]">
                Every enquiry answered in <em className="italic">{ack != null ? `${Math.round(ack)} seconds` : 'seconds'}</em>.
              </h2>
              <p className="mt-3 max-w-[460px] text-[15px] text-ink-2">
                WhatsApp goes out first, then the AI voice agent calls in Hinglish, books a visit and updates the lead. Targets from the scope of work:
              </p>
              <div className="mt-auto grid grid-cols-2 gap-2.5 pt-6 md:grid-cols-4">
                <Measure ok={ack != null && ack < 60} label="WhatsApp reply" value={ack != null ? `${Math.round(ack)} s` : '—'} target="under 1 minute" />
                <Measure ok={call != null && call < 10} label="First AI call" value={call != null ? `${call.toFixed(1)} min` : '—'} target="under 10 minutes" />
                <Measure ok={stats.sourcePct === 100} label="Source known" value={`${stats.sourcePct}%`} target="100% of leads" />
                <Measure ok={stats.overdue === 0} label="Overdue" value={String(stats.overdue)} target="0 follow-ups past due" />
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.08} className="xl:col-span-5">
          <div className="flex h-full max-h-[420px] min-h-[320px] flex-col overflow-hidden rounded-[28px] bg-ink p-5 text-white">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-[15px] font-semibold">
                <LiveDot color="#d7f36a" /> <ShinyText base="#ffffff" shine="#d7f36a">Live automation</ShinyText>
              </div>
              <span className="text-xs text-white/50">WhatsApp · AI calls · stages</span>
            </div>
            {feed.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-white/60">
                <RobotOutlined className="mb-2 text-2xl" />
                Loading activity…
              </div>
            ) : (
              <AnimatedList
                className="scroll-thin -mr-2 flex-1 space-y-1.5 overflow-y-auto pr-2"
                items={feed}
                render={f => (
                  <Link href={`/leads/${f.leadId}`} className="flex items-start gap-3 rounded-[16px] px-2 py-2 transition-colors hover:bg-white/[.06]">
                    <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] ${FEED_ICON[f.kind].bg}`}>{FEED_ICON[f.kind].icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{f.lead}</span>
                      <span className="line-clamp-2 block text-[12.5px] leading-snug text-white/65">{f.text}</span>
                    </span>
                    <span className="shrink-0 pt-0.5 text-[11px] text-white/40">{relTime(f.at, now || undefined)}</span>
                  </Link>
                )}
              />
            )}
          </div>
        </Reveal>
      </div>

      <Reveal delay={0.12} className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'New today', v: stats.newToday, cls: 'bg-lime', sub: 'leads in the last 24 h', href: '/leads?view=today' },
          { label: 'New this week', v: stats.newWeek, cls: 'bg-lilac', sub: 'across every source', href: '/leads' },
          { label: 'Visits scheduled', v: stats.visitsUpcoming, cls: 'bg-white border border-line/70', sub: 'booked by AI and staff', href: '/leads?view=visits' },
          { label: 'Booked · 30 days', v: stats.bookedMonth, cls: 'bg-ink text-white', sub: 'beds filled', href: '/leads?view=won' },
        ].map(k => (
          <Link key={k.label} href={k.href}>
            <SpotlightCard className={`group rounded-[24px] p-5 shadow-card transition-transform hover:-translate-y-0.5 ${k.cls}`} color={k.cls.includes('ink') ? 'rgba(215,243,106,.18)' : 'rgba(255,255,255,.6)'}>
              <div className="flex items-center justify-between text-[13px] font-medium opacity-80">{k.label}<ArrowUpOutlined className="rotate-45 opacity-0 transition-opacity group-hover:opacity-100" /></div>
              <div className="mt-3 font-display text-[52px] leading-none"><CountUp value={k.v} /></div>
              <div className="mt-2 text-[12px] opacity-60">{k.sub}</div>
            </SpotlightCard>
          </Link>
        ))}
      </Reveal>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Reveal delay={0.16} className="xl:col-span-5">
          <Panel title="Conversion funnel" extra={<span className="text-xs text-muted">all time</span>} className="h-full">
            <div className="space-y-2.5 px-5 pt-2 pb-5">
              {stats.funnel.map((f, i) => {
                const pct = Math.round((f.count / funnelMax) * 100);
                const prev = i ? stats.funnel[i - 1].count : 0;
                return (
                  <div key={f.stage}>
                    <div className="mb-1 flex items-baseline justify-between text-[13px]">
                      <span className="text-ink-2">{f.stage}</span>
                      <span className="tabular"><b className="text-ink">{f.count}</b>{i > 0 && <span className="ml-2 text-xs text-muted">{prev ? Math.round((f.count / prev) * 100) : 0}% of previous</span>}</span>
                    </div>
                    <div className="h-8 overflow-hidden rounded-[10px] bg-soft">
                      <div className="h-full rounded-[10px] transition-all duration-700" style={{ width: `${Math.max(pct, 4)}%`, background: ['#141414', '#5b45c2', '#9b87f5', '#ffd668', '#d7f36a'][i] }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </Reveal>

        <Reveal delay={0.2} className="xl:col-span-4">
          <Panel title="Leads by source" extra={<span className="flex items-center gap-1.5 text-xs text-muted"><span className="size-2 rounded-full bg-lime" /> booked</span>} className="h-full">
            <div className="space-y-2 px-5 pt-2 pb-5">
              {stats.bySource.map(s => (
                <div key={s.source} className="flex items-center gap-3 text-[13px]">
                  <span className="flex w-24 shrink-0 items-center gap-1.5 truncate text-ink-2"><span className="size-1.5 rounded-full" style={{ background: SOURCE_COLOR[s.source] }} />{s.source}</span>
                  <div className="relative h-5 flex-1 overflow-hidden rounded-full bg-soft">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-[#dcd7cc]" style={{ width: `${(s.leads / srcMax) * 100}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full bg-lime" style={{ width: `${(s.booked / srcMax) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right font-semibold tabular">{s.leads}</span>
                </div>
              ))}
            </div>
          </Panel>
        </Reveal>

        <Reveal delay={0.24} className="xl:col-span-3">
          <Panel title="Needs attention" extra={<Link href="/leads?view=attention" className="text-xs font-medium text-lilac-deep">View all</Link>} className="h-full">
            <div className="px-3 pb-3">
              {stats.attention.slice(0, 6).map(l => (
                <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center gap-3 rounded-[14px] px-2 py-2 transition-colors hover:bg-soft">
                  <Initials name={l.name} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{l.name}</span>
                    <span className="block truncate text-[12px] text-muted">{l.nextAction}</span>
                  </span>
                  <StageTag stage={l.stage} className="!px-2 text-[11px]" />
                </Link>
              ))}
            </div>
          </Panel>
        </Reveal>
      </div>

      <Reveal delay={0.28} className="mt-4">
        <Panel title="Occupancy by property" extra={<Link href="/properties" className="text-xs font-medium text-lilac-deep">Bed grid <ArrowRightOutlined /></Link>}>
          <div className="grid grid-cols-2 gap-3 px-5 pt-2 pb-5 md:grid-cols-4">
            {stats.occupancy.map(o => {
              const pct = Math.round((o.occupied / o.beds) * 100);
              return (
                <div key={o.name} className="rounded-[18px] bg-soft p-4">
                  <div className="flex items-center justify-between text-[13px] font-medium">{o.name}<span className={pct >= 90 ? 'text-lime-deep' : 'text-muted'}>{pct}%</span></div>
                  <div className="mt-3 flex gap-[3px]">
                    {Array.from({ length: 20 }, (_, i) => (
                      <span key={i} className="h-6 flex-1 rounded-[3px]" style={{ background: i < Math.round(pct / 5) ? '#141414' : '#ddd8ce' }} />
                    ))}
                  </div>
                  <div className="mt-2 text-[12px] text-muted"><b className="text-ink">{o.beds - o.occupied}</b> beds free of {o.beds}</div>
                </div>
              );
            })}
          </div>
        </Panel>
      </Reveal>
    </>
  );
}

export { SourceTag };
