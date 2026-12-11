import { notFound, redirect } from 'next/navigation';
import LeadRecord from '@/components/lead/LeadRecord';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { leadBundle, markRead, requestTime } from '@/lib/store';

export default async function LeadPage(props: PageProps<'/leads/[id]'>) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role === 'Warden') redirect('/guard');
  const { id } = await props.params;
  await tick();
  const b = leadBundle(user, id);
  if (!b) notFound();
  markRead(user, id);
  return <LeadRecord initial={{ ...b, now: requestTime() }} />;
}
