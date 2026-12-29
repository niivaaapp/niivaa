// app/(association)/smartassociation/[slug]/print/event-survey/[eventId]/page.tsx
import { notFound, redirect } from 'next/navigation';
import { requireAssociationTenant } from '@/lib/association/tenant';
import type { AssocRole } from '@/lib/association/theme-presets';
import {
  formatThaiDateText,
  formatThaiDateTimeNow,
  loadSurveyMembersAndResponses,
} from '@/lib/association/survey-data';
import { computeSurveySummary } from '@/lib/association/survey-types';
import { EventSurveyPrintView } from '@/components/association/EventSurveyPrintView';

export const dynamic = 'force-dynamic';

export default async function PrintEventSurveyPage({
  params,
}: {
  params: Promise<{ slug: string; eventId: string }>;
}) {
  const { slug, eventId } = await params;
  const ctx = await requireAssociationTenant(slug);
  if ((ctx.role as AssocRole) === 'MEMBER') {
    redirect(`/smartassociation/${encodeURIComponent(ctx.association.slug)}/dashboard`);
  }

  const assocId = ctx.association.id;
  const [assocRes, evRes, surveyRes] = await Promise.all([
    ctx.db
      .from('associations')
      .select('id, slug, name_th, logo_url')
      .eq('id', assocId)
      .maybeSingle(),
    ctx.db
      .from('association_events')
      .select('id, title, start_date, end_date, location')
      .eq('association_id', assocId)
      .eq('id', eventId)
      .maybeSingle(),
    ctx.db
      .from('event_surveys')
      .select('id, title')
      .eq('association_id', assocId)
      .eq('event_id', eventId)
      .maybeSingle(),
  ]);

  if (!evRes.data || !surveyRes.data) notFound();

  const loaded = await loadSurveyMembersAndResponses(ctx.db, assocId, surveyRes.data.id);
  const summary = computeSurveySummary(loaded.members.length, loaded.responses);

  const eventDateText =
    evRes.data.end_date && evRes.data.end_date !== evRes.data.start_date
      ? `${formatThaiDateText(evRes.data.start_date)} – ${formatThaiDateText(evRes.data.end_date)}`
      : formatThaiDateText(evRes.data.start_date);

  return (
    <EventSurveyPrintView
      associationName={assocRes.data?.name_th || 'สมาคม/ชมรม'}
      logoUrl={assocRes.data?.logo_url ?? null}
      surveyTitle={surveyRes.data.title}
      eventDateText={eventDateText}
      locationText={evRes.data.location ?? null}
      printedAtText={formatThaiDateTimeNow()}
      summary={summary}
      responses={loaded.responses}
    />
  );
}