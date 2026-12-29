// app/a/[slug]/events/[eventId]/survey/page.tsx
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { verifySurveySessionToken } from '@/lib/association/survey-pin';
import {
  getSurveyCookieName,
  loadSurveyMembersAndResponses,
  normalizeSurveyConfig,
  type LoadedSurveyRow,
} from '@/lib/association/survey-data';
import {
  submitEventSurveyResponseAction,
  verifyEventSurveyPinAction,
} from '@/lib/association/survey-actions';
import {
  computeSurveySummary,
  type SurveyMemberOption,
  type SurveyResponseDTO,
} from '@/lib/association/survey-types';
import { EventSurveyClient } from '@/components/association/EventSurveyClient';

export const dynamic = 'force-dynamic';

export default async function PublicEventSurveyPage({
  params,
}: {
  params: Promise<{ slug: string; eventId: string }>;
}) {
  const { slug, eventId } = await params;

  const adminDb = createAssocAdminClient();
  const { data: assoc, error: assocErr } = await adminDb
    .from('associations')
    .select('id, slug, name_th, logo_url')
    .eq('slug', slug)
    .maybeSingle();

  if (assocErr) {
    console.error('PublicEventSurveyPage assoc error:', assocErr);
    return (
      <main className="min-h-screen bg-[#0a1128] p-6 text-white">
        <div className="mx-auto max-w-lg rounded-xl border border-amber-400/70 bg-amber-500/15 p-4 text-sm">
          เกิดข้อผิดพลาดในการโหลดข้อมูลชมรม: {assocErr.message}
        </div>
      </main>
    );
  }
  if (!assoc) notFound();

  const [evRes, surveyRes] = await Promise.all([
    adminDb
      .from('association_events')
      .select('id, title, description, registration_fee')
      .eq('association_id', assoc.id)
      .eq('id', eventId)
      .maybeSingle(),
    adminDb
      .from('event_surveys')
      .select(
        `id, association_id, event_id, title, description, announcement_text, banner_url,
         contact_line_url, contact_phone, access_mode, pin_code_hash, pin_enabled,
         allow_undecided, allow_self_edit, show_public_summary, deadline_at, is_open, config`
      )
      .eq('association_id', assoc.id)
      .eq('event_id', eventId)
      .maybeSingle(),
  ]);

  if (!evRes.data) notFound();

  if (!surveyRes.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0a1128] p-6 text-white">
        <div className="max-w-md rounded-2xl border border-white/20 bg-[#002B49] p-6 text-center">
          <p className="text-lg font-bold">{evRes.data.title}</p>
          <p className="mt-2 text-sm text-slate-300">
            กิจกรรมนี้ยังไม่ได้เปิดรับแบบสำรวจออนไลน์ กรุณาติดต่อผู้ดูแลชมรมครับ
          </p>
        </div>
      </main>
    );
  }

  const survey = surveyRes.data as LoadedSurveyRow;
  const config = normalizeSurveyConfig(survey.config);

  // ตรวจสอบสิทธิ์ปลดล็อก (PIN Cookie หรือล็อกอินด้วย Email สมาชิก/แอดมิน)
  const cookieStore = await cookies();
  const pinToken = cookieStore.get(getSurveyCookieName(survey.id))?.value;
  const hasPinSession =
    survey.access_mode !== 'EMAIL_ONLY' &&
    verifySurveySessionToken(pinToken, survey.id);

  let isUnlocked = hasPinSession;
  if (!isUnlocked) {
    const sb = await createClient();
    const { data: authData } = await sb.auth.getUser();
    const uid = authData.user?.id;
    const email = authData.user?.email;
    if (uid) {
      const { data: staff } = await adminDb
        .from('association_memberships')
        .select('id')
        .eq('association_id', assoc.id)
        .eq('user_id', uid)
        .eq('is_active', true)
        .maybeSingle();
      if (staff) isUnlocked = true;
    }
    if (!isUnlocked && email) {
      const { data: me } = await adminDb
        .from('members')
        .select('id')
        .eq('association_id', assoc.id)
        .ilike('email', email)
        .maybeSingle();
      if (me) isUnlocked = true;
    }
  }

  // ไม่ส่งรายชื่อและรูปสมาชิกออกไปฝั่งเบราว์เซอร์จนกว่าจะผ่านด่าน PIN/Email
  let members: SurveyMemberOption[] = [];
  let responses: SurveyResponseDTO[] = [];
  if (isUnlocked) {
    const loaded = await loadSurveyMembersAndResponses(adminDb, assoc.id, survey.id);
    if (loaded.errors.length > 0) {
      console.error('PublicEventSurveyPage data errors:', loaded.errors);
    }
    members = loaded.members;
    responses = loaded.responses;
  }

  const summary = computeSurveySummary(members.length, responses);

  return (
    <EventSurveyClient
      slug={assoc.slug}
      eventId={eventId}
      associationName={assoc.name_th}
      associationLogoUrl={assoc.logo_url ?? null}
      surveyTitle={survey.title}
      surveyDescription={survey.description ?? evRes.data.description ?? null}
      announcementText={survey.announcement_text ?? null}
      bannerUrl={survey.banner_url ?? null}
      contactLineUrl={survey.contact_line_url ?? null}
      contactPhone={survey.contact_phone ?? null}
      eventFee={Number(evRes.data.registration_fee ?? 0)}
      allowUndecided={Boolean(survey.allow_undecided)}
      showPublicSummary={Boolean(survey.show_public_summary)}
      config={config}
      isUnlocked={isUnlocked}
      members={members}
      existingResponses={responses}
      summary={summary}
      onVerifyPin={verifyEventSurveyPinAction.bind(null, assoc.slug, eventId)}
      onSubmitResponse={submitEventSurveyResponseAction.bind(null, assoc.slug, eventId)}
    />
  );
}