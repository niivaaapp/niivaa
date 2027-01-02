// app/(association)/smartassociation/[slug]/finance/dues/page.tsx
import { redirect } from 'next/navigation';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import { requireAssociationTenant } from '@/lib/association/tenant';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import { THEME_PRESETS, type AssocRole } from '@/lib/association/theme-presets';
import { getThaiFiscalYearBE, getTodayISO } from '@/lib/association/fiscal-year';
import type {
  BankAccountRow,
  BankSummaryRow,
  FeeScheduleRow,
  MemberSimpleRow,
  ReceiptListRow,
  ReceiptStatus,
} from '@/lib/association/payment-types';
import { DuesPaymentManager } from '@/components/association/DuesPaymentManager';

export const dynamic = 'force-dynamic';

export default async function DuesFinancePage({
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
  const todayISO = getTodayISO();
  const currentFY = getThaiFiscalYearBE(todayISO);

  const [assocRes, themeRes, bankRes, feeRes, memRes, receiptRes, activeItemRes, summaryRes] =
    await Promise.all([
      ctx.db
        .from('associations')
        .select('id, slug, name_th')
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
          'id, account_code, account_label, bank_code, bank_name_th, account_name_th, account_number, account_number_digits, promptpay_id, purpose_scope, allowed_item_codes, is_default_for_scope, is_active'
        )
        .eq('association_id', assocId)
        .order('sort_order', { ascending: true }),
      ctx.db
        .from('fee_schedules')
        .select(
          'id, fiscal_year_be, item_code, item_label_th, amount, is_once_per_member, category_id, bank_account_id'
        )
        .eq('association_id', assocId)
        .eq('is_active', true)
        .order('fiscal_year_be', { ascending: false })
        .order('sort_order', { ascending: true }),
      ctx.db
        .from('members')
        .select('id, member_no, prefix, first_name, last_name, status, email')
        .eq('association_id', assocId)
        .order('member_no', { ascending: true, nullsFirst: false })
        .order('first_name', { ascending: true }),
      ctx.db
        .from('payment_receipts')
        .select(
          `id, receipt_no, member_id, payer_name, bank_account_id, receipt_group,
           payment_mode, payment_date, total_amount, payment_method, status,
           entry_source, note, reject_reason,
           payment_items ( fiscal_year_be, item_code, item_label_th, amount, is_active ),
           payment_slips ( slip_storage_path )`
        )
        .eq('association_id', assocId)
        .order('created_at', { ascending: false })
        .limit(120),
      ctx.db
        .from('payment_items')
        .select(
          'member_id, fiscal_year_be, item_code, payment_receipts!inner(status)'
        )
        .eq('association_id', assocId)
        .eq('is_active', true)
        .not('member_id', 'is', null),
      ctx.db
        .from('v_bank_account_summary')
        .select(
          'bank_account_id, account_code, account_label, receipt_group, fiscal_year_be, item_code, receipt_count, total_amount'
        )
        .eq('association_id', assocId),
    ]);

  const fallback = THEME_PRESETS[0];
  const theme = {
    bgPrimary: themeRes.data?.bg_primary || fallback.bgPrimary,
    bgModal: themeRes.data?.bg_modal || fallback.bgModal,
    borderAccent: themeRes.data?.border_accent || fallback.borderAccent,
    btnPrimary: themeRes.data?.btn_primary || fallback.btnPrimary,
  };
  const cssVars = buildThemeCssVars(theme);

  const bankAccounts = (bankRes.data ?? []) as BankAccountRow[];
  const bankMap = new Map(bankAccounts.map((b) => [b.id, b.account_label]));

  // แมปประวัติการจ่ายรายคน (เช็กว่าเคยจ่าย ENTRY_FEE แล้วหรือยัง + ปีใดจ่ายแล้วบ้าง)
  const entryPaidSet = new Set<string>();
  const paidByMember = new Map<string, Record<number, { status: ReceiptStatus; items: string[] }>>();
  for (const row of (activeItemRes.data ?? []) as Array<{
    member_id: string;
    fiscal_year_be: number;
    item_code: string;
    payment_receipts: { status: ReceiptStatus } | Array<{ status: ReceiptStatus }>;
  }>) {
    const receiptStatus = Array.isArray(row.payment_receipts)
      ? row.payment_receipts[0]?.status
      : row.payment_receipts?.status;
    if (!receiptStatus || receiptStatus === 'REJECTED' || receiptStatus === 'CANCELLED') continue;
    if (row.item_code === 'ENTRY_FEE') entryPaidSet.add(row.member_id);

    const byYear = paidByMember.get(row.member_id) ?? {};
    const cur = byYear[row.fiscal_year_be] ?? { status: receiptStatus, items: [] };
    if (receiptStatus === 'VERIFIED') cur.status = 'VERIFIED';
    cur.items.push(row.item_code);
    byYear[row.fiscal_year_be] = cur;
    paidByMember.set(row.member_id, byYear);
  }

  const members: MemberSimpleRow[] = (memRes.data ?? []).map((m) => ({
    id: m.id,
    member_no: m.member_no,
    prefix: m.prefix,
    first_name: m.first_name,
    last_name: m.last_name,
    status: m.status,
    email: m.email,
    has_entry_fee: entryPaidSet.has(m.id),
    paid_years: paidByMember.get(m.id) ?? {},
  }));

  // หมายเหตุ: หากต้องการพรีวิวสลิปผ่าน Signed URL ให้สร้าง helper createSignedUrls ฝั่ง server
  const receipts: ReceiptListRow[] = (receiptRes.data ?? []).map((r) => {
    const rawItems = (r.payment_items ?? []) as Array<{
      fiscal_year_be: number;
      item_code: string;
      item_label_th: string;
      amount: number;
      is_active: boolean;
    }>;
    return {
      id: r.id,
      receipt_no: r.receipt_no,
      member_id: r.member_id,
      payer_name: r.payer_name,
      bank_account_id: r.bank_account_id,
      bank_account_label: r.bank_account_id
        ? bankMap.get(r.bank_account_id) ?? 'ไม่ระบุบัญชี'
        : 'เงินสด / ไม่ระบุบัญชี',
      receipt_group: r.receipt_group,
      payment_mode: r.payment_mode,
      payment_date: r.payment_date,
      total_amount: Number(r.total_amount),
      payment_method: r.payment_method,
      status: r.status,
      entry_source: r.entry_source,
      note: r.note,
      reject_reason: r.reject_reason,
      slip_signed_url: null, // เติม Signed URL จาก bucket assoc-payment-slips เมื่อเพิ่ม action ดูสลิป
      items: rawItems.filter((it) => it.is_active).map((it) => ({
        fiscal_year_be: it.fiscal_year_be,
        item_code: it.item_code,
        item_label_th: it.item_label_th,
        amount: Number(it.amount),
      })),
    };
  });

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg,#0a1128)] text-white">
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <FinanceSubNav
          slug={assocRes.data?.slug || ctx.association.slug}
          active="dues"
          role={String(ctx.role)}
        />

        <DuesPaymentManager
          slug={assocRes.data?.slug || ctx.association.slug}
          associationName={assocRes.data?.name_th || 'สมาคม/ชมรม'}
          todayISO={todayISO}
          currentFY={currentFY}
          theme={theme}
          bankAccounts={bankAccounts}
          feeSchedules={(feeRes.data ?? []).map((f) => ({
            ...f,
            amount: Number(f.amount),
          })) as FeeScheduleRow[]}
          members={members}
          receipts={receipts}
          bankSummary={(summaryRes.data ?? []).map((s) => ({
            ...s,
            receipt_count: Number(s.receipt_count),
            total_amount: Number(s.total_amount),
          })) as BankSummaryRow[]}
        />
      </div>
    </main>
  );
}