// lib/association/finance-tx-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import {
  calcFiscalYearBE,
  FINANCE_EDIT_ROLES,
  formatThaiShortDate,
  parseMoneyInput,
} from './finance-settings-types';
import {
  isTxMode,
  type AdjustmentDirection,
  type PaymentMethod,
  type ReceiptSource,
  type TxActionResult,
  type UploadAttachmentResult,
} from './finance-tx-types';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from './supabase-admin';
import { requireAssociationTenant } from './tenant';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const URL_RE = /^https?:\/\/.+/i;

const VALID_PAYMENT_METHODS = new Set<string>([
  'CASH',
  'TRANSFER',
  'PROMPTPAY',
  'CHEQUE',
]);
const VALID_RECEIPT_SOURCES = new Set<string>([
  'MEMBERSHIP_FEE',
  'DONATION',
  'EVENT_FEE',
  'WELFARE_RETURN',
  'OTHER',
]);

const ALLOWED_IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function isFinanceEditor(role: string): boolean {
  return (FINANCE_EDIT_ROLES as readonly string[]).includes(role);
}

function revalidateFinanceTxPaths(slug: string) {
  revalidatePath(`/smartassociation/${slug}/finance/transactions`);
  revalidatePath(`/smartassociation/${slug}/finance/transactions/new`);
  revalidatePath(`/smartassociation/${slug}/finance/settings`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
}

async function checkDateWritable(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  assocId: string,
  txDate: string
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
    if (r.is_opening_balance && txDate <= rDate) {
      return {
        ok: false,
        error: `วันที่รายการต้องอยู่หลังวันที่ยอดยกมาตั้งต้น Day-0 (${formatThaiShortDate(rDate)})`,
      };
    }
    if (!r.is_opening_balance && txDate <= rDate) {
      return {
        ok: false,
        error: `ไม่สามารถบันทึกหรือลงบัญชีย้อนหลังในวันที่ปิดรายงานเงินคงเหลือแล้ว (ปิดถึงวันที่ ${formatThaiShortDate(rDate)})`,
      };
    }
  }
  return { ok: true };
}

async function callNextDocNo(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  assocId: string,
  fiscalYearBe: number,
  docType: 'RECEIPT' | 'VOUCHER' | 'TRANSFER' | 'ADJUSTMENT' | 'LOAN',
  prefix: string
): Promise<{ ok: true; docNo: string } | { ok: false; error: string }> {
  const { data, error } = await adminDb.rpc('next_doc_no', {
    p_association_id: assocId,
    p_fiscal_year_be: fiscalYearBe,
    p_doc_type: docType,
    p_prefix: prefix,
  });

  if (error || typeof data !== 'string' || !data.trim()) {
    return {
      ok: false,
      error: `ออกเลขที่เอกสาร (${prefix}) ไม่สำเร็จ: ${error?.message ?? 'ไม่พบค่าจาก assoc.next_doc_no'}`,
    };
  }
  return { ok: true, docNo: data.trim() };
}

async function verifyOwnedRow(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  table: string,
  assocId: string,
  id: string,
  label: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!UUID_RE.test(id)) {
    return { ok: false, error: `รหัส${label}ไม่ถูกต้อง` };
  }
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

export async function uploadFinanceAttachmentAction(
  formData: FormData
): Promise<UploadAttachmentResult> {
  const slug = String(formData.get('slug') ?? '').trim();
  if (!slug) return { ok: false, error: 'ไม่พบข้อมูลสมาคม (slug)' };

  // เรียกนอก try/catch เพื่อไม่กลืน NEXT_REDIRECT
  const ctx = await requireAssociationTenant(slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่อัปโหลดหลักฐานได้' };
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'กรุณาเลือกไฟล์รูปภาพหลักฐาน' };
  }

  const ext = ALLOWED_IMAGE_EXT[file.type];
  if (!ext) {
    return { ok: false, error: 'รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น' };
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
    const filePath = `${ctx.association.id}/finance/${fySegment}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error } = await storage.storage
      .from('assoc-assets')
      .upload(filePath, bytes, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return { ok: false, error: `อัปโหลดไม่สำเร็จ: ${error.message}` };
    }

    const { data: pub } = storage.storage
      .from('assoc-assets')
      .getPublicUrl(filePath);

    return { ok: true, url: pub.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปโหลดหลักฐาน',
    };
  }
}

export async function saveFinancialTransactionAction(input: {
  slug: string;
  editId?: string | null;
  txMode: string;
  txDate: string;
  amount: string | number;
  fundTypeId: string;
  counterFundTypeId?: string | null;
  financeCategoryId?: string | null;
  bankAccountId?: string | null;
  counterAccountId?: string | null;
  adjustmentDirection?: string | null;
  paymentMethod: string;
  description: string;
  payeeOrPayer?: string | null;
  referenceNo?: string | null;
  eventId?: string | null;
  memberId?: string | null;
  attachmentUrl?: string | null;
  issueReceipt?: boolean;
  receiptSource?: string | null;
  coverageYearBe?: string | number | null;
  saveMode: 'DRAFT' | 'POST';
}): Promise<TxActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return {
      ok: false,
      error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่บันทึกรายการรับ–จ่ายได้',
    };
  }

  if (!isTxMode(input.txMode)) {
    return { ok: false, error: 'ประเภทรายการที่เลือกไม่ถูกต้อง' };
  }
  const txMode = input.txMode;

  const txDate = input.txDate.trim();
  if (!DATE_RE.test(txDate)) {
    return { ok: false, error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' };
  }

  const amount = parseMoneyInput(input.amount);
  if (amount === null || amount <= 0) {
    return { ok: false, error: 'จำนวนเงินต้องเป็นตัวเลขมากกว่า 0.00 บาท' };
  }

  const description = input.description.trim();
  if (!description) {
    return { ok: false, error: 'กรุณาระบุรายละเอียดรายการ' };
  }

  const editId = input.editId?.trim() || null;
  if (editId && !UUID_RE.test(editId)) {
    return { ok: false, error: 'รหัสรายการที่ต้องการแก้ไขไม่ถูกต้อง' };
  }

  const fundTypeId = input.fundTypeId.trim();
  if (!UUID_RE.test(fundTypeId)) {
    return { ok: false, error: 'กรุณาเลือกกองทุน' };
  }

  const rawPm = input.paymentMethod.trim().toUpperCase();
  if (!VALID_PAYMENT_METHODS.has(rawPm)) {
    return { ok: false, error: 'ช่องทางชำระเงินไม่ถูกต้อง' };
  }

  const rawBankId = input.bankAccountId?.trim() || null;
  const rawCounterBankId = input.counterAccountId?.trim() || null;
  const rawCounterFundId = input.counterFundTypeId?.trim() || null;
  const financeCategoryId = input.financeCategoryId?.trim() || null;
  const eventId = input.eventId?.trim() || null;
  const memberId = input.memberId?.trim() || null;
  const payeeOrPayer = input.payeeOrPayer?.trim() || null;
  const referenceNo = input.referenceNo?.trim() || null;
  const attachmentUrl = input.attachmentUrl?.trim() || null;

  if (attachmentUrl && !URL_RE.test(attachmentUrl)) {
    return { ok: false, error: 'ลิงก์ไฟล์หลักฐานต้องขึ้นต้นด้วย http:// หรือ https://' };
  }

  // แปลงโหมด UI -> คอลัมน์จริงใน assoc.financial_transactions
  let dbTxType: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT';
  let bankAccountId: string | null = null;
  let counterAccountId: string | null = null;
  let counterFundTypeId: string | null = null;
  let adjustmentDirection: AdjustmentDirection | null = null;
  let paymentMethod: PaymentMethod = rawPm as PaymentMethod;

  if (txMode === 'RECEIVE' || txMode === 'PAY') {
    dbTxType = txMode === 'RECEIVE' ? 'INCOME' : 'EXPENSE';
    if (paymentMethod === 'CASH') {
      bankAccountId = null;
    } else {
      if (!rawBankId) {
        return {
          ok: false,
          error: 'กรุณาเลือกบัญชีธนาคารสำหรับช่องทางโอน / พร้อมเพย์ / เช็ค',
        };
      }
      bankAccountId = rawBankId;
    }
  } else if (txMode === 'DEPOSIT') {
    dbTxType = 'TRANSFER';
    paymentMethod = 'CASH';
    bankAccountId = null;
    if (!rawCounterBankId) {
      return { ok: false, error: 'กรุณาเลือกบัญชีธนาคารปลายทางที่จะนำเงินฝากเข้า' };
    }
    counterAccountId = rawCounterBankId;
    counterFundTypeId =
      rawCounterFundId && rawCounterFundId !== fundTypeId ? rawCounterFundId : null;
  } else if (txMode === 'WITHDRAW') {
    dbTxType = 'TRANSFER';
    paymentMethod = rawPm === 'CHEQUE' ? 'CHEQUE' : 'TRANSFER';
    if (!rawBankId) {
      return { ok: false, error: 'กรุณาเลือกบัญชีธนาคารต้นทางที่ต้องการถอนเงินสด' };
    }
    bankAccountId = rawBankId;
    counterAccountId = null;
    counterFundTypeId =
      rawCounterFundId && rawCounterFundId !== fundTypeId ? rawCounterFundId : null;
  } else if (txMode === 'TRANSFER') {
    dbTxType = 'TRANSFER';
    bankAccountId = rawBankId;
    counterAccountId = rawCounterBankId;
    counterFundTypeId =
      rawCounterFundId && rawCounterFundId !== fundTypeId ? rawCounterFundId : null;
    paymentMethod =
      !bankAccountId && !counterAccountId
        ? 'CASH'
        : rawPm === 'CHEQUE'
        ? 'CHEQUE'
        : 'TRANSFER';

    if (bankAccountId === counterAccountId && !counterFundTypeId) {
      return {
        ok: false,
        error: 'การโอนภายในต้องเปลี่ยนบัญชีธนาคารต้นทาง–ปลายทาง หรือเลือกกองทุนปลายทางที่ต่างจากเดิม',
      };
    }
  } else {
    // ADJUSTMENT
    dbTxType = 'ADJUSTMENT';
    const dir = (input.adjustmentDirection ?? '').trim().toUpperCase();
    if (dir !== 'IN' && dir !== 'OUT') {
      return { ok: false, error: 'กรุณาเลือกทิศทางปรับปรุงยอด (เพิ่ม IN / ลด OUT)' };
    }
    adjustmentDirection = dir;
    if (paymentMethod === 'CASH') {
      bankAccountId = null;
    } else {
      if (!rawBankId) {
        return { ok: false, error: 'กรุณาเลือกบัญชีธนาคารที่ต้องการปรับปรุงยอด' };
      }
      bankAccountId = rawBankId;
      paymentMethod = 'TRANSFER';
    }
  }

  // ตรวจข้อมูลใบเสร็จกรณี RECEIVE + ออกใบเสร็จ
  const wantReceipt = txMode === 'RECEIVE' && Boolean(input.issueReceipt);
  const receiptSourceRaw = (input.receiptSource ?? 'OTHER').trim().toUpperCase();
  const receiptSource: ReceiptSource = VALID_RECEIPT_SOURCES.has(receiptSourceRaw)
    ? (receiptSourceRaw as ReceiptSource)
    : 'OTHER';

  const rawCov = String(input.coverageYearBe ?? '').trim();
  const coverageYearBe = rawCov ? Math.trunc(Number(rawCov)) : null;
  if (
    coverageYearBe !== null &&
    (!Number.isFinite(coverageYearBe) || coverageYearBe < 2500 || coverageYearBe > 2650)
  ) {
    return { ok: false, error: 'ปี พ.ศ. ที่คุ้มครองต้องอยู่ระหว่าง 2500–2650' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    // ตรวจวันปิดงวด & วันยอดยกมา Day-0
    const dateOk = await checkDateWritable(adminDb, assocId, txDate);
    if (!dateOk.ok) return { ok: false, error: dateOk.error };

    // ตรวจความเป็นเจ้าของ FK ทุกตัวภายใต้สมาคมนี้
    const fkChecks = [
      verifyOwnedRow(adminDb, 'association_fund_types', assocId, fundTypeId, 'กองทุน'),
    ];
    if (counterFundTypeId) {
      fkChecks.push(
        verifyOwnedRow(
          adminDb,
          'association_fund_types',
          assocId,
          counterFundTypeId,
          'กองทุนปลายทาง'
        )
      );
    }
    if (bankAccountId) {
      fkChecks.push(
        verifyOwnedRow(adminDb, 'bank_accounts', assocId, bankAccountId, 'บัญชีธนาคาร')
      );
    }
    if (counterAccountId) {
      fkChecks.push(
        verifyOwnedRow(
          adminDb,
          'bank_accounts',
          assocId,
          counterAccountId,
          'บัญชีธนาคารปลายทาง'
        )
      );
    }
    if (financeCategoryId) {
      fkChecks.push(
        verifyOwnedRow(
          adminDb,
          'finance_categories',
          assocId,
          financeCategoryId,
          'หมวดหมู่รับ–จ่าย'
        )
      );
    }
    if (eventId) {
      fkChecks.push(
        verifyOwnedRow(adminDb, 'association_events', assocId, eventId, 'กิจกรรม')
      );
    }
    if (memberId) {
      fkChecks.push(verifyOwnedRow(adminDb, 'members', assocId, memberId, 'สมาชิก'));
    }

    const fkResults = await Promise.all(fkChecks);
    const failedFk = fkResults.find((r) => !r.ok);
    if (failedFk && !failedFk.ok) return { ok: false, error: failedFk.error };

    // คำนวณปีบัญชี พ.ศ. ตามเดือนเริ่มปีบัญชีของสมาคม
    const [assocRes, boardRes] = await Promise.all([
      adminDb
        .from('associations')
        .select('fiscal_year_start_month')
        .eq('id', assocId)
        .maybeSingle(),
      wantReceipt
        ? adminDb
            .from('board_terms')
            .select('id')
            .eq('association_id', assocId)
            .eq('is_current', true)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const fiscalYearBe = calcFiscalYearBE(
      txDate,
      Number(assocRes.data?.fiscal_year_start_month ?? 1)
    );

    let existingTx: { id: string; status: string; receipt_id: string | null } | null = null;
    if (editId) {
      const { data: found, error: fErr } = await adminDb
        .from('financial_transactions')
        .select('id, status, receipt_id')
        .eq('association_id', assocId)
        .eq('id', editId)
        .maybeSingle();

      if (fErr) return { ok: false, error: fErr.message };
      if (!found) return { ok: false, error: 'ไม่พบรายการที่ต้องการแก้ไข' };
      if (found.status !== 'DRAFT') {
        return {
          ok: false,
          error: 'แก้ไขได้เฉพาะรายการสถานะ DRAFT เท่านั้น รายการที่ลงบัญชีแล้วกรุณายกเลิกแล้วบันทึกใหม่',
        };
      }
      existingTx = {
        id: found.id as string,
        status: String(found.status),
        receipt_id: (found.receipt_id as string | null) ?? null,
      };
    }

    // ขั้นที่ 1: จัดการใบเสร็จ DRAFT (ถ้ามี)
    let activeReceiptId: string | null = existingTx?.receipt_id ?? null;
    let createdDraftReceiptId: string | null = null;
    let receiptToDeleteAfterUnlink: string | null = null;

    if (wantReceipt) {
      const payerName = payeeOrPayer || 'ไม่ระบุชื่อผู้ชำระ';
      const receiptHeader = {
        receipt_date: txDate,
        fiscal_year_be: fiscalYearBe,
        receipt_source: receiptSource,
        member_id: memberId,
        event_id: eventId,
        fund_type_id: fundTypeId,
        bank_account_id: bankAccountId,
        finance_category_id: financeCategoryId,
        coverage_year_be: coverageYearBe,
        payer_name: payerName,
        total_amount: amount,
        payment_method: paymentMethod,
        slip_url: attachmentUrl,
        board_term_id: (boardRes.data?.id as string | undefined) ?? null,
        note: description,
      };

      if (activeReceiptId) {
        const { data: rcRow } = await adminDb
          .from('receipts')
          .select('id, status')
          .eq('association_id', assocId)
          .eq('id', activeReceiptId)
          .maybeSingle();

        if (rcRow && rcRow.status === 'DRAFT') {
          const { error: upRcErr } = await adminDb
            .from('receipts')
            .update(receiptHeader)
            .eq('association_id', assocId)
            .eq('id', activeReceiptId);
          if (upRcErr) {
            return { ok: false, error: `อัปเดตใบเสร็จฉบับร่างไม่สำเร็จ: ${upRcErr.message}` };
          }
          await adminDb
            .from('receipt_items')
            .delete()
            .eq('association_id', assocId)
            .eq('receipt_id', activeReceiptId);
        } else {
          activeReceiptId = null;
        }
      }

      if (!activeReceiptId) {
        const { data: newRc, error: insRcErr } = await adminDb
          .from('receipts')
          .insert({
            association_id: assocId,
            receipt_no: null,
            status: 'DRAFT',
            created_by: ctx.user.id,
            ...receiptHeader,
          })
          .select('id')
          .single();

        if (insRcErr || !newRc) {
          return {
            ok: false,
            error: `สร้างใบเสร็จฉบับร่างไม่สำเร็จ: ${insRcErr?.message ?? '-'}`,
          };
        }
        activeReceiptId = newRc.id as string;
        createdDraftReceiptId = activeReceiptId;
      }

      const { error: itemErr } = await adminDb.from('receipt_items').insert({
        association_id: assocId,
        receipt_id: activeReceiptId,
        line_order: 1,
        item_label: description,
        fund_type_id: fundTypeId,
        finance_category_id: financeCategoryId,
        coverage_year_be: coverageYearBe,
        amount,
      });

      if (itemErr) {
        if (createdDraftReceiptId) {
          await adminDb
            .from('receipts')
            .delete()
            .eq('association_id', assocId)
            .eq('id', createdDraftReceiptId);
        }
        return { ok: false, error: `บันทึกรายการย่อยใบเสร็จไม่สำเร็จ: ${itemErr.message}` };
      }
    } else if (activeReceiptId) {
      receiptToDeleteAfterUnlink = activeReceiptId;
      activeReceiptId = null;
    }

    // ขั้นที่ 2: บันทึก financial_transactions ในสถานะ DRAFT ก่อนเสมอ
    const txPayload = {
      fiscal_year_be: fiscalYearBe,
      tx_date: txDate,
      tx_type: dbTxType,
      fund_type_id: fundTypeId,
      counter_fund_type_id: counterFundTypeId,
      bank_account_id: bankAccountId,
      counter_account_id: counterAccountId,
      adjustment_direction: adjustmentDirection,
      finance_category_id: financeCategoryId,
      amount,
      description,
      payee_or_payer: payeeOrPayer,
      payment_method: paymentMethod,
      reference_no: referenceNo,
      event_id: eventId,
      member_id: memberId,
      receipt_id: activeReceiptId,
      attachment_url: attachmentUrl,
    };

    let txId = existingTx?.id ?? '';
    if (existingTx) {
      const { error: updErr } = await adminDb
        .from('financial_transactions')
        .update(txPayload)
        .eq('association_id', assocId)
        .eq('id', existingTx.id);

      if (updErr) {
        if (createdDraftReceiptId) {
          await adminDb
            .from('receipts')
            .delete()
            .eq('association_id', assocId)
            .eq('id', createdDraftReceiptId);
        }
        return { ok: false, error: `อัปเดตรายการไม่สำเร็จ: ${updErr.message}` };
      }
    } else {
      const { data: insTx, error: insErr } = await adminDb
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

      if (insErr || !insTx) {
        if (createdDraftReceiptId) {
          await adminDb
            .from('receipts')
            .delete()
            .eq('association_id', assocId)
            .eq('id', createdDraftReceiptId);
        }
        return {
          ok: false,
          error: `บันทึกรายการรับ–จ่ายไม่สำเร็จ: ${insErr?.message ?? '-'}`,
        };
      }
      txId = insTx.id as string;
    }

    if (receiptToDeleteAfterUnlink) {
      await adminDb
        .from('receipts')
        .delete()
        .eq('association_id', assocId)
        .eq('id', receiptToDeleteAfterUnlink)
        .eq('status', 'DRAFT');
    }

    // ขั้นที่ 3: หากเลือก POST ให้รันออกเลขเอกสารแล้วเปลี่ยนสถานะเป็น POSTED
    let finalDocNo: string | null = null;
    let finalReceiptNo: string | null = null;
    let warning: string | undefined;

    if (input.saveMode === 'POST') {
      if (txMode === 'RECEIVE' && activeReceiptId) {
        const seq = await callNextDocNo(adminDb, assocId, fiscalYearBe, 'RECEIPT', 'RC');
        if (!seq.ok) {
          revalidateFinanceTxPaths(ctx.association.slug);
          return {
            ok: true,
            txId,
            message: 'บันทึกเป็นฉบับร่าง (DRAFT) ไว้ให้แล้ว',
            warning: `ออกเลขใบเสร็จไม่สำเร็จจึงยังไม่ลงบัญชี: ${seq.error}`,
          };
        }
        finalDocNo = seq.docNo;
        finalReceiptNo = seq.docNo;
      } else if (txMode === 'PAY') {
        const seq = await callNextDocNo(adminDb, assocId, fiscalYearBe, 'VOUCHER', 'PV');
        if (!seq.ok) {
          revalidateFinanceTxPaths(ctx.association.slug);
          return {
            ok: true,
            txId,
            message: 'บันทึกเป็นฉบับร่าง (DRAFT) ไว้ให้แล้ว',
            warning: seq.error,
          };
        }
        finalDocNo = seq.docNo;
      } else if (txMode === 'DEPOSIT' || txMode === 'WITHDRAW' || txMode === 'TRANSFER') {
        const seq = await callNextDocNo(adminDb, assocId, fiscalYearBe, 'TRANSFER', 'TR');
        if (!seq.ok) {
          revalidateFinanceTxPaths(ctx.association.slug);
          return {
            ok: true,
            txId,
            message: 'บันทึกเป็นฉบับร่าง (DRAFT) ไว้ให้แล้ว',
            warning: seq.error,
          };
        }
        finalDocNo = seq.docNo;
      } else if (txMode === 'ADJUSTMENT') {
        const seq = await callNextDocNo(adminDb, assocId, fiscalYearBe, 'ADJUSTMENT', 'ADJ');
        if (!seq.ok) {
          revalidateFinanceTxPaths(ctx.association.slug);
          return {
            ok: true,
            txId,
            message: 'บันทึกเป็นฉบับร่าง (DRAFT) ไว้ให้แล้ว',
            warning: seq.error,
          };
        }
        finalDocNo = seq.docNo;
      }

      if (activeReceiptId && finalReceiptNo) {
        const { error: postRcErr } = await adminDb
          .from('receipts')
          .update({ status: 'POSTED', receipt_no: finalReceiptNo })
          .eq('association_id', assocId)
          .eq('id', activeReceiptId)
          .eq('status', 'DRAFT');

        if (postRcErr) {
          revalidateFinanceTxPaths(ctx.association.slug);
          return {
            ok: true,
            txId,
            message: 'บันทึกฉบับร่างไว้แล้ว',
            warning: `ลงบัญชีใบเสร็จไม่สำเร็จ: ${postRcErr.message}`,
          };
        }
      }

      const { error: postTxErr } = await adminDb
        .from('financial_transactions')
        .update({ status: 'POSTED', tx_no: finalDocNo })
        .eq('association_id', assocId)
        .eq('id', txId)
        .eq('status', 'DRAFT');

      if (postTxErr) {
        warning = `เปลี่ยนสถานะรายการเป็น POSTED ไม่สำเร็จ (${postTxErr.message}) — กรุณาไปกด "ลงบัญชีจริง" จากหน้ารายการบัญชี`;
        finalDocNo = null;
      }
    }

    revalidateFinanceTxPaths(ctx.association.slug);
    return {
      ok: true,
      txId,
      txNo: finalDocNo,
      receiptNo: finalReceiptNo,
      warning,
      message:
        input.saveMode === 'POST' && !warning
          ? `บันทึกและลงบัญชีจริงเรียบร้อยแล้ว${finalDocNo ? ` เลขที่ ${finalDocNo}` : ''}`
          : 'บันทึกฉบับร่าง (DRAFT) เรียบร้อยแล้ว',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกรายการ',
    };
  }
}

export async function postDraftTransactionAction(input: {
  slug: string;
  txId: string;
}): Promise<TxActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ลงบัญชีจริงได้' };
  }
  if (!UUID_RE.test(input.txId)) {
    return { ok: false, error: 'รหัสรายการไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: tx, error } = await adminDb
      .from('financial_transactions')
      .select('id, status, tx_type, tx_date, fiscal_year_be, receipt_id')
      .eq('association_id', assocId)
      .eq('id', input.txId)
      .maybeSingle();

    if (error || !tx) return { ok: false, error: 'ไม่พบรายการที่ต้องการลงบัญชี' };
    if (tx.status !== 'DRAFT') {
      return { ok: false, error: 'ลงบัญชีได้เฉพาะรายการสถานะ DRAFT เท่านั้น' };
    }

    const dateOk = await checkDateWritable(adminDb, assocId, String(tx.tx_date));
    if (!dateOk.ok) return { ok: false, error: dateOk.error };

    const fy = Number(tx.fiscal_year_be);
    let docNo: string | null = null;
    let receiptNo: string | null = null;

    if (tx.tx_type === 'INCOME' && tx.receipt_id) {
      const seq = await callNextDocNo(adminDb, assocId, fy, 'RECEIPT', 'RC');
      if (!seq.ok) return { ok: false, error: seq.error };
      docNo = seq.docNo;
      receiptNo = seq.docNo;

      const { error: rcErr } = await adminDb
        .from('receipts')
        .update({ status: 'POSTED', receipt_no: receiptNo })
        .eq('association_id', assocId)
        .eq('id', tx.receipt_id)
        .eq('status', 'DRAFT');
      if (rcErr) return { ok: false, error: `ลงบัญชีใบเสร็จไม่สำเร็จ: ${rcErr.message}` };
    } else if (tx.tx_type === 'EXPENSE') {
      const seq = await callNextDocNo(adminDb, assocId, fy, 'VOUCHER', 'PV');
      if (!seq.ok) return { ok: false, error: seq.error };
      docNo = seq.docNo;
    } else if (tx.tx_type === 'TRANSFER') {
      const seq = await callNextDocNo(adminDb, assocId, fy, 'TRANSFER', 'TR');
      if (!seq.ok) return { ok: false, error: seq.error };
      docNo = seq.docNo;
    } else if (tx.tx_type === 'ADJUSTMENT') {
      const seq = await callNextDocNo(adminDb, assocId, fy, 'ADJUSTMENT', 'ADJ');
      if (!seq.ok) return { ok: false, error: seq.error };
      docNo = seq.docNo;
    }

    const { error: updErr } = await adminDb
      .from('financial_transactions')
      .update({ status: 'POSTED', tx_no: docNo })
      .eq('association_id', assocId)
      .eq('id', tx.id)
      .eq('status', 'DRAFT');

    if (updErr) return { ok: false, error: `ลงบัญชีไม่สำเร็จ: ${updErr.message}` };

    revalidateFinanceTxPaths(ctx.association.slug);
    return {
      ok: true,
      txId: tx.id as string,
      txNo: docNo,
      receiptNo,
      message: `ลงบัญชีจริง (POSTED) เรียบร้อยแล้ว${docNo ? ` เลขที่ ${docNo}` : ''}`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ลงบัญชีไม่สำเร็จ' };
  }
}

export async function deleteDraftTransactionAction(input: {
  slug: string;
  txId: string;
}): Promise<TxActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ลบฉบับร่างได้' };
  }
  if (!UUID_RE.test(input.txId)) return { ok: false, error: 'รหัสรายการไม่ถูกต้อง' };

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: tx, error } = await adminDb
      .from('financial_transactions')
      .select('id, status, receipt_id')
      .eq('association_id', assocId)
      .eq('id', input.txId)
      .maybeSingle();

    if (error || !tx) return { ok: false, error: 'ไม่พบรายการ' };
    if (tx.status !== 'DRAFT') {
      return {
        ok: false,
        error: 'ลบได้เฉพาะรายการสถานะ DRAFT เท่านั้น รายการที่ POSTED แล้วให้ใช้การยกเลิก (CANCELLED)',
      };
    }

    const { error: delErr } = await adminDb
      .from('financial_transactions')
      .delete()
      .eq('association_id', assocId)
      .eq('id', tx.id)
      .eq('status', 'DRAFT');

    if (delErr) return { ok: false, error: `ลบฉบับร่างไม่สำเร็จ: ${delErr.message}` };

    if (tx.receipt_id) {
      await adminDb
        .from('receipts')
        .delete()
        .eq('association_id', assocId)
        .eq('id', tx.receipt_id)
        .eq('status', 'DRAFT');
    }

    revalidateFinanceTxPaths(ctx.association.slug);
    return { ok: true, message: 'ลบรายการฉบับร่างเรียบร้อยแล้ว' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ลบฉบับร่างไม่สำเร็จ' };
  }
}

export async function cancelTransactionAction(input: {
  slug: string;
  txId: string;
  cancelReason: string;
}): Promise<TxActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (!isFinanceEditor(String(ctx.role))) {
    return { ok: false, error: 'เฉพาะ ADMIN หรือ TREASURER เท่านั้นที่ยกเลิกรายการได้' };
  }
  if (!UUID_RE.test(input.txId)) return { ok: false, error: 'รหัสรายการไม่ถูกต้อง' };

  const reason = input.cancelReason.trim();
  if (reason.length < 2) {
    return { ok: false, error: 'กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: tx, error } = await adminDb
      .from('financial_transactions')
      .select('id, status, tx_date, receipt_id')
      .eq('association_id', assocId)
      .eq('id', input.txId)
      .maybeSingle();

    if (error || !tx) return { ok: false, error: 'ไม่พบรายการที่ต้องการยกเลิก' };
    if (tx.status === 'CANCELLED') {
      return { ok: false, error: 'รายการนี้ถูกยกเลิกไปแล้ว' };
    }

    const nowIso = new Date().toISOString();
    const { error: updErr } = await adminDb
      .from('financial_transactions')
      .update({
        status: 'CANCELLED',
        cancel_reason: reason,
        cancelled_by: ctx.user.id,
        cancelled_at: nowIso,
      })
      .eq('association_id', assocId)
      .eq('id', tx.id);

    if (updErr) return { ok: false, error: `ยกเลิกรายการไม่สำเร็จ: ${updErr.message}` };

    let warning: string | undefined;
    if (tx.receipt_id) {
      const { error: rcErr } = await adminDb
        .from('receipts')
        .update({
          status: 'CANCELLED',
          cancel_reason: reason,
          cancelled_by: ctx.user.id,
          cancelled_at: nowIso,
        })
        .eq('association_id', assocId)
        .eq('id', tx.receipt_id)
        .neq('status', 'CANCELLED');

      if (rcErr) {
        warning = `ยกเลิกรายการบัญชีแล้ว แต่ยกเลิกใบเสร็จที่ผูกไว้ไม่สำเร็จ: ${rcErr.message}`;
      }
    }

    revalidateFinanceTxPaths(ctx.association.slug);
    return {
      ok: true,
      warning,
      message: 'ยกเลิกรายการเรียบร้อยแล้ว (เก็บเลขที่และประวัติเดิมไว้เป็น Audit Trail)',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'ยกเลิกรายการไม่สำเร็จ' };
  }
}