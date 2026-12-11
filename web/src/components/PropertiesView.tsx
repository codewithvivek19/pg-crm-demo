'use client';
// Properties & beds: portfolio bar, property list, and a floor-by-floor bed map with tenant and vacancy details.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Segmented, Tooltip } from 'antd';
import { ArrowRightOutlined, CalendarOutlined, HomeOutlined, ThunderboltOutlined, UserOutlined, CloseOutlined } from '@ant-design/icons';
import { AnimatePresence, motion } from 'motion/react';
import type { BedStatus, PropertyOverview } from '@/lib/beds';
import { cn } from '@/lib/cn';
import { CountUp } from './fx';
import { Initials, money } from './leadUi';

type Bed = PropertyOverview['floors'][number]['rooms'][number]['beds'][number];
type Room = PropertyOverview['floors'][number]['rooms'][number];

const STATUS: Record<BedStatus, { label: string; tile: string; dot: string; text: string }> = {
  vacant: { label: 'Vacant', tile: 'bg-lime text-lime-deep ring-lime-deep/25', dot: 'bg-lime', text: 'text-lime-deep' },
  reserved: { label: 'Reserved', tile: 'bg-lilac text-lilac-deep ring-lilac-deep/25', dot: 'bg-lilac', text: 'text-lilac-deep' },
  notice: { label: 'On notice', tile: 'bg-sun text-[#5c4300] ring-[#5c4300]/20', dot: 'bg-sun', text: 'text-[#7a5200]' },
  occupied: { label: 'Occupied', tile: 'bg-ink text-white/80 ring-ink/30', dot: 'bg-ink', text: 'text-ink' },
};
const ORDER: BedStatus[] = ['occupied', 'notice', 'reserved', 'vacant'];
const initials = (n?: string) => (n ? n.split(' ').map(w => w[0]).join('').slice(0, 2) : '');
const fmtDay = (d?: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

function StackBar({ counts, total, className, animate = true }: { counts: Record<BedStatus, number>; total: number; className?: string; animate?: boolean }) {
  return (
    <div className={cn('flex overflow-hidden rounded-full bg-soft', className)}>
      {ORDER.map((s, i) => (
        <motion.span key={s} className={cn('h-full', STATUS[s].dot)}
          initial={animate ? { width: 0 } : false} animate={{ width: `${(counts[s] / total) * 100}%` }}
          transition={{ duration: 0.9, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }} />
      ))}
    </div>
  );
}

function BedTile({ bed, index, dim, selected, onClick }: { bed: Bed; index: number; dim: boolean; selected: boolean; onClick: () => void }) {
  const st = STATUS[bed.status];
  const who = bed.tenant ?? bed.reservedFor;
  return (
    <Tooltip mouseEnterDelay={0.25} title={<span>{bed.label} · {st.label}{who ? ` · ${who}` : ''}{bed.leavesOn ? ` · leaves ${fmtDay(bed.leavesOn)}` : ''}</span>}>
      <motion.button type="button" onClick={onClick} aria-label={`Bed ${bed.label}, ${st.label}`}
        initial={{ opacity: 0, scale: 0.4, filter: 'blur(4px)' }}
        animate={{ opacity: dim ? 0.18 : 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.45, delay: Math.min(index * 0.012, 0.9), ease: [0.16, 1, 0.3, 1] }}
        whileHover={{ y: -2 }}
        className={cn('relative flex h-10 w-9 flex-col items-center justify-end rounded-[9px] pb-1 text-[10px] font-semibold tabular outline-none transition-shadow focus-visible:ring-2',
          st.tile, selected && 'ring-[3px] ring-offset-2 ring-offset-white')}>
        <span className="absolute inset-x-1.5 top-1.5 h-2 rounded-[3px] bg-current opacity-20" />
        {bed.status === 'vacant' ? <span className="text-[13px] leading-none">+</span> : initials(who)}
      </motion.button>
    </Tooltip>
  );
}

function RoomBlock({ room, start, filter, sel, onPick }: { room: Room; start: number; filter: BedStatus | null; sel: string | null; onPick: (b: Bed, r: Room) => void }) {
  const free = room.beds.filter(b => b.status === 'vacant').length;
  return (
    <div className={cn('rounded-[14px] border bg-white p-2 transition-colors', free ? 'border-lime-deep/25' : 'border-line/80')}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 px-0.5">
        <span className="text-[12px] font-semibold tabular">{room.no}</span>
        <span className="text-[10.5px] text-muted">{room.type === 'Twin sharing' ? 'Twin' : room.type === 'Triple sharing' ? 'Triple' : 'Single'}{room.ac ? ' · AC' : ''}</span>
      </div>
      <div className="flex gap-1.5">
        {room.beds.map((b, i) => <BedTile key={b.id} bed={b} index={start + i} dim={!!filter && b.status !== filter} selected={sel === b.id} onClick={() => onPick(b, room)} />)}
      </div>
    </div>
  );
}

export default function PropertiesView({ properties }: { properties: PropertyOverview[] }) {
  const [pid, setPid] = useState(properties[0]?.id);
  const [filter, setFilter] = useState<BedStatus | null>(null);
  const [pick, setPick] = useState<{ bed: Bed; room: Room } | null>(null);
  const [sort, setSort] = useState<'free' | 'name'>('free');
  const p = properties.find(x => x.id === pid) ?? properties[0];

  const total = useMemo(() => {
    const c = { occupied: 0, notice: 0, reserved: 0, vacant: 0 } as Record<BedStatus, number>;
    properties.forEach(x => ORDER.forEach(s => { c[s] += x.counts[s]; }));
    return { c, beds: properties.reduce((s, x) => s + x.beds, 0), revenue: properties.reduce((s, x) => s + x.revenue, 0), pipeline: properties.reduce((s, x) => s + x.pipeline, 0) };
  }, [properties]);
  const list = useMemo(() => [...properties].sort((a, b) => (sort === 'free' ? b.counts.vacant - a.counts.vacant : a.name.localeCompare(b.name))), [properties, sort]);

  if (!p) return <p className="text-muted">No properties assigned to you.</p>;
  const filled = total.c.occupied + total.c.notice;
  const occ = Math.round(((p.counts.occupied + p.counts.notice) / p.beds) * 100);
  const leaving = p.floors.flatMap(f => f.rooms.flatMap(r => r.beds.filter(b => b.status === 'notice').map(b => ({ b, r })))).sort((a, b) => (a.b.leavesOn ?? '').localeCompare(b.b.leavesOn ?? ''));
  const matches = pick?.bed.status === 'vacant' || pick?.bed.status === 'notice'
    ? [...p.leads].sort((a, b) => Number(b.roomPref === pick.room.type) - Number(a.roomPref === pick.room.type))
    : p.leads;
  // stagger order for the fill-in animation: top floor first
  const starts = new Map<string, number>();
  [...p.floors].reverse().flatMap(f => f.rooms).reduce((n, r) => { starts.set(r.id, n); return n + r.beds.length; }, 0);

  return (
    <div className="pb-8">
      {/* portfolio header */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-6 pt-1">
        <div className="max-w-2xl">
          <h1 className="font-display text-[44px] leading-[1.02] tracking-[-0.02em]">Properties &amp; beds</h1>
          <p className="mt-2 text-[15px] text-ink-2">
            <b className="tabular">{filled}</b> of <span className="tabular">{total.beds}</span> beds filled across {properties.length} PGs.{' '}
            <b className="tabular text-lime-deep">{total.c.vacant}</b> free now, <b className="tabular text-[#7a5200]">{total.c.notice}</b> freeing up soon, and <b className="tabular">{total.pipeline}</b> open leads to fill them.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[12px] text-muted">Monthly rent roll</div>
          <div className="font-display text-[40px] leading-none tabular"><CountUp value={total.revenue / 100000} decimals={1} prefix="₹" suffix=" L" /></div>
        </div>
      </header>

      <div className="mb-6">
        <StackBar counts={total.c} total={total.beds} className="h-3" />
        <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-muted">
          {ORDER.map(s => <span key={s} className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-full', STATUS[s].dot)} />{STATUS[s].label} <b className="tabular text-ink">{total.c[s]}</b></span>)}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[290px_minmax(0,1fr)]">
        {/* property list */}
        <aside>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[13px] font-semibold">{properties.length} properties</span>
            <Segmented size="small" value={sort} onChange={v => setSort(v as typeof sort)} options={[{ value: 'free', label: 'Most free' }, { value: 'name', label: 'A–Z' }]} />
          </div>
          <div className="scroll-thin flex gap-2 overflow-x-auto pb-1 2xl:flex-col 2xl:overflow-visible">
            {list.map(x => {
              const active = x.id === p.id;
              return (
                <button key={x.id} type="button" onClick={() => { setPid(x.id); setPick(null); setFilter(null); }}
                  className={cn('relative w-[220px] shrink-0 rounded-[16px] px-4 py-3 text-left transition-colors 2xl:w-auto', active ? 'text-white' : 'bg-white hover:bg-panel')}>
                  {active && <motion.span layoutId="prop-active" className="absolute inset-0 rounded-[16px] bg-ink" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
                  <span className="relative flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-semibold">{x.name}</span>
                      <span className={cn('text-[12px]', active ? 'text-white/55' : 'text-muted')}>{x.gender} · {money(x.rentFrom)}+</span>
                    </span>
                    <span className="text-right">
                      <span className={cn('block font-display text-[26px] leading-none tabular', active ? 'text-lime' : x.counts.vacant ? 'text-lime-deep' : 'text-faint')}>{x.counts.vacant}</span>
                      <span className={cn('text-[10.5px]', active ? 'text-white/50' : 'text-faint')}>free</span>
                    </span>
                  </span>
                  <StackBar counts={x.counts} total={x.beds} animate={false} className={cn('relative mt-2.5 h-1.5', active && 'bg-white/10')} />
                </button>
              );
            })}
          </div>
        </aside>

        {/* selected property */}
        <section className="min-w-0 rounded-[24px] bg-panel p-5 ring-1 ring-line/70 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[12.5px] text-muted"><HomeOutlined /> {p.gender} PG · {p.floors.length} floors · {p.floors.reduce((s, f) => s + f.rooms.length, 0)} rooms</div>
              <AnimatePresence mode="wait">
                <motion.h2 key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
                  className="mt-1 font-display text-[38px] leading-none tracking-[-0.02em]">{p.name}</motion.h2>
              </AnimatePresence>
              <div className="mt-2 text-[13px] text-ink-2">{money(p.rentFrom)} – {money(p.rentTo)} a month · {p.pipeline} open leads · {p.visits} visits booked</div>
            </div>
            <div className="flex items-end gap-6">
              <div><div className="text-[12px] text-muted">Occupancy</div><div className="font-display text-[34px] leading-none tabular"><CountUp key={p.id} value={occ} suffix="%" /></div></div>
              <div><div className="text-[12px] text-muted">Rent roll</div><div className="font-display text-[34px] leading-none tabular"><CountUp key={p.id + 'r'} value={p.revenue / 100000} decimals={1} prefix="₹" suffix=" L" /></div></div>
            </div>
          </div>

          {/* legend doubles as filter */}
          <div className="mt-5 flex flex-wrap gap-2">
            {ORDER.map(s => (
              <button key={s} type="button" onClick={() => setFilter(filter === s ? null : s)}
                className={cn('flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                  filter === s ? 'bg-ink text-white' : 'bg-white text-ink-2 ring-1 ring-line hover:ring-ink/40')}>
                <span className={cn('size-2.5 rounded-[3px]', STATUS[s].dot, filter === s && s === 'occupied' && 'bg-white')} />{STATUS[s].label}<span className="tabular opacity-60">{p.counts[s]}</span>
              </button>
            ))}
            {filter && <button type="button" onClick={() => setFilter(null)} className="px-2 text-[12.5px] text-muted hover:text-ink">Show all</button>}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
            {/* floor plan */}
            <div key={p.id} className="space-y-4">
              {[...p.floors].reverse().map(f => (
                <div key={f.no} className="grid grid-cols-[74px_minmax(0,1fr)] gap-3">
                  <div className="pt-2">
                    <div className="text-[13px] font-semibold">{f.no === 0 ? 'Ground' : `Floor ${f.no}`}</div>
                    <div className="text-[11.5px] text-muted tabular">{f.rooms.flatMap(r => r.beds).filter(b => b.status === 'vacant').length} free</div>
                  </div>
                  <div className="flex flex-wrap gap-2 border-l border-dashed border-line pl-3">
                    {f.rooms.map(r => <RoomBlock key={r.id} room={r} start={starts.get(r.id) ?? 0} filter={filter} sel={pick?.bed.id ?? null} onPick={(bed, room) => setPick({ bed, room })} />)}
                  </div>
                </div>
              ))}
            </div>

            {/* detail rail */}
            <div className="space-y-3 lg:self-start">
              <AnimatePresence mode="wait">
                {pick ? (
                  <motion.div key={pick.bed.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.22 }}
                    className={cn('relative rounded-[18px] p-4', pick.bed.status === 'occupied' ? 'bg-ink text-white' : pick.bed.status === 'vacant' ? 'bg-lime' : pick.bed.status === 'reserved' ? 'bg-lilac' : 'bg-sun')}>
                    <button type="button" aria-label="Close" onClick={() => setPick(null)} className="absolute right-3 top-3 bg-transparent opacity-60 hover:opacity-100"><CloseOutlined /></button>
                    <div className="text-[12px] opacity-70">Bed {pick.bed.label} · {pick.room.type}{pick.room.ac ? ' · AC' : ''}</div>
                    <div className="mt-1 font-display text-[28px] leading-tight">{STATUS[pick.bed.status].label}</div>
                    <div className="mt-1 text-[14px] font-semibold tabular">{money(pick.bed.rent)} / month</div>
                    {pick.bed.tenant && (
                      <div className="mt-3 flex items-center gap-2.5">
                        <Initials name={pick.bed.tenant} size={32} />
                        <div className="text-[13px]"><div className="font-semibold">{pick.bed.tenant}</div><div className="opacity-70">Since {fmtDay(pick.bed.since)}{pick.bed.leavesOn ? ` · leaves ${fmtDay(pick.bed.leavesOn)}` : ''}</div></div>
                      </div>
                    )}
                    {pick.bed.reservedFor && <div className="mt-3 text-[13px]"><UserOutlined /> Held for <b>{pick.bed.reservedFor}</b> · deposit pending</div>}
                    {pick.bed.status === 'vacant' && <p className="mt-2 text-[12.5px] text-lime-deep">Free now. The AI agent offers this room type to matching leads below.</p>}
                  </motion.div>
                ) : (
                  <motion.div key="leaving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-[18px] bg-white p-4 ring-1 ring-line/70">
                    <div className="flex items-center gap-2 text-[13px] font-semibold"><CalendarOutlined className="text-[#7a5200]" /> Freeing up soon</div>
                    {leaving.length ? (
                      <ol className="mt-2 list-none space-y-1.5 p-0">
                        {leaving.slice(0, 5).map(({ b, r }) => (
                          <li key={b.id}>
                            <button type="button" onClick={() => setPick({ bed: b, room: r })} className="flex w-full items-center justify-between gap-2 rounded-[10px] bg-transparent px-1.5 py-1 text-left text-[12.5px] hover:bg-soft">
                              <span><b className="tabular">{b.label}</b> · {b.tenant}</span><span className="text-muted tabular">{fmtDay(b.leavesOn)}</span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    ) : <p className="mt-1 text-[12.5px] text-muted">Nobody is on notice here.</p>}
                    <p className="mt-2 text-[11.5px] text-faint">Pick any bed to see who is in it.</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="rounded-[18px] bg-white p-4 ring-1 ring-line/70">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13px] font-semibold"><ThunderboltOutlined className="text-lime-deep" /> Leads for {pick && pick.bed.status !== 'occupied' ? `this ${pick.room.type.toLowerCase()} bed` : p.name}</span>
                  <span className="text-[12px] text-muted tabular">{p.pipeline}</span>
                </div>
                <ol className="mt-2 list-none space-y-1 p-0">
                  {matches.slice(0, 6).map(l => (
                    <li key={l.id}>
                      <Link href={`/leads/${l.id}`} className="group flex items-center gap-2.5 rounded-[12px] px-1.5 py-1.5 hover:bg-soft">
                        <Initials name={l.name} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">{l.name}</span>
                          <span className={cn('block truncate text-[11.5px]', pick && l.roomPref === pick.room.type ? 'font-medium text-lime-deep' : 'text-muted')}>{l.roomPref} · {money(l.budget)}</span>
                          <span className="block truncate text-[11px] text-faint">{l.stage} · {l.moveIn}</span>
                        </span>
                        <ArrowRightOutlined className="text-[11px] text-faint group-hover:text-ink" />
                      </Link>
                    </li>
                  ))}
                  {!matches.length && <li className="text-[12.5px] text-muted">No open leads for this property yet.</li>}
                </ol>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
