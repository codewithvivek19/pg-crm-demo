import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { getUser } from '@/lib/session';
import { tick } from '@/lib/automation';
import { navCounts } from '@/lib/store';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  const user = await getUser();
  if (!user) redirect('/login');
  await tick();
  return <AppShell user={user} counts={navCounts(user)}>{children}</AppShell>;
}
