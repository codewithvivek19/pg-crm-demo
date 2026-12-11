import { redirect } from 'next/navigation';
import PropertiesView from '@/components/PropertiesView';
import { getUser } from '@/lib/session';
import { propertiesOverview } from '@/lib/beds';
import { requestTime } from '@/lib/store';

export default async function PropertiesPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  const now = requestTime();
  const all = propertiesOverview(now);
  const mine = user.properties.length ? all.filter(p => user.properties.includes(p.name)) : all;
  return <PropertiesView properties={mine} />;
}
