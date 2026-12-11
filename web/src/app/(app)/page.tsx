import { redirect } from 'next/navigation';
import HomeDashboard from '@/components/HomeDashboard';
import { getUser } from '@/lib/session';
import { dashboardStats } from '@/lib/store';

export default async function HomePage() {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role === 'Warden') redirect('/guard');
  return <HomeDashboard user={user} stats={dashboardStats(user)} />;
}
