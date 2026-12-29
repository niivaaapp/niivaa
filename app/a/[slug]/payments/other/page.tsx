// app/a/[slug]/payments/other/page.tsx
import { notFound } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import { THEME_PRESETS } from '@/lib/association/theme-presets';
import {
  normalizeFinanceCategories,
  type AssocEventOption,
  type OtherBankOption,
} from '@/lib/association/other-payment-types';
import { OtherPaymentForm } from '@/components/association/OtherPaymentForm';

export const dynamic = 'force-dynamic';

function getBangkokNowParts(): { todayISO: string; timeHHMM: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const hh = pick('hour') === '24' ? '00' : pick('hour');

  return {
    todayISO: `${pick('year')}-${pick('month')}-${pick('day')}`,
    timeHHMM: `${hh}:${pick('minute')}`,
  };
}

interface RawEventRow {
  id: string;
  fiscal_year_be: number;
  event_slug: string | null;
  event_type: string | null;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  registration_fee: number | string | null;
  default_bank_account_id: string | null;
  category_id: string | null;
  status: string;
  is_public: boolean | null;
}

const BLOCKED_EVENT_STATUSES = new Set([
  'DRAFT',
  'CLOSED',
  'CANCELLED',
  'COMPLETED',
  'ARCHIVED',
]);

export default async function PublicOtherPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ eventId?: string }>;
}) {
  const { slug } = await params;
  const { eventId } = await searchParams;

  let adminDb: ReturnType<typeof createAssocAdminClient>;
  try {
    adminDb = createAssocAdminClient();
  } catch (err) {
    console.error('PublicOtherPaymentPage admin client error:', err);
    return (
      <main className="min-h-screen bg-[#0a1128] p-6 text-white">
        <div className="mx-auto max-w-xl rounded-xl border border-amber-400/70 bg-amber-500/15 p-4 text-sm">
          <p className="font-bold text-amber-200">
            ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูลสำหรับหน้าสาธารณะ
          </p>
          <p className="mt-1 font-mono text-xs text-white">
            {err instanceof Error ? err.message : 'Unable to initialize Supabase admin client'}
          </p>
        </div>
      </main>
    );
  }

  const { data: assoc, error: assocError } = await adminDb
    .from('associations')
    .select('id, slug, name_th, logo_url, logo_bg_mode')
    .eq('slug', slug)
    .maybeSingle();

  if (assocError) {
    console.error('PublicOtherPaymentPage associations error:', assocError);
    return (
      <main className="min-h-screen bg-[#0a1128] p-6 text-white">
        <div className="mx-auto max-w-xl rounded-xl border border-amber-400/70 bg-amber-500/15 p-4 text-sm">
          <p className="font-bold text-amber-200">ดึงข้อมูลชมรม/สมาคมไม่สำเร็จ</p>
          <p className="mt-1 font-mono text-xs text-white">
            {assocError.code ?? 'ERROR'}: {assocError.message}
          </p>
        </div>
      </main>
    );
  }

  if (!assoc) {
    console.warn('PublicOtherPaymentPage: association not found for slug =', slug);
    notFound();
  }

  const [themeRes, bankRes, catRes, eventRes, authRes] = await Promise.all([
    adminDb
      .from('association_themes')
      .select('bg_primary, bg_modal, border_accent, btn_primary')
      .eq('association_id', assoc.id)
      .maybeSingle(),
    adminDb
      .from('association_bank_accounts')
      .select(
        'id, account_code, account_label, bank_code, bank_name_th, account_name_th, account_number, account_number_digits, promptpay_id, purpose_scope, is_default_for_scope'
      )
      .eq('association_id', assoc.id)
      .eq('is_active', true)
      .in('purpose_scope', ['GENERAL_RECEIPT', 'ALL'])
      .order('sort_order', { ascending: true }),
    adminDb.from('finance_categories').select('*').eq('association_id', assoc.id),
    adminDb
      .from('association_events')
      .select(
        'id, fiscal_year_be, event_slug, event_type, title, description, start_date, end_date, location, registration_fee, default_bank_account_id, category_id, status, is_public'
      )
      .eq('association_id', assoc.id)
      .eq('is_public', true)
      .order('start_date', { ascending: false }),
    (async () => {
      const sb = await createClient();
      return sb.auth.getUser();
    })(),
  ]);

  let prefillPayer:
    | { name: string; phone?: string; email?: string; memberNo?: string }
    | undefined;
  let memberError: unknown = null;

  const userEmail = authRes.data.user?.email;
  if (userEmail) {
    const { data: me, error: meError } = await adminDb
      .from('members')
      .select('member_no, prefix, first_name, last_name, phone, email')
      .eq('association_id', assoc.id)
      .ilike('email', userEmail)
      .maybeSingle();

    if (meError) {
      memberError = meError;
    } else if (me) {
      prefillPayer = {
        name: [me.prefix, me.first_name, me.last_name].filter(Boolean).join(' '),
        phone: me.phone ?? undefined,
        email: me.email ?? undefined,
        memberNo: me.member_no ?? undefined,
      };
    }
  }

  // แจ้ง error ใน terminal ฝั่ง server เพื่อให้ตรวจพบปัญหา schema/RLS ได้เร็ว
  const queryErrors = [
    ['association_themes', themeRes.error],
    ['association_bank_accounts', bankRes.error],
    ['finance_categories', catRes.error],
    ['association_events', eventRes.error],
    ['members_prefill', memberError],
  ].filter(([, err]) => Boolean(err));

  if (queryErrors.length > 0) {
    console.error('PublicOtherPaymentPage query errors:', queryErrors);
  }

  const events: AssocEventOption[] = ((eventRes.data ?? []) as RawEventRow[])
    .filter((e) => !BLOCKED_EVENT_STATUSES.has(String(e.status || '').toUpperCase()))
    .map((e) => ({
      id: e.id,
      fiscal_year_be: Number(e.fiscal_year_be),
      event_code: e.event_slug ?? null,
      title_th: e.title,
      description: e.description ?? null,
      event_date: e.start_date ?? null,
      location_th: e.location ?? null,
      default_fee_amount:
        Number(e.registration_fee ?? 0) > 0 ? Number(e.registration_fee) : null,
      default_bank_account_id: e.default_bank_account_id ?? null,
      category_id: e.category_id ?? null,
      status: e.status as AssocEventOption['status'],
      is_public: Boolean(e.is_public),
    }));

  const fallback = THEME_PRESETS[0];
  const theme = {
    bgPrimary: themeRes.data?.bg_primary || fallback.bgPrimary,
    bgModal: themeRes.data?.bg_modal || fallback.bgModal,
    borderAccent: themeRes.data?.border_accent || fallback.borderAccent,
    btnPrimary: themeRes.data?.btn_primary || fallback.btnPrimary,
  };
  const cssVars = buildThemeCssVars(theme);
  const { todayISO, timeHHMM } = getBangkokNowParts();

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg,#0a1128)] text-white">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <OtherPaymentForm
          mode="PUBLIC"
          association={{
            id: assoc.id,
            slug: assoc.slug,
            name_th: assoc.name_th,
            logo_url: assoc.logo_url ?? null,
            logo_bg_mode: assoc.logo_bg_mode ?? 'WHITE_CIRCLE',
          }}
          todayISO={todayISO}
          defaultTimeHHMM={timeHHMM}
          theme={theme}
          bankAccounts={(bankRes.data ?? []) as OtherBankOption[]}
          categories={normalizeFinanceCategories(
            (catRes.data ?? []) as Array<Record<string, unknown>>
          )}
          events={events}
          initialEventId={eventId}
          prefillPayer={prefillPayer}
        />
      </div>
    </main>
  );
}