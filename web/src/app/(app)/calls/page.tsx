import { redirect } from 'next/navigation';
import CallsView from '@/components/CallsView';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { callsList, requestTime } from '@/lib/store';

export default async function CallsPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role === 'Warden') redirect('/guard');
  await tick();
  return <CallsView initial={callsList(user)} now={requestTime()} />;
}
