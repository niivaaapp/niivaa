// lib/association/finance-settings-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { createAssocAdminClient } from './supabase-admin';
import { requireAssociationTenant } from './tenant';
import {
  calcFiscalYearBE,
  FINANCE_EDIT_ROLES,
  fromSatang,
  getBankNameTh,
  parseMoneyInput,
  toSatang,
  type FinanceActionResult,
} from './finance-settings-types';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_ACCOUNT_TYPES = new Set(['SAVINGS', 'CURRENT', 'FIXED']);
const VALID_PURPOSE_SCOPES = new Set(['MEMBER_DUES', 'GENERAL_RECEIPT', 'ALL']);

function revalidateFinancePaths(slug: string) {
  revalidatePath(`/smartassociation/${slug}/finance/settings`);
  revalidatePath(`/smartassociation/${slug}/finance/categories`);
  revalidatePath(`/smartassociation/${slug}/finance/dues`);
  revalidatePath(`/smartassociation/${slug}/finance/other`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
}

function isFinanceEditor(role: string): boolean {
  return (FINANCE_EDIT_ROLES as readonly string[]).includes(role);
}

function formatPgError(err: { code?: string; message: string }, dupMsg: string): string {
  if (err.code === '23505') return dupMsg;
  return err.message;
}

/* ===========================
 * 1) บัญชีธนาคารหลัก (assoc.bank_accounts)
 * =========================== */

export async function saveBankAccountAction(input: {
  slug: string;
  id?: string | null;
  bankCode: string;
  accountName: string;
  accountNo: string;
  branchName?: string | null;
  accountType: string;
  fundTypeId?: string | null;
  promptpayId?: string | null;
  isDefault: boolean;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขบัญชีธนาคารได้' };
  }

  const bankCode = input.bankCode.trim().toUpperCase();
  const accountName = input.accountName.trim();
  const accountNo = input.accountNo.trim();
  const branchName = input.branchName?.trim() || null;
  const promptpayId = input.promptpayId?.trim() || null;
  const fundTypeId = input.fundTypeId?.trim() || null;
  const editId = input.id?.trim() || null;

  if (!bankCode || !accountName || !accountNo) {
    return { ok: false, error: 'กรุณากรอกธนาคาร ชื่อบัญชี และเลขที่บัญชีให้ครบถ้วน' };
  }
  if (!VALID_ACCOUNT_TYPES.has(input.accountType)) {
    return { ok: false, error: 'ประเภทบัญชีธนาคารไม่ถูกต้อง' };
  }
  if (editId && !UUID_RE.test(editId)) {
    return { ok: false, error: 'รหัสบัญชีไม่ถูกต้อง' };
  }
  if (fundTypeId && !UUID_RE.test(fundTypeId)) {
    return { ok: false, error: 'รหัสกองทุนไม่ถูกต้อง' };
  }

  // บัญชีที่ปิดใช้งานไม่ควรเป็นบัญชีหลักเริ่มต้น
  const wantDefault = Boolean(input.isDefault && input.isActive);

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    if (fundTypeId) {
      const { data: fundOk } = await adminDb
        .from('association_fund_types')
        .select('id')
        .eq('association_id', assocId)
        .eq('id', fundTypeId)
        .maybeSingle();
      if (!fundOk) return { ok: false, error: 'ไม่พบกองทุนที่เลือกในสมาคมนี้' };
    }

    // เก็บ id ของ default เดิมไว้กู้คืนหากบันทึกไม่สำเร็จ
    const { data: prevDef } = await adminDb
      .from('bank_accounts')
      .select('id')
      .eq('association_id', assocId)
      .eq('is_default', true)
      .maybeSingle();

    if (wantDefault) {
      const clearQ = adminDb
        .from('bank_accounts')
        .update({ is_default: false })
        .eq('association_id', assocId)
        .eq('is_default', true);
      const { error: clrErr } = editId ? await clearQ.neq('id', editId) : await clearQ;
      if (clrErr) return { ok: false, error: `ล้างค่าบัญชีหลักเดิมไม่สำเร็จ: ${clrErr.message}` };
    }

    const payload = {
      bank_code: bankCode,
      account_name: accountName,
      account_no: accountNo,
      branch_name: branchName,
      account_type: input.accountType,
      fund_type_id: fundTypeId,
      promptpay_id: promptpayId,
      is_default: wantDefault,
      is_active: Boolean(input.isActive),
    };

    const { error } = editId
      ? await adminDb
          .from('bank_accounts')
          .update(payload)
          .eq('association_id', assocId)
          .eq('id', editId)
      : await adminDb
          .from('bank_accounts')
          .insert({ association_id: assocId, ...payload });

    if (error) {
      if (wantDefault && prevDef?.id && prevDef.id !== editId) {
        await adminDb
          .from('bank_accounts')
          .update({ is_default: true })
          .eq('association_id', assocId)
          .eq('id', prevDef.id);
      }
      return {
        ok: false,
        error: formatPgError(error, 'เลขที่บัญชีนี้มีอยู่แล้วในสมาคมนี้'),
      };
    }

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: editId ? 'อัปเดตบัญชีธนาคารหลักเรียบร้อยแล้ว' : 'เพิ่มบัญชีธนาคารหลักเรียบร้อยแล้ว',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกบัญชีธนาคารไม่สำเร็จ' };
  }
}

export async function toggleBankAccountActiveAction(input: {
  slug: string;
  id: string;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขสถานะบัญชีได้' };
  }
  if (!UUID_RE.test(input.id)) return { ok: false, error: 'รหัสบัญชีไม่ถูกต้อง' };

  try {
    const adminDb = createAssocAdminClient();
    const updatePayload = input.isActive
      ? { is_active: true }
      : { is_active: false, is_default: false };

    const { error } = await adminDb
      .from('bank_accounts')
      .update(updatePayload)
      .eq('association_id', ctx.association.id)
      .eq('id', input.id);

    if (error) return { ok: false, error: error.message };

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: input.isActive ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ปรับสถานะบัญชีไม่สำเร็จ' };
  }
}

/* ===========================
 * 2) บัญชีรับโอนออนไลน์ (assoc.association_bank_accounts) & การผูก ledger
 * =========================== */

export async function savePublicBankAccountAction(input: {
  slug: string;
  id?: string | null;
  accountCode: string;
  accountLabel: string;
  bankCode: string;
  bankNameTh?: string | null;
  accountNameTh: string;
  accountNumber: string;
  promptpayId?: string | null;
  purposeScope: string;
  allowedItemCodesText?: string | null;
  ledgerBankAccountId?: string | null;
  isDefaultForScope: boolean;
  isActive: boolean;
  sortOrder: number;
  notes?: string | null;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่จัดการบัญชีรับโอนได้' };
  }

  const editId = input.id?.trim() || null;
  const accountCode = input.accountCode.trim().toUpperCase();
  const accountLabel = input.accountLabel.trim();
  const bankCode = input.bankCode.trim().toUpperCase() || 'OTHER';
  const bankNameTh = input.bankNameTh?.trim() || getBankNameTh(bankCode);
  const accountNameTh = input.accountNameTh.trim();
  const accountNumber = input.accountNumber.trim();
  const ledgerBankAccountId = input.ledgerBankAccountId?.trim() || null;

  if (!accountCode || !accountLabel || !accountNameTh || !accountNumber) {
    return {
      ok: false,
      error: 'กรุณากรอกรหัสบัญชี ชื่อเรียกบัญชี ชื่อบัญชี และเลขที่บัญชีให้ครบถ้วน',
    };
  }
  if (!VALID_PURPOSE_SCOPES.has(input.purposeScope)) {
    return { ok: false, error: 'ขอบเขตการใช้งาน (purpose_scope) ไม่ถูกต้อง' };
  }
  if (editId && !UUID_RE.test(editId)) {
    return { ok: false, error: 'รหัสบัญชีรับโอนไม่ถูกต้อง' };
  }
  if (ledgerBankAccountId && !UUID_RE.test(ledgerBankAccountId)) {
    return { ok: false, error: 'รหัสบัญชีธนาคารหลักที่ผูกไม่ถูกต้อง' };
  }

  const parsedCodes = (input.allowedItemCodesText ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedItemCodes = parsedCodes.length > 0 ? parsedCodes : null;
  const wantDefault = Boolean(input.isDefaultForScope && input.isActive);

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    if (ledgerBankAccountId) {
      const { data: ledgerOk } = await adminDb
        .from('bank_accounts')
        .select('id')
        .eq('association_id', assocId)
        .eq('id', ledgerBankAccountId)
        .maybeSingle();
      if (!ledgerOk) {
        return { ok: false, error: 'ไม่พบบัญชีธนาคารหลักที่เลือกในสมาคมนี้' };
      }
    }

    const { data: prevDef } = await adminDb
      .from('association_bank_accounts')
      .select('id')
      .eq('association_id', assocId)
      .eq('purpose_scope', input.purposeScope)
      .eq('is_default_for_scope', true)
      .eq('is_active', true)
      .maybeSingle();

    if (wantDefault) {
      const clearQ = adminDb
        .from('association_bank_accounts')
        .update({ is_default_for_scope: false })
        .eq('association_id', assocId)
        .eq('purpose_scope', input.purposeScope)
        .eq('is_default_for_scope', true)
        .eq('is_active', true);
      const { error: clrErr } = editId ? await clearQ.neq('id', editId) : await clearQ;
      if (clrErr) return { ok: false, error: clrErr.message };
    }

    const payload = {
      account_code: accountCode,
      account_label: accountLabel,
      bank_code: bankCode,
      bank_name_th: bankNameTh,
      account_name_th: accountNameTh,
      account_number: accountNumber,
      promptpay_id: input.promptpayId?.trim() || null,
      purpose_scope: input.purposeScope,
      allowed_item_codes: allowedItemCodes,
      ledger_bank_account_id: ledgerBankAccountId,
      is_default_for_scope: wantDefault,
      is_active: Boolean(input.isActive),
      sort_order: Number.isFinite(input.sortOrder) ? Math.trunc(input.sortOrder) : 0,
      notes: input.notes?.trim() || null,
    };

    const { error } = editId
      ? await adminDb
          .from('association_bank_accounts')
          .update(payload)
          .eq('association_id', assocId)
          .eq('id', editId)
      : await adminDb
          .from('association_bank_accounts')
          .insert({ association_id: assocId, ...payload });

    if (error) {
      if (wantDefault && prevDef?.id && prevDef.id !== editId) {
        await adminDb
          .from('association_bank_accounts')
          .update({ is_default_for_scope: true })
          .eq('association_id', assocId)
          .eq('id', prevDef.id);
      }
      return {
        ok: false,
        error: formatPgError(error, 'รหัสบัญชี (account_code) นี้ถูกใช้งานแล้วในสมาคมนี้'),
      };
    }

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: editId ? 'อัปเดตบัญชีรับโอนออนไลน์แล้ว' : 'เพิ่มบัญชีรับโอนออนไลน์แล้ว',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกบัญชีรับโอนไม่สำเร็จ' };
  }
}

/** สร้างบัญชีใน assoc.bank_accounts จาก assoc.association_bank_accounts แล้วผูกให้อัตโนมัติ */
export async function createAndLinkLedgerBankAction(input: {
  slug: string;
  publicBankId: string;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ดำเนินการได้' };
  }
  if (!UUID_RE.test(input.publicBankId)) {
    return { ok: false, error: 'รหัสบัญชีรับโอนไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: pub, error: pubErr } = await adminDb
      .from('association_bank_accounts')
      .select(
        'id, account_code, account_label, bank_code, account_name_th, account_number, promptpay_id, is_active, ledger_bank_account_id'
      )
      .eq('association_id', assocId)
      .eq('id', input.publicBankId)
      .maybeSingle();

    if (pubErr || !pub) {
      return { ok: false, error: 'ไม่พบบัญชีรับโอนนี้ในสมาคมปัจจุบัน' };
    }
    if (pub.ledger_bank_account_id) {
      return { ok: true, message: 'บัญชีนี้ถูกผูกกับบัญชีธนาคารหลักอยู่แล้ว' };
    }

    // หากมีเลขบัญชีเดียวกันอยู่ใน bank_accounts แล้ว ให้เชื่อมเข้ากับแถวเดิมแทนการสร้างซ้ำ
    const { data: existingLedger } = await adminDb
      .from('bank_accounts')
      .select('id')
      .eq('association_id', assocId)
      .eq('account_no', pub.account_number)
      .maybeSingle();

    let targetLedgerId = existingLedger?.id as string | undefined;

    if (!targetLedgerId) {
      const { data: existingAny } = await adminDb
        .from('bank_accounts')
        .select('id')
        .eq('association_id', assocId)
        .limit(1);

      const { data: inserted, error: insErr } = await adminDb
        .from('bank_accounts')
        .insert({
          association_id: assocId,
          bank_code: pub.bank_code || 'OTHER',
          account_name: pub.account_name_th || pub.account_label,
          account_no: pub.account_number,
          account_type: 'SAVINGS',
          promptpay_id: pub.promptpay_id ?? null,
          is_default: !existingAny || existingAny.length === 0,
          is_active: Boolean(pub.is_active),
        })
        .select('id')
        .single();

      if (insErr || !inserted) {
        return { ok: false, error: `สร้างบัญชีธนาคารหลักไม่สำเร็จ: ${insErr?.message ?? '-'}` };
      }
      targetLedgerId = inserted.id as string;
    }

    const { error: linkErr } = await adminDb
      .from('association_bank_accounts')
      .update({ ledger_bank_account_id: targetLedgerId })
      .eq('association_id', assocId)
      .eq('id', pub.id);

    if (linkErr) return { ok: false, error: `ผูกบัญชีไม่สำเร็จ: ${linkErr.message}` };

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: `ผูก ${pub.account_code} เข้ากับบัญชีธนาคารหลักเรียบร้อยแล้ว (อย่าลืมแก้ไขเลขที่บัญชีจริงหากยังเป็นเลขสมมติ)`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ผูกบัญชีอัตโนมัติไม่สำเร็จ' };
  }
}

/* ===========================
 * 3) นโยบายปีบัญชี & ป้ายเรียกเงินประจำสมาคม (assoc.associations)
 * =========================== */

export async function saveFinancePolicyAction(input: {
  slug: string;
  fiscalYearStartMonth: number;
  entryFeeLabel?: string | null;
  duesLabel?: string | null;
  annualDuesRate?: string | number | null;
  trackingStartYearBe?: string | number | null;
  trackingStartDate?: string | null;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขนโยบายการเงินได้' };
  }

  const sm = Math.trunc(Number(input.fiscalYearStartMonth));
  if (!Number.isFinite(sm) || sm < 1 || sm > 12) {
    return { ok: false, error: 'เดือนเริ่มปีบัญชีต้องอยู่ระหว่าง 1–12' };
  }

  const duesRate = parseMoneyInput(input.annualDuesRate, { allowEmpty: true });
  if (input.annualDuesRate !== null && input.annualDuesRate !== undefined && String(input.annualDuesRate).trim() !== '' && duesRate === null) {
    return { ok: false, error: 'อัตราค่าบำรุงรายปีต้องเป็นตัวเลขไม่ติดลบ' };
  }

  const rawStartYear = String(input.trackingStartYearBe ?? '').trim();
  const startYearBe = rawStartYear ? Math.trunc(Number(rawStartYear)) : null;
  if (startYearBe !== null && (!Number.isFinite(startYearBe) || startYearBe < 2500 || startYearBe > 2650)) {
    return { ok: false, error: 'ปี พ.ศ. เริ่มเก็บควรอยู่ระหว่าง 2500–2650' };
  }

  const startDate = input.trackingStartDate?.trim() || null;
  if (startDate && !DATE_RE.test(startDate)) {
    return { ok: false, error: 'รูปแบบวันที่เริ่มระบบต้องเป็น YYYY-MM-DD' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const { error } = await adminDb
      .from('associations')
      .update({
        fiscal_year_start_month: sm,
        entry_fee_label: input.entryFeeLabel?.trim() || null,
        dues_label: input.duesLabel?.trim() || null,
        annual_dues_rate: duesRate,
        tracking_start_year_be: startYearBe,
        tracking_start_date: startDate,
      })
      .eq('id', ctx.association.id);

    if (error) return { ok: false, error: error.message };

    revalidateFinancePaths(ctx.association.slug);
    return { ok: true, message: 'บันทึกนโยบายปีบัญชีและอัตราค่าบำรุงพื้นฐานเรียบร้อยแล้ว' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกนโยบายไม่สำเร็จ' };
  }
}

/* ===========================
 * 4) แผนค่าบำรุงมาตรฐาน (assoc.fee_plans)
 * =========================== */

export async function saveFeePlanAction(input: {
  slug: string;
  id?: string | null;
  nameTh: string;
  memberType?: string | null;
  amount: string | number;
  billingCycle: string;
  fundTypeId?: string | null;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขแผนค่าบำรุงได้' };
  }

  const editId = input.id?.trim() || null;
  const nameTh = input.nameTh.trim();
  const billingCycle = input.billingCycle.trim().toUpperCase();
  const memberType = input.memberType?.trim().toUpperCase() || null;
  const fundTypeId = input.fundTypeId?.trim() || null;
  const amount = parseMoneyInput(input.amount);

  if (!nameTh || !billingCycle) {
    return { ok: false, error: 'กรุณากรอกชื่อแผนค่าบำรุงและรอบเรียกเก็บให้ครบถ้วน' };
  }
  if (amount === null) {
    return { ok: false, error: 'จำนวนเงินต้องเป็นตัวเลขไม่ติดลบ' };
  }
  if (editId && !UUID_RE.test(editId)) return { ok: false, error: 'รหัสแผนไม่ถูกต้อง' };
  if (fundTypeId && !UUID_RE.test(fundTypeId)) return { ok: false, error: 'รหัสกองทุนไม่ถูกต้อง' };

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    if (fundTypeId) {
      const { data: fundOk } = await adminDb
        .from('association_fund_types')
        .select('id')
        .eq('association_id', assocId)
        .eq('id', fundTypeId)
        .maybeSingle();
      if (!fundOk) return { ok: false, error: 'ไม่พบกองทุนที่เลือกในสมาคมนี้' };
    }

    const payload = {
      name_th: nameTh,
      member_type: memberType,
      amount,
      billing_cycle: billingCycle,
      fund_type_id: fundTypeId,
      is_active: Boolean(input.isActive),
    };

    const { error } = editId
      ? await adminDb
          .from('fee_plans')
          .update(payload)
          .eq('association_id', assocId)
          .eq('id', editId)
      : await adminDb.from('fee_plans').insert({ association_id: assocId, ...payload });

    if (error) return { ok: false, error: error.message };

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: editId ? 'อัปเดตแผนค่าบำรุงเรียบร้อยแล้ว' : 'เพิ่มแผนค่าบำรุงเรียบร้อยแล้ว',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกแผนค่าบำรุงไม่สำเร็จ' };
  }
}

export async function toggleFeePlanActiveAction(input: {
  slug: string;
  id: string;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขได้' };
  }
  if (!UUID_RE.test(input.id)) return { ok: false, error: 'รหัสแผนไม่ถูกต้อง' };

  try {
    const adminDb = createAssocAdminClient();
    const { error } = await adminDb
      .from('fee_plans')
      .update({ is_active: Boolean(input.isActive) })
      .eq('association_id', ctx.association.id)
      .eq('id', input.id);
    if (error) return { ok: false, error: error.message };
    revalidateFinancePaths(ctx.association.slug);
    return { ok: true, message: input.isActive ? 'เปิดใช้งานแผนแล้ว' : 'ปิดใช้งานแผนแล้ว' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ปรับสถานะแผนไม่สำเร็จ' };
  }
}

/* ===========================
 * 5) ตารางอัตราค่าธรรมเนียมรายปี พ.ศ. (assoc.fee_schedules)
 * =========================== */

export async function saveFeeScheduleAction(input: {
  slug: string;
  id?: string | null;
  fiscalYearBe: number;
  itemCode: string;
  itemLabelTh: string;
  amount: string | number;
  isOncePerMember: boolean;
  categoryId?: string | null;
  bankAccountId?: string | null;
  sortOrder: number;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขอัตราค่าธรรมเนียมได้' };
  }

  const editId = input.id?.trim() || null;
  const fiscalYearBe = Math.trunc(Number(input.fiscalYearBe));
  const itemCode = input.itemCode.trim().toUpperCase();
  const itemLabelTh = input.itemLabelTh.trim();
  const amount = parseMoneyInput(input.amount);
  const categoryId = input.categoryId?.trim() || null;
  const bankAccountId = input.bankAccountId?.trim() || null;

  if (!Number.isFinite(fiscalYearBe) || fiscalYearBe < 2500 || fiscalYearBe > 2650) {
    return { ok: false, error: 'ปี พ.ศ. ต้องอยู่ระหว่าง 2500–2650' };
  }
  if (!itemCode || !itemLabelTh) {
    return { ok: false, error: 'กรุณากรอกรหัสรายการ (item_code) และชื่อรายการภาษาไทยให้ครบถ้วน' };
  }
  if (amount === null) {
    return { ok: false, error: 'อัตราเงินต้องเป็นตัวเลขไม่ติดลบ' };
  }
  if (editId && !UUID_RE.test(editId)) return { ok: false, error: 'รหัสรายการไม่ถูกต้อง' };
  if (categoryId && !UUID_RE.test(categoryId)) return { ok: false, error: 'รหัสหมวดไม่ถูกต้อง' };
  if (bankAccountId && !UUID_RE.test(bankAccountId)) {
    return { ok: false, error: 'รหัสบัญชีไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const payload = {
      fiscal_year_be: fiscalYearBe,
      item_code: itemCode,
      item_label_th: itemLabelTh,
      amount,
      is_once_per_member: Boolean(input.isOncePerMember),
      category_id: categoryId,
      bank_account_id: bankAccountId,
      sort_order: Number.isFinite(input.sortOrder) ? Math.trunc(input.sortOrder) : 0,
      is_active: Boolean(input.isActive),
    };

    const { error } = editId
      ? await adminDb
          .from('fee_schedules')
          .update(payload)
          .eq('association_id', assocId)
          .eq('id', editId)
      : await adminDb.from('fee_schedules').insert({ association_id: assocId, ...payload });

    if (error) {
      return {
        ok: false,
        error: formatPgError(error, `รหัสรายการ ${itemCode} ในปี พ.ศ. ${fiscalYearBe} มีอยู่แล้ว`),
      };
    }

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: editId
        ? `อัปเดตอัตรา ${itemCode} (ปี ${fiscalYearBe}) แล้ว`
        : `เพิ่มอัตรา ${itemCode} (ปี ${fiscalYearBe}) แล้ว`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกอัตราค่าธรรมเนียมไม่สำเร็จ' };
  }
}

export async function toggleFeeScheduleActiveAction(input: {
  slug: string;
  id: string;
  isActive: boolean;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่แก้ไขได้' };
  }
  if (!UUID_RE.test(input.id)) return { ok: false, error: 'รหัสรายการไม่ถูกต้อง' };

  try {
    const adminDb = createAssocAdminClient();
    const { error } = await adminDb
      .from('fee_schedules')
      .update({ is_active: Boolean(input.isActive) })
      .eq('association_id', ctx.association.id)
      .eq('id', input.id);
    if (error) return { ok: false, error: error.message };
    revalidateFinancePaths(ctx.association.slug);
    return { ok: true, message: input.isActive ? 'เปิดใช้งานรายการแล้ว' : 'ปิดใช้งานรายการแล้ว' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ปรับสถานะไม่สำเร็จ' };
  }
}

export async function copyFeeSchedulesYearAction(input: {
  slug: string;
  fromYearBe: number;
  toYearBe: number;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่คัดลอกอัตราได้' };
  }

  const fromY = Math.trunc(Number(input.fromYearBe));
  const toY = Math.trunc(Number(input.toYearBe));
  if (fromY === toY || toY < 2500 || toY > 2650) {
    return { ok: false, error: 'ระบุปีต้นทางและปลายทางให้ถูกต้อง (ปีปลายทาง 2500–2650)' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const [srcRes, dstRes] = await Promise.all([
      adminDb
        .from('fee_schedules')
        .select('item_code, item_label_th, amount, is_once_per_member, category_id, bank_account_id, sort_order, is_active')
        .eq('association_id', assocId)
        .eq('fiscal_year_be', fromY),
      adminDb
        .from('fee_schedules')
        .select('item_code')
        .eq('association_id', assocId)
        .eq('fiscal_year_be', toY),
    ]);

    if (srcRes.error) return { ok: false, error: srcRes.error.message };
    if (dstRes.error) return { ok: false, error: dstRes.error.message };

    const srcRows = srcRes.data ?? [];
    if (srcRows.length === 0) {
      return { ok: false, error: `ไม่พบรายการอัตราค่าธรรมเนียมในปี พ.ศ. ${fromY}` };
    }

    const existingCodes = new Set(
      (dstRes.data ?? []).map((r) => String(r.item_code).toUpperCase())
    );
    const toInsert = srcRows
      .filter((r) => !existingCodes.has(String(r.item_code).toUpperCase()))
      .map((r) => ({
        association_id: assocId,
        fiscal_year_be: toY,
        item_code: r.item_code,
        item_label_th: r.item_label_th,
        amount: r.amount,
        is_once_per_member: r.is_once_per_member,
        category_id: r.category_id,
        bank_account_id: r.bank_account_id,
        sort_order: r.sort_order,
        is_active: r.is_active,
      }));

    if (toInsert.length === 0) {
      return {
        ok: false,
        error: `รายการจากปี ${fromY} มีครบอยู่แล้วในปี ${toY} (ไม่มีรายการใหม่ให้คัดลอก)`,
      };
    }

    const { error: insErr } = await adminDb.from('fee_schedules').insert(toInsert);
    if (insErr) return { ok: false, error: insErr.message };

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: `คัดลอกอัตราค่าธรรมเนียม ${toInsert.length} รายการ จากปี ${fromY} ไปปี ${toY} เรียบร้อยแล้ว`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'คัดลอกอัตราไม่สำเร็จ' };
  }
}

/* ===========================
 * 6) ยอดยกมาตั้งต้น Day-0 (daily_balance_reports + fund/account lines)
 * =========================== */

export async function saveOpeningBalanceAction(input: {
  slug: string;
  reportId?: string | null;
  reportDate: string;
  loanBalance: string | number;
  note?: string | null;
  mode: 'DRAFT' | 'POST';
  accountLines: Array<{
    bankAccountId: string | null;
    openingBalance: string | number;
    passbookBalance?: string | number | null;
    note?: string | null;
  }>;
  fundLines: Array<{
    fundTypeId: string;
    openingBalance: string | number;
    note?: string | null;
  }>;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่บันทึกยอดยกมาได้' };
  }

  const reportDate = input.reportDate.trim();
  if (!DATE_RE.test(reportDate)) {
    return { ok: false, error: 'กรุณาระบุวันที่ยอดยกมาในรูปแบบ YYYY-MM-DD' };
  }

  const loanVal = parseMoneyInput(input.loanBalance);
  if (loanVal === null) {
    return { ok: false, error: 'ยอดลูกหนี้เงินยืมคงค้างต้องเป็นตัวเลขไม่ติดลบ' };
  }

  // ตรวจสอบและแปลงตัวเลขเป็นสตางค์ (จำนวนเต็ม)
  let cashSatang = 0;
  let bankSatang = 0;
  const seenAccountKeys = new Set<string>();
  const cleanAccountLines: Array<{
    bank_account_id: string | null;
    opening_balance: number;
    passbook_balance: number | null;
    note: string | null;
  }> = [];

  for (const line of input.accountLines) {
    const bid = line.bankAccountId?.trim() || null;
    if (bid && !UUID_RE.test(bid)) {
      return { ok: false, error: 'พบรหัสบัญชีธนาคารไม่ถูกต้อง' };
    }
    const key = bid ?? 'CASH';
    if (seenAccountKeys.has(key)) {
      return { ok: false, error: 'พบรายการบัญชีธนาคารหรือเงินสดซ้ำกัน' };
    }
    seenAccountKeys.add(key);

    const amt = parseMoneyInput(line.openingBalance);
    if (amt === null) {
      return { ok: false, error: 'ยอดยกมาฝั่งบัญชี/เงินสดต้องเป็นตัวเลขไม่ติดลบ' };
    }
    const passbook = parseMoneyInput(line.passbookBalance, { allowEmpty: true });
    if (
      line.passbookBalance !== null &&
      line.passbookBalance !== undefined &&
      String(line.passbookBalance).trim() !== '' &&
      passbook === null
    ) {
      return { ok: false, error: 'ยอดสมุดคู่ฝาก/นับจริงต้องเป็นตัวเลขไม่ติดลบ' };
    }

    const s = toSatang(amt);
    if (bid === null) cashSatang += s;
    else bankSatang += s;

    cleanAccountLines.push({
      bank_account_id: bid,
      opening_balance: amt,
      passbook_balance: passbook,
      note: line.note?.trim() || null,
    });
  }

  let fundSatang = 0;
  const seenFunds = new Set<string>();
  const cleanFundLines: Array<{
    fund_type_id: string;
    opening_balance: number;
    note: string | null;
  }> = [];

  for (const line of input.fundLines) {
    const fid = line.fundTypeId.trim();
    if (!UUID_RE.test(fid)) {
      return { ok: false, error: 'พบรหัสกองทุนไม่ถูกต้อง' };
    }
    if (seenFunds.has(fid)) {
      return { ok: false, error: 'พบรายการกองทุนซ้ำกัน' };
    }
    seenFunds.add(fid);

    const amt = parseMoneyInput(line.openingBalance);
    if (amt === null) {
      return { ok: false, error: 'ยอดยกมาฝั่งกองทุนต้องเป็นตัวเลขไม่ติดลบ' };
    }
    fundSatang += toSatang(amt);
    cleanFundLines.push({
      fund_type_id: fid,
      opening_balance: amt,
      note: line.note?.trim() || null,
    });
  }

  const loanSatang = toSatang(loanVal);
  const actualTotalSatang = cashSatang + bankSatang + loanSatang;
  const diffSatang = actualTotalSatang - fundSatang;

  if (input.mode === 'POST') {
    if (cleanFundLines.length === 0) {
      return { ok: false, error: 'กรุณาสร้างกองทุนในหน้า "หมวดรับ–จ่าย" อย่างน้อย 1 กองทุนก่อนยืนยันยอดยกมา' };
    }
    if (diffSatang !== 0) {
      return {
        ok: false,
        error: `ยอดยังไม่สมดุล (ผลต่าง ${fromSatang(diffSatang).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท) กรุณาปรับให้ผลต่างเป็น 0.00 ก่อนกดยืนยันปิดงวด`,
      };
    }
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    // ดึงเดือนเริ่มปีบัญชีของสมาคมนี้
    const { data: assocRow } = await adminDb
      .from('associations')
      .select('fiscal_year_start_month')
      .eq('id', assocId)
      .maybeSingle();

    const fiscalYearBe = calcFiscalYearBE(
      reportDate,
      Number(assocRow?.fiscal_year_start_month ?? 1)
    );

    // ตรวจว่ามีรายงานยอดยกมาที่ยังไม่ถูกยกเลิกอยู่หรือไม่
    const { data: currentOpening, error: curErr } = await adminDb
      .from('daily_balance_reports')
      .select('id, status')
      .eq('association_id', assocId)
      .eq('is_opening_balance', true)
      .neq('status', 'CANCELLED')
      .maybeSingle();

    if (curErr) return { ok: false, error: curErr.message };

    if (currentOpening && currentOpening.status === 'POSTED') {
      return {
        ok: false,
        error: 'มียอดยกมา Day-0 ที่ยืนยัน (POSTED) แล้ว หากต้องการแก้ไขกรุณายกเลิกใบเดิมพร้อมระบุเหตุผลก่อน',
      };
    }

    let reportId = currentOpening?.id as string | undefined;
    let createdNewDraft = false;

    const headerPayload = {
      report_date: reportDate,
      fiscal_year_be: fiscalYearBe,
      cash_balance: fromSatang(cashSatang),
      bank_balance: fromSatang(bankSatang),
      loan_balance: fromSatang(loanSatang),
      total_balance: fromSatang(actualTotalSatang),
      note: input.note?.trim() || null,
    };

    if (reportId) {
      const { error: updErr } = await adminDb
        .from('daily_balance_reports')
        .update(headerPayload)
        .eq('association_id', assocId)
        .eq('id', reportId);
      if (updErr) return { ok: false, error: updErr.message };
    } else {
      // ระบุ status: 'DRAFT' ชัดเจนเพราะค่าเริ่มต้นของตารางคือ 'POSTED'
      const { data: inserted, error: insErr } = await adminDb
        .from('daily_balance_reports')
        .insert({
          association_id: assocId,
          is_opening_balance: true,
          status: 'DRAFT',
          created_by: ctx.user.id,
          ...headerPayload,
        })
        .select('id')
        .single();

      if (insErr || !inserted) {
        return {
          ok: false,
          error: formatPgError(
            insErr ?? { message: 'สร้างฉบับร่างไม่สำเร็จ' },
            'มียอดยกมา Day-0 ใช้งานอยู่แล้วในสมาคมนี้'
          ),
        };
      }
      reportId = inserted.id as string;
      createdNewDraft = true;
    }

    // แทนที่แถวย่อยขณะยังเป็น DRAFT (เลี่ยง expression index upsert ของ bank_account_id NULL)
    const [delAcc, delFund] = await Promise.all([
      adminDb
        .from('daily_balance_account_lines')
        .delete()
        .eq('association_id', assocId)
        .eq('report_id', reportId),
      adminDb
        .from('daily_balance_fund_lines')
        .delete()
        .eq('association_id', assocId)
        .eq('report_id', reportId),
    ]);

    if (delAcc.error || delFund.error) {
      if (createdNewDraft) {
        await adminDb
          .from('daily_balance_reports')
          .delete()
          .eq('association_id', assocId)
          .eq('id', reportId);
      }
      return { ok: false, error: delAcc.error?.message || delFund.error?.message };
    }

    if (cleanAccountLines.length > 0) {
      const { error: insAccErr } = await adminDb
        .from('daily_balance_account_lines')
        .insert(
          cleanAccountLines.map((l) => ({
            association_id: assocId,
            report_id: reportId,
            bank_account_id: l.bank_account_id,
            opening_balance: l.opening_balance,
            in_amount: 0,
            out_amount: 0,
            closing_balance: l.opening_balance,
            passbook_balance: l.passbook_balance,
            note: l.note,
          }))
        );
      if (insAccErr) {
        if (createdNewDraft) {
          await adminDb
            .from('daily_balance_reports')
            .delete()
            .eq('association_id', assocId)
            .eq('id', reportId);
        }
        return { ok: false, error: insAccErr.message };
      }
    }

    if (cleanFundLines.length > 0) {
      const { error: insFundErr } = await adminDb
        .from('daily_balance_fund_lines')
        .insert(
          cleanFundLines.map((l) => ({
            association_id: assocId,
            report_id: reportId,
            fund_type_id: l.fund_type_id,
            opening_balance: l.opening_balance,
            income_amount: 0,
            expense_amount: 0,
            transfer_in: 0,
            transfer_out: 0,
            adjustment_net: 0,
            closing_balance: l.opening_balance,
            note: l.note,
          }))
        );
      if (insFundErr) {
        if (createdNewDraft) {
          await adminDb
            .from('daily_balance_reports')
            .delete()
            .eq('association_id', assocId)
            .eq('id', reportId);
        }
        return { ok: false, error: insFundErr.message };
      }
    }

    // แยกคำสั่งเปลี่ยนสถานะ DRAFT -> POSTED ออกเป็นขั้นสุดท้ายเพื่อให้ผ่าน lifecycle guard
    if (input.mode === 'POST') {
      const { error: postErr } = await adminDb
        .from('daily_balance_reports')
        .update({ status: 'POSTED' })
        .eq('association_id', assocId)
        .eq('id', reportId);
      if (postErr) return { ok: false, error: `ยืนยันยอดยกมาไม่สำเร็จ: ${postErr.message}` };
    }

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message:
        input.mode === 'POST'
          ? 'ยืนยันและล็อกยอดยกมาตั้งต้น (Day-0) เรียบร้อยแล้ว'
          : 'บันทึกฉบับร่างยอดยกมาตั้งต้น (DRAFT) เรียบร้อยแล้ว',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'บันทึกยอดยกมาไม่สำเร็จ' };
  }
}

export async function cancelOpeningBalanceAction(input: {
  slug: string;
  reportId: string;
  cancelReason: string;
}): Promise<FinanceActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยกเลิกยอดยกมาได้' };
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
    const { error } = await adminDb
      .from('daily_balance_reports')
      .update({
        status: 'CANCELLED',
        cancel_reason: reason,
        cancelled_by: ctx.user.id,
        cancelled_at: new Date().toISOString(),
      })
      .eq('association_id', ctx.association.id)
      .eq('id', input.reportId)
      .eq('is_opening_balance', true);

    if (error) return { ok: false, error: `ยกเลิกยอดยกมาไม่สำเร็จ: ${error.message}` };

    revalidateFinancePaths(ctx.association.slug);
    return {
      ok: true,
      message: 'ยกเลิกยอดยกมาใบเดิมแล้ว สามารถกรอกยอดยกมาชุดใหม่ได้ทันที',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ยกเลิกยอดยกมาไม่สำเร็จ' };
  }
}