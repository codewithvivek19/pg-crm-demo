import { redirect } from 'next/navigation';
import SettingsView from '@/components/SettingsView';
import { getUser } from '@/lib/session';
import { getSettings } from '@/lib/store';
import { integrationView } from '@/lib/integrationsView';
import { PROPERTIES } from '@/lib/seed';

export default async function SettingsPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  if (!['Owner', 'Manager'].includes(user.role)) redirect('/');
  return <SettingsView view={integrationView()} settings={{ ...getSettings() }} properties={PROPERTIES.map(p => p.name)} />;
}
