// lib/association/other-payment-actions.ts
'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { requireAssociationTenant } from '@/lib/association/tenant';
import { getThaiFiscalYearBE, getTodayISO } from '@/lib/association/fiscal-year';
import { verifyPaymentSlip } from '@/lib/association/slip-verifier';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from '@/lib/association/supabase-admin';
import type { OtherPaymentMethod, PayerType } from '@/lib/association/other-payment-types';

const SLIP_BUCKET = 'assoc-payment-slips';

type ActionResult<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };

interface LineItemInput {
  categoryId: string | null;
  itemCode: string;
  labelTh: string;
  amount: number;
  eventId: string | null;
}

function normalizeTimeHHMM(raw: string): string | null {
  const s = raw.trim();
  const match = s.match(/^([01]\d|2[0-3]):([0-5]\d)(?::\d{2})?$/);
  return match ? `${match[1]}:${match[2]}` : null;
}

function detectImageExtension(buf: Buffer, mime: string): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return null;
}

function mapPgError(err: { code?: string; message: string }): string {
  if (err.code === '23505') {
    if (err.message.includes('uq_slip_file_sha256') || err.message.includes('uq_slip_trans_ref')) {
      return 'ภาพสลิปนี้หรือเลขอ้างอิงธุรกรรมนี้ถูกใช้บันทึกแล้ว';
    }
    if (err.message.includes('uq_receipts_idempotency')) {
      return 'รายการนี้ถูกบันทึกแล้ว กรุณารอสักครู่หรือรีเฟรชหน้าเว็บ';
    }
    if (err.message.includes('event_slug')) {
      return 'รหัสกิจกรรมซ้ำ กรุณากดบันทึกใหม่อีกครั้ง';
    }
    return 'พบข้อมูลซ้ำในระบบ กรุณาตรวจสอบอีกครั้ง';
  }
  return err.message;
}

async function processOtherPaymentInternal(params: {
  slug: string;
  mode: 'PUBLIC' | 'TREASURER';
  formData: FormData;
}): Promise<ActionResult<{ receiptId: string; status: string; refCode: string }>> {
  const { slug, mode, formData } = params;

  // Honeypot กันบอตหน้าสาธารณะ
  if (mode === 'PUBLIC' && String(formData.get('website') || '').trim() !== '') {
    return { ok: false, error: 'คำขอไม่ถูกต้อง' };
  }

  const payerTypeRaw = String(formData.get('payerType') || 'NON_MEMBER');
  const payerType: PayerType =
    payerTypeRaw === 'MEMBER' || payerTypeRaw === 'ANONYMOUS' ? payerTypeRaw : 'NON_MEMBER';
  const isAnonymous = payerType === 'ANONYMOUS';

  const rawPayerName = String(formData.get('payerName') || '').trim();
  const payerName = isAnonymous ? 'ผู้ไม่ประสงค์ออกนาม' : rawPayerName;
  const payerPhone = String(formData.get('payerPhone') || '').trim() || null;
  const payerEmail = String(formData.get('payerEmail') || '').trim() || null;
  const reportedMemberNo = String(formData.get('reportedMemberNo') || '').trim() || null;
  const explicitMemberId =
    mode === 'TREASURER' ? String(formData.get('memberId') || '').trim() || null : null;

  const paymentMethodRaw = String(formData.get('paymentMethod') || 'BANK_TRANSFER');
  const paymentMethod: OtherPaymentMethod =
    paymentMethodRaw === 'CASH' || paymentMethodRaw === 'PROMPTPAY'
      ? paymentMethodRaw
      : 'BANK_TRANSFER';

  const paymentDate = String(formData.get('paymentDate') || '').trim();
  const paymentTime = normalizeTimeHHMM(String(formData.get('paymentTime') || ''));
  const bankAccountId =
    paymentMethod === 'CASH' ? null : String(formData.get('bankAccountId') || '').trim() || null;
  const primaryEventId = String(formData.get('eventId') || '').trim() || null;
  const note = String(formData.get('note') || '').trim() || null;
  const idempotencyKey = String(formData.get('idempotencyKey') || '').trim() || null;
  const autoVerify = mode === 'TREASURER' && formData.get('autoVerify') === 'true';

  if (!payerName) {
    return { ok: false, error: 'กรุณาระบุชื่อผู้ชำระ / ผู้บริจาค (หรือเลือก "ไม่ประสงค์ออกนาม")' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
    return { ok: false, error: 'กรุณาเลือกวันที่โอน / วันที่ชำระให้ครบทั้งวัน เดือน และปี พ.ศ.' };
  }
  if (!paymentTime) {
    return { ok: false, error: 'กรุณาระบุเวลาที่โอน / เวลาที่ชำระ (รูปแบบ 24 ชั่วโมง เช่น 14:30)' };
  }
  if (paymentMethod !== 'CASH' && !bankAccountId) {
    return { ok: false, error: 'กรุณาเลือกบัญชีเงินฝากปลายทางที่รับโอน' };
  }

  let parsedItems: LineItemInput[] = [];
  try {
    const raw = JSON.parse(String(formData.get('itemsJson') || '[]')) as Array<Record<string, unknown>>;
    parsedItems = raw
      .map((it) => ({
        categoryId: it.categoryId ? String(it.categoryId).trim() : null,
        itemCode: String(it.itemCode || 'OTHER_INCOME').trim() || 'OTHER_INCOME',
        labelTh: String(it.labelTh || '').trim(),
        amount: Number(String(it.amount ?? '').replace(/,/g, '')),
        eventId: it.eventId ? String(it.eventId).trim() : primaryEventId,
      }))
      .filter((it) => it.labelTh.length > 0 || it.amount > 0);
  } catch {
    return { ok: false, error: 'รูปแบบรายการรับชำระไม่ถูกต้อง' };
  }

  if (parsedItems.length === 0) {
    return { ok: false, error: 'กรุณาระบุรายการและจำนวนเงินอย่างน้อย 1 รายการ' };
  }
  for (const it of parsedItems) {
    if (!it.labelTh) {
      return { ok: false, error: 'กรุณาระบุชื่อรายการ/วัตถุประสงค์ให้ครบทุกแถว' };
    }
    if (!Number.isFinite(it.amount) || it.amount <= 0) {
      return { ok: false, error: `จำนวนเงินของรายการ "${it.labelTh}" ต้องมากกว่า 0 บาท` };
    }
  }

  const totalAmount = parsedItems.reduce((sum, it) => sum + it.amount, 0);
  const fiscalYearBE = getThaiFiscalYearBE(paymentDate);
  const paidAtISO = `${paymentDate}T${paymentTime}:00+07:00`;

  // ตรวจไฟล์สลิป/ใบเสร็จ
  const slipFile = formData.get('slipFile');
  const hasSlipFile = slipFile instanceof File && slipFile.size > 0;
  if (mode === 'PUBLIC' && paymentMethod !== 'CASH' && !hasSlipFile) {
    return { ok: false, error: 'กรุณาอัปโหลดภาพสลิปหลักฐานการโอนเงิน' };
  }

  let slipBuf: Buffer | null = null;
  let slipExt = 'jpg';
  let slipMime = 'image/jpeg';
  let fileSha256: string | null = null;

  if (hasSlipFile && slipFile instanceof File) {
    if (slipFile.size > 2 * 1024 * 1024) {
      return { ok: false, error: 'ขนาดไฟล์ภาพต้องไม่เกิน 2 MB' };
    }
    slipBuf = Buffer.from(await slipFile.arrayBuffer());
    const detectedExt = detectImageExtension(slipBuf, slipFile.type);
    if (!detectedExt) {
      return { ok: false, error: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น' };
    }
    slipExt = detectedExt;
    slipMime =
      detectedExt === 'png' ? 'image/png' : detectedExt === 'webp' ? 'image/webp' : 'image/jpeg';
    fileSha256 = crypto.createHash('sha256').update(slipBuf).digest('hex');
  }

  // เลือก DB client ตามโหมด
  let assocId = '';
  let actorUserId: string | null = null;
  let matchedMemberId: string | null = explicitMemberId;
  let entrySource: 'PUBLIC_FORM' | 'MEMBER_SELF' | 'TREASURER' =
    mode === 'TREASURER' ? 'TREASURER' : 'PUBLIC_FORM';

  const supabaseUser = await createClient();
  const { data: authRes } = await supabaseUser.auth.getUser();
  actorUserId = authRes.user?.id ?? null;

  const db =
    mode === 'TREASURER'
      ? await (async () => {
          const ctx = await requireAssociationTenant(slug);
          if (ctx.role === 'MEMBER') {
            throw new Error('NO_PERMISSION');
          }
          assocId = ctx.association.id;
          return ctx.db;
        })().catch(() => null)
      : createAssocAdminClient();

  if (!db) {
    return { ok: false, error: 'ไม่มีสิทธิ์บันทึกรายการในหน้ากรรมการ' };
  }

  if (mode === 'PUBLIC') {
    const { data: assocRow } = await db
      .from('associations')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();
    if (!assocRow) return { ok: false, error: 'ไม่พบข้อมูลชมรม/สมาคมนี้' };
    assocId = assocRow.id;

    // หากผู้จ่ายล็อกอินอยู่หรือระบุเลขสมาชิก จับคู่ member_id แบบไม่คืนข้อมูลส่วนบุคคล
    if (actorUserId && authRes.user?.email) {
      const { data: byEmail } = await db
        .from('members')
        .select('id')
        .eq('association_id', assocId)
        .ilike('email', authRes.user.email)
        .maybeSingle();
      if (byEmail) {
        matchedMemberId = byEmail.id;
        entrySource = 'MEMBER_SELF';
      }
    }
    if (!matchedMemberId && payerType === 'MEMBER' && reportedMemberNo) {
      const { data: byNo } = await db
        .from('members')
        .select('id')
        .eq('association_id', assocId)
        .eq('member_no', reportedMemberNo)
        .maybeSingle();
      if (byNo) matchedMemberId = byNo.id;
    }
  }

  // ตรวจบัญชีรับเงิน (กันโอนผิดเข้าบัญชีค่าบำรุง ACC_01)
  let bankInfo: {
    id: string;
    bank_code: string;
    account_name_th: string;
    account_number_digits: string;
    promptpay_id: string | null;
    purpose_scope: string;
  } | null = null;

  if (bankAccountId) {
    const { data: bRow } = await db
      .from('association_bank_accounts')
      .select('id, bank_code, account_name_th, account_number_digits, promptpay_id, purpose_scope')
      .eq('association_id', assocId)
      .eq('id', bankAccountId)
      .eq('is_active', true)
      .maybeSingle();
    if (!bRow) return { ok: false, error: 'ไม่พบบัญชีเงินฝากที่เลือก' };
    if (bRow.purpose_scope === 'MEMBER_DUES') {
      return {
        ok: false,
        error: 'บัญชีนี้สงวนไว้สำหรับค่าแรกเข้า/ค่าบำรุงรายปี กรุณาเลือกบัญชีรายรับอื่น ๆ',
      };
    }
    bankInfo = bRow;
  }

  // ตรวจ event_id อยู่ในสมาคมเดียวกันจริง และยังไม่ถูกปิดรับ
  const uniqueEventIds = Array.from(
    new Set(
      [primaryEventId, ...parsedItems.map((i) => i.eventId)].filter(Boolean) as string[]
    )
  );
  if (uniqueEventIds.length > 0) {
    const { data: evRows } = await db
      .from('association_events')
      .select('id, status')
      .eq('association_id', assocId)
      .in('id', uniqueEventIds);
    if ((evRows ?? []).length !== uniqueEventIds.length) {
      return { ok: false, error: 'ไม่พบกิจกรรมที่เลือกในสมาคมนี้' };
    }
    const blockedStatuses = new Set(['DRAFT', 'CLOSED', 'CANCELLED', 'COMPLETED', 'ARCHIVED']);
    if (
      mode === 'PUBLIC' &&
      (evRows ?? []).some((e) => blockedStatuses.has(String(e.status || '').toUpperCase()))
    ) {
      return { ok: false, error: 'กิจกรรมที่เลือกปิดรับชำระออนไลน์แล้ว' };
    }
  }

  // ตรวจสลิปซ้ำด้วย SHA-256 + Adapter เผื่อ Slip2Go
  let verifyResult = null;
  if (slipBuf && fileSha256) {
    const { data: dupSlip } = await db
      .from('payment_slips')
      .select('id')
      .eq('association_id', assocId)
      .eq('file_sha256', fileSha256)
      .eq('is_active', true)
      .maybeSingle();
    if (dupSlip) {
      return { ok: false, error: 'ภาพสลิปนี้เคยถูกส่งบันทึกในรายการอื่นแล้ว' };
    }

    verifyResult = await verifyPaymentSlip({
      associationId: assocId,
      expectedAmount: totalAmount,
      expectedReceiver: bankInfo
        ? {
            bankCode: bankInfo.bank_code,
            accountNumberDigits: bankInfo.account_number_digits,
            accountNameTh: bankInfo.account_name_th,
            promptpayId: bankInfo.promptpay_id,
          }
        : null,
      slipBuffer: slipBuf,
      fileSha256,
    });
  }

  const finalStatus =
    mode === 'TREASURER' && (autoVerify || verifyResult?.status === 'AUTO_VERIFIED')
      ? 'VERIFIED'
      : 'PENDING';

  const { data: receipt, error: recErr } = await db
    .from('payment_receipts')
    .insert({
      association_id: assocId,
      member_id: matchedMemberId,
      bank_account_id: bankAccountId,
      event_id: primaryEventId,
      receipt_group: 'GENERAL_RECEIPT',
      payment_mode: 'GENERAL',
      payer_type: payerType,
      payer_name: payerName,
      payer_phone: payerPhone,
      payer_email: payerEmail,
      reported_member_no: reportedMemberNo,
      is_anonymous: isAnonymous,
      payment_date: paymentDate,
      payment_time: paymentTime,
      paid_at: paidAtISO,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      status: finalStatus,
      entry_source: entrySource,
      note,
      submitted_by: actorUserId,
      verified_by: finalStatus === 'VERIFIED' ? actorUserId : null,
      verified_at: finalStatus === 'VERIFIED' ? new Date().toISOString() : null,
      idempotency_key: idempotencyKey,
    })
    .select('id')
    .single();

  if (recErr || !receipt) {
    return { ok: false, error: recErr ? mapPgError(recErr) : 'บันทึกรายการรับชำระไม่สำเร็จ' };
  }

  const { error: itemErr } = await db.from('payment_items').insert(
    parsedItems.map((it) => ({
      receipt_id: receipt.id,
      association_id: assocId,
      member_id: matchedMemberId,
      category_id: it.categoryId,
      event_id: it.eventId,
      item_code: it.itemCode,
      item_label_th: it.labelTh,
      fiscal_year_be: fiscalYearBE,
      amount: it.amount,
      is_active: true,
    }))
  );

  if (itemErr) {
    await db.from('payment_receipts').delete().eq('id', receipt.id);
    return { ok: false, error: mapPgError(itemErr) };
  }

  if (slipBuf && fileSha256) {
    const storageAdmin = createStorageAdminClient();
    const path = `${assocId}/${fiscalYearBE}/other-${receipt.id}.${slipExt}`;
    const { error: upErr } = await storageAdmin.storage
      .from(SLIP_BUCKET)
      .upload(path, slipBuf, { contentType: slipMime, upsert: false });

    if (upErr) {
      await db.from('payment_receipts').delete().eq('id', receipt.id);
      return { ok: false, error: `อัปโหลดภาพสลิปไม่สำเร็จ: ${upErr.message}` };
    }

    const { error: slipDbErr } = await db.from('payment_slips').insert({
      receipt_id: receipt.id,
      association_id: assocId,
      expected_bank_account_id: bankAccountId,
      slip_storage_path: path,
      file_sha256: fileSha256,
      verify_provider: verifyResult?.provider ?? 'MANUAL',
      verify_status:
        finalStatus === 'VERIFIED' && verifyResult?.provider === 'MANUAL'
          ? 'VERIFIED_MANUAL'
          : verifyResult?.status ?? 'PENDING_MANUAL',
      trans_ref: verifyResult?.transRef ?? null,
      transferred_at: paidAtISO,
      slip_amount: verifyResult?.amount ?? null,
      receiver_name: verifyResult?.receiverName ?? null,
      receiver_account_masked: verifyResult?.receiverAccountMasked ?? null,
      receiver_matched: verifyResult?.receiverMatched ?? null,
      raw_provider_response: verifyResult?.raw ?? null,
      verified_at: finalStatus === 'VERIFIED' ? new Date().toISOString() : null,
    });

    if (slipDbErr) {
      await storageAdmin.storage.from(SLIP_BUCKET).remove([path]);
      await db.from('payment_receipts').delete().eq('id', receipt.id);
      return { ok: false, error: mapPgError(slipDbErr) };
    }
  }

  revalidatePath(`/smartassociation/${slug}/finance/other`);
  revalidatePath(`/a/${slug}/payments/other`);
  return {
    ok: true,
    receiptId: receipt.id,
    status: finalStatus,
    refCode: receipt.id.slice(0, 8).toUpperCase(),
  };
}

export async function submitPublicOtherPaymentAction(slug: string, formData: FormData) {
  return processOtherPaymentInternal({ slug, mode: 'PUBLIC', formData });
}

export async function createTreasurerOtherPaymentAction(slug: string, formData: FormData) {
  return processOtherPaymentInternal({ slug, mode: 'TREASURER', formData });
}

/** อนุมัติ / ปฏิเสธ / ยกเลิกใบเสร็จ */
export async function reviewOtherReceiptAction(
  slug: string,
  receiptId: string,
  nextStatus: 'VERIFIED' | 'REJECTED' | 'CANCELLED',
  rejectReason?: string
): Promise<ActionResult> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์อนุมัติรายการ' };
  const supabase = await createClient();
  const { data: authRes } = await supabase.auth.getUser();

  const { error } = await ctx.db
    .from('payment_receipts')
    .update({
      status: nextStatus,
      verified_by: authRes.user?.id ?? null,
      verified_at: nextStatus === 'VERIFIED' ? new Date().toISOString() : null,
      reject_reason: nextStatus === 'REJECTED' ? rejectReason?.trim() || 'หลักฐานไม่ถูกต้อง' : null,
    })
    .eq('association_id', ctx.association.id)
    .eq('id', receiptId);

  if (error) return { ok: false, error: mapPgError(error) };
  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/other`);
  return { ok: true };
}

/** ออก Signed URL ชั่วคราว (5 นาที) ให้กรรมการดูภาพสลิปใน private bucket */
export async function getOtherSlipSignedUrlAction(
  slug: string,
  storagePath: string
): Promise<ActionResult<{ url: string }>> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์เปิดดูหลักฐานสลิป' };
  if (!storagePath.startsWith(`${ctx.association.id}/`)) {
    return { ok: false, error: 'ไม่สามารถเข้าถึงไฟล์ของสมาคมอื่นได้' };
  }
  const storageAdmin = createStorageAdminClient();
  const { data, error } = await storageAdmin.storage
    .from(SLIP_BUCKET)
    .createSignedUrl(storagePath, 300);
  if (error || !data?.signedUrl) {
    return { ok: false, error: error?.message || 'สร้างลิงก์ภาพสลิปไม่สำเร็จ' };
  }
  return { ok: true, url: data.signedUrl };
}

/** สร้างกิจกรรมใหม่ (ตรงตามคอลัมน์จริงใน assoc.association_events) */
export async function createAssocEventAction(
  slug: string,
  payload: {
    titleTh: string;
    description?: string;
    eventDate?: string;
    endDate?: string;
    locationTh?: string;
    eventType?: string;
    budgetIncome?: number;
    budgetExpense?: number;
    fiscalYearBE: number;
    defaultFeeAmount?: number | null;
    defaultBankAccountId?: string | null;
    categoryId?: string | null;
    isPublic: boolean;
  }
): Promise<ActionResult<{ eventId: string }>> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์สร้างกิจกรรม' };
  if (!payload.titleTh.trim()) return { ok: false, error: 'กรุณาระบุชื่อกิจกรรม' };

  const supabase = await createClient();
  const { data: authRes } = await supabase.auth.getUser();
  const autoSlug = `ev-${payload.fiscalYearBE}-${Date.now().toString(36)}-${crypto
    .randomBytes(2)
    .toString('hex')}`;

  const { data, error } = await ctx.db
    .from('association_events')
    .insert({
      association_id: ctx.association.id,
      fiscal_year_be: payload.fiscalYearBE,
      event_slug: autoSlug,
      // หาก CHECK constraint เดิมของ association_events บังคับค่าอื่น ให้ปรับตรงนี้
      event_type: ['AGM', 'TRIP', 'RETIREMENT', 'MEETING', 'CHARITY', 'OTHER'].includes(
        (payload.eventType ?? '').trim().toUpperCase()
      )
        ? (payload.eventType ?? '').trim().toUpperCase()
        : 'OTHER',
      title: payload.titleTh.trim(),
      description: payload.description?.trim() || null,
      start_date: payload.eventDate || getTodayISO(),
      end_date: payload.endDate || null,
      location: payload.locationTh?.trim() || null,
      budget_income: payload.budgetIncome ?? 0,
      budget_expense: payload.budgetExpense ?? 0,
      registration_fee: payload.defaultFeeAmount ?? 0,
      default_bank_account_id: payload.defaultBankAccountId || null,
      category_id: payload.categoryId || null,
      // หาก CHECK constraint เดิมของ status บังคับค่าอื่น ให้ปรับตรงนี้
      status: 'OPEN',
      is_public: payload.isPublic,
      created_by: authRes.user?.id ?? null,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { ok: false, error: error ? mapPgError(error) : 'สร้างกิจกรรมไม่สำเร็จ' };
  }
  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/other`);
  revalidatePath(`/a/${ctx.association.slug}/payments/other`);
  return { ok: true, eventId: data.id };
}

export async function toggleAssocEventStatusAction(
  slug: string,
  eventId: string,
  nextStatus: 'OPEN' | 'CLOSED' | 'CANCELLED'
): Promise<ActionResult> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขสถานะกิจกรรม' };
  const { error } = await ctx.db
    .from('association_events')
    .update({ status: nextStatus })
    .eq('association_id', ctx.association.id)
    .eq('id', eventId);
  if (error) return { ok: false, error: mapPgError(error) };
  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/other`);
  revalidatePath(`/a/${ctx.association.slug}/payments/other`);
  return { ok: true };
}

/** บันทึก / ยกเลิกรายจ่ายที่ผูกกับกิจกรรม */
export async function createEventExpenseAction(
  slug: string,
  payload: {
    eventId: string;
    expenseDate: string;
    expenseTime?: string;
    description: string;
    vendorName?: string;
    amount: number;
    paymentMethod: OtherPaymentMethod;
    bankAccountId?: string | null;
    categoryId?: string | null;
    receiptRef?: string;
  }
): Promise<ActionResult> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์บันทึกรายจ่าย' };
  if (!payload.eventId) return { ok: false, error: 'กรุณาเลือกกิจกรรม' };
  if (!payload.description.trim()) return { ok: false, error: 'กรุณาระบุรายการค่าใช้จ่าย' };
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    return { ok: false, error: 'จำนวนเงินต้องมากกว่า 0 บาท' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.expenseDate)) {
    return { ok: false, error: 'กรุณาเลือกรูปแบบวันที่จ่ายให้ถูกต้อง' };
  }

  const supabase = await createClient();
  const { data: authRes } = await supabase.auth.getUser();

  const { error } = await ctx.db.from('event_expenses').insert({
    association_id: ctx.association.id,
    event_id: payload.eventId,
    fiscal_year_be: getThaiFiscalYearBE(payload.expenseDate),
    expense_date: payload.expenseDate,
    expense_time: payload.expenseTime ? normalizeTimeHHMM(payload.expenseTime) : null,
    category_id: payload.categoryId || null,
    description: payload.description.trim(),
    vendor_name: payload.vendorName?.trim() || null,
    amount: payload.amount,
    payment_method: payload.paymentMethod,
    bank_account_id: payload.paymentMethod === 'CASH' ? null : payload.bankAccountId || null,
    receipt_ref: payload.receiptRef?.trim() || null,
    status: 'ACTIVE',
    recorded_by: authRes.user?.id ?? null,
  });

  if (error) return { ok: false, error: mapPgError(error) };
  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/other`);
  return { ok: true };
}

export async function cancelEventExpenseAction(
  slug: string,
  expenseId: string
): Promise<ActionResult> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์ยกเลิกรายจ่าย' };
  const { error } = await ctx.db
    .from('event_expenses')
    .update({ status: 'CANCELLED' })
    .eq('association_id', ctx.association.id)
    .eq('id', expenseId);
  if (error) return { ok: false, error: mapPgError(error) };
  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/other`);
  return { ok: true };
}