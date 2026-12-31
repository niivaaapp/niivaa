import { notFound } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import RecordingStudio from './RecordingStudio';

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: session, error } = await supabase
    .schema('minutes')
    .from('sessions')
    .select('id, tenant_id, title, mode')
    .eq('id', id)
    .single();

const { data: { user } } = await supabase.auth.getUser();

if (error || !session) {
  return (
    <pre className="p-8 text-red-400 bg-slate-950 min-h-screen">
      {JSON.stringify({ id, loggedInUser: user?.email ?? 'ยังไม่ได้ล็อกอิน', userId: user?.id, error }, null, 2)}
    </pre>
  );
}

  return (
    <RecordingStudio
      sessionId={session.id}
      tenantId={session.tenant_id}
      title={session.title}
      mode={session.mode}
    />
  );
}