// lib/association/finance-voucher-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import {
  calcFiscalYearBE,
  formatThaiShortDate,
  parseMoneyInput,
} from './finance-settings-types';
import {
  VOUCHER_DRAFT_ROLES,
  VOUCHER_POST_ROLES,
  type VoucherActionResult,
  type VoucherUploadResult,
} from './finance-voucher-types';
import type { PaymentMethod } from './finance-tx-types';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from './supabase-admin';
import { requireAssociationTenant } from './tenant';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const URL_RE = /^https?:\/\/.+/i;

const ALLOWED_IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function canDraftVoucher(role: string): boolean {
  return (VOUCHER_DRAFT_ROLES as readonly string[]).includes(role);
}

function canPostVoucher(role: string): boolean {
  return (VOUCHER_POST_ROLES as readonly string[]).includes(role);
}

function revalidateVoucherPaths(slug: string, voucherId?: string) {
  revalidatePath(`/smartassociation/${slug}/finance/vouchers`);
  revalidatePath(`/smartassociation/${slug}/finance/transactions`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  if (voucherId) {
    revalidatePath(`/smartassociation/${slug}/print/voucher/${voucherId}`);
  }
}

async function checkDateWritable(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  assocId: string,
  targetDate: string,
  options?: { allowBeforeOpening?: boolean }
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
    if (r.is_opening_balance && !options?.allowBeforeOpening && targetDate <= rDate) {
      return {
        ok: false,
        error: `วันที่ใบสำคัญจ่ายต้องอยู่หลังวันที่ยอดยกมาตั้งต้น Day-0 (${formatThaiShortDate(rDate)})`,
      };
    }
    if (!r.is_opening_balance && targetDate <= rDate) {
      return {
        ok: false,
        error: `ไม่สามารถดำเนินการย้อนหลังในวันที่ปิดรายงานเงินคงเหลือแล้ว (ปิดถึงวันที่ ${formatThaiShortDate(rDate)})`,
      };
    }
  }
  return { ok: true };
}

async function verifyOwnedRow(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  table: string,
  assocId: string,
  id: string,
  label: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!UUID_RE.test(id)) return { ok: false, error: `รหัส${label}ไม่ถูกต้อง` };
  const { data, error } = await adminDb
    .from(table)
    .select('id')
    .eq('association_id', assocId)
    .eq('id', id)
    .maybeSingle();

  if (error) return { ok: false, error: `ตรวจ${label}ไม่สำเร็จ: ${error.message}` };
  if (!data) return { ok: false, error: `ไม่พบ${label}ที่เลือกในสมาคมนี้` };
  return { ok: true };
}

export async function uploadVoucherAttachmentAction(
  formData: FormData
): Promise<VoucherUploadResult> {
  const slug = String(formData.get('slug') ?? '').trim();
  if (!slug) return { ok: false, error: 'ไม่พบข้อมูลสมาคม (slug)' };

  const ctx = await requireAssociationTenant(slug);
  if (!canDraftVoucher(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN, TREASURER หรือ SECRETARY เท่านั้นที่อัปโหลดหลักฐานใบสำคัญจ่ายได้',
    };
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'กรุณาเลือกไฟล์รูปภาพบิล/ใบเสร็จร้านค้า' };
  }

  const ext = ALLOWED_IMAGE_EXT[file.type];
  if (!ext) {
    return { ok: false, error: 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP เท่านั้น' };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { ok: false, error: 'ขนาดไฟล์หลังบีบอัดต้องไม่เกิน 2 MB' };
  }

  const fyRaw = Number(formData.get('fiscalYearBe') ?? 0);
  const fySegment =
    Number.isFinite(fyRaw) && fyRaw >= 2500 && fyRaw <= 2650
      ? String(Math.trunc(fyRaw))
      : String(new Date().getFullYear() + 543);

  try {
    const storage = createStorageAdminClient();
    const filePath = `${ctx.association.id}/finance/vouchers/${fySegment}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error } = await storage.storage
      .from('assoc-assets')
      .upload(filePath, bytes, {
        contentType: file.type,
        upsert: false,
      });

    if (error) return { ok: false, error: `อัปโหลดไม่สำเร็จ: ${error.message}` };

    const { data: pub } = storage.storage
      .from('assoc-assets')
      .getPublicUrl(filePath);

    return { ok: true, url: pub.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปโหลดไฟล์',
    };
  }
}

export async function saveVoucherDraftAction(input: {
  slug: string;
  editId?: string | null;
  voucherDate: string;
  fundTypeId: string;
  bankAccountId?: string | null;
  financeCategoryId?: string | null;
  eventId?: string | null;
  payeeName: string;
  amount: string | number;
  description: string;
  isRecurring: boolean;
  attachmentUrl?: string | null;
}): Promise<VoucherActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!canDraftVoucher(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN, TREASURER หรือ SECRETARY เท่านั้นที่สร้าง/แก้ใบสำคัญจ่ายฉบับร่างได้',
    };
  }

  const editId = input.editId?.trim() || null;
  if (editId && !UUID_RE.test(editId)) {
    return { ok: false, error: 'รหัสใบสำคัญจ่ายไม่ถูกต้อง' };
  }

  const voucherDate = input.voucherDate.trim();
  if (!DATE_RE.test(voucherDate)) {
    return { ok: false, error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' };
  }

  const fundTypeId = input.fundTypeId.trim();
  if (!UUID_RE.test(fundTypeId)) {
    return { ok: false, error: 'กรุณาเลือกกองทุน' };
  }

  const payeeName = input.payeeName.trim();
  const description = input.description.trim();
  if (!payeeName || !description) {
    return { ok: false, error: 'กรุณากรอกชื่อผู้รับเงินและรายละเอียดรายการให้ครบถ้วน' };
  }

  const amount = parseMoneyInput(input.amount);
  if (amount === null || amount <= 0) {
    return { ok: false, error: 'จำนวนเงินต้องเป็นตัวเลขมากกว่า 0.00 บาท' };
  }

  const bankAccountId = input.bankAccountId?.trim() || null;
  const financeCategoryId = input.financeCategoryId?.trim() || null;
  const eventId = input.eventId?.trim() || null;
  const attachmentUrl = input.attachmentUrl?.trim() || null;

  if (attachmentUrl && !URL_RE.test(attachmentUrl)) {
    return { ok: false, error: 'ลิงก์ไฟล์แนบต้องขึ้นต้นด้วย http:// หรือ https://' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const dateOk = await checkDateWritable(adminDb, assocId, voucherDate);
    if (!dateOk.ok) return { ok: false, error: dateOk.error };

    const fkChecks = [
      verifyOwnedRow(adminDb, 'association_fund_types', assocId, fundTypeId, 'กองทุน'),
    ];
    if (bankAccountId) {
      fkChecks.push(
        verifyOwnedRow(adminDb, 'bank_accounts', assocId, bankAccountId, 'บัญชีธนาคาร')
      );
    }
    if (financeCategoryId) {
      fkChecks.push(
        verifyOwnedRow(
          adminDb,
          'finance_categories',
          assocId,
          financeCategoryId,
          'หมวดหมู่รายจ่าย'
        )
      );
    }
    if (eventId) {
      fkChecks.push(
        verifyOwnedRow(adminDb, 'association_events', assocId, eventId, 'กิจกรรม')
      );
    }

    const fkResults = await Promise.all(fkChecks);
    const failedFk = fkResults.find((r) => !r.ok);
    if (failedFk && !failedFk.ok) return { ok: false, error: failedFk.error };

    const [assocRes, boardRes] = await Promise.all([
      adminDb
        .from('associations')
        .select('fiscal_year_start_month')
        .eq('id', assocId)
        .maybeSingle(),
      editId
        ? Promise.resolve({ data: null })
        : adminDb
            .from('board_terms')
            .select('id')
            .eq('association_id', assocId)
            .eq('is_current', true)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
    ]);

    const fiscalYearBe = calcFiscalYearBE(
      voucherDate,
      Number(assocRes.data?.fiscal_year_start_month ?? 1)
    );

    const payload = {
      voucher_date: voucherDate,
      fiscal_year_be: fiscalYearBe,
      voucher_type: 'PAYMENT',
      fund_type_id: fundTypeId,
      bank_account_id: bankAccountId,
      finance_category_id: financeCategoryId,
      event_id: eventId,
      payee_name: payeeName,
      amount,
      description,
      is_recurring: Boolean(input.isRecurring),
      attachment_url: attachmentUrl,
    };

    if (editId) {
      const { data: existing, error: exErr } = await adminDb
        .from('payment_vouchers')
        .select('id, status')
        .eq('association_id', assocId)
        .eq('id', editId)
        .maybeSingle();

      if (exErr || !existing) {
        return { ok: false, error: 'ไม่พบใบสำคัญจ่ายที่ต้องการแก้ไข' };
      }
      if (existing.status !== 'DRAFT') {
        return {
          ok: false,
          error: 'แก้ไขได้เฉพาะฉบับร่าง (DRAFT) เท่านั้น ใบที่ POSTED แล้วกรุณายกเลิกแล้วสร้างใหม่',
        };
      }

      const { error: updErr } = await adminDb
        .from('payment_vouchers')
        .update(payload)
        .eq('association_id', assocId)
        .eq('id', editId);

      if (updErr) return { ok: false, error: `แก้ไขฉบับร่างไม่สำเร็จ: ${updErr.message}` };

      revalidateVoucherPaths(ctx.association.slug, editId);
      return {
        ok: true,
        voucherId: editId,
        message: 'อัปเดตใบสำคัญจ่ายฉบับร่าง (DRAFT) เรียบร้อยแล้ว',
      };
    }

    const { data: inserted, error: insErr } = await adminDb
      .from('payment_vouchers')
      .insert({
        association_id: assocId,
        voucher_no: null,
        board_term_id: (boardRes.data?.id as string | undefined) ?? null,
        status: 'DRAFT',
        created_by: ctx.user.id,
        ...payload,
      })
      .select('id')
      .single();

    if (insErr || !inserted) {
      return {
        ok: false,
        error: `สร้างใบสำคัญจ่ายฉบับร่างไม่สำเร็จ: ${insErr?.message ?? '-'}`,
      };
    }

    revalidateVoucherPaths(ctx.association.slug, String(inserted.id));
    return {
      ok: true,
      voucherId: String(inserted.id),
      message: 'บันทึกใบสำคัญจ่ายฉบับร่าง (DRAFT) เรียบร้อยแล้ว',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'บันทึกใบสำคัญจ่ายไม่สำเร็จ',
    };
  }
}

export async function postVoucherAndRecordTxAction(input: {
  slug: string;
  voucherId: string;
  paymentMethod?: string | null;
  referenceNo?: string | null;
}): Promise<VoucherActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!canPostVoucher(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่อนุมัติและลงบัญชีใบสำคัญจ่ายได้',
    };
  }
  if (!UUID_RE.test(input.voucherId)) {
    return { ok: false, error: 'รหัสใบสำคัญจ่ายไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: v, error: vErr } = await adminDb
      .from('payment_vouchers')
      .select(
        'id, voucher_no, voucher_date, fiscal_year_be, fund_type_id, bank_account_id, finance_category_id, event_id, payee_name, amount, description, attachment_url, status'
      )
      .eq('association_id', assocId)
      .eq('id', input.voucherId)
      .maybeSingle();

    if (vErr || !v) return { ok: false, error: 'ไม่พบใบสำคัญจ่าย' };
    if (v.status !== 'DRAFT') {
      return { ok: false, error: 'อนุมัติลงบัญชีได้เฉพาะใบสำคัญจ่ายสถานะ DRAFT เท่านั้น' };
    }

    const vDate = String(v.voucher_date).slice(0, 10);
    const dateOk = await checkDateWritable(adminDb, assocId, vDate);
    if (!dateOk.ok) return { ok: false, error: dateOk.error };

    const { data: existingTx } = await adminDb
      .from('financial_transactions')
      .select('id, tx_no, status')
      .eq('association_id', assocId)
      .eq('voucher_id', v.id)
      .neq('status', 'CANCELLED')
      .maybeSingle();

    if (existingTx && existingTx.status === 'POSTED') {
      return {
        ok: false,
        error: `ใบสำคัญจ่ายนี้ถูกผูกกับรายการบัญชี ${existingTx.tx_no ?? existingTx.id} ที่ POSTED แล้ว`,
      };
    }

    const { data: docNoRaw, error: seqErr } = await adminDb.rpc('next_doc_no', {
      p_association_id: assocId,
      p_fiscal_year_be: Number(v.fiscal_year_be),
      p_doc_type: 'VOUCHER',
      p_prefix: 'PV',
    });

    if (seqErr || typeof docNoRaw !== 'string' || !docNoRaw.trim()) {
      return {
        ok: false,
        error: `ออกเลขที่ใบสำคัญจ่ายไม่สำเร็จ: ${seqErr?.message ?? 'ไม่พบค่าจาก assoc.next_doc_no'}`,
      };
    }
    const voucherNo = docNoRaw.trim();
    const nowIso = new Date().toISOString();

    const bankId = (v.bank_account_id as string | null) ?? null;
    const requestedPm = String(input.paymentMethod ?? '').trim().toUpperCase();
    const paymentMethod: PaymentMethod = !bankId
      ? 'CASH'
      : requestedPm === 'CHEQUE'
      ? 'CHEQUE'
      : 'TRANSFER';

    // 1) สร้าง/เตรียมแถว DRAFT ใน financial_transactions ก่อน
    let txId = existingTx?.id as string | undefined;
    let createdDraftTx = false;
    const txPayload = {
      fiscal_year_be: Number(v.fiscal_year_be),
      tx_date: vDate,
      tx_type: 'EXPENSE',
      fund_type_id: String(v.fund_type_id),
      bank_account_id: bankId,
      counter_account_id: null,
      finance_category_id: (v.finance_category_id as string | null) ?? null,
      amount: Number(v.amount),
      description: String(v.description),
      payee_or_payer: String(v.payee_name),
      payment_method: paymentMethod,
      reference_no: input.referenceNo?.trim() || null,
      event_id: (v.event_id as string | null) ?? null,
      voucher_id: String(v.id),
      attachment_url: (v.attachment_url as string | null) ?? null,
    };

    if (txId) {
      const { error: updDraftErr } = await adminDb
        .from('financial_transactions')
        .update(txPayload)
        .eq('association_id', assocId)
        .eq('id', txId)
        .eq('status', 'DRAFT');
      if (updDraftErr) {
        return {
          ok: false,
          error: `อัปเดตรายการบัญชีฉบับร่างไม่สำเร็จ: ${updDraftErr.message}`,
        };
      }
    } else {
      const { data: newTx, error: insTxErr } = await adminDb
        .from('financial_transactions')
        .insert({
          association_id: assocId,
          tx_no: null,
          status: 'DRAFT',
          created_by: ctx.user.id,
          ...txPayload,
        })
        .select('id')
        .single();

      if (insTxErr || !newTx) {
        return {
          ok: false,
          error: `เตรียมรายการบัญชีรายจ่ายไม่สำเร็จ: ${insTxErr?.message ?? '-'}`,
        };
      }
      txId = String(newTx.id);
      createdDraftTx = true;
    }

    // 2) เปลี่ยนสถานะใบสำคัญจ่ายเป็น POSTED + ระบุผู้อนุมัติ
    const { error: postVoucherErr } = await adminDb
      .from('payment_vouchers')
      .update({
        status: 'POSTED',
        voucher_no: voucherNo,
        approved_by: ctx.user.id,
        approved_at: nowIso,
      })
      .eq('association_id', assocId)
      .eq('id', v.id)
      .eq('status', 'DRAFT');

    if (postVoucherErr) {
      if (createdDraftTx && txId) {
        await adminDb
          .from('financial_transactions')
          .delete()
          .eq('association_id', assocId)
          .eq('id', txId)
          .eq('status', 'DRAFT');
      }
      return {
        ok: false,
        error: `อนุมัติใบสำคัญจ่ายไม่สำเร็จ: ${postVoucherErr.message}`,
      };
    }

    // 3) เปลี่ยนรายการบัญชีที่ผูกไว้เป็น POSTED พร้อมเลขเดียวกัน
    let warning: string | undefined;
    const { error: postTxErr } = await adminDb
      .from('financial_transactions')
      .update({ status: 'POSTED', tx_no: voucherNo })
      .eq('association_id', assocId)
      .eq('id', txId)
      .eq('status', 'DRAFT');

    if (postTxErr) {
      warning = `ออกใบสำคัญจ่าย ${voucherNo} แล้ว แต่เปลี่ยนสถานะรายการบัญชีที่ผูกอยู่ไม่สำเร็จ (${postTxErr.message}) — กรุณาไปกด POST ในหน้าทะเบียนรายการรับ–จ่าย`;
    }

    revalidateVoucherPaths(ctx.association.slug, String(v.id));
    return {
      ok: true,
      voucherId: String(v.id),
      voucherNo,
      warning,
      message: `อนุมัติและลงบัญชีใบสำคัญจ่ายเลขที่ ${voucherNo} เรียบร้อยแล้ว`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'อนุมัติใบสำคัญจ่ายไม่สำเร็จ',
    };
  }
}

export async function deleteDraftVoucherAction(input: {
  slug: string;
  voucherId: string;
}): Promise<VoucherActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!canDraftVoucher(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN, TREASURER หรือ SECRETARY เท่านั้นที่ลบฉบับร่างได้',
    };
  }
  if (!UUID_RE.test(input.voucherId)) {
    return { ok: false, error: 'รหัสใบสำคัญจ่ายไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: v, error } = await adminDb
      .from('payment_vouchers')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('id', input.voucherId)
      .maybeSingle();

    if (error || !v) return { ok: false, error: 'ไม่พบใบสำคัญจ่าย' };
    if (v.status !== 'DRAFT') {
      return {
        ok: false,
        error: 'ลบได้เฉพาะฉบับร่าง (DRAFT) เท่านั้น ใบที่ POSTED แล้วกรุณากดยกเลิก (CANCELLED)',
      };
    }

    const { data: linkedNonDraft } = await adminDb
      .from('financial_transactions')
      .select('id, tx_no, status')
      .eq('association_id', assocId)
      .eq('voucher_id', v.id)
      .neq('status', 'DRAFT')
      .maybeSingle();

    if (linkedNonDraft) {
      return {
        ok: false,
        error: `ลบไม่ได้เพราะมีรายการบัญชี (${linkedNonDraft.tx_no ?? linkedNonDraft.status}) อ้างอิงอยู่`,
      };
    }

    await adminDb
      .from('financial_transactions')
      .delete()
      .eq('association_id', assocId)
      .eq('voucher_id', v.id)
      .eq('status', 'DRAFT');

    const { error: delErr } = await adminDb
      .from('payment_vouchers')
      .delete()
      .eq('association_id', assocId)
      .eq('id', v.id)
      .eq('status', 'DRAFT');

    if (delErr) return { ok: false, error: `ลบฉบับร่างไม่สำเร็จ: ${delErr.message}` };

    revalidateVoucherPaths(ctx.association.slug);
    return { ok: true, message: 'ลบใบสำคัญจ่ายฉบับร่างเรียบร้อยแล้ว' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ลบฉบับร่างไม่สำเร็จ',
    };
  }
}

export async function cancelVoucherAction(input: {
  slug: string;
  voucherId: string;
  cancelReason: string;
}): Promise<VoucherActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!canPostVoucher(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยกเลิกใบสำคัญจ่ายได้',
    };
  }
  if (!UUID_RE.test(input.voucherId)) {
    return { ok: false, error: 'รหัสใบสำคัญจ่ายไม่ถูกต้อง' };
  }
  const reason = input.cancelReason.trim();
  if (reason.length < 2) {
    return { ok: false, error: 'กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: v, error } = await adminDb
      .from('payment_vouchers')
      .select('id, status, voucher_no, voucher_date')
      .eq('association_id', assocId)
      .eq('id', input.voucherId)
      .maybeSingle();

    if (error || !v) return { ok: false, error: 'ไม่พบใบสำคัญจ่าย' };
    if (v.status === 'CANCELLED') {
      return { ok: false, error: 'ใบสำคัญจ่ายนี้ถูกยกเลิกไปแล้ว' };
    }

    if (v.status === 'POSTED') {
      const dateOk = await checkDateWritable(
        adminDb,
        assocId,
        String(v.voucher_date).slice(0, 10),
        { allowBeforeOpening: true }
      );
      if (!dateOk.ok) return { ok: false, error: dateOk.error };
    }

    const nowIso = new Date().toISOString();
    const { error: updErr } = await adminDb
      .from('payment_vouchers')
      .update({
        status: 'CANCELLED',
        cancel_reason: reason,
        cancelled_by: ctx.user.id,
        cancelled_at: nowIso,
      })
      .eq('association_id', assocId)
      .eq('id', v.id);

    if (updErr) return { ok: false, error: `ยกเลิกใบสำคัญจ่ายไม่สำเร็จ: ${updErr.message}` };

    let warning: string | undefined;
    const { data: linkedTx } = await adminDb
      .from('financial_transactions')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('voucher_id', v.id)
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
        warning = `ยกเลิกใบสำคัญจ่ายแล้ว แต่ยกเลิกรายการบัญชีที่ผูกไว้ไม่สำเร็จ: ${txErr.message}`;
      }
    }

    revalidateVoucherPaths(ctx.association.slug, String(v.id));
    return {
      ok: true,
      warning,
      message: `ยกเลิกใบสำคัญจ่าย ${v.voucher_no ?? '(ฉบับร่าง)'} เรียบร้อยแล้ว (เก็บประวัติเดิมไว้เป็น Audit Trail)`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ยกเลิกใบสำคัญจ่ายไม่สำเร็จ',
    };
  }
}