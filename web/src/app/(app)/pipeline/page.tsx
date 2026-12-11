import LeadsPage from '../leads/page';

/** The leads page in board mode, so the sidebar highlights Pipeline. */
export default async function PipelinePage(props: PageProps<'/pipeline'>) {
  const sp = await props.searchParams;
  return LeadsPage({ ...props, searchParams: Promise.resolve({ ...sp, mode: 'board' }) } as unknown as PageProps<'/leads'>);
}
