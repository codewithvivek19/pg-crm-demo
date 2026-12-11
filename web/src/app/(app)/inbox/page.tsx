import { redirect } from 'next/navigation';
import Inbox from '@/components/Inbox';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { conversations, requestTime, SLA_MIN, users } from '@/lib/store';

export default async function InboxPage(props: PageProps<'/inbox'>) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role === 'Warden') redirect('/guard');
  await tick();
  const sp = await props.searchParams;
  const agents = users().filter(u => u.role !== 'Warden').map(u => ({ id: u.id, name: u.name }));
  return <Inbox initial={conversations(user)} initialId={typeof sp.lead === 'string' ? sp.lead : undefined} agents={agents} me={user.id} slaMin={SLA_MIN} now={requestTime()} />;
}
