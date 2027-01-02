// lib/association/finance-receipt-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { formatThaiShortDate } from './finance-settings-types';
import {
  RECEIPT_MANAGE_ROLES,
  type ReceiptActionResult,
} from './finance-receipt-types';
import { createAssocAdminClient } from './supabase-admin';
import { requireAssociationTenant } from './tenant';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isReceiptManager(role: string): boolean {
  return (RECEIPT_MANAGE_ROLES as readonly string[]).includes(role);
}

function revalidateReceiptPaths(slug: string, receiptId?: string) {
  revalidatePath(`/smartassociation/${slug}/finance/receipts`);
  revalidatePath(`/smartassociation/${slug}/finance/transactions`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  if (receiptId) {
    revalidatePath(`/smartassociation/${slug}/print/receipt/${receiptId}`);
  }
}

async function checkDateWritable(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  assocId: string,
  targetDate: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: reports, error } = await adminDb
    .from('daily_balance_reports')
    .select('report_date, is_opening_balance')
    .eq('association_id', assocId)
    .eq('status', 'POSTED')
    .order('report_date', { ascending: false });

  if (error) return { ok: false, error: `ตรวจวันปิดงวดไม่สำเร็จ: ${error.message}` };

  for (const r of reports ?? []) {
    const rDate = String(r.report_date).slice(0, 10);
    if (r.is_opening_balance && targetDate <= rDate) {
      return {
        ok: false,
        error: `วันที่ใบเสร็จต้องอยู่หลังวันที่ยอดยกมาตั้งต้น Day-0 (${formatThaiShortDate(rDate)})`,
      };
    }
    if (!r.is_opening_balance && targetDate <= rDate) {
      return {
        ok: false,
        error: `ไม่สามารถออกใบเสร็จย้อนหลังในวันที่ปิดงวดแล้ว (ปิดถึงวันที่ ${formatThaiShortDate(rDate)})`,
      };
    }
  }
  return { ok: true };
}

export async function postDraftReceiptAction(input: {
  slug: string;
  receiptId: string;
}): Promise<ReceiptActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isReceiptManager(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยืนยันออกเลขใบเสร็จได้',
    };
  }
  if (!UUID_RE.test(input.receiptId)) {
    return { ok: false, error: 'รหัสใบเสร็จไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: rc, error } = await adminDb
      .from('receipts')
      .select('id, status, receipt_date, fiscal_year_be')
      .eq('association_id', assocId)
      .eq('id', input.receiptId)
      .maybeSingle();

    if (error || !rc) return { ok: false, error: 'ไม่พบใบเสร็จที่ต้องการลงบัญชี' };
    if (rc.status !== 'DRAFT') {
      return { ok: false, error: 'ออกเลขได้เฉพาะใบเสร็จสถานะ DRAFT เท่านั้น' };
    }

    const dateOk = await checkDateWritable(adminDb, assocId, String(rc.receipt_date));
    if (!dateOk.ok) return { ok: false, error: dateOk.error };

    const { data: docNoRaw, error: seqErr } = await adminDb.rpc('next_doc_no', {
      p_association_id: assocId,
      p_fiscal_year_be: Number(rc.fiscal_year_be),
      p_doc_type: 'RECEIPT',
      p_prefix: 'RC',
    });

    if (seqErr || typeof docNoRaw !== 'string' || !docNoRaw.trim()) {
      return {
        ok: false,
        error: `ออกเลขที่ใบเสร็จไม่สำเร็จ: ${seqErr?.message ?? 'ไม่พบค่าจาก assoc.next_doc_no'}`,
      };
    }
    const receiptNo = docNoRaw.trim();

    const { error: updRcErr } = await adminDb
      .from('receipts')
      .update({ status: 'POSTED', receipt_no: receiptNo })
      .eq('association_id', assocId)
      .eq('id', rc.id)
      .eq('status', 'DRAFT');

    if (updRcErr) {
      return { ok: false, error: `อัปเดตสถานะใบเสร็จไม่สำเร็จ: ${updRcErr.message}` };
    }

    // ถ้ามีรายการรับ–จ่าย DRAFT ที่ผูกอยู่ ให้ลงบัญชีพร้อมเลขเอกสารเดียวกัน
    let warning: string | undefined;
    const { data: linkedTx } = await adminDb
      .from('financial_transactions')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('receipt_id', rc.id)
      .eq('status', 'DRAFT')
      .maybeSingle();

    if (linkedTx) {
      const { error: updTxErr } = await adminDb
        .from('financial_transactions')
        .update({ status: 'POSTED', tx_no: receiptNo })
        .eq('association_id', assocId)
        .eq('id', linkedTx.id)
        .eq('status', 'DRAFT');
      if (updTxErr) {
        warning = `ออกเลขใบเสร็จ ${receiptNo} แล้ว แต่เปลี่ยนสถานะรายการบัญชีที่ผูกอยู่ไม่สำเร็จ: ${updTxErr.message}`;
      }
    }

    revalidateReceiptPaths(ctx.association.slug, String(rc.id));
    return {
      ok: true,
      receiptNo,
      warning,
      message: `ออกใบเสร็จรับเงินเลขที่ ${receiptNo} เรียบร้อยแล้ว`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ออกเลขใบเสร็จไม่สำเร็จ',
    };
  }
}

export async function deleteDraftReceiptAction(input: {
  slug: string;
  receiptId: string;
}): Promise<ReceiptActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isReceiptManager(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ลบฉบับร่างได้' };
  }
  if (!UUID_RE.test(input.receiptId)) {
    return { ok: false, error: 'รหัสใบเสร็จไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: rc, error } = await adminDb
      .from('receipts')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('id', input.receiptId)
      .maybeSingle();

    if (error || !rc) return { ok: false, error: 'ไม่พบใบเสร็จ' };
    if (rc.status !== 'DRAFT') {
      return {
        ok: false,
        error: 'ลบได้เฉพาะใบเสร็จสถานะ DRAFT เท่านั้น ใบที่ POSTED แล้วกรุณากดยกเลิก (CANCELLED)',
      };
    }

    const { data: nonDraftTx } = await adminDb
      .from('financial_transactions')
      .select('id, tx_no, status')
      .eq('association_id', assocId)
      .eq('receipt_id', rc.id)
      .neq('status', 'DRAFT')
      .maybeSingle();

    if (nonDraftTx) {
      return {
        ok: false,
        error: `ลบไม่ได้เพราะมีรายการบัญชี (${nonDraftTx.tx_no ?? nonDraftTx.status}) อ้างอิงใบเสร็จนี้อยู่`,
      };
    }

    // ลบรายการบัญชีฉบับร่างที่ผูกอยู่ก่อนเพื่อกันแถวค้าง
    await adminDb
      .from('financial_transactions')
      .delete()
      .eq('association_id', assocId)
      .eq('receipt_id', rc.id)
      .eq('status', 'DRAFT');

    const { error: delErr } = await adminDb
      .from('receipts')
      .delete()
      .eq('association_id', assocId)
      .eq('id', rc.id)
      .eq('status', 'DRAFT');

    if (delErr) return { ok: false, error: `ลบฉบับร่างไม่สำเร็จ: ${delErr.message}` };

    revalidateReceiptPaths(ctx.association.slug);
    return { ok: true, message: 'ลบใบเสร็จฉบับร่างเรียบร้อยแล้ว' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ลบใบเสร็จฉบับร่างไม่สำเร็จ',
    };
  }
}

export async function cancelReceiptAction(input: {
  slug: string;
  receiptId: string;
  cancelReason: string;
}): Promise<ReceiptActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isReceiptManager(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยกเลิกใบเสร็จได้' };
  }
  if (!UUID_RE.test(input.receiptId)) {
    return { ok: false, error: 'รหัสใบเสร็จไม่ถูกต้อง' };
  }
  const reason = input.cancelReason.trim();
  if (reason.length < 2) {
    return { ok: false, error: 'กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: rc, error } = await adminDb
      .from('receipts')
      .select('id, status, receipt_no')
      .eq('association_id', assocId)
      .eq('id', input.receiptId)
      .maybeSingle();

    if (error || !rc) return { ok: false, error: 'ไม่พบใบเสร็จที่ต้องการยกเลิก' };
    if (rc.status === 'CANCELLED') {
      return { ok: false, error: 'ใบเสร็จนี้ถูกยกเลิกไปแล้ว' };
    }

    const nowIso = new Date().toISOString();
    const { error: updErr } = await adminDb
      .from('receipts')
      .update({
        status: 'CANCELLED',
        cancel_reason: reason,
        cancelled_by: ctx.user.id,
        cancelled_at: nowIso,
      })
      .eq('association_id', assocId)
      .eq('id', rc.id);

    if (updErr) return { ok: false, error: `ยกเลิกใบเสร็จไม่สำเร็จ: ${updErr.message}` };

    let warning: string | undefined;
    const { data: linkedTx } = await adminDb
      .from('financial_transactions')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('receipt_id', rc.id)
      .neq('status', 'CANCELLED')
      .maybeSingle();

    if (linkedTx) {
      const { error: txErr } = await adminDb
        .from('financial_transactions')
        .update({
          status: 'CANCELLED',
          cancel_reason: reason,
          cancelled_by: ctx.user.id,
          cancelled_at: nowIso,
        })
        .eq('association_id', assocId)
        .eq('id', linkedTx.id);
      if (txErr) {
        warning = `ยกเลิกใบเสร็จแล้ว แต่ยกเลิกรายการบัญชีที่ผูกไว้ไม่สำเร็จ: ${txErr.message}`;
      }
    }

    revalidateReceiptPaths(ctx.association.slug, String(rc.id));
    return {
      ok: true,
      warning,
      message: `ยกเลิกใบเสร็จ ${rc.receipt_no ?? '(ฉบับร่าง)'} เรียบร้อยแล้ว (เก็บเลขที่เดิมไว้เป็น Audit Trail)`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ยกเลิกใบเสร็จไม่สำเร็จ',
    };
  }
}