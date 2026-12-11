import EnquiryForm from './EnquiryForm';

export const metadata = { title: 'Find your PG · North Campus Stays' };

export default async function EnquirePage(props: PageProps<'/enquire'>) {
  const sp = await props.searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  return <EnquiryForm src={one('src')} property={one('p')} utm={{ utm_source: one('utm_source'), utm_campaign: one('utm_campaign'), utm_content: one('utm_content') }} />;
}
