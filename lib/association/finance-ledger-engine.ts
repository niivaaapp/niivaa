// lib/association/finance-ledger-engine.ts
import {
  fromSatang,
  toSatang,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from './finance-settings-types';
import {
  inferTxMode,
  type AdjustmentDirection,
  type DbTxType,
  type PaymentMethod,
  type TxMode,
} from './finance-tx-types';
import type { createAssocAdminClient } from './supabase-admin';

type AdminDb = ReturnType<typeof createAssocAdminClient>;

interface RawPostedTx {
  id: string;
  tx_date: string;
  fiscal_year_be: number;
  tx_no: string | null;
  tx_type: DbTxType;
  fund_type_id: string;
  counter_fund_type_id: string | null;
  finance_category_id: string | null;
  bank_account_id: string | null;
  counter_account_id: string | null;
  adjustment_direction: AdjustmentDirection | null;
  amount: number;
  description: string;
  payee_or_payer: string | null;
  payment_method: PaymentMethod | null;
  reference_no: string | null;
  receipt_id: string | null;
  voucher_id: string | null;
  created_at: string;
}

interface AnchorSnapshot {
  reportId: string;
  reportDate: string;
  isOpening: boolean;
  loanSatang: number;
  fundOpeningSatang: Map<string, number>;
  accountOpeningSatang: Map<string, number>; // key: 'CASH' or bank_account_id
}

export interface DocRangeSummary {
  label: string;
  prefix: string;
  countPosted: number;
  countCancelled: number;
  totalPosted: number;
  firstNo: string | null;
  lastNo: string | null;
}

export interface CashbookRowDTO {
  id: string;
  tx_date: string;
  tx_no: string | null;
  tx_type: DbTxType;
  tx_mode: TxMode;
  fund_type_id: string;
  counter_fund_type_id: string | null;
  finance_category_id: string | null;
  bank_account_id: string | null;
  counter_account_id: string | null;
  adjustment_direction: AdjustmentDirection | null;
  description: string;
  payee_or_payer: string | null;
  payment_method: PaymentMethod | null;
  reference_no: string | null;
  receipt_id: string | null;
  voucher_id: string | null;
  amount: number;
  cash_in: number;
  cash_out: number;
  cash_bal: number;
  bank_in: number;
  bank_out: number;
  bank_bal: number;
  running_total: number;
  scoped_in: number;
  scoped_out: number;
  scoped_bal: number;
}

export interface CashbookCategoryRowDTO {
  category_id: string | null;
  code: string;
  name_th: string;
  direction: 'INCOME' | 'EXPENSE';
  tx_count: number;
  total_amount: number;
}

export interface CashbookResultDTO {
  fromDate: string;
  toDate: string;
  fundFilter: string;
  accountFilter: string;
  anchorDate: string | null;
  anchorIsOpening: boolean;
  openingCash: number;
  openingBank: number;
  openingTotal: number;
  openingScoped: number;
  totalCashIn: number;
  totalCashOut: number;
  totalBankIn: number;
  totalBankOut: number;
  realIncome: number;
  realExpense: number;
  transferVolume: number;
  adjustmentNet: number;
  closingCash: number;
  closingBank: number;
  closingTotal: number;
  closingScoped: number;
  rows: CashbookRowDTO[];
  categorySummary: CashbookCategoryRowDTO[];
  funds: FundTypeOption[];
  categories: FinanceCategoryOption[];
  bankAccounts: BankAccountRow[];
}

export interface DailyFundLineDTO {
  fund_type_id: string;
  code: string;
  name_th: string;
  is_restricted: boolean;
  opening_balance: number;
  income_amount: number;
  expense_amount: number;
  transfer_in: number;
  transfer_out: number;
  adjustment_net: number;
  closing_balance: number;
  note: string | null;
}

export interface DailyAccountLineDTO {
  key: string; // 'CASH' หรือ bank_account_id
  bank_account_id: string | null;
  label: string;
  sub_label: string;
  opening_balance: number;
  in_amount: number;
  out_amount: number;
  closing_balance: number;
  passbook_balance: number | null;
  note: string | null;
}

export interface PendingLoanSummaryDTO {
  id: string;
  contract_no: string | null;
  contract_date: string;
  due_date: string | null;
  borrower_name: string;
  purpose: string;
  principal_amount: number;
  settled_amount: number;
  outstanding_amount: number;
  status: string;
}

export interface DailyReportSnapshotDTO {
  reportDate: string;
  fiscalYearBe: number;
  existingReportId: string | null;
  status: 'OPEN' | 'DRAFT' | 'POSTED';
  reportNote: string | null;
  openingDate: string | null;
  anchorDate: string | null;
  anchorIsOpening: boolean;
  hasNewerClosedReport: boolean;
  newerClosedDate: string | null;
  cashBalance: number;
  bankBalance: number;
  loanBalance: number;
  actualTotal: number;
  fundTotal: number;
  diffSatang: number;
  diffBalance: number;
  isBalanced: boolean;
  dayIncomeTotal: number;
  dayExpenseTotal: number;
  dayTxCount: number;
  fundLines: DailyFundLineDTO[];
  accountLines: DailyAccountLineDTO[];
  docSummaries: DocRangeSummary[];
  pendingLoans: PendingLoanSummaryDTO[];
  pendingLoansTotal: number;
  updatedAt: string | null;
}

function accKey(bankAccountId: string | null): string {
  return bankAccountId ?? 'CASH';
}

function addToMap(map: Map<string, number>, key: string, deltaSatang: number) {
  map.set(key, (map.get(key) ?? 0) + deltaSatang);
}

function compareDocNo(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

function buildDocRangeSummary(
  label: string,
  prefix: string,
  rows: Array<{ doc_no: string | null; status: string; amount: number }>
): DocRangeSummary {
  const posted = rows.filter((r) => r.status === 'POSTED');
  const cancelled = rows.filter((r) => r.status === 'CANCELLED');
  const postedNos = posted
    .map((r) => (r.doc_no ?? '').trim())
    .filter(Boolean)
    .sort(compareDocNo);

  let totalSatang = 0;
  for (const r of posted) totalSatang += toSatang(r.amount);

  return {
    label,
    prefix,
    countPosted: posted.length,
    countCancelled: cancelled.length,
    totalPosted: fromSatang(totalSatang),
    firstNo: postedNos.length > 0 ? postedNos[0] : null,
    lastNo: postedNos.length > 0 ? postedNos[postedNos.length - 1] : null,
  };
}

async function fetchAllPostedTransactions(
  adminDb: AdminDb,
  assocId: string,
  options: { afterDateExclusive?: string | null; toDateInclusive: string }
): Promise<RawPostedTx[]> {
  const pageSize = 1000;
  const maxPages = 20;
  const out: RawPostedTx[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    let q = adminDb
      .from('financial_transactions')
      .select(
        'id, tx_date, fiscal_year_be, tx_no, tx_type, fund_type_id, counter_fund_type_id, finance_category_id, bank_account_id, counter_account_id, adjustment_direction, amount, description, payee_or_payer, payment_method, reference_no, receipt_id, voucher_id, created_at'
      )
      .eq('association_id', assocId)
      .eq('status', 'POSTED')
      .lte('tx_date', options.toDateInclusive)
      .order('tx_date', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (options.afterDateExclusive) {
      q = q.gt('tx_date', options.afterDateExclusive);
    }

    const { data, error } = await q;
    if (error) {
      throw new Error(`โหลดรายการรับ–จ่ายไม่สำเร็จ: ${error.message}`);
    }

    const rows = data ?? [];
    for (const r of rows) {
      out.push({
        id: String(r.id),
        tx_date: String(r.tx_date).slice(0, 10),
        fiscal_year_be: Number(r.fiscal_year_be),
        tx_no: (r.tx_no as string | null) ?? null,
        tx_type: String(r.tx_type) as DbTxType,
        fund_type_id: String(r.fund_type_id),
        counter_fund_type_id: (r.counter_fund_type_id as string | null) ?? null,
        finance_category_id: (r.finance_category_id as string | null) ?? null,
        bank_account_id: (r.bank_account_id as string | null) ?? null,
        counter_account_id: (r.counter_account_id as string | null) ?? null,
        adjustment_direction:
          (r.adjustment_direction as AdjustmentDirection | null) ?? null,
        amount: Number(r.amount ?? 0),
        description: String(r.description ?? ''),
        payee_or_payer: (r.payee_or_payer as string | null) ?? null,
        payment_method: (r.payment_method as PaymentMethod | null) ?? null,
        reference_no: (r.reference_no as string | null) ?? null,
        receipt_id: (r.receipt_id as string | null) ?? null,
        voucher_id: (r.voucher_id as string | null) ?? null,
        created_at: String(r.created_at),
      });
    }
    if (rows.length < pageSize) break;
  }

  return out;
}

async function fetchLatestAnchorBeforeDate(
  adminDb: AdminDb,
  assocId: string,
  targetDate: string
): Promise<AnchorSnapshot | null> {
  const { data: rep, error } = await adminDb
    .from('daily_balance_reports')
    .select('id, report_date, is_opening_balance, loan_balance')
    .eq('association_id', assocId)
    .eq('status', 'POSTED')
    .lt('report_date', targetDate)
    .order('report_date', { ascending: false })
    .order('is_opening_balance', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`โหลดยอดยกมาฐานไม่สำเร็จ: ${error.message}`);
  if (!rep) return null;

  const [flRes, alRes] = await Promise.all([
    adminDb
      .from('daily_balance_fund_lines')
      .select('fund_type_id, closing_balance')
      .eq('association_id', assocId)
      .eq('report_id', rep.id),
    adminDb
      .from('daily_balance_account_lines')
      .select('bank_account_id, closing_balance')
      .eq('association_id', assocId)
      .eq('report_id', rep.id),
  ]);

  if (flRes.error) throw new Error(flRes.error.message);
  if (alRes.error) throw new Error(alRes.error.message);

  const fundOpeningSatang = new Map<string, number>();
  for (const fl of flRes.data ?? []) {
    fundOpeningSatang.set(
      String(fl.fund_type_id),
      toSatang(Number(fl.closing_balance ?? 0))
    );
  }

  const accountOpeningSatang = new Map<string, number>();
  for (const al of alRes.data ?? []) {
    accountOpeningSatang.set(
      accKey((al.bank_account_id as string | null) ?? null),
      toSatang(Number(al.closing_balance ?? 0))
    );
  }

  return {
    reportId: String(rep.id),
    reportDate: String(rep.report_date).slice(0, 10),
    isOpening: Boolean(rep.is_opening_balance),
    loanSatang: toSatang(Number(rep.loan_balance ?? 0)),
    fundOpeningSatang,
    accountOpeningSatang,
  };
}

/** คำนวณสมุดบัญชีบันทึกรับ–จ่าย (Cashbook) แยกเงินสด/ธนาคาร หรือแยกตามกองทุน */
export async function computeCashbookData(
  adminDb: AdminDb,
  assocId: string,
  params: {
    fromDate: string;
    toDate: string;
    fundFilter?: string;
    accountFilter?: string;
  }
): Promise<CashbookResultDTO> {
  const fromDate = params.fromDate.slice(0, 10);
  const toDate = params.toDate.slice(0, 10) < fromDate ? fromDate : params.toDate.slice(0, 10);
  const fundFilter = params.fundFilter?.trim() || 'ALL';
  const accountFilter = params.accountFilter?.trim() || 'ALL';

  const [fundsRes, catsRes, banksRes, anchor] = await Promise.all([
    adminDb
      .from('association_fund_types')
      .select('id, code, name_th, fund_category, is_restricted, is_active, sort_order')
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true })
      .order('code', { ascending: true }),
    adminDb
      .from('finance_categories')
      .select('id, direction, category_group, code, name_th, is_active, sort_order')
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true })
      .order('code', { ascending: true }),
    adminDb
      .from('bank_accounts')
      .select(
        'id, bank_code, account_name, account_no, branch_name, account_type, fund_type_id, promptpay_id, is_default, is_active'
      )
      .eq('association_id', assocId)
      .order('is_default', { ascending: false })
      .order('bank_code', { ascending: true }),
    fetchLatestAnchorBeforeDate(adminDb, assocId, fromDate),
  ]);

  if (fundsRes.error) throw new Error(fundsRes.error.message);
  if (catsRes.error) throw new Error(catsRes.error.message);
  if (banksRes.error) throw new Error(banksRes.error.message);

  const funds = (fundsRes.data ?? []) as FundTypeOption[];
  const categories = (catsRes.data ?? []) as FinanceCategoryOption[];
  const bankAccounts = (banksRes.data ?? []) as BankAccountRow[];
  const catById = new Map(categories.map((c) => [c.id, c]));

  const allTx = await fetchAllPostedTransactions(adminDb, assocId, {
    afterDateExclusive: anchor?.reportDate ?? null,
    toDateInclusive: toDate,
  });

  // ตั้งต้นยอด ณ วัน anchor (ก่อน fromDate)
  let cashSatang = 0;
  let bankSatang = 0;
  let fundScopedSatang = 0;

  if (anchor) {
    if (accountFilter === 'ALL') {
      cashSatang = anchor.accountOpeningSatang.get('CASH') ?? 0;
      for (const [k, v] of Array.from(anchor.accountOpeningSatang.entries())) {
        if (k !== 'CASH') bankSatang += v;
      }
    } else if (accountFilter === 'CASH') {
      cashSatang = anchor.accountOpeningSatang.get('CASH') ?? 0;
    } else {
      bankSatang = anchor.accountOpeningSatang.get(accountFilter) ?? 0;
    }

    if (fundFilter !== 'ALL') {
      fundScopedSatang = anchor.fundOpeningSatang.get(fundFilter) ?? 0;
    }
  }

  function applyAccountLegs(tx: RawPostedTx): {
    cIn: number;
    cOut: number;
    bIn: number;
    bOut: number;
    hitAccount: boolean;
  } {
    const s = toSatang(tx.amount);
    let cIn = 0;
    let cOut = 0;
    let bIn = 0;
    let bOut = 0;
    let hitAccount = false;

    const addIn = (bid: string | null) => {
      if (accountFilter === 'ALL') {
        if (bid === null) cIn += s;
        else bIn += s;
        hitAccount = true;
      } else if (accountFilter === 'CASH') {
        if (bid === null) {
          cIn += s;
          hitAccount = true;
        }
      } else if (bid === accountFilter) {
        bIn += s;
        hitAccount = true;
      }
    };

    const addOut = (bid: string | null) => {
      if (accountFilter === 'ALL') {
        if (bid === null) cOut += s;
        else bOut += s;
        hitAccount = true;
      } else if (accountFilter === 'CASH') {
        if (bid === null) {
          cOut += s;
          hitAccount = true;
        }
      } else if (bid === accountFilter) {
        bOut += s;
        hitAccount = true;
      }
    };

    if (tx.tx_type === 'INCOME') {
      addIn(tx.bank_account_id);
    } else if (tx.tx_type === 'EXPENSE') {
      addOut(tx.bank_account_id);
    } else if (tx.tx_type === 'TRANSFER') {
      if (tx.bank_account_id !== tx.counter_account_id) {
        addOut(tx.bank_account_id);
        addIn(tx.counter_account_id);
      }
    } else if (tx.tx_type === 'ADJUSTMENT') {
      if (tx.adjustment_direction === 'OUT') addOut(tx.bank_account_id);
      else addIn(tx.bank_account_id);
    }

    return { cIn, cOut, bIn, bOut, hitAccount };
  }

  function applyFundLeg(tx: RawPostedTx): {
    fIn: number;
    fOut: number;
    hitFund: boolean;
  } {
    if (fundFilter === 'ALL') return { fIn: 0, fOut: 0, hitFund: true };
    const s = toSatang(tx.amount);
    let fIn = 0;
    let fOut = 0;
    let hitFund = false;

    if (tx.tx_type === 'INCOME') {
      if (tx.fund_type_id === fundFilter) {
        fIn += s;
        hitFund = true;
      }
    } else if (tx.tx_type === 'EXPENSE') {
      if (tx.fund_type_id === fundFilter) {
        fOut += s;
        hitFund = true;
      }
    } else if (tx.tx_type === 'TRANSFER') {
      const hasCrossFund =
        tx.counter_fund_type_id && tx.counter_fund_type_id !== tx.fund_type_id;
      if (hasCrossFund) {
        if (tx.fund_type_id === fundFilter) {
          fOut += s;
          hitFund = true;
        }
        if (tx.counter_fund_type_id === fundFilter) {
          fIn += s;
          hitFund = true;
        }
      } else if (tx.fund_type_id === fundFilter) {
        hitFund = true;
      }
    } else if (tx.tx_type === 'ADJUSTMENT') {
      if (tx.fund_type_id === fundFilter) {
        if (tx.adjustment_direction === 'OUT') fOut += s;
        else fIn += s;
        hitFund = true;
      }
    }

    return { fIn, fOut, hitFund };
  }

  // ยอดเคลื่อนไหวก่อน fromDate เพื่อหายอดยกมาจริง ณ วันเริ่มต้นที่กรอง
  const periodTx: RawPostedTx[] = [];
  for (const tx of allTx) {
    if (tx.tx_date < fromDate) {
      const acc = applyAccountLegs(tx);
      cashSatang += acc.cIn - acc.cOut;
      bankSatang += acc.bIn - acc.bOut;
      const fl = applyFundLeg(tx);
      fundScopedSatang += fl.fIn - fl.fOut;
    } else {
      periodTx.push(tx);
    }
  }

  const openingCashSatang = cashSatang;
  const openingBankSatang = bankSatang;
  const openingScopedSatang =
    fundFilter !== 'ALL' ? fundScopedSatang : cashSatang + bankSatang;

  let totalCashInSatang = 0;
  let totalCashOutSatang = 0;
  let totalBankInSatang = 0;
  let totalBankOutSatang = 0;
  let realIncomeSatang = 0;
  let realExpenseSatang = 0;
  let transferVolSatang = 0;
  let adjNetSatang = 0;

  const catAgg = new Map<
    string,
    {
      category_id: string | null;
      code: string;
      name_th: string;
      direction: 'INCOME' | 'EXPENSE';
      tx_count: number;
      satang: number;
    }
  >();

  const rows: CashbookRowDTO[] = [];

  for (const tx of periodTx) {
    const acc = applyAccountLegs(tx);
    const fl = applyFundLeg(tx);

    const includeRow =
      fundFilter === 'ALL'
        ? acc.hitAccount
        : accountFilter === 'ALL'
        ? fl.hitFund
        : fl.hitFund && acc.hitAccount;

    if (!includeRow) continue;

    cashSatang += acc.cIn - acc.cOut;
    bankSatang += acc.bIn - acc.bOut;
    totalCashInSatang += acc.cIn;
    totalCashOutSatang += acc.cOut;
    totalBankInSatang += acc.bIn;
    totalBankOutSatang += acc.bOut;

    if (fundFilter !== 'ALL') {
      fundScopedSatang += fl.fIn - fl.fOut;
    }

    const txSatang = toSatang(tx.amount);
    if (tx.tx_type === 'INCOME') {
      realIncomeSatang += txSatang;
      const cat = tx.finance_category_id ? catById.get(tx.finance_category_id) : null;
      const key = `INCOME:${cat?.id ?? 'NONE'}`;
      const prev = catAgg.get(key) ?? {
        category_id: cat?.id ?? null,
        code: cat?.code ?? '-',
        name_th: cat?.name_th ?? 'ไม่ระบุหมวดหมู่รายรับ',
        direction: 'INCOME' as const,
        tx_count: 0,
        satang: 0,
      };
      prev.tx_count += 1;
      prev.satang += txSatang;
      catAgg.set(key, prev);
    } else if (tx.tx_type === 'EXPENSE') {
      realExpenseSatang += txSatang;
      const cat = tx.finance_category_id ? catById.get(tx.finance_category_id) : null;
      const key = `EXPENSE:${cat?.id ?? 'NONE'}`;
      const prev = catAgg.get(key) ?? {
        category_id: cat?.id ?? null,
        code: cat?.code ?? '-',
        name_th: cat?.name_th ?? 'ไม่ระบุหมวดหมู่รายจ่าย',
        direction: 'EXPENSE' as const,
        tx_count: 0,
        satang: 0,
      };
      prev.tx_count += 1;
      prev.satang += txSatang;
      catAgg.set(key, prev);
    } else if (tx.tx_type === 'TRANSFER') {
      transferVolSatang += txSatang;
    } else if (tx.tx_type === 'ADJUSTMENT') {
      adjNetSatang += tx.adjustment_direction === 'OUT' ? -txSatang : txSatang;
    }

    const scopedInSatang = fundFilter !== 'ALL' ? fl.fIn : acc.cIn + acc.bIn;
    const scopedOutSatang = fundFilter !== 'ALL' ? fl.fOut : acc.cOut + acc.bOut;
    const scopedBalSatang =
      fundFilter !== 'ALL' ? fundScopedSatang : cashSatang + bankSatang;

    rows.push({
      id: tx.id,
      tx_date: tx.tx_date,
      tx_no: tx.tx_no,
      tx_type: tx.tx_type,
      tx_mode: inferTxMode({
        tx_type: tx.tx_type,
        bank_account_id: tx.bank_account_id,
        counter_account_id: tx.counter_account_id,
      }),
      fund_type_id: tx.fund_type_id,
      counter_fund_type_id: tx.counter_fund_type_id,
      finance_category_id: tx.finance_category_id,
      bank_account_id: tx.bank_account_id,
      counter_account_id: tx.counter_account_id,
      adjustment_direction: tx.adjustment_direction,
      description: tx.description,
      payee_or_payer: tx.payee_or_payer,
      payment_method: tx.payment_method,
      reference_no: tx.reference_no,
      receipt_id: tx.receipt_id,
      voucher_id: tx.voucher_id,
      amount: tx.amount,
      cash_in: fromSatang(acc.cIn),
      cash_out: fromSatang(acc.cOut),
      cash_bal: fromSatang(cashSatang),
      bank_in: fromSatang(acc.bIn),
      bank_out: fromSatang(acc.bOut),
      bank_bal: fromSatang(bankSatang),
      running_total: fromSatang(cashSatang + bankSatang),
      scoped_in: fromSatang(scopedInSatang),
      scoped_out: fromSatang(scopedOutSatang),
      scoped_bal: fromSatang(scopedBalSatang),
    });
  }

  const categorySummary: CashbookCategoryRowDTO[] = Array.from(catAgg.values())
    .map((c) => ({
      category_id: c.category_id,
      code: c.code,
      name_th: c.name_th,
      direction: c.direction,
      tx_count: c.tx_count,
      total_amount: fromSatang(c.satang),
    }))
    .sort((a, b) => {
      if (a.direction !== b.direction) return a.direction === 'INCOME' ? -1 : 1;
      return b.total_amount - a.total_amount;
    });

  return {
    fromDate,
    toDate,
    fundFilter,
    accountFilter,
    anchorDate: anchor?.reportDate ?? null,
    anchorIsOpening: anchor?.isOpening ?? false,
    openingCash: fromSatang(openingCashSatang),
    openingBank: fromSatang(openingBankSatang),
    openingTotal: fromSatang(openingCashSatang + openingBankSatang),
    openingScoped: fromSatang(openingScopedSatang),
    totalCashIn: fromSatang(totalCashInSatang),
    totalCashOut: fromSatang(totalCashOutSatang),
    totalBankIn: fromSatang(totalBankInSatang),
    totalBankOut: fromSatang(totalBankOutSatang),
    realIncome: fromSatang(realIncomeSatang),
    realExpense: fromSatang(realExpenseSatang),
    transferVolume: fromSatang(transferVolSatang),
    adjustmentNet: fromSatang(adjNetSatang),
    closingCash: fromSatang(cashSatang),
    closingBank: fromSatang(bankSatang),
    closingTotal: fromSatang(cashSatang + bankSatang),
    closingScoped: fromSatang(
      fundFilter !== 'ALL' ? fundScopedSatang : cashSatang + bankSatang
    ),
    rows,
    categorySummary,
    funds,
    categories,
    bankAccounts,
  };
}

/** คำนวณรายงานเงินคงเหลือประจำวัน (Recon 2 ฝั่ง + สรุปช่วงเลขเอกสาร) */
export async function computeDailyReportSnapshot(
  adminDb: AdminDb,
  assocId: string,
  targetDateInput: string,
  fiscalYearStartMonth = 1
): Promise<DailyReportSnapshotDTO> {
  const reportDate = targetDateInput.slice(0, 10);
  const parts = reportDate.split('-').map(Number);
  const fiscalYearBe =
    parts.length === 3 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])
      ? fiscalYearStartMonth > 1 && parts[1] >= fiscalYearStartMonth
        ? parts[0] + 544
        : parts[0] + 543
      : new Date().getFullYear() + 543;

  const [
    fundsRes,
    banksRes,
    openingRes,
    existingRes,
    newerRes,
    rcRes,
    pvRes,
    dayTxAllStatusRes,
    loansRes,
  ] = await Promise.all([
    adminDb
      .from('association_fund_types')
      .select('id, code, name_th, fund_category, is_restricted, is_active, sort_order')
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true })
      .order('code', { ascending: true }),
    adminDb
      .from('bank_accounts')
      .select(
        'id, bank_code, account_name, account_no, branch_name, account_type, fund_type_id, promptpay_id, is_default, is_active'
      )
      .eq('association_id', assocId)
      .order('is_default', { ascending: false })
      .order('bank_code', { ascending: true }),
    adminDb
      .from('daily_balance_reports')
      .select('report_date')
      .eq('association_id', assocId)
      .eq('is_opening_balance', true)
      .eq('status', 'POSTED')
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('daily_balance_reports')
      .select(
        'id, report_date, fiscal_year_be, cash_balance, bank_balance, loan_balance, total_balance, note, status, updated_at'
      )
      .eq('association_id', assocId)
      .eq('is_opening_balance', false)
      .eq('report_date', reportDate)
      .neq('status', 'CANCELLED')
      .maybeSingle(),
    adminDb
      .from('daily_balance_reports')
      .select('report_date')
      .eq('association_id', assocId)
      .eq('is_opening_balance', false)
      .eq('status', 'POSTED')
      .gt('report_date', reportDate)
      .order('report_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('receipts')
      .select('receipt_no, status, total_amount')
      .eq('association_id', assocId)
      .eq('receipt_date', reportDate),
    adminDb
      .from('payment_vouchers')
      .select('voucher_no, status, amount')
      .eq('association_id', assocId)
      .eq('voucher_date', reportDate),
    adminDb
      .from('financial_transactions')
      .select('tx_no, tx_type, status, amount')
      .eq('association_id', assocId)
      .eq('tx_date', reportDate),
    adminDb
      .from('loan_contracts')
      .select(
        'id, contract_no, contract_date, due_date, borrower_name, purpose, principal_amount, settled_amount, status'
      )
      .eq('association_id', assocId)
      .neq('status', 'DRAFT')
      .neq('status', 'CANCELLED')
      .order('contract_date', { ascending: true })
      .limit(200),
  ]);

  if (fundsRes.error) throw new Error(fundsRes.error.message);
  if (banksRes.error) throw new Error(banksRes.error.message);
  if (openingRes.error) throw new Error(openingRes.error.message);
  if (existingRes.error) throw new Error(existingRes.error.message);
  if (newerRes.error) throw new Error(newerRes.error.message);

  const funds = (fundsRes.data ?? []) as FundTypeOption[];
  const banks = (banksRes.data ?? []) as BankAccountRow[];
  const fundById = new Map(funds.map((f) => [f.id, f]));
  const bankById = new Map(banks.map((b) => [b.id, b]));

  const openingDate = openingRes.data?.report_date
    ? String(openingRes.data.report_date).slice(0, 10)
    : null;
  const existing = existingRes.data ?? null;
  const hasNewerClosedReport = Boolean(newerRes.data?.report_date);
  const newerClosedDate = newerRes.data?.report_date
    ? String(newerRes.data.report_date).slice(0, 10)
    : null;

  // สรุปช่วงเลขที่เอกสารของวันนี้
  const txAllToday = dayTxAllStatusRes.data ?? [];
  const docSummaries: DocRangeSummary[] = [
    buildDocRangeSummary(
      'ใบเสร็จรับเงิน (RC-)',
      'RC',
      (rcRes.data ?? []).map((r) => ({
        doc_no: (r.receipt_no as string | null) ?? null,
        status: String(r.status),
        amount: Number(r.total_amount ?? 0),
      }))
    ),
    buildDocRangeSummary(
      'ใบสำคัญจ่าย (PV-)',
      'PV',
      (pvRes.data ?? []).map((v) => ({
        doc_no: (v.voucher_no as string | null) ?? null,
        status: String(v.status),
        amount: Number(v.amount ?? 0),
      }))
    ),
    buildDocRangeSummary(
      'ใบโอน / ฝาก–ถอน (TR-)',
      'TR',
      txAllToday
        .filter((t) => String(t.tx_type) === 'TRANSFER')
        .map((t) => ({
          doc_no: (t.tx_no as string | null) ?? null,
          status: String(t.status),
          amount: Number(t.amount ?? 0),
        }))
    ),
    buildDocRangeSummary(
      'รายการปรับปรุงยอด (ADJ-)',
      'ADJ',
      txAllToday
        .filter((t) => String(t.tx_type) === 'ADJUSTMENT')
        .map((t) => ({
          doc_no: (t.tx_no as string | null) ?? null,
          status: String(t.status),
          amount: Number(t.amount ?? 0),
        }))
    ),
  ];

  // สัญญายืมเงินคงค้าง (เพื่อแสดงอ้างอิงใน Modal)
  const pendingLoans: PendingLoanSummaryDTO[] = [];
  let pendingLoansSatang = 0;
  for (const l of loansRes.data ?? []) {
    const p = Number(l.principal_amount ?? 0);
    const st = Number(l.settled_amount ?? 0);
    const outSatang = toSatang(p) - toSatang(st);
    if (outSatang > 0) {
      pendingLoansSatang += outSatang;
      pendingLoans.push({
        id: String(l.id),
        contract_no: (l.contract_no as string | null) ?? null,
        contract_date: String(l.contract_date).slice(0, 10),
        due_date: l.due_date ? String(l.due_date).slice(0, 10) : null,
        borrower_name: String(l.borrower_name ?? ''),
        purpose: String(l.purpose ?? ''),
        principal_amount: p,
        settled_amount: st,
        outstanding_amount: fromSatang(outSatang),
        status: String(l.status),
      });
    }
  }

  // กรณีปิดงวด POSTED แล้ว: โหลด Snapshot ที่ล็อกไว้จริง
  if (existing && existing.status === 'POSTED') {
    const [flRes, alRes] = await Promise.all([
      adminDb
        .from('daily_balance_fund_lines')
        .select(
          'fund_type_id, opening_balance, income_amount, expense_amount, transfer_in, transfer_out, adjustment_net, closing_balance, note'
        )
        .eq('association_id', assocId)
        .eq('report_id', existing.id),
      adminDb
        .from('daily_balance_account_lines')
        .select(
          'bank_account_id, opening_balance, in_amount, out_amount, closing_balance, passbook_balance, note'
        )
        .eq('association_id', assocId)
        .eq('report_id', existing.id),
    ]);
    if (flRes.error) throw new Error(flRes.error.message);
    if (alRes.error) throw new Error(alRes.error.message);

    let cashSatang = 0;
    let bankSatang = 0;
    let fundSatang = 0;
    let dayIncomeSatang = 0;
    let dayExpenseSatang = 0;

    const fundLines: DailyFundLineDTO[] = (flRes.data ?? [])
      .map((fl) => {
        const fid = String(fl.fund_type_id);
        const f = fundById.get(fid);
        const closing = Number(fl.closing_balance ?? 0);
        const inc = Number(fl.income_amount ?? 0);
        const exp = Number(fl.expense_amount ?? 0);
        fundSatang += toSatang(closing);
        dayIncomeSatang += toSatang(inc);
        dayExpenseSatang += toSatang(exp);
        return {
          fund_type_id: fid,
          code: f?.code ?? '-',
          name_th: f?.name_th ?? 'กองทุน',
          is_restricted: Boolean(f?.is_restricted),
          opening_balance: Number(fl.opening_balance ?? 0),
          income_amount: inc,
          expense_amount: exp,
          transfer_in: Number(fl.transfer_in ?? 0),
          transfer_out: Number(fl.transfer_out ?? 0),
          adjustment_net: Number(fl.adjustment_net ?? 0),
          closing_balance: closing,
          note: (fl.note as string | null) ?? null,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code, 'en'));

    const accountLines: DailyAccountLineDTO[] = (alRes.data ?? [])
      .map((al) => {
        const bid = (al.bank_account_id as string | null) ?? null;
        const b = bid ? bankById.get(bid) : null;
        const closing = Number(al.closing_balance ?? 0);
        if (bid === null) cashSatang += toSatang(closing);
        else bankSatang += toSatang(closing);
        return {
          key: accKey(bid),
          bank_account_id: bid,
          label: bid === null ? 'เงินสดในมือ (Cash on Hand)' : `${b?.bank_code ?? ''} • ${b?.account_name ?? 'บัญชีธนาคาร'}`,
          sub_label: bid === null ? 'bank_account_id = NULL' : b?.account_no ?? bid,
          opening_balance: Number(al.opening_balance ?? 0),
          in_amount: Number(al.in_amount ?? 0),
          out_amount: Number(al.out_amount ?? 0),
          closing_balance: closing,
          passbook_balance:
            al.passbook_balance !== null && al.passbook_balance !== undefined
              ? Number(al.passbook_balance)
              : null,
          note: (al.note as string | null) ?? null,
        };
      })
      .sort((a, b) => {
        if (a.bank_account_id === null) return -1;
        if (b.bank_account_id === null) return 1;
        return a.label.localeCompare(b.label, 'th');
      });

    const loanSatang = toSatang(Number(existing.loan_balance ?? 0));
    const actualSatang = cashSatang + bankSatang + loanSatang;
    const diffSatang = actualSatang - fundSatang;

    return {
      reportDate,
      fiscalYearBe: Number(existing.fiscal_year_be),
      existingReportId: String(existing.id),
      status: 'POSTED',
      reportNote: (existing.note as string | null) ?? null,
      openingDate,
      anchorDate: null,
      anchorIsOpening: false,
      hasNewerClosedReport,
      newerClosedDate,
      cashBalance: fromSatang(cashSatang),
      bankBalance: fromSatang(bankSatang),
      loanBalance: fromSatang(loanSatang),
      actualTotal: fromSatang(actualSatang),
      fundTotal: fromSatang(fundSatang),
      diffSatang,
      diffBalance: fromSatang(diffSatang),
      isBalanced: diffSatang === 0,
      dayIncomeTotal: fromSatang(dayIncomeSatang),
      dayExpenseTotal: fromSatang(dayExpenseSatang),
      dayTxCount: txAllToday.filter((t) => String(t.status) === 'POSTED').length,
      fundLines,
      accountLines,
      docSummaries,
      pendingLoans,
      pendingLoansTotal: fromSatang(pendingLoansSatang),
      updatedAt: String(existing.updated_at),
    };
  }

  // กรณี OPEN หรือ DRAFT: คำนวณสดจาก Anchor ก่อนหน้า + รายการ POSTED ระหว่างทาง + วันนี้
  const [anchor, draftLinesRes] = await Promise.all([
    fetchLatestAnchorBeforeDate(adminDb, assocId, reportDate),
    existing
      ? Promise.all([
          adminDb
            .from('daily_balance_fund_lines')
            .select('fund_type_id, note')
            .eq('association_id', assocId)
            .eq('report_id', existing.id),
          adminDb
            .from('daily_balance_account_lines')
            .select('bank_account_id, passbook_balance, note')
            .eq('association_id', assocId)
            .eq('report_id', existing.id),
        ])
      : Promise.resolve(null),
  ]);

  const draftFundNotes = new Map<string, string | null>();
  const draftAccMeta = new Map<
    string,
    { passbook: number | null; note: string | null }
  >();

  if (draftLinesRes) {
    const [dfl, dal] = draftLinesRes;
    for (const r of dfl.data ?? []) {
      draftFundNotes.set(String(r.fund_type_id), (r.note as string | null) ?? null);
    }
    for (const r of dal.data ?? []) {
      draftAccMeta.set(accKey((r.bank_account_id as string | null) ?? null), {
        passbook:
          r.passbook_balance !== null && r.passbook_balance !== undefined
            ? Number(r.passbook_balance)
            : null,
        note: (r.note as string | null) ?? null,
      });
    }
  }

  const allTx = await fetchAllPostedTransactions(adminDb, assocId, {
    afterDateExclusive: anchor?.reportDate ?? null,
    toDateInclusive: reportDate,
  });

  const fundOpen = new Map<string, number>();
  const fundIncome = new Map<string, number>();
  const fundExpense = new Map<string, number>();
  const fundTrIn = new Map<string, number>();
  const fundTrOut = new Map<string, number>();
  const fundAdj = new Map<string, number>();
  const touchedFunds = new Set<string>(funds.filter((f) => f.is_active).map((f) => f.id));

  const accOpen = new Map<string, number>();
  const accIn = new Map<string, number>();
  const accOut = new Map<string, number>();
  const touchedAccs = new Set<string>(['CASH', ...banks.filter((b) => b.is_active).map((b) => b.id)]);

  if (anchor) {
    for (const [fid, val] of Array.from(anchor.fundOpeningSatang.entries())) {
      fundOpen.set(fid, val);
      touchedFunds.add(fid);
    }
    for (const [k, val] of Array.from(anchor.accountOpeningSatang.entries())) {
      accOpen.set(k, val);
      touchedAccs.add(k);
    }
  }

  let dayIncomeSatang = 0;
  let dayExpenseSatang = 0;
  let dayPostedCount = 0;

  for (const tx of allTx) {
    const s = toSatang(tx.amount);
    const isToday = tx.tx_date === reportDate;
    const srcAcc = accKey(tx.bank_account_id);
    const dstAcc = accKey(tx.counter_account_id);

    touchedFunds.add(tx.fund_type_id);
    if (tx.counter_fund_type_id) touchedFunds.add(tx.counter_fund_type_id);
    touchedAccs.add(srcAcc);
    if (tx.tx_type === 'TRANSFER') touchedAccs.add(dstAcc);

    if (!isToday) {
      if (tx.tx_type === 'INCOME') {
        addToMap(fundOpen, tx.fund_type_id, s);
        addToMap(accOpen, srcAcc, s);
      } else if (tx.tx_type === 'EXPENSE') {
        addToMap(fundOpen, tx.fund_type_id, -s);
        addToMap(accOpen, srcAcc, -s);
      } else if (tx.tx_type === 'TRANSFER') {
        if (srcAcc !== dstAcc) {
          addToMap(accOpen, srcAcc, -s);
          addToMap(accOpen, dstAcc, s);
        }
        if (tx.counter_fund_type_id && tx.counter_fund_type_id !== tx.fund_type_id) {
          addToMap(fundOpen, tx.fund_type_id, -s);
          addToMap(fundOpen, tx.counter_fund_type_id, s);
        }
      } else if (tx.tx_type === 'ADJUSTMENT') {
        const signed = tx.adjustment_direction === 'OUT' ? -s : s;
        addToMap(fundOpen, tx.fund_type_id, signed);
        addToMap(accOpen, srcAcc, signed);
      }
      continue;
    }

    dayPostedCount += 1;
    if (tx.tx_type === 'INCOME') {
      dayIncomeSatang += s;
      addToMap(fundIncome, tx.fund_type_id, s);
      addToMap(accIn, srcAcc, s);
    } else if (tx.tx_type === 'EXPENSE') {
      dayExpenseSatang += s;
      addToMap(fundExpense, tx.fund_type_id, s);
      addToMap(accOut, srcAcc, s);
    } else if (tx.tx_type === 'TRANSFER') {
      if (srcAcc !== dstAcc) {
        addToMap(accOut, srcAcc, s);
        addToMap(accIn, dstAcc, s);
      }
      if (tx.counter_fund_type_id && tx.counter_fund_type_id !== tx.fund_type_id) {
        addToMap(fundTrOut, tx.fund_type_id, s);
        addToMap(fundTrIn, tx.counter_fund_type_id, s);
      }
    } else if (tx.tx_type === 'ADJUSTMENT') {
      const signed = tx.adjustment_direction === 'OUT' ? -s : s;
      addToMap(fundAdj, tx.fund_type_id, signed);
      if (signed >= 0) addToMap(accIn, srcAcc, s);
      else addToMap(accOut, srcAcc, s);
    }
  }

  let fundTotalSatang = 0;
  const fundLines: DailyFundLineDTO[] = Array.from(touchedFunds)
    .map((fid) => {
      const f = fundById.get(fid);
      const openS = fundOpen.get(fid) ?? 0;
      const incS = fundIncome.get(fid) ?? 0;
      const expS = fundExpense.get(fid) ?? 0;
      const trInS = fundTrIn.get(fid) ?? 0;
      const trOutS = fundTrOut.get(fid) ?? 0;
      const adjS = fundAdj.get(fid) ?? 0;
      const closeS = openS + incS - expS + trInS - trOutS + adjS;
      fundTotalSatang += closeS;

      return {
        fund_type_id: fid,
        code: f?.code ?? '-',
        name_th: f?.name_th ?? 'กองทุนที่ปิดใช้งาน',
        is_restricted: Boolean(f?.is_restricted),
        opening_balance: fromSatang(openS),
        income_amount: fromSatang(incS),
        expense_amount: fromSatang(expS),
        transfer_in: fromSatang(trInS),
        transfer_out: fromSatang(trOutS),
        adjustment_net: fromSatang(adjS),
        closing_balance: fromSatang(closeS),
        note: draftFundNotes.get(fid) ?? null,
      };
    })
    .filter((line) => {
      const f = fundById.get(line.fund_type_id);
      if (f?.is_active) return true;
      return (
        line.opening_balance !== 0 ||
        line.income_amount !== 0 ||
        line.expense_amount !== 0 ||
        line.transfer_in !== 0 ||
        line.transfer_out !== 0 ||
        line.adjustment_net !== 0 ||
        line.closing_balance !== 0
      );
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'en'));

  let cashSatang = 0;
  let bankSatang = 0;
  const accountLines: DailyAccountLineDTO[] = Array.from(touchedAccs)
    .map((key) => {
      const bid = key === 'CASH' ? null : key;
      const b = bid ? bankById.get(bid) : null;
      const openS = accOpen.get(key) ?? 0;
      const inS = accIn.get(key) ?? 0;
      const outS = accOut.get(key) ?? 0;
      const closeS = openS + inS - outS;

      if (bid === null) cashSatang += closeS;
      else bankSatang += closeS;

      const meta = draftAccMeta.get(key);
      return {
        key,
        bank_account_id: bid,
        label:
          bid === null
            ? 'เงินสดในมือ (Cash on Hand)'
            : `${b?.bank_code ?? ''} • ${b?.account_name ?? 'บัญชีที่ปิดใช้งาน'}`,
        sub_label: bid === null ? 'bank_account_id = NULL' : b?.account_no ?? bid,
        opening_balance: fromSatang(openS),
        in_amount: fromSatang(inS),
        out_amount: fromSatang(outS),
        closing_balance: fromSatang(closeS),
        passbook_balance: meta?.passbook ?? null,
        note: meta?.note ?? null,
      };
    })
    .filter((line) => {
      if (line.bank_account_id === null) return true;
      const b = bankById.get(line.bank_account_id);
      if (b?.is_active) return true;
      return (
        line.opening_balance !== 0 ||
        line.in_amount !== 0 ||
        line.out_amount !== 0 ||
        line.closing_balance !== 0
      );
    })
    .sort((a, b) => {
      if (a.bank_account_id === null) return -1;
      if (b.bank_account_id === null) return 1;
      return a.label.localeCompare(b.label, 'th');
    });

  const loanSatang = anchor?.loanSatang ?? 0;
  const actualSatang = cashSatang + bankSatang + loanSatang;
  const diffSatang = actualSatang - fundTotalSatang;

  return {
    reportDate,
    fiscalYearBe,
    existingReportId: existing ? String(existing.id) : null,
    status: existing ? 'DRAFT' : 'OPEN',
    reportNote: existing ? ((existing.note as string | null) ?? null) : null,
    openingDate,
    anchorDate: anchor?.reportDate ?? null,
    anchorIsOpening: anchor?.isOpening ?? false,
    hasNewerClosedReport,
    newerClosedDate,
    cashBalance: fromSatang(cashSatang),
    bankBalance: fromSatang(bankSatang),
    loanBalance: fromSatang(loanSatang),
    actualTotal: fromSatang(actualSatang),
    fundTotal: fromSatang(fundTotalSatang),
    diffSatang,
    diffBalance: fromSatang(diffSatang),
    isBalanced: diffSatang === 0,
    dayIncomeTotal: fromSatang(dayIncomeSatang),
    dayExpenseTotal: fromSatang(dayExpenseSatang),
    dayTxCount: dayPostedCount,
    fundLines,
    accountLines,
    docSummaries,
    pendingLoans,
    pendingLoansTotal: fromSatang(pendingLoansSatang),
    updatedAt: existing ? String(existing.updated_at) : null,
  };
}