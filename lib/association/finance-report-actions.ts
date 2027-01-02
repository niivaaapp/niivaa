// lib/association/finance-report-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { computeDailyReportSnapshot } from './finance-ledger-engine';
import {
  FINANCE_EDIT_ROLES,
  formatThaiShortDate,
  parseMoneyInput,
  type FinanceActionResult,
} from './finance-settings-types';
import { createAssocAdminClient } from './supabase-admin';
import { requireAssociationTenant } from './tenant';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isFinanceEditor(role: string): boolean {
  return (FINANCE_EDIT_ROLES as readonly string[]).includes(role);
}

function revalidateReportPaths(slug: string, date?: string) {
  revalidatePath(`/smartassociation/${slug}/finance/daily-report`);
  revalidatePath(`/smartassociation/${slug}/finance/cashbook`);
  revalidatePath(`/smartassociation/${slug}/finance/transactions`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  if (date) {
    revalidatePath(`/smartassociation/${slug}/print/daily-report/${date}`);
  }
}

export async function saveDailyReportAction(input: {
  slug: string;
  reportDate: string;
  reportNote?: string | null;
  mode: 'DRAFT' | 'POST';
  accountInputs: Array<{
    bankAccountId: string | null;
    passbookBalance?: string | number | null;
    note?: string | null;
  }>;
  fundInputs: Array<{
    fundTypeId: string;
    note?: string | null;
  }>;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่บันทึกรายงานเงินคงเหลือประจำวันได้',
    };
  }

  const reportDate = input.reportDate.trim().slice(0, 10);
  if (!DATE_RE.test(reportDate)) {
    return { ok: false, error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' };
  }

  const passbookMap = new Map<string, { passbook: number | null; note: string | null }>();
  for (const row of input.accountInputs) {
    const key = row.bankAccountId?.trim() || 'CASH';
    const rawPb = row.passbookBalance;
    const pbVal = parseMoneyInput(rawPb, { allowEmpty: true });
    if (
      rawPb !== null &&
      rawPb !== undefined &&
      String(rawPb).trim() !== '' &&
      pbVal === null
    ) {
      return {
        ok: false,
        error: 'ยอดตามสมุดคู่ฝาก/นับเงินสดจริงต้องเป็นตัวเลขไม่ติดลบ',
      };
    }
    passbookMap.set(key, {
      passbook: pbVal,
      note: row.note?.trim() || null,
    });
  }

  const fundNoteMap = new Map<string, string | null>();
  for (const row of input.fundInputs) {
    if (UUID_RE.test(row.fundTypeId)) {
      fundNoteMap.set(row.fundTypeId, row.note?.trim() || null);
    }
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: assocRow } = await adminDb
      .from('associations')
      .select('fiscal_year_start_month')
      .eq('id', assocId)
      .maybeSingle();

    const snap = await computeDailyReportSnapshot(
      adminDb,
      assocId,
      reportDate,
      Number(assocRow?.fiscal_year_start_month ?? 1)
    );

    if (snap.status === 'POSTED') {
      return {
        ok: false,
        error: `รายงานวันที่ ${formatThaiShortDate(reportDate)} ปิดงวด (POSTED) แล้ว หากต้องการแก้ไขให้ยกเลิกใบเดิมก่อน`,
      };
    }
    if (snap.openingDate && reportDate <= snap.openingDate) {
      return {
        ok: false,
        error: `วันที่ปิดรายงานต้องอยู่หลังวันยอดยกมา Day-0 (${formatThaiShortDate(snap.openingDate)})`,
      };
    }
    if (snap.hasNewerClosedReport && snap.newerClosedDate) {
      return {
        ok: false,
        error: `ไม่สามารถปิดงวดย้อนหลังก่อนวันที่ปิดล่าสุดแล้ว (${formatThaiShortDate(snap.newerClosedDate)}) ได้`,
      };
    }

    if (input.mode === 'POST' && !snap.isBalanced) {
      return {
        ok: false,
        error: `ยอดยังไม่สมดุล (ผลต่าง ${snap.diffBalance.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท) ไม่สามารถปิดงวดได้`,
      };
    }

    const headerPayload = {
      report_date: reportDate,
      fiscal_year_be: snap.fiscalYearBe,
      cash_balance: snap.cashBalance,
      bank_balance: snap.bankBalance,
      loan_balance: snap.loanBalance,
      total_balance: snap.actualTotal,
      note: input.reportNote?.trim() || null,
    };

    let reportId = snap.existingReportId;
    let createdNewDraft = false;

    if (reportId) {
      const { error: updErr } = await adminDb
        .from('daily_balance_reports')
        .update(headerPayload)
        .eq('association_id', assocId)
        .eq('id', reportId)
        .eq('status', 'DRAFT');
      if (updErr) return { ok: false, error: updErr.message };
    } else {
      // ระบุ status: 'DRAFT' เสมอเพราะ default ในตารางเป็น 'POSTED'
      const { data: inserted, error: insErr } = await adminDb
        .from('daily_balance_reports')
        .insert({
          association_id: assocId,
          is_opening_balance: false,
          status: 'DRAFT',
          created_by: ctx.user.id,
          ...headerPayload,
        })
        .select('id')
        .single();

      if (insErr || !inserted) {
        if (insErr?.code === '23505') {
          return {
            ok: false,
            error: `มีรายงานวันที่ ${formatThaiShortDate(reportDate)} อยู่ในระบบแล้ว`,
          };
        }
        return { ok: false, error: insErr?.message ?? 'สร้างฉบับร่างรายงานไม่สำเร็จ' };
      }
      reportId = String(inserted.id);
      createdNewDraft = true;
    }

    const [delFl, delAl] = await Promise.all([
      adminDb
        .from('daily_balance_fund_lines')
        .delete()
        .eq('association_id', assocId)
        .eq('report_id', reportId),
      adminDb
        .from('daily_balance_account_lines')
        .delete()
        .eq('association_id', assocId)
        .eq('report_id', reportId),
    ]);

    if (delFl.error || delAl.error) {
      if (createdNewDraft) {
        await adminDb
          .from('daily_balance_reports')
          .delete()
          .eq('association_id', assocId)
          .eq('id', reportId);
      }
      return { ok: false, error: delFl.error?.message || delAl.error?.message };
    }

    if (snap.fundLines.length > 0) {
      const { error: insFlErr } = await adminDb
        .from('daily_balance_fund_lines')
        .insert(
          snap.fundLines.map((fl) => ({
            association_id: assocId,
            report_id: reportId,
            fund_type_id: fl.fund_type_id,
            opening_balance: fl.opening_balance,
            income_amount: fl.income_amount,
            expense_amount: fl.expense_amount,
            transfer_in: fl.transfer_in,
            transfer_out: fl.transfer_out,
            adjustment_net: fl.adjustment_net,
            closing_balance: fl.closing_balance,
            note: fundNoteMap.get(fl.fund_type_id) ?? fl.note ?? null,
          }))
        );
      if (insFlErr) {
        if (createdNewDraft) {
          await adminDb
            .from('daily_balance_reports')
            .delete()
            .eq('association_id', assocId)
            .eq('id', reportId);
        }
        return { ok: false, error: insFlErr.message };
      }
    }

    if (snap.accountLines.length > 0) {
      const { error: insAlErr } = await adminDb
        .from('daily_balance_account_lines')
        .insert(
          snap.accountLines.map((al) => {
            const extra = passbookMap.get(al.key);
            return {
              association_id: assocId,
              report_id: reportId,
              bank_account_id: al.bank_account_id,
              opening_balance: al.opening_balance,
              in_amount: al.in_amount,
              out_amount: al.out_amount,
              closing_balance: al.closing_balance,
              passbook_balance: extra ? extra.passbook : al.passbook_balance,
              note: extra ? extra.note : al.note,
            };
          })
        );
      if (insAlErr) {
        if (createdNewDraft) {
          await adminDb
            .from('daily_balance_reports')
            .delete()
            .eq('association_id', assocId)
            .eq('id', reportId);
        }
        return { ok: false, error: insAlErr.message };
      }
    }

    if (input.mode === 'POST') {
      const { error: postErr } = await adminDb
        .from('daily_balance_reports')
        .update({ status: 'POSTED' })
        .eq('association_id', assocId)
        .eq('id', reportId)
        .eq('status', 'DRAFT');

      if (postErr) {
        return { ok: false, error: `ปิดงวดไม่สำเร็จ: ${postErr.message}` };
      }
    }

    revalidateReportPaths(ctx.association.slug, reportDate);
    return {
      ok: true,
      message:
        input.mode === 'POST'
          ? `ปิดงวดและล็อกรายงานเงินคงเหลือวันที่ ${formatThaiShortDate(reportDate)} เรียบร้อยแล้ว`
          : `บันทึกฉบับร่างรายงานวันที่ ${formatThaiShortDate(reportDate)} เรียบร้อยแล้ว`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'บันทึกรายงานประจำวันไม่สำเร็จ',
    };
  }
}

export async function cancelDailyReportAction(input: {
  slug: string;
  reportId: string;
  cancelReason: string;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยกเลิกรายงานประจำวันได้',
    };
  }
  if (!UUID_RE.test(input.reportId)) {
    return { ok: false, error: 'รหัสรายงานไม่ถูกต้อง' };
  }
  const reason = input.cancelReason.trim();
  if (reason.length < 2) {
    return { ok: false, error: 'กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: rep, error } = await adminDb
      .from('daily_balance_reports')
      .select('id, report_date, is_opening_balance, status')
      .eq('association_id', assocId)
      .eq('id', input.reportId)
      .maybeSingle();

    if (error || !rep) return { ok: false, error: 'ไม่พบรายงานที่ต้องการยกเลิก' };
    if (rep.is_opening_balance) {
      return {
        ok: false,
        error: 'ยอดยกมาตั้งต้น (Day-0) กรุณายกเลิกจากหน้าตั้งค่าการเงิน (/finance/settings)',
      };
    }
    if (rep.status === 'CANCELLED') {
      return { ok: false, error: 'รายงานนี้ถูกยกเลิกไปแล้ว' };
    }

    const rDate = String(rep.report_date).slice(0, 10);
    const { data: newer } = await adminDb
      .from('daily_balance_reports')
      .select('report_date')
      .eq('association_id', assocId)
      .eq('is_opening_balance', false)
      .eq('status', 'POSTED')
      .gt('report_date', rDate)
      .order('report_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (newer?.report_date) {
      return {
        ok: false,
        error: `ต้องยกเลิกรายงานวันที่ล่าสุด (${formatThaiShortDate(String(newer.report_date))}) ก่อนเพื่อไม่ให้สายยอดยกมาขาดช่วง`,
      };
    }

    const { error: updErr } = await adminDb
      .from('daily_balance_reports')
      .update({
        status: 'CANCELLED',
        cancel_reason: reason,
        cancelled_by: ctx.user.id,
        cancelled_at: new Date().toISOString(),
      })
      .eq('association_id', assocId)
      .eq('id', rep.id);

    if (updErr) return { ok: false, error: `ยกเลิกรายงานไม่สำเร็จ: ${updErr.message}` };

    revalidateReportPaths(ctx.association.slug, rDate);
    return {
      ok: true,
      message: `ยกเลิกรายงานวันที่ ${formatThaiShortDate(rDate)} เรียบร้อยแล้ว สามารถแก้ไขรายการและปิดงวดใหม่ได้`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ยกเลิกรายงานไม่สำเร็จ',
    };
  }
}