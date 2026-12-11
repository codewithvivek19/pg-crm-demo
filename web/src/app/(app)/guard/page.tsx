import { redirect } from 'next/navigation';
import GuardDesk from '@/components/GuardDesk';
import { getUser } from '@/lib/session';
import { walkInsToday } from '@/lib/store';

export default async function GuardPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  const property = user.properties[0] ?? 'Kamla Nagar';
  const today = walkInsToday(user, property)
    .map(l => ({ id: l.id, name: l.name, at: l.createdAt }));
  return <GuardDesk property={property} today={today} />;
}
