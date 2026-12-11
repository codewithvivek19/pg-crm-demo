import { redirect } from 'next/navigation';
import LeadsTable from '@/components/LeadsTable';
import { getUser } from '@/lib/session';
import { listLeads, properties, requestTime, users } from '@/lib/store';

const VIEWS = ['all', 'attention', 'today', 'visits', 'won', 'lost'] as const;

export default async function LeadsPage(props: PageProps<'/leads'>) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role === 'Warden') redirect('/guard');
  const sp = await props.searchParams;
  const view = VIEWS.find(v => v === sp.view) ?? 'all';
  const owners = Object.fromEntries(users().map(u => [u.id, u.name]));
  const props_ = properties().map(p => p.name).filter(p => user.properties.length === 0 || user.properties.includes(p));
  return (
    <LeadsTable
      leads={listLeads(user).map(l => ({ ...l }))}
      owners={owners}
      properties={props_}
      initialQuery={typeof sp.q === 'string' ? sp.q : ''}
      initialView={view}
      initialMode={sp.mode === 'board' ? 'board' : 'table'}
      now={requestTime()}
    />
  );
}
