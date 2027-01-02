// app/(association)/smartassociation/[slug]/finance/other/page.tsx
import { redirect } from 'next/navigation';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import { requireAssociationTenant } from '@/lib/association/tenant';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import { THEME_PRESETS, type AssocRole } from '@/lib/association/theme-presets';
import { getThaiFiscalYearBE } from '@/lib/association/fiscal-year';
import {
  normalizeFinanceCategories,
  type AssocEventOption,
  type EventExpenseRow,
  type EventSummaryRow,
  type MemberPickerOption,
  type OtherBankOption,
  type OtherPaymentMethod,
  type OtherReceiptRow,
  type PayerType,
} from '@/lib/association/other-payment-types';
import { OtherPaymentAdminPanel } from '@/components/association/OtherPaymentAdminPanel';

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
  budget_income: number | string | null;
  budget_expense: number | string | null;
  registration_fee: number | string | null;
  default_bank_account_id: string | null;
  category_id: string | null;
  status: string;
  is_public: boolean | null;
}

interface RawReceiptItem {
  item_code: string;
  item_label_th: string;
  fiscal_year_be: number;
  amount: number | string;
  event_id: string | null;
  is_active: boolean;
}

interface RawReceiptRow {
  id: string;
  receipt_no: string | null;
  member_id: string | null;
  payer_type: string | null;
  payer_name: string;
  payer_phone: string | null;
  payer_email: string | null;
  reported_member_no: string | null;
  is_anonymous: boolean | null;
  bank_account_id: string | null;
  event_id: string | null;
  payment_date: string;
  payment_time: string | null;
  paid_at: string | null;
  total_amount: number | string;
  payment_method: string;
  status: OtherReceiptRow['status'];
  entry_source: string;
  note: string | null;
  reject_reason: string | null;
  payment_items: RawReceiptItem[] | null;
  payment_slips:
    | { slip_storage_path?: string | null }
    | Array<{ slip_storage_path?: string | null }>
    | null;
}

export default async function OtherFinanceAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);

  if ((ctx.role as AssocRole) === 'MEMBER') {
    redirect(`/smartassociation/${encodeURIComponent(ctx.association.slug)}/dashboard`);
  }

  const assocId = ctx.association.id;
  const { todayISO, timeHHMM } = getBangkokNowParts();
  const currentFY = getThaiFiscalYearBE(todayISO);

  const [assocRes, themeRes, bankRes, catRes, eventRes, sumRes, expRes, recRes, memRes] =
    await Promise.all([
      ctx.db
        .from('associations')
        .select('id, slug, name_th, logo_url, logo_bg_mode')
        .eq('id', assocId)
        .maybeSingle(),
      ctx.db
        .from('association_themes')
        .select('bg_primary, bg_modal, border_accent, btn_primary')
        .eq('association_id', assocId)
        .maybeSingle(),
      ctx.db
        .from('association_bank_accounts')
        .select(
          'id, account_code, account_label, bank_code, bank_name_th, account_name_th, account_number, account_number_digits, promptpay_id, purpose_scope, is_default_for_scope'
        )
        .eq('association_id', assocId)
        .eq('is_active', true)
        .in('purpose_scope', ['GENERAL_RECEIPT', 'ALL'])
        .order('sort_order', { ascending: true }),
      ctx.db.from('finance_categories').select('*').eq('association_id', assocId),
      ctx.db
        .from('association_events')
        .select(
          'id, fiscal_year_be, event_slug, event_type, title, description, start_date, end_date, location, budget_income, budget_expense, registration_fee, default_bank_account_id, category_id, status, is_public'
        )
        .eq('association_id', assocId)
        .order('fiscal_year_be', { ascending: false })
        .order('start_date', { ascending: false }),
      ctx.db
        .from('v_event_finance_summary')
        .select('*')
        .eq('association_id', assocId)
        .order('fiscal_year_be', { ascending: false }),
      ctx.db
        .from('event_expenses')
        .select(
          'id, event_id, fiscal_year_be, expense_date, expense_time, category_id, description, vendor_name, amount, payment_method, bank_account_id, receipt_ref, status'
        )
        .eq('association_id', assocId)
        .order('expense_date', { ascending: false })
        .limit(80),
      ctx.db
        .from('payment_receipts')
        .select(
          `id, receipt_no, member_id, payer_type, payer_name, payer_phone, payer_email,
           reported_member_no, is_anonymous, bank_account_id, event_id,
           payment_date, payment_time, paid_at, total_amount, payment_method,
           status, entry_source, note, reject_reason,
           payment_items ( item_code, item_label_th, fiscal_year_be, amount, event_id, is_active ),
           payment_slips ( slip_storage_path )`
        )
        .eq('association_id', assocId)
        .eq('receipt_group', 'GENERAL_RECEIPT')
        .order('created_at', { ascending: false })
        .limit(120),
      ctx.db
        .from('members')
        .select('id, member_no, prefix, first_name, last_name, phone, email')
        .eq('association_id', assocId)
        .order('member_no', { ascending: true, nullsFirst: false }),
    ]);

  // แจ้ง error ใน terminal ฝั่ง server เพื่อให้ตรวจพบปัญหา schema/RLS ได้เร็ว
  const queryErrors = [
    ['associations', assocRes.error],
    ['association_bank_accounts', bankRes.error],
    ['finance_categories', catRes.error],
    ['association_events', eventRes.error],
    ['v_event_finance_summary', sumRes.error],
    ['event_expenses', expRes.error],
    ['payment_receipts', recRes.error],
    ['members', memRes.error],
  ].filter(([, err]) => Boolean(err));

  if (queryErrors.length > 0) {
    console.error('OtherFinanceAdminPage query errors:', queryErrors);
  }

  const fallback = THEME_PRESETS[0];
  const theme = {
    bgPrimary: themeRes.data?.bg_primary || fallback.bgPrimary,
    bgModal: themeRes.data?.bg_modal || fallback.bgModal,
    borderAccent: themeRes.data?.border_accent || fallback.borderAccent,
    btnPrimary: themeRes.data?.btn_primary || fallback.btnPrimary,
  };
  const cssVars = buildThemeCssVars(theme);

  const bankAccounts = (bankRes.data ?? []) as OtherBankOption[];
  const bankMap = new Map(bankAccounts.map((b) => [b.id, b.account_label]));

  const events: AssocEventOption[] = ((eventRes.data ?? []) as RawEventRow[]).map((e) => ({
    id: e.id,
    fiscal_year_be: Number(e.fiscal_year_be),
    event_code: e.event_slug ?? null,
    title_th: e.title,
    description: e.description ?? null,
    event_date: e.start_date ?? null,
    location_th: e.location ?? null,
    default_fee_amount: Number(e.registration_fee) > 0 ? Number(e.registration_fee) : null,
    default_bank_account_id: e.default_bank_account_id ?? null,
    category_id: e.category_id ?? null,
    status: e.status as AssocEventOption['status'],
    is_public: Boolean(e.is_public),
  }));

  const eventMap = new Map(events.map((e) => [e.id, e.title_th]));

  const eventSummaries: EventSummaryRow[] = (
    (sumRes.data ?? []) as Array<Record<string, unknown>>
  ).map((s) => ({
    event_id: String(s.event_id),
    fiscal_year_be: Number(s.fiscal_year_be),
    title_th: String(s.title_th ?? ''),
    event_date: s.event_date ? String(s.event_date) : null,
    status: String(s.status ?? ''),
    default_fee_amount:
      s.default_fee_amount !== null && s.default_fee_amount !== undefined
        ? Number(s.default_fee_amount)
        : null,
    verified_receipt_count: Number(s.verified_receipt_count ?? 0),
    pending_receipt_count: Number(s.pending_receipt_count ?? 0),
    total_income_verified: Number(s.total_income_verified ?? 0),
    total_income_pending: Number(s.total_income_pending ?? 0),
    expense_count: Number(s.expense_count ?? 0),
    total_expense: Number(s.total_expense ?? 0),
    net_balance: Number(s.net_balance ?? 0),
  }));

  const expenses: EventExpenseRow[] = (
    (expRes.data ?? []) as Array<Omit<EventExpenseRow, 'amount'> & { amount: number | string }>
  ).map((ex) => ({
    ...ex,
    amount: Number(ex.amount),
  }));

  const receipts: OtherReceiptRow[] = ((recRes.data ?? []) as RawReceiptRow[]).map((r) => {
    const slips = Array.isArray(r.payment_slips)
      ? r.payment_slips
      : r.payment_slips
      ? [r.payment_slips]
      : [];
    const items = r.payment_items ?? [];
    const safePayerType: PayerType =
      r.payer_type === 'MEMBER' || r.payer_type === 'ANONYMOUS' ? r.payer_type : 'NON_MEMBER';
    const safeMethod: OtherPaymentMethod =
      r.payment_method === 'CASH' || r.payment_method === 'PROMPTPAY'
        ? r.payment_method
        : 'BANK_TRANSFER';

    return {
      id: r.id,
      receipt_no: r.receipt_no,
      member_id: r.member_id,
      payer_type: safePayerType,
      payer_name: r.payer_name,
      payer_phone: r.payer_phone,
      payer_email: r.payer_email,
      reported_member_no: r.reported_member_no,
      is_anonymous: Boolean(r.is_anonymous),
      bank_account_id: r.bank_account_id,
      bank_account_label: r.bank_account_id
        ? bankMap.get(r.bank_account_id) ?? 'บัญชีรับเงิน'
        : 'เงินสด',
      event_id: r.event_id,
      event_title: r.event_id ? eventMap.get(r.event_id) ?? null : null,
      payment_date: r.payment_date,
      payment_time: r.payment_time,
      paid_at: r.paid_at,
      total_amount: Number(r.total_amount),
      payment_method: safeMethod,
      status: r.status,
      entry_source: r.entry_source,
      note: r.note,
      reject_reason: r.reject_reason,
      slip_storage_path: slips[0]?.slip_storage_path ?? null,
      items: items
        .filter((it) => it.is_active)
        .map((it) => ({
          item_code: it.item_code,
          item_label_th: it.item_label_th,
          fiscal_year_be: Number(it.fiscal_year_be),
          amount: Number(it.amount),
          event_id: it.event_id,
        })),
    };
  });

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg,#0a1128)] text-white">
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <FinanceSubNav
          slug={assocRes.data?.slug || ctx.association.slug}
          active="other"
          role={String(ctx.role)}
        />

        <OtherPaymentAdminPanel
          association={{
            id: assocId,
            slug: assocRes.data?.slug || ctx.association.slug,
            name_th: assocRes.data?.name_th || 'สมาคม/ชมรม',
            logo_url: assocRes.data?.logo_url ?? null,
            logo_bg_mode: assocRes.data?.logo_bg_mode ?? 'WHITE_CIRCLE',
          }}
          todayISO={todayISO}
          defaultTimeHHMM={timeHHMM}
          currentFY={currentFY}
          theme={theme}
          bankAccounts={bankAccounts}
          categories={normalizeFinanceCategories(
            (catRes.data ?? []) as Array<Record<string, unknown>>
          )}
          events={events}
          eventSummaries={eventSummaries}
          expenses={expenses}
          receipts={receipts}
          members={(memRes.data ?? []) as MemberPickerOption[]}
        />
      </div>
    </main>
  );
}