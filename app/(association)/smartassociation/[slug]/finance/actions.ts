// app/(association)/smartassociation/[slug]/finance/dues/actions.ts
'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { requireAssociationTenant } from '@/lib/association/tenant';
import { getFiscalYearRangeISO, getThaiFiscalYearBE } from '@/lib/association/fiscal-year';
import { verifyPaymentSlip } from '@/lib/association/slip-verifier';
import type {
  BackfillMatrixInputRow,
  BackfillPreviewItem,
  DuesPaymentMode,
  FeeScheduleRow,
  PaymentMethod,
} from '@/lib/association/payment-types';

const SLIP_BUCKET = 'assoc-payment-slips';

type ActionResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function mapPgError(err: { code?: string; message: string }): string {
  if (err.code === '23505') {
    if (err.message.includes('uq_member_entry_fee_once')) {
      return 'สมาชิกท่านนี้มีรายการค่าธรรมเนียมแรกเข้าแล้ว (ไม่รับซ้ำ)';
    }
    if (err.message.includes('uq_member_annual_item')) {
      return 'พบรายการค่าบำรุงหรือเงินฝากสงเคราะห์ซ้ำในปีบัญชีที่เลือก';
    }
    if (err.message.includes('uq_slip_file_sha256') || err.message.includes('uq_slip_trans_ref')) {
      return 'ไฟล์สลิปนี้หรือเลขอ้างอิงธุรกรรมนี้ถูกใช้บันทึกแล้ว';
    }
    return 'พบรายการซ้ำในระบบ กรุณาตรวจสอบก่อนบันทึกอีกครั้ง';
  }
  return err.message;
}

function getFeesForYear(schedules: FeeScheduleRow[], fyBE: number) {
  const byFY = schedules.filter((s) => s.fiscal_year_be === fyBE);
  const pick = (code: string, fallbackLabel: string, fallbackAmt: number) => {
    const found = byFY.find((x) => x.item_code === code);
    return {
      item_code: code,
      item_label_th: found?.item_label_th ?? fallbackLabel,
      amount: found ? Number(found.amount) : fallbackAmt,
      category_id: found?.category_id ?? null,
    };
  };
  return {
    entry: pick('ENTRY_FEE', 'ค่าธรรมเนียมแรกเข้า', 100),
    annual: pick('ANNUAL_DUES', 'ค่าบำรุงชมรมรายปี', 50),
    welfare: pick('WELFARE_ADVANCE', 'เงินฝากสงเคราะห์ล่วงหน้ารายปี', 1200),
  };
}

/**
 * 1) บันทึกรับชำระค่าบำรุงและสวัสดิการ (รองรับ 1 หรือหลายปีบัญชีพร้อมกัน)
 */
export async function createDuesReceiptAction(
  slug: string,
  formData: FormData
): Promise<ActionResult<{ receiptId: string; status: string }>> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') {
    return { ok: false, error: 'ไม่มีสิทธิ์บันทึกแทนสมาชิกในหน้ากรรมการ' };
  }

  const supabase = await createClient();
  const { data: authRes } = await supabase.auth.getUser();
  const actorUserId = authRes.user?.id ?? null;

  const memberId = String(formData.get('memberId') || '').trim();
  const mode = String(formData.get('mode') || 'EXISTING_MEMBER') as DuesPaymentMode;
  const paymentDate = String(formData.get('paymentDate') || '').trim();
  const paymentMethod = String(formData.get('paymentMethod') || 'BANK_TRANSFER') as PaymentMethod;
  const bankAccountIdRaw = String(formData.get('bankAccountId') || '').trim();
  const bankAccountId = bankAccountIdRaw || null;
  const note = String(formData.get('note') || '').trim() || null;
  const idempotencyKey = String(formData.get('idempotencyKey') || '').trim() || null;
  const autoVerify = formData.get('autoVerify') === 'true';

  let fiscalYears: number[] = [];
  try {
    fiscalYears = JSON.parse(String(formData.get('fiscalYearsJson') || '[]'))
      .map(Number)
      .filter((y: number) => Number.isInteger(y) && y >= 2550 && y <= 2700);
  } catch {
    return { ok: false, error: 'รูปแบบปีบัญชีไม่ถูกต้อง' };
  }
  fiscalYears = Array.from(new Set(fiscalYears)).sort((a, b) => a - b);

  if (!memberId) return { ok: false, error: 'กรุณาเลือกสมาชิก' };
  if (fiscalYears.length === 0) return { ok: false, error: 'กรุณาเลือกอย่างน้อย 1 ปีบัญชี' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
    return { ok: false, error: 'กรุณาเลือกวันที่ชำระให้ครบถ้วน' };
  }
  if (
    (paymentMethod === 'BANK_TRANSFER' || paymentMethod === 'PROMPTPAY') &&
    !bankAccountId
  ) {
    return { ok: false, error: 'กรุณาเลือกบัญชีเงินฝากที่รับโอน' };
  }

  const assocId = ctx.association.id;

  const [memRes, feeRes, bankRes, existRes] = await Promise.all([
    ctx.db
      .from('members')
      .select('id, prefix, first_name, last_name')
      .eq('association_id', assocId)
      .eq('id', memberId)
      .maybeSingle(),
    ctx.db
      .from('fee_schedules')
      .select('id, fiscal_year_be, item_code, item_label_th, amount, is_once_per_member, category_id, bank_account_id')
      .eq('association_id', assocId)
      .eq('is_active', true)
      .in('fiscal_year_be', fiscalYears),
    bankAccountId
      ? ctx.db
          .from('association_bank_accounts')
          .select('id, bank_code, account_name_th, account_number_digits, promptpay_id, purpose_scope')
          .eq('association_id', assocId)
          .eq('id', bankAccountId)
          .eq('is_active', true)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    ctx.db
      .from('payment_items')
      .select('fiscal_year_be, item_code')
      .eq('association_id', assocId)
      .eq('member_id', memberId)
      .eq('is_active', true),
  ]);

  if (!memRes.data) return { ok: false, error: 'ไม่พบสมาชิกในสมาคมนี้' };
  if (bankAccountId && !bankRes.data) {
    return { ok: false, error: 'ไม่พบบัญชีเงินฝากที่เลือก' };
  }
  if (bankRes.data && bankRes.data.purpose_scope === 'GENERAL_RECEIPT') {
    return {
      ok: false,
      error: 'บัญชีที่เลือกตั้งค่าไว้สำหรับรับเงินอื่น ๆ (GENERAL_RECEIPT) กรุณาเลือกบัญชีค่าบำรุง/สวัสดิการ',
    };
  }

  const existing = existRes.data ?? [];
  const hasEntryFee = existing.some((x) => x.item_code === 'ENTRY_FEE');
  if (mode === 'NEW_MEMBER' && hasEntryFee) {
    return { ok: false, error: 'สมาชิกท่านนี้ชำระค่าธรรมเนียมแรกเข้าแล้ว กรุณาเปลี่ยนเป็นโหมด "สมาชิกเดิม"' };
  }

  // คำนวณรายการย่อยและยอดรวมบนเซิร์ฟเวอร์เสมอ (ไม่เชื่อยอดจากหน้าเว็บ)
  const schedules = (feeRes.data ?? []).map((f) => ({ ...f, amount: Number(f.amount) })) as FeeScheduleRow[];
  const itemsToInsert: Array<{
    item_code: string;
    item_label_th: string;
    fiscal_year_be: number;
    amount: number;
    category_id: string | null;
  }> = [];

  for (let i = 0; i < fiscalYears.length; i += 1) {
    const fy = fiscalYears[i];
    const rates = getFeesForYear(schedules, fy);
    const dupAnnual = existing.some(
      (x) =>
        x.fiscal_year_be === fy &&
        (x.item_code === 'ANNUAL_DUES' || x.item_code === 'WELFARE_ADVANCE')
    );
    if (dupAnnual) {
      return { ok: false, error: `ปีบัญชี ${fy} มีรายการชำระของสมาชิกท่านนี้อยู่แล้ว` };
    }
    if (mode === 'NEW_MEMBER' && i === 0) {
      itemsToInsert.push({ ...rates.entry, fiscal_year_be: fy });
    }
    itemsToInsert.push({ ...rates.annual, fiscal_year_be: fy });
    itemsToInsert.push({ ...rates.welfare, fiscal_year_be: fy });
  }

  const totalAmount = itemsToInsert.reduce((sum, it) => sum + it.amount, 0);

  // ตรวจไฟล์สลิป + คำนวณ SHA-256 ฝั่งเซิร์ฟเวอร์ + ส่งผ่าน adapter Slip2Go (ปัจจุบันจะคืน PENDING_MANUAL)
  const slipFile = formData.get('slipFile');
  let slipBuf: Buffer | null = null;
  let slipExt = 'jpg';
  let fileSha256: string | null = null;
  let verifyResult = null;

  if (slipFile instanceof File && slipFile.size > 0) {
    if (!slipFile.type.startsWith('image/')) {
      return { ok: false, error: 'กรุณาแนบไฟล์รูปภาพสลิปเท่านั้น (JPG/PNG/WebP)' };
    }
    if (slipFile.size > 2 * 1024 * 1024) {
      return { ok: false, error: 'ขนาดไฟล์สลิปต้องไม่เกิน 2 MB' };
    }
    slipBuf = Buffer.from(await slipFile.arrayBuffer());
    slipExt = slipFile.type.includes('png') ? 'png' : slipFile.type.includes('webp') ? 'webp' : 'jpg';
    fileSha256 = crypto.createHash('sha256').update(slipBuf).digest('hex');

    const { data: dupSlip } = await ctx.db
      .from('payment_slips')
      .select('id')
      .eq('association_id', assocId)
      .eq('file_sha256', fileSha256)
      .eq('is_active', true)
      .maybeSingle();
    if (dupSlip) {
      return { ok: false, error: 'ภาพสลิปนี้เคยใช้บันทึกในรายการอื่นแล้ว' };
    }

    verifyResult = await verifyPaymentSlip({
      associationId: assocId,
      expectedAmount: totalAmount,
      expectedReceiver: bankRes.data
        ? {
            bankCode: bankRes.data.bank_code,
            accountNumberDigits: bankRes.data.account_number_digits,
            accountNameTh: bankRes.data.account_name_th,
            promptpayId: bankRes.data.promptpay_id,
          }
        : null,
      slipBuffer: slipBuf,
      fileSha256,
    });
  }

  const payerName = [memRes.data.prefix, memRes.data.first_name, memRes.data.last_name]
    .filter(Boolean)
    .join(' ');
  const finalStatus =
    autoVerify || verifyResult?.status === 'AUTO_VERIFIED' ? 'VERIFIED' : 'PENDING';

  const { data: receipt, error: recErr } = await ctx.db
    .from('payment_receipts')
    .insert({
      association_id: assocId,
      member_id: memberId,
      bank_account_id: bankAccountId,
      receipt_group: 'MEMBER_DUES',
      payment_mode: mode,
      payer_name: payerName,
      payment_date: paymentDate,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      status: finalStatus,
      entry_source: 'TREASURER',
      note,
      submitted_by: actorUserId,
      verified_by: finalStatus === 'VERIFIED' ? actorUserId : null,
      verified_at: finalStatus === 'VERIFIED' ? new Date().toISOString() : null,
      idempotency_key: idempotencyKey,
    })
    .select('id')
    .single();

  if (recErr || !receipt) {
    return { ok: false, error: recErr ? mapPgError(recErr) : 'บันทึกหัวใบเสร็จไม่สำเร็จ' };
  }

  // บันทึกรายการย่อย (หากล้มเหลวให้ลบหัวใบเสร็จออกเพื่อไม่ให้ข้อมูลค้างครึ่งเดียว)
  const { error: itemErr } = await ctx.db.from('payment_items').insert(
    itemsToInsert.map((it) => ({
      receipt_id: receipt.id,
      association_id: assocId,
      member_id: memberId,
      category_id: it.category_id,
      item_code: it.item_code,
      item_label_th: it.item_label_th,
      fiscal_year_be: it.fiscal_year_be,
      amount: it.amount,
      is_active: true,
    }))
  );

  if (itemErr) {
    await ctx.db.from('payment_receipts').delete().eq('id', receipt.id);
    return { ok: false, error: mapPgError(itemErr) };
  }

  if (slipBuf && fileSha256) {
    const primaryFY = fiscalYears[0] ?? getThaiFiscalYearBE(paymentDate);
    const path = `${assocId}/${primaryFY}/${receipt.id}.${slipExt}`;
    const { error: upErr } = await supabase.storage
      .from(SLIP_BUCKET)
      .upload(path, slipBuf, {
        contentType: slipFile instanceof File ? slipFile.type : 'image/jpeg',
        upsert: false,
      });

    if (upErr) {
      await ctx.db.from('payment_receipts').delete().eq('id', receipt.id);
      return { ok: false, error: `อัปโหลดภาพสลิปไม่สำเร็จ: ${upErr.message}` };
    }

    const { error: slipDbErr } = await ctx.db.from('payment_slips').insert({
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
      slip_amount: verifyResult?.amount ?? null,
      receiver_name: verifyResult?.receiverName ?? null,
      receiver_account_masked: verifyResult?.receiverAccountMasked ?? null,
      receiver_matched: verifyResult?.receiverMatched ?? null,
      raw_provider_response: verifyResult?.raw ?? null,
      verified_at: finalStatus === 'VERIFIED' ? new Date().toISOString() : null,
    });

    if (slipDbErr) {
      await supabase.storage.from(SLIP_BUCKET).remove([path]);
      await ctx.db.from('payment_receipts').delete().eq('id', receipt.id);
      return { ok: false, error: mapPgError(slipDbErr) };
    }
  }

  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/dues`);
  return { ok: true, receiptId: receipt.id, status: finalStatus };
}

/**
 * 2) อนุมัติ / ปฏิเสธ / ยกเลิกใบเสร็จ (Trigger จะปิด is_active ให้อัตโนมัติ)
 */
export async function reviewReceiptAction(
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
      reject_reason: nextStatus === 'REJECTED' ? (rejectReason?.trim() || 'ข้อมูลไม่ถูกต้อง') : null,
    })
    .eq('association_id', ctx.association.id)
    .eq('id', receiptId);

  if (error) return { ok: false, error: mapPgError(error) };

  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/dues`);
  return { ok: true };
}

/**
 * 3) Dry-run ตรวจสอบ Excel Matrix ย้อนหลัง 2566–2569 ก่อนบันทึกจริง
 */
export async function previewBackfillMatrixAction(
  slug: string,
  rows: BackfillMatrixInputRow[],
  targetYears: number[]
): Promise<ActionResult<{ preview: BackfillPreviewItem[] }>> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์นำเข้าข้อมูลย้อนหลัง' };

  const assocId = ctx.association.id;
  const [memRes, feeRes, existRes] = await Promise.all([
    ctx.db
      .from('members')
      .select('id, member_no, prefix, first_name, last_name')
      .eq('association_id', assocId),
    ctx.db
      .from('fee_schedules')
      .select('id, fiscal_year_be, item_code, item_label_th, amount, is_once_per_member, category_id, bank_account_id')
      .eq('association_id', assocId)
      .in('fiscal_year_be', targetYears),
    ctx.db
      .from('payment_items')
      .select('member_id, fiscal_year_be, item_code')
      .eq('association_id', assocId)
      .eq('is_active', true)
      .not('member_id', 'is', null),
  ]);

  const members = memRes.data ?? [];
  const exactMap = new Map<string, (typeof members)[number]>();
  const normMap = new Map<string, Array<(typeof members)[number]>>();
  for (const m of members) {
    if (!m.member_no) continue;
    const raw = m.member_no.trim();
    exactMap.set(raw, m);
    const stripped = raw.replace(/^0+/, '') || '0';
    normMap.set(stripped, [...(normMap.get(stripped) ?? []), m]);
  }

  const schedules = (feeRes.data ?? []).map((f) => ({ ...f, amount: Number(f.amount) })) as FeeScheduleRow[];
  const existingSet = new Set(
    (existRes.data ?? []).map((x) => `${x.member_id}|${x.fiscal_year_be}|${x.item_code}`)
  );
  const existingEntrySet = new Set(
    (existRes.data ?? []).filter((x) => x.item_code === 'ENTRY_FEE').map((x) => x.member_id)
  );

  const preview: BackfillPreviewItem[] = [];

  for (const row of rows) {
    const no = (row.memberNo || '').trim();
    const stripped = no.replace(/^0+/, '') || '0';
    const matched =
      exactMap.get(no) ??
      ((normMap.get(stripped)?.length ?? 0) === 1 ? normMap.get(stripped)![0] : undefined);

    if (!matched) {
      preview.push({
        rowNo: row.rowNo,
        memberId: null,
        memberNo: no || '-',
        memberName: row.fullName || '-',
        level: 'ERROR',
        messages: [`ไม่พบเลขทะเบียนสมาชิก "${no}" (หรือซ้ำกันหลังตัดศูนย์นำหน้า)`],
        plannedByYear: [],
        totalAmount: 0,
      });
      continue;
    }

    const memberName = [matched.prefix, matched.first_name, matched.last_name]
      .filter(Boolean)
      .join(' ');
    const messages: string[] = [];
    const plannedByYear: BackfillPreviewItem['plannedByYear'] = [];
    let hasError = false;
    let hasSkipped = false;

    const entryFYRaw = (row.entryFeeYear || '').replace(/\D/g, '');
    const explicitEntryFY = entryFYRaw ? Number(entryFYRaw) : null;
    let plannedEntryAdded = false;

    for (const fy of [...targetYears].sort((a, b) => a - b)) {
      const cellStr = (row.years[fy] || '').replace(/,/g, '').trim();
      const val = cellStr ? Number(cellStr) : 0;
      if (cellStr && (Number.isNaN(val) || val < 0)) {
        hasError = true;
        messages.push(`ปี ${fy}: ค่า "${cellStr}" ไม่ใช่ตัวเลข`);
        continue;
      }

      const rates = getFeesForYear(schedules, fy);
      const annualPair = rates.annual.amount + rates.welfare.amount;
      const fullNew = rates.entry.amount + annualPair;
      const items: Array<{ item_code: string; item_label_th: string; amount: number }> = [];

      if (val === 0) {
        if (explicitEntryFY === fy && !existingEntrySet.has(matched.id)) {
          items.push({
            item_code: rates.entry.item_code,
            item_label_th: rates.entry.item_label_th,
            amount: rates.entry.amount,
          });
          plannedEntryAdded = true;
        }
      } else if (val === annualPair) {
        if (explicitEntryFY === fy && !existingEntrySet.has(matched.id)) {
          items.push({ ...rates.entry });
          plannedEntryAdded = true;
        }
        items.push({ ...rates.annual }, { ...rates.welfare });
      } else if (val === fullNew) {
        if (existingEntrySet.has(matched.id) || plannedEntryAdded) {
          hasSkipped = true;
          messages.push(`ปี ${fy}: มีค่าแรกเข้าแล้ว จะข้ามรายการ 100 บาท`);
        } else {
          items.push({ ...rates.entry });
          plannedEntryAdded = true;
        }
        items.push({ ...rates.annual }, { ...rates.welfare });
      } else if (val === rates.annual.amount) {
        items.push({ ...rates.annual });
      } else if (val === rates.welfare.amount) {
        items.push({ ...rates.welfare });
      } else {
        hasError = true;
        messages.push(
          `ปี ${fy}: ยอด ${val} ไม่ตรงอัตรา (${rates.annual.amount} / ${rates.welfare.amount} / ${annualPair} / ${fullNew})`
        );
        continue;
      }

      const filtered = items.filter((it) => {
        const key = `${matched.id}|${fy}|${it.item_code}`;
        if (existingSet.has(key)) {
          hasSkipped = true;
          return false;
        }
        return true;
      });

      if (filtered.length > 0) {
        plannedByYear.push({
          fiscalYearBE: fy,
          items: filtered.map(({ item_code, item_label_th, amount }) => ({
            item_code,
            item_label_th,
            amount,
          })),
          subtotal: filtered.reduce((s, x) => s + x.amount, 0),
        });
      }
    }

    if (explicitEntryFY && !targetYears.includes(explicitEntryFY)) {
      hasError = true;
      messages.push(`entry_fee_year (${explicitEntryFY}) อยู่นอกช่วงปีที่เลือกนำเข้า`);
    }

    const totalAmount = plannedByYear.reduce((s, y) => s + y.subtotal, 0);
    let level: BackfillPreviewItem['level'] = 'READY';
    if (hasError) level = 'ERROR';
    else if (plannedByYear.length === 0) {
      level = 'SKIP_DUPLICATE';
      if (hasSkipped && messages.length === 0) messages.push('มีข้อมูลครบทุกปีแล้ว (ข้ามอัตโนมัติ)');
      else if (messages.length === 0) messages.push('ไม่มียอดชำระในแถวนี้');
    } else if (hasSkipped) {
      messages.push('ข้ามบางปีที่มีรายการในระบบแล้ว');
    }

    preview.push({
      rowNo: row.rowNo,
      memberId: matched.id,
      memberNo: matched.member_no || no,
      memberName,
      level,
      messages,
      plannedByYear,
      totalAmount,
    });
  }

  return { ok: true, preview };
}

/**
 * 4) ยืนยันบันทึกข้อมูลย้อนหลังจากผล Dry-run Preview
 */
export async function commitBackfillMatrixAction(
  slug: string,
  itemsToCommit: BackfillPreviewItem[],
  bankAccountId: string | null,
  paymentMethod: PaymentMethod,
  batchNote?: string
): Promise<ActionResult<{ insertedReceipts: number; skipped: number; failed: number }>> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์นำเข้าข้อมูลย้อนหลัง' };

  const supabase = await createClient();
  const { data: authRes } = await supabase.auth.getUser();
  const actorUserId = authRes.user?.id ?? null;
  const assocId = ctx.association.id;

  const readyRows = itemsToCommit.filter((r) => r.level === 'READY' && r.memberId);
  let insertedReceipts = 0;
  let skipped = itemsToCommit.length - readyRows.length;
  let failed = 0;

  for (const row of readyRows) {
    for (const fyPlan of row.plannedByYear) {
      const { startISO } = getFiscalYearRangeISO(fyPlan.fiscalYearBE);
      const idempKey = `backfill:${row.memberId}:${fyPlan.fiscalYearBE}`;

      const { data: rec, error: recErr } = await ctx.db
        .from('payment_receipts')
        .insert({
          association_id: assocId,
          member_id: row.memberId,
          bank_account_id: bankAccountId,
          receipt_group: 'MEMBER_DUES',
          payment_mode: 'BACKFILL_IMPORT',
          payer_name: row.memberName,
          payment_date: startISO, // ใช้วันเริ่มปีบัญชีเป็นวันอ้างอิงย้อนหลัง
          total_amount: fyPlan.subtotal,
          payment_method: paymentMethod,
          status: 'VERIFIED',
          entry_source: 'EXCEL_IMPORT',
          note: batchNote || `นำเข้าย้อนหลังปีบัญชี ${fyPlan.fiscalYearBE}`,
          submitted_by: actorUserId,
          verified_by: actorUserId,
          verified_at: new Date().toISOString(),
          idempotency_key: idempKey,
        })
        .select('id')
        .single();

      if (recErr) {
        if (recErr.code === '23505') skipped += 1;
        else failed += 1;
        continue;
      }

      const { error: itemErr } = await ctx.db.from('payment_items').insert(
        fyPlan.items.map((it) => ({
          receipt_id: rec.id,
          association_id: assocId,
          member_id: row.memberId,
          item_code: it.item_code,
          item_label_th: it.item_label_th,
          fiscal_year_be: fyPlan.fiscalYearBE,
          amount: it.amount,
          is_active: true,
        }))
      );

      if (itemErr) {
        await ctx.db.from('payment_receipts').delete().eq('id', rec.id);
        failed += 1;
      } else {
        insertedReceipts += 1;
      }
    }
  }

  revalidatePath(`/smartassociation/${ctx.association.slug}/finance/dues`);
  return { ok: true, insertedReceipts, skipped, failed };
}