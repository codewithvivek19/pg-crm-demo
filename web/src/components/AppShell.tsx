'use client';
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Button, Drawer, Dropdown, Input, Tooltip, type InputRef } from 'antd';
import {
  AppstoreOutlined, TeamOutlined, ProjectOutlined, WhatsAppOutlined, PhoneOutlined, CalendarOutlined,
  KeyOutlined, ApartmentOutlined, SafetyOutlined, BarChartOutlined, RobotOutlined, SettingOutlined, BellOutlined,
  PlusOutlined, SearchOutlined, LogoutOutlined, CheckOutlined, MenuOutlined, SwapOutlined, ExperimentOutlined, ArrowRightOutlined,
} from '@ant-design/icons';
import { logout, switchRole } from '@/app/actions/auth';
import { ROLES, type Role, type User } from '@/lib/types';
import { cn } from '@/lib/cn';
import { LiveProvider, useLive } from './LiveContext';
import NewLeadModal from './NewLeadModal';
import { Initials } from './leadUi';
import { LiveDot, Waveform } from './fx';

type NavItem = { key: string; icon: ReactNode; label: string; soon?: boolean; count?: 'leads' | 'inbox' | 'attention'; live?: boolean; roles?: Role[] };
const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Main', items: [
    { key: '/', icon: <AppstoreOutlined />, label: 'Dashboard' },
    { key: '/leads', icon: <TeamOutlined />, label: 'Leads', count: 'leads' },
    { key: '/pipeline', icon: <ProjectOutlined />, label: 'Pipeline' },
  ] },
  { group: 'Engage', items: [
    { key: '/inbox', icon: <WhatsAppOutlined />, label: 'WhatsApp inbox', count: 'inbox' },
    { key: '/calls', icon: <PhoneOutlined />, label: 'AI calls', live: true },
    { key: '/visits', icon: <CalendarOutlined />, label: 'Visits', soon: true },
  ] },
  { group: 'Operate', items: [
    { key: '/tenants', icon: <KeyOutlined />, label: 'Tenants', soon: true },
    { key: '/properties', icon: <ApartmentOutlined />, label: 'Properties & beds' },
    { key: '/reports', icon: <BarChartOutlined />, label: 'Reports', soon: true },
  ] },
  { group: 'Workspace', items: [
    { key: '/assistant', icon: <RobotOutlined />, label: 'AI assistant', soon: true },
    { key: '/settings', icon: <SettingOutlined />, label: 'Integrations', roles: ['Owner', 'Manager'] },
  ] },
];
const WARDEN_NAV = [{ group: 'Desk', items: [{ key: '/guard', icon: <SafetyOutlined />, label: 'Guard desk' }] }];
const ROLE_LABEL: Record<Role, string> = { Owner: 'Owner', Manager: 'Manager', 'Calling staff': 'Calling staff', Warden: 'Warden / guard' };

function Sidebar({ user, onNavigate }: { user: User; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { counts, live } = useLive();
  const [, start] = useTransition();
  const groups = user.role === 'Warden' ? WARDEN_NAV : NAV;
  const isActive = (k: string) => (k === '/' ? pathname === '/' : pathname.startsWith(k));

  const roleMenu = {
    items: [
      { key: 'title', type: 'group' as const, label: 'View the CRM as' },
      ...ROLES.map(r => ({ key: r, icon: r === user.role ? <CheckOutlined /> : <span className="inline-block w-3.5" />, label: ROLE_LABEL[r] })),
      { type: 'divider' as const },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Log out' },
    ],
    onClick: ({ key }: { key: string }) => start(() => (key === 'logout' ? logout() : key !== user.role ? switchRole(key as Role) : Promise.resolve())),
  };

  return (
    <div className="flex h-full flex-col">
      <Link href="/" className="mb-6 flex items-center gap-2.5 px-2" onClick={onNavigate}>
        <span className="flex size-9 items-center justify-center rounded-[12px] bg-ink font-display text-[22px] text-lime">n</span>
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-tight">North Campus Stays</span>
          <span className="block text-xs text-muted">Lead CRM</span>
        </span>
      </Link>
      <nav className="scroll-thin -mx-1 flex-1 overflow-y-auto px-1">
        {groups.map(g => (
          <div key={g.group} className="mb-4">
            <div className="mb-1 px-3 text-[11px] font-medium uppercase tracking-[.08em] text-faint">{g.group}</div>
            {g.items.filter((n: NavItem) => !n.roles || n.roles.includes(user.role)).map((n: NavItem) => {
              const active = isActive(n.key);
              const count = n.count ? counts[n.count] : 0;
              return (
                <Link
                  key={n.key}
                  href={n.key}
                  onClick={onNavigate}
                  className={cn(
                    'group relative mb-0.5 flex items-center gap-3 rounded-[14px] px-3 py-2 text-[14px] transition-colors',
                    active ? 'bg-white font-medium text-ink shadow-card' : 'text-ink-2 hover:bg-white/60',
                    n.soon && 'text-faint',
                  )}
                >
                  <span className={cn('text-[16px]', active ? 'text-ink' : 'text-muted')}>{n.icon}</span>
                  <span className="flex-1 truncate">{n.label}</span>
                  {n.soon && <span className="text-[10px] uppercase tracking-wider text-faint">soon</span>}
                  {n.live && live.length > 0 && <LiveDot color="#ff6b57" />}
                  {!!count && (
                    <span className={cn('min-w-6 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5',
                      n.count === 'inbox' ? 'bg-ink text-lime' : 'bg-soft text-muted')}>{count}</span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {user.role !== 'Warden' && (
        <Link href="/leads?view=attention" onClick={onNavigate} className="group mb-3 block rounded-[20px] bg-lime p-4 transition-transform hover:-translate-y-0.5">
          <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-lime-deep"><RobotOutlined /> Flow assist</div>
          <p className="text-[13px] leading-snug text-ink-2">
            {counts.attention ? <><b>{counts.attention} leads</b> need a nudge today. Review the list</> : 'Every follow-up is on time today.'}
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-medium text-white">Review <ArrowRightOutlined className="text-[10px] transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      )}

      <Dropdown menu={roleMenu} trigger={['click']} placement="topLeft">
        <button className="flex w-full items-center gap-3 rounded-[18px] border border-line/80 bg-white/70 p-2.5 text-left transition-colors hover:bg-white">
          <Initials name={user.name} size={36} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-muted">{ROLE_LABEL[user.role]} · demo</span>
          </span>
          <SwapOutlined className="text-muted" />
        </button>
      </Dropdown>
    </div>
  );
}

/** A floating pill while the AI agent is on a call (like a phone's live activity). */
function LiveCallDock() {
  const { live } = useLive();
  const pathname = usePathname();
  const shown = live.filter(c => !pathname.startsWith(`/leads/${c.leadId}`)).slice(0, 3);
  return (
    <div className="pointer-events-none fixed right-6 bottom-6 z-50 flex flex-col items-end gap-2">
      <AnimatePresence>
        {shown.map(c => (
          <motion.div key={c.id} initial={{ opacity: 0, y: 20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.9 }}>
            <Link href={`/leads/${c.leadId}`} className="pointer-events-auto flex items-center gap-3 rounded-full bg-ink py-2 pr-4 pl-2 text-white shadow-float">
              <span className="flex size-9 items-center justify-center rounded-full bg-lime text-ink"><PhoneOutlined /></span>
              <span className="leading-tight">
                <span className="block text-[13px] font-medium">AI calling {c.lead.split(' ')[0]}</span>
                <span className="block text-[11px] capitalize text-white/60">{c.status.replace('-', ' ')} · tap to listen in</span>
              </span>
              <Waveform active={c.status === 'in-progress'} bars={10} color="#d7f36a" className="h-5" />
            </Link>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function TopBar({ user, onMenu }: { user: User; onMenu: () => void }) {
  const router = useRouter();
  const { counts, openNewLead } = useLive();
  const ref = useRef<InputRef>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const staff = user.role !== 'Warden';
  return (
    <div className="sticky top-0 z-30 flex items-center gap-3 rounded-t-[28px] bg-panel/85 px-5 py-4 backdrop-blur-xl lg:px-8">
      <Button className="lg:hidden" shape="circle" icon={<MenuOutlined />} onClick={onMenu} aria-label="Menu" />
      {staff ? (
        <Input
          ref={ref}
          size="large"
          prefix={<SearchOutlined className="text-muted" />}
          suffix={<kbd className="hidden rounded-md bg-soft px-1.5 py-0.5 font-sans text-[11px] text-muted sm:inline">⌘ K</kbd>}
          placeholder="Search leads by name, phone or property…"
          className="max-w-[460px] !rounded-full !border-line !bg-white"
          onPressEnter={e => router.push(`/leads?q=${encodeURIComponent((e.target as HTMLInputElement).value)}`)}
        />
      ) : <div />}
      <div className="flex-1" />
      <Tooltip title="Sample data. WhatsApp and AI calls are simulated unless the number is on the demo list.">
        <span className="hidden items-center gap-1.5 rounded-full bg-sun-soft px-3 py-1.5 text-xs font-medium text-[#7a5200] md:inline-flex">
          <ExperimentOutlined /> Demo workspace
        </span>
      </Tooltip>
      {staff && (
        <>
          <Tooltip title={`${counts.inbox} chats need a reply`}>
            <Link href="/inbox" className="relative flex size-10 items-center justify-center rounded-full border border-line bg-white text-[16px] transition-colors hover:bg-soft">
              <WhatsAppOutlined />
              {counts.inbox > 0 && <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-wa text-[9px] font-bold text-white">{counts.inbox}</span>}
            </Link>
          </Tooltip>
          <Tooltip title={`${counts.attention} leads need attention`}>
            <Link href="/leads?view=attention" className="relative flex size-10 items-center justify-center rounded-full border border-line bg-white text-[16px] transition-colors hover:bg-soft">
              <BellOutlined />
              {counts.attention > 0 && <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-coral text-[9px] font-bold text-white">{counts.attention}</span>}
            </Link>
          </Tooltip>
          <Button type="primary" size="large" icon={<PlusOutlined />} onClick={openNewLead}>New lead</Button>
        </>
      )}
    </div>
  );
}

export default function AppShell({ user, counts, children }: { user: User; counts: { attention: number; inbox: number; liveCalls: number; leads: number }; children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [newLead, setNewLead] = useState(false);
  const open = useCallback(() => setNewLead(true), []);
  return (
    <LiveProvider initial={counts} openNewLead={open}>
      <div className="flex min-h-screen bg-canvas">
        <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 px-4 py-5 lg:block">
          <Sidebar user={user} />
        </aside>
        <Drawer open={menu} onClose={() => setMenu(false)} placement="left" size={280} styles={{ body: { padding: 16, background: '#ebe9e4' } }} closable={false}>
          <Sidebar user={user} onNavigate={() => setMenu(false)} />
        </Drawer>
        <div className="min-w-0 flex-1 p-2 lg:p-3 lg:pl-0">
          <div className="min-h-[calc(100vh-24px)] rounded-[28px] border border-white bg-panel shadow-card">
            <TopBar user={user} onMenu={() => setMenu(true)} />
            <main className="px-5 pb-12 lg:px-8">{children}</main>
          </div>
        </div>
      </div>
      <NewLeadModal open={newLead} onClose={() => setNewLead(false)} />
      <LiveCallDock />
    </LiveProvider>
  );
}

export function PageHeader({ title, subtitle, extra, eyebrow }: { title: ReactNode; subtitle?: ReactNode; extra?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 pt-2">
      <div>
        {eyebrow && <div className="mb-1 text-[13px] text-muted">{eyebrow}</div>}
        <h1 className="font-display text-[40px] leading-[1.05] tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {extra && <div className="flex flex-wrap items-center gap-2">{extra}</div>}
    </div>
  );
}
