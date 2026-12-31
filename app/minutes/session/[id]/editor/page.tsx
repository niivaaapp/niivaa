import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server'; // ปรับ path ตามโปรเจกต์ของคุณ
import SessionEditorClient from './SessionEditorClient';

export default async function SessionEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?app=minutes');
  }

  // 1. ดึงข้อมูลเซสชัน
  const { data: session, error } = await supabase
    .schema('minutes')
    .from('sessions')
    .select('id, tenant_id, title, mode, status, audio_url, duration_seconds, created_at')
    .eq('id', id)
    .single();

  if (error || !session) {
    return notFound();
  }

  // 2. ดึงรายการ Quick Bookmarks
  const { data: bookmarks } = await supabase
    .schema('minutes')
    .from('session_bookmarks')
    .select('id, timestamp_seconds, label, note')
    .eq('session_id', id)
    .order('timestamp_seconds', { ascending: true });

  // 3. ดึงผลลัพธ์ที่ AI สรุปไว้ (ถ้ามี)
  const { data: output } = await supabase
    .schema('minutes')
    .from('session_outputs')
    .select('raw_transcript, diarized_transcript, ai_structured_json, edited_json')
    .eq('session_id', id)
    .maybeSingle();

  // 4. สร้าง Signed URL สำหรับเล่นไฟล์เสียง (อายุ 2 ชั่วโมง)
  let signedAudioUrl: string | null = null;
  if (session.audio_url) {
    const { data: signedData } = await supabase.storage
      .from('minutes-audio')
      .createSignedUrl(session.audio_url, 7200);
    signedAudioUrl = signedData?.signedUrl ?? null;
  }

  return (
    <SessionEditorClient
      session={session}
      bookmarks={bookmarks || []}
      initialOutput={output}
      signedAudioUrl={signedAudioUrl}
    />
  );
}