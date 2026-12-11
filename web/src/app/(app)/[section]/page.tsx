import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/session';

// Modules that arrive in later milestones of docs/VERCEL_DEMO_PLAN.md
const COMING: Record<string, { title: string; text: string; milestone: string; points: string[] }> = {
  visits: { title: 'Visits', text: 'A visit calendar for every property, with reminders and no-show tracking.', milestone: 'M6', points: ['Week view per property', 'WhatsApp reminder 2 h before', 'Guard marks arrival'] },
  tenants: { title: 'Tenants', text: 'Turn bookings into tenants, then rent reminders with UPI links, renewals and exits.', milestone: 'M6', points: ['Rent due list', 'UPI payment links', 'Renewal and exit flow'] },
  properties: { title: 'Properties & beds', text: 'A bed grid for all 8 properties: occupied, vacant, on notice.', milestone: 'M6', points: ['Room and bed map', 'Vacancy feeds the AI agent', 'Pricing per room type'] },
  reports: { title: 'Reports', text: 'Funnel by source and campaign, cost per booking, voice agent and staff performance.', milestone: 'M8', points: ['Cost per booking by ad', 'Staff activity', 'CSV / Excel export'] },
  assistant: { title: 'AI assistant', text: 'Ask the CRM in plain language, get a daily summary, approve risky changes.', milestone: 'M7', points: ['“Which leads went cold this week?”', 'Daily owner summary', 'Audit log of every AI action'] },
};

export default async function ComingSoon(props: PageProps<'/[section]'>) {
  if (!(await getUser())) redirect('/login');
  const { section } = await props.params;
  const c = COMING[section];
  if (!c) notFound();
  return (
    <div className="pt-2">
      <div className="relative overflow-hidden rounded-[28px] bg-lilac-soft p-10">
        <div className="absolute -top-20 -right-20 size-72 rounded-full bg-lilac blur-3xl" />
        <div className="relative max-w-[620px]">
          <span className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-lime">Coming in milestone {c.milestone}</span>
          <h1 className="mt-5 font-display text-[56px] leading-none">{c.title}</h1>
          <p className="mt-3 text-[16px] text-ink-2">{c.text}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {c.points.map(p => <span key={p} className="rounded-full bg-white px-3 py-1.5 text-[13px]">{p}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
