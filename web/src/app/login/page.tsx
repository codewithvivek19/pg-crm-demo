import { redirect } from 'next/navigation';
import { getUser } from '@/lib/session';
import LoginForm from './LoginForm';

export default async function LoginPage() {
  if (await getUser()) redirect('/');
  return <LoginForm />;
}
