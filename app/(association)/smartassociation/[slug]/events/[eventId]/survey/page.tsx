// app/(association)/smartassociation/[slug]/events/[eventId]/survey/page.tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireAssociationTenant } from '@/lib/association/tenant';
import {
  loadSurveyMembersAndResponses,
  normalizeSurveyConfig,
  type LoadedSurveyRow,
} from '@/lib/association/survey-data';
import { computeSurveySummary } from '@/lib/association/survey-types';
import { EventSurveyAdminPanel } from '@/components/association/EventSurveyAdminPanel';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toBangkokDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border-2 border-amber-400 bg-amber-950 p-6 text-amber-50 shadow-lg">
        <h1 className="text-lg font-bold">
          ไม่สามารถโหลดหน้าตั้งค่าแบบสำรวจได้
        </h1>
        <p className="mt-2 text-sm">{message}</p>
      </div>
    </main>
  );
}

export default async function AdminEventSurveyPage({
  params,
}: {
  params: Promise<{ slug: string; eventId: string }>;
}) {
  const { slug, eventId } = await params;
  const ctx = await requireAssociationTenant(slug);

  if (!UUID_RE.test(eventId)) {
    notFound();
  }

  const assocId = ctx.association.id;

  const [evRes, surveyRes] = await Promise.all([
    ctx.db
      .from('association_events')
      .select('id, title, description, registration_fee')
      .eq('association_id', assocId)
      .eq('id', eventId)
      .maybeSingle(),
    ctx.db
      .from('event_surveys')
      .select(
        `id, association_id, event_id, title, description, announcement_text, banner_url,
         contact_line_url, contact_phone, access_mode, pin_code_hash, pin_enabled,
         allow_undecided, allow_self_edit, show_public_summary, deadline_at, is_open, config`
      )
      .eq('association_id', assocId)
      .eq('event_id', eventId)
      .maybeSingle(),
  ]);

  if (evRes.error) return <ErrorBox message={evRes.error.message} />;
  if (surveyRes.error) return <ErrorBox message={surveyRes.error.message} />;
  if (!evRes.data) notFound();

  const ev = evRes.data;
  const survey = surveyRes.data as LoadedSurveyRow | null;

  const loaded = survey
    ? await loadSurveyMembersAndResponses(ctx.db, assocId, survey.id)
    : { members: [], responses: [], errors: [] };

  const summary = computeSurveySummary(loaded.members.length, loaded.responses);
  const config = normalizeSurveyConfig(survey?.config);

  const initial = {
    exists: Boolean(survey),
    title: survey?.title ?? ev.title,
    description: survey?.description ?? ev.description ?? '',
    announcementText: survey?.announcement_text ?? '',
    bannerUrl: survey?.banner_url ?? '',
    contactLineUrl: survey?.contact_line_url ?? '',
    contactPhone: survey?.contact_phone ?? '',
    accessMode: survey?.access_mode ?? ('PIN_OR_EMAIL' as const),
    pinEnabled: survey ? Boolean(survey.pin_enabled) : true,
    hasPin: Boolean(survey?.pin_code_hash),
    allowUndecided: survey ? Boolean(survey.allow_undecided) : true,
    allowSelfEdit: survey ? Boolean(survey.allow_self_edit) : true,
    showPublicSummary: survey ? Boolean(survey.show_public_summary) : false,
    isOpen: survey ? Boolean(survey.is_open) : true,
    deadlineDate: toBangkokDateInput(survey?.deadline_at),
    config,
  };

  const backHref = `/smartassociation/${encodeURIComponent(ctx.association.slug)}/finance/other`;

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0a1128]/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0a1128]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้ากิจกรรม / รายรับอื่นๆ
          </Link>
        </div>

        {loaded.errors.length > 0 && (
          <div className="rounded-xl border-2 border-amber-400 bg-amber-950 px-4 py-3 text-sm text-amber-50 shadow-lg">
            โหลดข้อมูลคำตอบบางส่วนไม่สำเร็จ ({loaded.errors.length} รายการ)
            กรุณาตรวจสอบสิทธิ์ RLS หรือดูรายละเอียดใน Server Log
          </div>
        )}

        <EventSurveyAdminPanel
          slug={ctx.association.slug}
          eventId={eventId}
          associationName={ctx.association.name_th}
          eventTitle={ev.title}
          initial={initial}
          responses={loaded.responses}
          summary={summary}
        />
      </div>
    </main>
  );
}