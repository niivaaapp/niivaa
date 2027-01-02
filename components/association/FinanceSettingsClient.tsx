// components/association/FinanceSettingsClient.tsx
'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Building2,
  Calculator,
  CheckCircle2,
  Coins,
  Copy,
  Edit3,
  Info,
  Landmark,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import {
  cancelOpeningBalanceAction,
  copyFeeSchedulesYearAction,
  createAndLinkLedgerBankAction,
  saveBankAccountAction,
  saveFeePlanAction,
  saveFeeScheduleAction,
  saveFinancePolicyAction,
  saveOpeningBalanceAction,
  savePublicBankAccountAction,
  toggleBankAccountActiveAction,
  toggleFeePlanActiveAction,
  toggleFeeScheduleActiveAction,
} from '@/lib/association/finance-settings-actions';
import {
  ACCOUNT_TYPE_OPTIONS,
  BANK_OPTIONS,
  BILLING_CYCLE_OPTIONS,
  calcFiscalYearBE,
  formatBaht,
  formatThaiShortDate,
  fromSatang,
  getBankNameTh,
  MEMBER_TYPE_OPTIONS,
  MONTH_OPTIONS_TH,
  parseMoneyInput,
  PURPOSE_SCOPE_OPTIONS,
  toSatang,
  type AssociationFinancePolicy,
  type BankAccountRow,
  type CancelledOpeningSummary,
  type FeePlanRow,
  type FeeScheduleRow,
  type FinanceCategoryOption,
  type FundTypeOption,
  type OpeningBalanceDTO,
  type PublicBankAccountRow,
} from '@/lib/association/finance-settings-types';

type TabKey = 'banks' | 'fees' | 'opening';

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canEdit: boolean;
  todayIso: string;
  policy: AssociationFinancePolicy;
  funds: FundTypeOption[];
  categories: FinanceCategoryOption[];
  bankAccounts: BankAccountRow[];
  publicBankAccounts: PublicBankAccountRow[];
  feePlans: FeePlanRow[];
  feeSchedules: FeeScheduleRow[];
  openingReport: OpeningBalanceDTO | null;
  cancelledOpenings: CancelledOpeningSummary[];
}

const inputCls =
  'h-10 w-full rounded-xl border border-white/25 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none [color-scheme:dark] disabled:opacity-60';
const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

function buildAccountDraftMap(
  bankAccounts: BankAccountRow[],
  opening: OpeningBalanceDTO | null
): Record<string, { amount: string; passbook: string; note: string }> {
  const map: Record<string, { amount: string; passbook: string; note: string }> = {
    CASH: { amount: '0', passbook: '', note: '' },
  };
  for (const acc of bankAccounts) {
    if (acc.is_active) {
      map[acc.id] = { amount: '0', passbook: '', note: '' };
    }
  }
  if (opening) {
    for (const line of opening.accountLines) {
      const k = line.bank_account_id ?? 'CASH';
      map[k] = {
        amount: String(line.opening_balance ?? 0),
        passbook:
          line.passbook_balance !== null && line.passbook_balance !== undefined
            ? String(line.passbook_balance)
            : '',
        note: line.note ?? '',
      };
    }
  }
  return map;
}

function buildFundDraftMap(
  funds: FundTypeOption[],
  opening: OpeningBalanceDTO | null
): Record<string, { amount: string; note: string }> {
  const map: Record<string, { amount: string; note: string }> = {};
  for (const f of funds) {
    if (f.is_active) {
      map[f.id] = { amount: '0', note: '' };
    }
  }
  if (opening) {
    for (const line of opening.fundLines) {
      map[line.fund_type_id] = {
        amount: String(line.opening_balance ?? 0),
        note: line.note ?? '',
      };
    }
  }
  return map;
}

export function FinanceSettingsClient({
  slug,
  associationName,
  currentRole,
  canEdit,
  todayIso,
  policy,
  funds,
  categories,
  bankAccounts,
  publicBankAccounts,
  feePlans,
  feeSchedules,
  openingReport,
  cancelledOpenings,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>('banks');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const defaultFyBe = useMemo(
    () => calcFiscalYearBE(todayIso, policy.fiscal_year_start_month || 1),
    [todayIso, policy.fiscal_year_start_month]
  );

  /* =====================
   * STATE — Tab 1: Bank Accounts
   * ===================== */
  const [bankEditId, setBankEditId] = useState<string | null>(null);
  const [bankCode, setBankCode] = useState('KTB');
  const [accountName, setAccountName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [branchName, setBranchName] = useState('');
  const [accountType, setAccountType] = useState<'SAVINGS' | 'CURRENT' | 'FIXED'>('SAVINGS');
  const [bankFundId, setBankFundId] = useState('');
  const [bankPromptpay, setBankPromptpay] = useState('');
  const [bankIsDefault, setBankIsDefault] = useState(false);
  const [bankIsActive, setBankIsActive] = useState(true);

  // ฟอร์มบัญชีรับโอนออนไลน์ (assoc.association_bank_accounts)
  const [pubEditId, setPubEditId] = useState<string | null>(null);
  const [pubCode, setPubCode] = useState('');
  const [pubLabel, setPubLabel] = useState('');
  const [pubBankCode, setPubBankCode] = useState('KTB');
  const [pubBankName, setPubBankName] = useState('ธนาคารกรุงไทย');
  const [pubAccName, setPubAccName] = useState('');
  const [pubAccNo, setPubAccNo] = useState('');
  const [pubPromptpay, setPubPromptpay] = useState('');
  const [pubScope, setPubScope] = useState<'MEMBER_DUES' | 'GENERAL_RECEIPT' | 'ALL'>('ALL');
  const [pubAllowedCodes, setPubAllowedCodes] = useState('');
  const [pubLedgerId, setPubLedgerId] = useState('');
  const [pubIsDefault, setPubIsDefault] = useState(false);
  const [pubIsActive, setPubIsActive] = useState(true);
  const [pubSortOrder, setPubSortOrder] = useState('0');
  const [pubNotes, setPubNotes] = useState('');

  /* =====================
   * STATE — Tab 2: Policy, Fee Plans & Fee Schedules
   * ===================== */
  const [polStartMonth, setPolStartMonth] = useState(policy.fiscal_year_start_month || 1);
  const [polEntryLabel, setPolEntryLabel] = useState(policy.entry_fee_label ?? '');
  const [polDuesLabel, setPolDuesLabel] = useState(policy.dues_label ?? '');
  const [polDuesRate, setPolDuesRate] = useState(
    policy.annual_dues_rate !== null ? String(policy.annual_dues_rate) : ''
  );
  const [polTrackYear, setPolTrackYear] = useState(
    policy.tracking_start_year_be !== null ? String(policy.tracking_start_year_be) : ''
  );
  const [polTrackDate, setPolTrackDate] = useState(policy.tracking_start_date ?? '');

  // แผนค่าบำรุง (fee_plans)
  const [planEditId, setPlanEditId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [planMemberType, setPlanMemberType] = useState('');
  const [planAmount, setPlanAmount] = useState('');
  const [planCycle, setPlanCycle] = useState('ANNUAL');
  const [planFundId, setPlanFundId] = useState('');
  const [planActive, setPlanActive] = useState(true);

  // อัตราค่าธรรมเนียมรายปี พ.ศ. (fee_schedules)
  const [schedFilterYear, setSchedFilterYear] = useState<number>(defaultFyBe);
  const [copyFromYear, setCopyFromYear] = useState<number>(defaultFyBe - 1);
  const [schedEditId, setSchedEditId] = useState<string | null>(null);
  const [schedYear, setSchedYear] = useState<number>(defaultFyBe);
  const [schedCode, setSchedCode] = useState('');
  const [schedLabel, setSchedLabel] = useState('');
  const [schedAmount, setSchedAmount] = useState('');
  const [schedOnce, setSchedOnce] = useState(false);
  const [schedCategoryId, setSchedCategoryId] = useState('');
  const [schedBankId, setSchedBankId] = useState('');
  const [schedSort, setSchedSort] = useState('10');
  const [schedActive, setSchedActive] = useState(true);

  /* =====================
   * STATE — Tab 3: Day-0 Opening Balance
   * ===================== */
  const defaultOpeningDate = `${Number(todayIso.slice(0, 4)) - 1}-12-31`;
  const [openDate, setOpenDate] = useState(openingReport?.report_date ?? defaultOpeningDate);
  const [openLoan, setOpenLoan] = useState(
    openingReport ? String(openingReport.loan_balance ?? 0) : '0'
  );
  const [openNote, setOpenNote] = useState(openingReport?.note ?? '');
  const [accDrafts, setAccDrafts] = useState(() =>
    buildAccountDraftMap(bankAccounts, openingReport)
  );
  const [fundDrafts, setFundDrafts] = useState(() =>
    buildFundDraftMap(funds, openingReport)
  );

  // Modal ยืนยันปิดงวด / ยกเลิกยอดยกมา
  const [confirmPostOpen, setConfirmPostOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // ซิงก์ฟอร์มยอดยกมาเมื่อ refresh จากเซิร์ฟเวอร์
  const openingKey = `${openingReport?.id ?? 'none'}:${openingReport?.status ?? 'none'}:${openingReport?.updated_at ?? 'none'}:${bankAccounts.length}:${funds.length}`;
  useEffect(() => {
    setOpenDate(openingReport?.report_date ?? defaultOpeningDate);
    setOpenLoan(openingReport ? String(openingReport.loan_balance ?? 0) : '0');
    setOpenNote(openingReport?.note ?? '');
    setAccDrafts(buildAccountDraftMap(bankAccounts, openingReport));
    setFundDrafts(buildFundDraftMap(funds, openingReport));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openingKey]);

  useEffect(() => {
    if (!confirmPostOpen && !cancelModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmPostOpen(false);
        setCancelModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmPostOpen, cancelModalOpen]);

  const unlinkedPublicCount = useMemo(
    () => publicBankAccounts.filter((p) => p.is_active && !p.ledger_bank_account_id).length,
    [publicBankAccounts]
  );

  const ledgerById = useMemo(
    () => new Map(bankAccounts.map((b) => [b.id, b])),
    [bankAccounts]
  );

  const fundById = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.direction === 'INCOME' || c.direction === 'RECEIVE'),
    [categories]
  );

  const availableScheduleYears = useMemo(() => {
    const s = new Set<number>([defaultFyBe - 1, defaultFyBe, defaultFyBe + 1]);
    for (const row of feeSchedules) s.add(row.fiscal_year_be);
    return Array.from(s).sort((a, b) => b - a);
  }, [feeSchedules, defaultFyBe]);

  const filteredSchedules = useMemo(
    () =>
      feeSchedules
        .filter((r) => r.fiscal_year_be === schedFilterYear)
        .sort((a, b) => a.sort_order - b.sort_order || a.item_code.localeCompare(b.item_code)),
    [feeSchedules, schedFilterYear]
  );

  const openingLocked = openingReport?.status === 'POSTED';

  // คำนวณยอดยกมา & ผลต่างแบบจำนวนเต็มสตางค์
  const displayedAccountsForOpening = useMemo(() => {
    const ids = new Set<string>();
    const list: Array<{ id: string | null; label: string; sub: string; isActive: boolean }> = [
      { id: null, label: 'เงินสดในมือ (Cash on Hand)', sub: 'bank_account_id = NULL', isActive: true },
    ];
    for (const b of bankAccounts) {
      if (b.is_active) {
        ids.add(b.id);
        list.push({
          id: b.id,
          label: `${b.bank_code} • ${b.account_name}`,
          sub: b.account_no,
          isActive: true,
        });
      }
    }
    if (openingReport) {
      for (const l of openingReport.accountLines) {
        if (l.bank_account_id && !ids.has(l.bank_account_id)) {
          const found = ledgerById.get(l.bank_account_id);
          list.push({
            id: l.bank_account_id,
            label: found ? `${found.bank_code} • ${found.account_name}` : 'บัญชีที่ปิดใช้งานแล้ว',
            sub: found?.account_no ?? l.bank_account_id,
            isActive: false,
          });
        }
      }
    }
    return list;
  }, [bankAccounts, openingReport, ledgerById]);

  const displayedFundsForOpening = useMemo(() => {
    const ids = new Set<string>();
    const list: FundTypeOption[] = [];
    for (const f of funds) {
      if (f.is_active) {
        ids.add(f.id);
        list.push(f);
      }
    }
    if (openingReport) {
      for (const l of openingReport.fundLines) {
        if (!ids.has(l.fund_type_id)) {
          const found = fundById.get(l.fund_type_id);
          if (found) list.push(found);
        }
      }
    }
    return list;
  }, [funds, openingReport, fundById]);

  const recon = useMemo(() => {
    const cashVal = parseMoneyInput(accDrafts.CASH?.amount) ?? 0;
    const cashSatang = toSatang(cashVal);

    let bankSatang = 0;
    for (const row of displayedAccountsForOpening) {
      if (row.id !== null) {
        const v = parseMoneyInput(accDrafts[row.id]?.amount) ?? 0;
        bankSatang += toSatang(v);
      }
    }

    const loanSatang = toSatang(parseMoneyInput(openLoan) ?? 0);
    const actualSatang = cashSatang + bankSatang + loanSatang;

    let fundSatang = 0;
    for (const f of displayedFundsForOpening) {
      const v = parseMoneyInput(fundDrafts[f.id]?.amount) ?? 0;
      fundSatang += toSatang(v);
    }

    const diffSatang = actualSatang - fundSatang;
    return {
      cash: fromSatang(cashSatang),
      bank: fromSatang(bankSatang),
      loan: fromSatang(loanSatang),
      actualTotal: fromSatang(actualSatang),
      fundTotal: fromSatang(fundSatang),
      diff: fromSatang(diffSatang),
      diffSatang,
      isBalanced: diffSatang === 0,
    };
  }, [accDrafts, displayedAccountsForOpening, displayedFundsForOpening, openLoan, fundDrafts]);

  function resetBankForm() {
    setBankEditId(null);
    setBankCode('KTB');
    setAccountName('');
    setAccountNo('');
    setBranchName('');
    setAccountType('SAVINGS');
    setBankFundId('');
    setBankPromptpay('');
    setBankIsDefault(false);
    setBankIsActive(true);
  }

  function startEditBank(row: BankAccountRow) {
    setBankEditId(row.id);
    setBankCode(row.bank_code);
    setAccountName(row.account_name);
    setAccountNo(row.account_no);
    setBranchName(row.branch_name ?? '');
    setAccountType(row.account_type);
    setBankFundId(row.fund_type_id ?? '');
    setBankPromptpay(row.promptpay_id ?? '');
    setBankIsDefault(row.is_default);
    setBankIsActive(row.is_active);
  }

  function resetPubForm() {
    setPubEditId(null);
    setPubCode('');
    setPubLabel('');
    setPubBankCode('KTB');
    setPubBankName('ธนาคารกรุงไทย');
    setPubAccName('');
    setPubAccNo('');
    setPubPromptpay('');
    setPubScope('ALL');
    setPubAllowedCodes('');
    setPubLedgerId('');
    setPubIsDefault(false);
    setPubIsActive(true);
    setPubSortOrder('0');
    setPubNotes('');
  }

  function startEditPub(row: PublicBankAccountRow) {
    setPubEditId(row.id);
    setPubCode(row.account_code);
    setPubLabel(row.account_label);
    setPubBankCode(row.bank_code);
    setPubBankName(row.bank_name_th);
    setPubAccName(row.account_name_th);
    setPubAccNo(row.account_number);
    setPubPromptpay(row.promptpay_id ?? '');
    setPubScope(row.purpose_scope);
    setPubAllowedCodes((row.allowed_item_codes ?? []).join(', '));
    setPubLedgerId(row.ledger_bank_account_id ?? '');
    setPubIsDefault(row.is_default_for_scope);
    setPubIsActive(row.is_active);
    setPubSortOrder(String(row.sort_order ?? 0));
    setPubNotes(row.notes ?? '');
  }

  function resetPlanForm() {
    setPlanEditId(null);
    setPlanName('');
    setPlanMemberType('');
    setPlanAmount('');
    setPlanCycle('ANNUAL');
    setPlanFundId('');
    setPlanActive(true);
  }

  function startEditPlan(row: FeePlanRow) {
    setPlanEditId(row.id);
    setPlanName(row.name_th);
    setPlanMemberType(row.member_type ?? '');
    setPlanAmount(String(row.amount));
    setPlanCycle(row.billing_cycle);
    setPlanFundId(row.fund_type_id ?? '');
    setPlanActive(row.is_active);
  }

  function resetSchedForm() {
    setSchedEditId(null);
    setSchedYear(schedFilterYear);
    setSchedCode('');
    setSchedLabel('');
    setSchedAmount('');
    setSchedOnce(false);
    setSchedCategoryId('');
    setSchedBankId('');
    setSchedSort('10');
    setSchedActive(true);
  }

  function startEditSched(row: FeeScheduleRow) {
    setSchedEditId(row.id);
    setSchedYear(row.fiscal_year_be);
    setSchedCode(row.item_code);
    setSchedLabel(row.item_label_th);
    setSchedAmount(String(row.amount));
    setSchedOnce(row.is_once_per_member);
    setSchedCategoryId(row.category_id ?? '');
    setSchedBankId(row.bank_account_id ?? '');
    setSchedSort(String(row.sort_order ?? 0));
    setSchedActive(row.is_active);
  }

  function handleActionResult(res: { ok: boolean; message?: string; error?: string }, onOk?: () => void) {
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'ดำเนินการไม่สำเร็จ' });
      return;
    }
    setFeedback({ ok: true, text: res.message ?? 'บันทึกเรียบร้อยแล้ว' });
    onOk?.();
    router.refresh();
  }

  function submitOpening(mode: 'DRAFT' | 'POST') {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveOpeningBalanceAction({
        slug,
        reportId: openingReport?.id ?? null,
        reportDate: openDate,
        loanBalance: openLoan,
        note: openNote,
        mode,
        accountLines: displayedAccountsForOpening.map((row) => {
          const k = row.id ?? 'CASH';
          return {
            bankAccountId: row.id,
            openingBalance: accDrafts[k]?.amount ?? '0',
            passbookBalance: accDrafts[k]?.passbook ?? '',
            note: accDrafts[k]?.note ?? '',
          };
        }),
        fundLines: displayedFundsForOpening.map((f) => ({
          fundTypeId: f.id,
          openingBalance: fundDrafts[f.id]?.amount ?? '0',
          note: fundDrafts[f.id]?.note ?? '',
        })),
      });
      setConfirmPostOpen(false);
      handleActionResult(res);
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-200">
              <span>{associationName}</span>
              <span>•</span>
              <span className="font-mono text-amber-200">/{slug}</span>
              <span className="rounded-full border border-emerald-400/60 bg-emerald-950/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-100">
                {currentRole}
              </span>
            </div>
            <h1 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <Settings className="h-6 w-6 shrink-0 text-[#facc15]" />
              ตั้งค่าการเงิน บัญชีธนาคาร & ยอดยกมา Day-0
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Finance Settings — แยกตั้งค่าอิสระเฉพาะสมาคมนี้ ไม่ปะปนกับสมาคมอื่น
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-white hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              แดชบอร์ด
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/categories`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-[#0d3b43] px-3 py-2 font-semibold text-emerald-100 hover:bg-[#114c56]"
            >
              <Coins className="h-3.5 w-3.5" />
              กองทุน & หมวดรับ–จ่าย
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/dues`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ค่าบำรุงรายปี
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/other`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              รายรับอื่น ๆ
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Summary */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-cyan-400/40 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-cyan-100">บัญชีธนาคารหลัก (Ledger)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#38bdf8]">
            {bankAccounts.filter((b) => b.is_active).length}
          </div>
          <div className="text-[11px] text-slate-200">assoc.bank_accounts</div>
        </div>
        <div
          className={`rounded-xl border p-3.5 text-center ${
            unlinkedPublicCount > 0
              ? 'border-amber-400/70 bg-amber-950/75'
              : 'border-emerald-400/40 bg-[#0d3b43]'
          }`}
        >
          <div className="text-xs text-amber-100">บัญชีรับโอนที่ยังไม่ผูก</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold ${
              unlinkedPublicCount > 0 ? 'text-[#facc15]' : 'text-[#34d399]'
            }`}
          >
            {unlinkedPublicCount}
          </div>
          <div className="text-[11px] text-slate-200">
            {unlinkedPublicCount > 0 ? 'ควรผูก ledger_bank_account_id' : 'ผูกครบแล้ว'}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-400/40 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-emerald-100">อัตราค่าธรรมเนียม (ปี {defaultFyBe})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#34d399]">
            {feeSchedules.filter((r) => r.fiscal_year_be === defaultFyBe && r.is_active).length}
          </div>
          <div className="text-[11px] text-slate-200">
            แผนค่าบำรุง {feePlans.filter((p) => p.is_active).length} แผน
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-amber-100">ยอดยกมาตั้งต้น Day-0</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#facc15]">
            {openingReport
              ? openingReport.status === 'POSTED'
                ? 'ยืนยันแล้ว'
                : 'ฉบับร่าง'
              : 'ยังไม่บันทึก'}
          </div>
          <div className="text-[11px] text-slate-200">
            {openingReport ? `${formatBaht(openingReport.total_balance)} ฿` : 'รอตั้งค่ายอดตั้งต้น'}
          </div>
        </div>
      </section>

      {/* Alert banners */}
      {!canEdit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-cyan-400/50 bg-[#002B49] px-4 py-3 text-xs text-cyan-100 sm:text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38bdf8]" />
          <p>
            คุณกำลังเปิดดูในโหมด <strong>อ่านอย่างเดียว (Read-only)</strong> — เฉพาะ{' '}
            <strong>ADMIN</strong> และ <strong>TREASURER</strong> เท่านั้นที่แก้ไขการตั้งค่าการเงินได้
          </p>
        </div>
      )}

      {unlinkedPublicCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-4 py-3 text-xs text-amber-100">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" />
            <span>
              พบบัญชีรับโอนออนไลน์ <strong>{unlinkedPublicCount} บัญชี</strong> ที่ยังไม่ได้ผูกกับบัญชีธนาคารหลัก
              (<code>ledger_bank_account_id</code>) กดแท็บ <strong>บัญชีธนาคาร</strong> แล้วคลิก{' '}
              <strong>“สร้างบัญชีหลัก & ผูกทันที”</strong> เพื่อเชื่อมระบบบัญชีให้ครบครับ
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('banks')}
            className="rounded-lg bg-[#facc15] px-3 py-1.5 font-bold text-[#0a1128] hover:bg-amber-300"
          >
            ไปผูกบัญชี
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
              : 'border-amber-400/70 bg-amber-950/90 text-amber-100'
          }`}
        >
          <p className="font-semibold">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-white/10"
            aria-label="ปิดแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <nav className="flex flex-wrap gap-2">
        {(
          [
            { key: 'banks', label: '1. บัญชีธนาคาร & ผูกบัญชีรับโอน', icon: Landmark },
            { key: 'fees', label: '2. ปีบัญชี & อัตราค่าบำรุง/ค่าธรรมเนียม', icon: Calculator },
            { key: 'opening', label: '3. ยอดยกมาตั้งต้น (Day-0)', icon: Scale },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
                active
                  ? 'border-[#facc15] bg-[#facc15] text-[#0a1128] shadow'
                  : 'border-white/20 bg-[#002B49] text-slate-100 hover:border-cyan-300'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* =========================================
       * TAB 1: บัญชีธนาคารหลัก + ผูกบัญชีรับโอนออนไลน์
       * ========================================= */}
      {activeTab === 'banks' && (
        <div className="space-y-5">
          {/* 1A: assoc.bank_accounts */}
          <section className="overflow-hidden rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-[#092b31] px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Landmark className="h-5 w-5 text-[#38bdf8]" />
                  บัญชีธนาคารหลักทางบัญชี (assoc.bank_accounts)
                </h2>
                <p className="text-xs text-slate-200">
                  แหล่งข้อมูลหลักสำหรับสมุดรับ–จ่าย ฝาก–ถอนเงินธนาคาร ใบเสร็จ และรายงานเงินคงเหลือประจำวัน
                </p>
              </div>
              <span className="text-xs text-cyan-200">
                เงินสดในมือควบคุมด้วยค่า <code>NULL</code> ไม่ต้องเพิ่มเป็นบัญชีธนาคาร
              </span>
            </div>

            {canEdit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFeedback(null);
                  startTransition(async () => {
                    const res = await saveBankAccountAction({
                      slug,
                      id: bankEditId,
                      bankCode,
                      accountName,
                      accountNo,
                      branchName,
                      accountType,
                      fundTypeId: bankFundId || null,
                      promptpayId: bankPromptpay || null,
                      isDefault: bankIsDefault,
                      isActive: bankIsActive,
                    });
                    handleActionResult(res, resetBankForm);
                  });
                }}
                className="space-y-3 border-b border-white/15 bg-[#0a1128]/45 p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-200">
                    {bankEditId ? 'แก้ไขบัญชีธนาคารหลัก' : 'เพิ่มบัญชีธนาคารหลักใหม่'}
                  </span>
                  {bankEditId && (
                    <button
                      type="button"
                      onClick={resetBankForm}
                      className="text-xs text-cyan-200 underline hover:text-white"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-12">
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">ธนาคาร *</label>
                    <select
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                      className={inputCls}
                    >
                      {BANK_OPTIONS.map((b) => (
                        <option key={b.code} value={b.code} style={optStyle}>
                          {b.nameTh}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-5">
                    <label className="mb-1 block text-xs text-slate-200">ชื่อบัญชี *</label>
                    <input
                      required
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="เช่น สมาคม... บัญชีเงินกองกลาง"
                      className={inputCls}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="mb-1 block text-xs text-slate-200">เลขที่บัญชี *</label>
                    <input
                      required
                      value={accountNo}
                      onChange={(e) => setAccountNo(e.target.value)}
                      placeholder="เช่น 310-0-12345-6"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">ประเภทบัญชี</label>
                    <select
                      value={accountType}
                      onChange={(e) =>
                        setAccountType(e.target.value as 'SAVINGS' | 'CURRENT' | 'FIXED')
                      }
                      className={inputCls}
                    >
                      {ACCOUNT_TYPE_OPTIONS.map((a) => (
                        <option key={a.value} value={a.value} style={optStyle}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">สาขา</label>
                    <input
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="เช่น สาขาสุรินทร์"
                      className={inputCls}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">กองทุนหลัก (ถ้ามี)</label>
                    <select
                      value={bankFundId}
                      onChange={(e) => setBankFundId(e.target.value)}
                      className={inputCls}
                    >
                      <option value="" style={optStyle}>
                        — ไม่ระบุ / ใช้ร่วมหลายกองทุน —
                      </option>
                      {funds
                        .filter((f) => f.is_active)
                        .map((f) => (
                          <option key={f.id} value={f.id} style={optStyle}>
                            [{f.code}] {f.name_th}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">PromptPay ID (ถ้ามี)</label>
                    <input
                      value={bankPromptpay}
                      onChange={(e) => setBankPromptpay(e.target.value)}
                      placeholder="เลขผู้เสียภาษี / เบอร์โทร"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-4 text-xs text-slate-200">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={bankIsDefault}
                        onChange={(e) => setBankIsDefault(e.target.checked)}
                        className="h-4 w-4 accent-[#facc15]"
                      />
                      ตั้งเป็นบัญชีหลักเริ่มต้น (is_default)
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={bankIsActive}
                        onChange={(e) => setBankIsActive(e.target.checked)}
                        className="h-4 w-4 accent-[#34d399]"
                      />
                      เปิดใช้งาน
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
                  >
                    {isPending ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {bankEditId ? 'บันทึกการแก้ไข' : 'เพิ่มบัญชีธนาคารหลัก'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs sm:text-sm">
                <thead className="border-b border-white/15 bg-[#0a1128]/70 text-xs text-amber-200">
                  <tr>
                    <th className="px-4 py-3">ธนาคาร / ชื่อบัญชี</th>
                    <th className="px-3 py-3">เลขที่บัญชี</th>
                    <th className="px-3 py-3">ประเภท / กองทุน</th>
                    <th className="px-3 py-3 text-center">สถานะ</th>
                    {canEdit && <th className="px-4 py-3 text-right">จัดการ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {bankAccounts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 5 : 4}
                        className="px-4 py-8 text-center text-slate-300"
                      >
                        ยังไม่มีบัญชีธนาคารหลัก — เพิ่มบัญชีแรกด้านบนได้เลยครับ
                      </td>
                    </tr>
                  ) : (
                    bankAccounts.map((b) => {
                      const fund = b.fund_type_id ? fundById.get(b.fund_type_id) : null;
                      return (
                        <tr key={b.id} className={b.is_active ? '' : 'opacity-65'}>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-white">
                              <span>{b.account_name}</span>
                              {b.is_default && (
                                <span className="rounded border border-amber-400/70 bg-amber-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                  หลัก
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-300">
                              {getBankNameTh(b.bank_code)}
                              {b.branch_name ? ` • สาขา ${b.branch_name}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono text-xs text-cyan-100">
                            <div>{b.account_no}</div>
                            {b.promptpay_id && (
                              <div className="text-[11px] text-slate-300">
                                PP: {b.promptpay_id}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-200">
                            <div>{b.account_type}</div>
                            <div className="text-emerald-200">
                              {fund ? `[${fund.code}] ${fund.name_th}` : 'ใช้ร่วมทุกกองทุน'}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center">
                            {b.is_active ? (
                              <span className="rounded-full border border-emerald-400/60 bg-emerald-950 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                                เปิดใช้งาน
                              </span>
                            ) : (
                              <span className="rounded-full border border-slate-400/40 bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                                ปิดใช้งาน
                              </span>
                            )}
                          </td>
                          {canEdit && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditBank(b)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-[#0a1128] px-2.5 py-1.5 text-xs text-cyan-100 hover:border-cyan-300"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  แก้ไข
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await toggleBankAccountActiveAction({
                                        slug,
                                        id: b.id,
                                        isActive: !b.is_active,
                                      });
                                      handleActionResult(res);
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 py-1.5 text-xs text-slate-100 hover:border-amber-300"
                                >
                                  {b.is_active ? 'ปิด' : 'เปิด'}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 1B: assoc.association_bank_accounts (ผูกกับ bank_accounts) */}
          <section className="overflow-hidden rounded-2xl border border-amber-400/45 bg-[#002B49] shadow-xl">
            <div className="border-b border-white/15 bg-[#092b31] px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Building2 className="h-5 w-5 text-[#facc15]" />
                บัญชีรับโอนออนไลน์ & ตรวจสลิป (assoc.association_bank_accounts)
              </h2>
              <p className="text-xs text-slate-200">
                เชื่อมเข้ากับบัญชีธนาคารหลักผ่าน <code>ledger_bank_account_id</code> เพื่อให้ตอนอนุมัติสลิปลงบัญชีเข้าถูกเล่มสมุด
              </p>
            </div>

            {canEdit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFeedback(null);
                  startTransition(async () => {
                    const res = await savePublicBankAccountAction({
                      slug,
                      id: pubEditId,
                      accountCode: pubCode,
                      accountLabel: pubLabel,
                      bankCode: pubBankCode,
                      bankNameTh: pubBankName,
                      accountNameTh: pubAccName,
                      accountNumber: pubAccNo,
                      promptpayId: pubPromptpay || null,
                      purposeScope: pubScope,
                      allowedItemCodesText: pubAllowedCodes,
                      ledgerBankAccountId: pubLedgerId || null,
                      isDefaultForScope: pubIsDefault,
                      isActive: pubIsActive,
                      sortOrder: Number(pubSortOrder) || 0,
                      notes: pubNotes || null,
                    });
                    handleActionResult(res, resetPubForm);
                  });
                }}
                className="space-y-3 border-b border-white/15 bg-[#0a1128]/45 p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-cyan-200">
                    {pubEditId ? `แก้ไขบัญชีรับโอน (${pubCode})` : 'เพิ่มบัญชีรับโอนออนไลน์'}
                  </span>
                  {pubEditId && (
                    <button
                      type="button"
                      onClick={resetPubForm}
                      className="text-xs text-cyan-200 underline hover:text-white"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-12">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs text-slate-200">รหัสบัญชี *</label>
                    <input
                      required
                      value={pubCode}
                      onChange={(e) => setPubCode(e.target.value.toUpperCase())}
                      placeholder="ACC_01"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="mb-1 block text-xs text-slate-200">ป้ายแสดงให้สมาชิกเห็น *</label>
                    <input
                      required
                      value={pubLabel}
                      onChange={(e) => setPubLabel(e.target.value)}
                      placeholder="บัญชีเงินฝาก 1 (ค่าบำรุง/สงเคราะห์)"
                      className={inputCls}
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="mb-1 block text-xs text-slate-200">ขอบเขตการใช้งาน *</label>
                    <select
                      value={pubScope}
                      onChange={(e) =>
                        setPubScope(
                          e.target.value as 'MEMBER_DUES' | 'GENERAL_RECEIPT' | 'ALL'
                        )
                      }
                      className={inputCls}
                    >
                      {PURPOSE_SCOPE_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value} style={optStyle}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">ธนาคาร</label>
                    <select
                      value={pubBankCode}
                      onChange={(e) => {
                        setPubBankCode(e.target.value);
                        setPubBankName(getBankNameTh(e.target.value));
                      }}
                      className={inputCls}
                    >
                      {BANK_OPTIONS.map((b) => (
                        <option key={b.code} value={b.code} style={optStyle}>
                          {b.nameTh}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">ชื่อบัญชี *</label>
                    <input
                      required
                      value={pubAccName}
                      onChange={(e) => setPubAccName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">เลขที่บัญชี *</label>
                    <input
                      required
                      value={pubAccNo}
                      onChange={(e) => setPubAccNo(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs text-slate-200">ผูกบัญชีธนาคารหลัก</label>
                    <select
                      value={pubLedgerId}
                      onChange={(e) => setPubLedgerId(e.target.value)}
                      className={inputCls}
                    >
                      <option value="" style={optStyle}>
                        — ยังไม่ผูก —
                      </option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id} style={optStyle}>
                          {b.bank_code} • {b.account_no} ({b.account_name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label className="mb-1 block text-xs text-slate-200">
                      PromptPay ID (ถ้ามี)
                    </label>
                    <input
                      value={pubPromptpay}
                      onChange={(e) => setPubPromptpay(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="mb-1 block text-xs text-slate-200">
                      จำกัดรหัสรายการ (คั่นด้วย ,)
                    </label>
                    <input
                      value={pubAllowedCodes}
                      onChange={(e) => setPubAllowedCodes(e.target.value)}
                      placeholder="เช่น ENTRY_FEE, ANNUAL_DUES"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs text-slate-200">ลำดับแสดง</label>
                    <input
                      type="number"
                      value={pubSortOrder}
                      onChange={(e) => setPubSortOrder(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs text-slate-200">หมายเหตุ</label>
                    <input
                      value={pubNotes}
                      onChange={(e) => setPubNotes(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-4 text-xs text-slate-200">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pubIsDefault}
                        onChange={(e) => setPubIsDefault(e.target.checked)}
                        className="h-4 w-4 accent-[#facc15]"
                      />
                      บัญชีหลักของขอบเขตนี้
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pubIsActive}
                        onChange={(e) => setPubIsActive(e.target.checked)}
                        className="h-4 w-4 accent-[#34d399]"
                      />
                      เปิดใช้งาน
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {pubEditId ? 'บันทึกการแก้ไข' : 'เพิ่มบัญชีรับโอน'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
                <thead className="border-b border-white/15 bg-[#0a1128]/70 text-xs text-amber-200">
                  <tr>
                    <th className="px-4 py-3">รหัส / ป้ายบัญชี</th>
                    <th className="px-3 py-3">เลขที่บัญชี & ขอบเขต</th>
                    <th className="px-3 py-3">สถานะการผูก Ledger</th>
                    {canEdit && <th className="px-4 py-3 text-right">จัดการ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {publicBankAccounts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 4 : 3}
                        className="px-4 py-8 text-center text-slate-300"
                      >
                        สมาคมนี้ยังไม่ได้ตั้งค่าบัญชีรับโอนออนไลน์ (assoc.association_bank_accounts)
                      </td>
                    </tr>
                  ) : (
                    publicBankAccounts.map((p) => {
                      const linked = p.ledger_bank_account_id
                        ? ledgerById.get(p.ledger_bank_account_id)
                        : null;
                      return (
                        <tr key={p.id} className={p.is_active ? '' : 'opacity-65'}>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-white">
                              <span className="rounded bg-[#0a1128] px-1.5 py-0.5 font-mono text-xs text-cyan-200">
                                {p.account_code}
                              </span>
                              <span>{p.account_label}</span>
                            </div>
                            <div className="text-xs text-slate-300">
                              {p.bank_name_th} • {p.account_name_th}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs">
                            <div className="font-mono text-cyan-100">{p.account_number}</div>
                            <div className="text-slate-300">
                              {p.purpose_scope}
                              {p.is_default_for_scope ? ' (ค่าเริ่มต้น)' : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs">
                            {linked ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-950 px-2.5 py-0.5 font-semibold text-emerald-200">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                ผูกแล้ว: {linked.account_no}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-950 px-2.5 py-0.5 font-semibold text-amber-200">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                ยังไม่ผูกบัญชีหลัก
                              </span>
                            )}
                          </td>
                          {canEdit && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {!p.ledger_bank_account_id && (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      startTransition(async () => {
                                        const res = await createAndLinkLedgerBankAction({
                                          slug,
                                          publicBankId: p.id,
                                        });
                                        handleActionResult(res);
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#facc15] px-2.5 py-1.5 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
                                  >
                                    <Link2 className="h-3.5 w-3.5" />
                                    สร้างบัญชีหลัก & ผูกทันที
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startEditPub(p)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-[#0a1128] px-2.5 py-1.5 text-xs text-cyan-100 hover:border-cyan-300"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  แก้ไข
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* =========================================
       * TAB 2: ปีบัญชี & อัตราค่าบำรุง / ค่าธรรมเนียม
       * ========================================= */}
      {activeTab === 'fees' && (
        <div className="space-y-5">
          {/* 2A: นโยบายปีบัญชี (assoc.associations) */}
          <section className="rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
              <Settings className="h-5 w-5 text-[#facc15]" />
              นโยบายปีบัญชี & ป้ายเรียกเก็บเงินประจำสมาคม
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFeedback(null);
                startTransition(async () => {
                  const res = await saveFinancePolicyAction({
                    slug,
                    fiscalYearStartMonth: polStartMonth,
                    entryFeeLabel: polEntryLabel,
                    duesLabel: polDuesLabel,
                    annualDuesRate: polDuesRate,
                    trackingStartYearBe: polTrackYear,
                    trackingStartDate: polTrackDate,
                  });
                  handleActionResult(res);
                });
              }}
              className="grid gap-3 md:grid-cols-12"
            >
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  เดือนเริ่มปีบัญชี (fiscal_year_start_month)
                </label>
                <select
                  disabled={!canEdit}
                  value={polStartMonth}
                  onChange={(e) => setPolStartMonth(Number(e.target.value))}
                  className={inputCls}
                >
                  {MONTH_OPTIONS_TH.map((m) => (
                    <option key={m.value} value={m.value} style={optStyle}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">ชื่อเรียกค่าแรกเข้า</label>
                <input
                  disabled={!canEdit}
                  value={polEntryLabel}
                  onChange={(e) => setPolEntryLabel(e.target.value)}
                  placeholder="เช่น ค่าลงทะเบียนแรกเข้า"
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">ชื่อเรียกค่าบำรุงรายปี</label>
                <input
                  disabled={!canEdit}
                  value={polDuesLabel}
                  onChange={(e) => setPolDuesLabel(e.target.value)}
                  placeholder="เช่น ค่าบำรุงสมาชิกประจำปี"
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  อัตราค่าบำรุงพื้นฐาน (บาท/ปี)
                </label>
                <input
                  disabled={!canEdit}
                  type="number"
                  step="0.01"
                  min="0"
                  value={polDuesRate}
                  onChange={(e) => setPolDuesRate(e.target.value)}
                  placeholder="เช่น 200"
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  ปี พ.ศ. เริ่มติดตามชำระ
                </label>
                <input
                  disabled={!canEdit}
                  type="number"
                  min="2500"
                  max="2650"
                  value={polTrackYear}
                  onChange={(e) => setPolTrackYear(e.target.value)}
                  placeholder="เช่น 2568"
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  วันที่เริ่มระบบ (ค.ศ.)
                </label>
                <input
                  disabled={!canEdit}
                  type="date"
                  value={polTrackDate}
                  onChange={(e) => setPolTrackDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              {canEdit && (
                <div className="flex justify-end md:col-span-12">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    บันทึกนโยบายปีบัญชี
                  </button>
                </div>
              )}
            </form>
          </section>

          {/* 2B: fee_plans */}
          <section className="overflow-hidden rounded-2xl border border-emerald-400/40 bg-[#002B49] shadow-xl">
            <div className="border-b border-white/15 bg-[#092b31] px-5 py-3.5">
              <h2 className="text-base font-bold text-white">
                แผนค่าบำรุงตามประเภทสมาชิก (assoc.fee_plans)
              </h2>
            </div>

            {canEdit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFeedback(null);
                  startTransition(async () => {
                    const res = await saveFeePlanAction({
                      slug,
                      id: planEditId,
                      nameTh: planName,
                      memberType: planMemberType || null,
                      amount: planAmount,
                      billingCycle: planCycle,
                      fundTypeId: planFundId || null,
                      isActive: planActive,
                    });
                    handleActionResult(res, resetPlanForm);
                  });
                }}
                className="grid gap-3 border-b border-white/15 bg-[#0a1128]/45 p-5 md:grid-cols-12"
              >
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">ชื่อแผน *</label>
                  <input
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="เช่น ค่าบำรุงสมาชิกสามัญรายปี"
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">ประเภทสมาชิก</label>
                  <select
                    value={planMemberType}
                    onChange={(e) => setPlanMemberType(e.target.value)}
                    className={inputCls}
                  >
                    {MEMBER_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value} style={optStyle}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">รอบเรียกเก็บ *</label>
                  <select
                    value={planCycle}
                    onChange={(e) => setPlanCycle(e.target.value)}
                    className={inputCls}
                  >
                    {BILLING_CYCLE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value} style={optStyle}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">จำนวนเงิน (บาท) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    value={planAmount}
                    onChange={(e) => setPlanAmount(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">กองทุนปลายทาง</label>
                  <select
                    value={planFundId}
                    onChange={(e) => setPlanFundId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — ไม่ระบุ —
                    </option>
                    {funds
                      .filter((f) => f.is_active)
                      .map((f) => (
                        <option key={f.id} value={f.id} style={optStyle}>
                          [{f.code}] {f.name_th}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-12">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={planActive}
                      onChange={(e) => setPlanActive(e.target.checked)}
                      className="h-4 w-4 accent-[#34d399]"
                    />
                    เปิดใช้งานแผนนี้
                  </label>
                  <div className="flex gap-2">
                    {planEditId && (
                      <button
                        type="button"
                        onClick={resetPlanForm}
                        className="rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs text-white"
                      >
                        ยกเลิก
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
                    >
                      <Plus className="h-4 w-4" />
                      {planEditId ? 'บันทึกการแก้ไขแผน' : 'เพิ่มแผนค่าบำรุง'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-xs sm:text-sm">
                <thead className="border-b border-white/15 bg-[#0a1128]/70 text-xs text-amber-200">
                  <tr>
                    <th className="px-4 py-2.5">ชื่อแผน</th>
                    <th className="px-3 py-2.5">ประเภท / รอบ</th>
                    <th className="px-3 py-2.5 text-right">จำนวนเงิน</th>
                    <th className="px-3 py-2.5">กองทุน</th>
                    <th className="px-3 py-2.5 text-center">สถานะ</th>
                    {canEdit && <th className="px-4 py-2.5 text-right">จัดการ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {feePlans.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 6 : 5}
                        className="px-4 py-6 text-center text-slate-300"
                      >
                        ยังไม่มีแผนค่าบำรุงในสมาคมนี้
                      </td>
                    </tr>
                  ) : (
                    feePlans.map((p) => (
                      <tr key={p.id} className={p.is_active ? '' : 'opacity-60'}>
                        <td className="px-4 py-2.5 font-semibold text-white">{p.name_th}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-200">
                          {p.member_type || 'ทุกประเภท'} • {p.billing_cycle}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-200">
                          {formatBaht(p.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-200">
                          {p.fund_type_id
                            ? fundById.get(p.fund_type_id)?.name_th ?? '-'
                            : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px]">
                          {p.is_active ? (
                            <span className="text-emerald-200">เปิดใช้</span>
                          ) : (
                            <span className="text-slate-400">ปิด</span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditPlan(p)}
                                className="rounded-lg border border-cyan-400/50 bg-[#0a1128] px-2 py-1 text-xs text-cyan-100"
                              >
                                แก้ไข
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() =>
                                  startTransition(async () => {
                                    const res = await toggleFeePlanActiveAction({
                                      slug,
                                      id: p.id,
                                      isActive: !p.is_active,
                                    });
                                    handleActionResult(res);
                                  })
                                }
                                className="rounded-lg border border-white/25 bg-[#0a1128] px-2 py-1 text-xs text-slate-100"
                              >
                                {p.is_active ? 'ปิด' : 'เปิด'}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2C: fee_schedules แยกตามปี พ.ศ. */}
          <section className="overflow-hidden rounded-2xl border border-amber-400/45 bg-[#002B49] shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#092b31] px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-white">
                  ตารางอัตราค่าธรรมเนียมแยกปี พ.ศ. (assoc.fee_schedules)
                </h2>
                <p className="text-xs text-slate-200">
                  ปรับอัตราปีใหม่ได้โดยไม่กระทบประวัติการชำระในปีก่อนหน้า
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-200">ดูปี พ.ศ.:</span>
                <select
                  value={schedFilterYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setSchedFilterYear(y);
                    setSchedYear(y);
                    setCopyFromYear(y - 1);
                  }}
                  className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 font-mono text-white [color-scheme:dark]"
                >
                  {availableScheduleYears.map((y) => (
                    <option key={y} value={y} style={optStyle}>
                      {y}
                    </option>
                  ))}
                </select>
                {canEdit && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await copyFeeSchedulesYearAction({
                          slug,
                          fromYearBe: copyFromYear,
                          toYearBe: schedFilterYear,
                        });
                        handleActionResult(res);
                      })
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-[#0a1128] px-3 font-semibold text-cyan-100 hover:border-cyan-300"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    คัดลอกจากปี {copyFromYear} → {schedFilterYear}
                  </button>
                )}
              </div>
            </div>

            {canEdit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFeedback(null);
                  startTransition(async () => {
                    const res = await saveFeeScheduleAction({
                      slug,
                      id: schedEditId,
                      fiscalYearBe: schedYear,
                      itemCode: schedCode,
                      itemLabelTh: schedLabel,
                      amount: schedAmount,
                      isOncePerMember: schedOnce,
                      categoryId: schedCategoryId || null,
                      bankAccountId: schedBankId || null,
                      sortOrder: Number(schedSort) || 0,
                      isActive: schedActive,
                    });
                    handleActionResult(res, () => {
                      setSchedFilterYear(schedYear);
                      resetSchedForm();
                    });
                  });
                }}
                className="grid gap-3 border-b border-white/15 bg-[#0a1128]/45 p-5 md:grid-cols-12"
              >
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">ปี พ.ศ. *</label>
                  <input
                    required
                    type="number"
                    min="2500"
                    max="2650"
                    value={schedYear}
                    onChange={(e) => setSchedYear(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">รหัสรายการ *</label>
                  <input
                    required
                    value={schedCode}
                    onChange={(e) => setSchedCode(e.target.value.toUpperCase())}
                    placeholder="ANNUAL_DUES"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">ชื่อรายการ *</label>
                  <input
                    required
                    value={schedLabel}
                    onChange={(e) => setSchedLabel(e.target.value)}
                    placeholder="ค่าบำรุงสมาชิกประจำปี"
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">อัตรา (บาท) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    value={schedAmount}
                    onChange={(e) => setSchedAmount(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">ลำดับ</label>
                  <input
                    type="number"
                    value={schedSort}
                    onChange={(e) => setSchedSort(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">หมวดรายรับ (ถ้ามี)</label>
                  <select
                    value={schedCategoryId}
                    onChange={(e) => setSchedCategoryId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — ไม่ระบุ —
                    </option>
                    {incomeCategories.map((c) => (
                      <option key={c.id} value={c.id} style={optStyle}>
                        [{c.code}] {c.name_th}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">
                    บัญชีรับเงินแนะนำ (ถ้ามี)
                  </label>
                  <select
                    value={schedBankId}
                    onChange={(e) => setSchedBankId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — ไม่ระบุ —
                    </option>
                    {publicBankAccounts.map((p) => (
                      <option key={p.id} value={p.id} style={optStyle}>
                        [{p.account_code}] {p.account_label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4 md:pt-5">
                  <div className="flex flex-wrap gap-3 text-xs text-slate-200">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={schedOnce}
                        onChange={(e) => setSchedOnce(e.target.checked)}
                        className="h-4 w-4 accent-[#facc15]"
                      />
                      เก็บครั้งเดียว
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={schedActive}
                        onChange={(e) => setSchedActive(e.target.checked)}
                        className="h-4 w-4 accent-[#34d399]"
                      />
                      เปิดใช้
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    {schedEditId && (
                      <button
                        type="button"
                        onClick={resetSchedForm}
                        className="rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs text-white"
                      >
                        ยกเลิก
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {schedEditId ? 'บันทึก' : 'เพิ่ม'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                <thead className="border-b border-white/15 bg-[#0a1128]/70 text-xs text-amber-200">
                  <tr>
                    <th className="px-4 py-2.5">รหัส</th>
                    <th className="px-3 py-2.5">ชื่อรายการ</th>
                    <th className="px-3 py-2.5 text-right">อัตรา (บาท)</th>
                    <th className="px-3 py-2.5 text-center">รูปแบบ</th>
                    <th className="px-3 py-2.5 text-center">สถานะ</th>
                    {canEdit && <th className="px-4 py-2.5 text-right">จัดการ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredSchedules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 6 : 5}
                        className="px-4 py-6 text-center text-slate-300"
                      >
                        ยังไม่มีอัตราค่าธรรมเนียมในปี พ.ศ. {schedFilterYear}
                      </td>
                    </tr>
                  ) : (
                    filteredSchedules.map((r) => (
                      <tr key={r.id} className={r.is_active ? '' : 'opacity-60'}>
                        <td className="px-4 py-2.5 font-mono text-xs text-cyan-200">
                          {r.item_code}
                        </td>
                        <td className="px-3 py-2.5 text-white">{r.item_label_th}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-200">
                          {formatBaht(r.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-center text-xs text-slate-200">
                          {r.is_once_per_member ? 'ครั้งเดียว/คน' : 'ประจำปี'}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[11px]">
                          {r.is_active ? (
                            <span className="text-emerald-200">เปิดใช้</span>
                          ) : (
                            <span className="text-slate-400">ปิด</span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditSched(r)}
                                className="rounded-lg border border-cyan-400/50 bg-[#0a1128] px-2 py-1 text-xs text-cyan-100"
                              >
                                แก้ไข
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() =>
                                  startTransition(async () => {
                                    const res = await toggleFeeScheduleActiveAction({
                                      slug,
                                      id: r.id,
                                      isActive: !r.is_active,
                                    });
                                    handleActionResult(res);
                                  })
                                }
                                className="rounded-lg border border-white/25 bg-[#0a1128] px-2 py-1 text-xs text-slate-100"
                              >
                                {r.is_active ? 'ปิด' : 'เปิด'}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* =========================================
       * TAB 3: ยอดยกมาตั้งต้น (Day-0 Opening Balance)
       * ========================================= */}
      {activeTab === 'opening' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-amber-400/50 bg-[#002B49] p-5 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
                  <Scale className="h-5 w-5 text-[#facc15]" />
                  ยอดยกมาตั้งต้น ณ วันเริ่มใช้ระบบ (Day-0 Opening Balance)
                </h2>
                <p className="text-xs text-slate-200">
                  สมการกระทบยอด: เงินสด + รวมเงินฝากทุกบัญชีธนาคาร + ลูกหนี้เงินยืมคงค้าง = รวมยอดทุกกองทุน (ผลต่างต้องเป็น{' '}
                  <strong className="text-emerald-200">0.00</strong> จึงจะกดยืนยันปิดงวดได้)
                </p>
              </div>
              {openingReport && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    openingLocked
                      ? 'border-emerald-400/70 bg-emerald-950 text-emerald-100'
                      : 'border-amber-400/70 bg-amber-950 text-amber-100'
                  }`}
                >
                  {openingLocked ? (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      ยืนยันแล้ว (POSTED)
                    </>
                  ) : (
                    <>
                      <Edit3 className="h-3.5 w-3.5" />
                      ฉบับร่าง (DRAFT)
                    </>
                  )}
                </span>
              )}
            </div>

            {/* แถบสมการสรุปยอดแบบเรียลไทม์ */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
              <div className="rounded-xl border border-white/15 bg-[#0a1128] p-3">
                <div className="text-[11px] text-slate-300">เงินสดในมือ</div>
                <div className="mt-0.5 font-mono text-base font-bold text-white">
                  {formatBaht(recon.cash)}
                </div>
              </div>
              <div className="rounded-xl border border-cyan-400/40 bg-[#0a1128] p-3">
                <div className="text-[11px] text-cyan-200">รวมเงินฝากธนาคาร</div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#38bdf8]">
                  {formatBaht(recon.bank)}
                </div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#0a1128] p-3">
                <div className="text-[11px] text-slate-300">รวมที่เก็บเงินจริง (+ เงินยืม)</div>
                <div className="mt-0.5 font-mono text-base font-bold text-white">
                  {formatBaht(recon.actualTotal)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-400/40 bg-[#0a1128] p-3">
                <div className="text-[11px] text-emerald-200">รวมยอดทุกกองทุน</div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#34d399]">
                  {formatBaht(recon.fundTotal)}
                </div>
              </div>
              <div
                className={`col-span-2 rounded-xl border p-3 lg:col-span-1 ${
                  recon.isBalanced
                    ? 'border-emerald-400/70 bg-emerald-950/90'
                    : 'border-amber-400/80 bg-amber-950/90'
                }`}
              >
                <div className="text-[11px] text-slate-100">ผลต่างกระทบยอด (Diff)</div>
                <div
                  className={`mt-0.5 font-mono text-base font-bold ${
                    recon.isBalanced ? 'text-[#34d399]' : 'text-[#facc15]'
                  }`}
                >
                  {formatBaht(recon.diff)}
                </div>
              </div>
            </div>

            {/* วันที่ยอดยกมา / ลูกหนี้เงินยืม / หมายเหตุ */}
            <div className="mt-4 grid gap-3 md:grid-cols-12">
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs text-slate-200">
                  ณ วันที่ยอดยกมา (ค.ศ.) *
                </label>
                <input
                  type="date"
                  disabled={!canEdit || openingLocked}
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className={inputCls}
                />
                <span className="mt-0.5 block text-[11px] text-cyan-200">
                  ปีบัญชี พ.ศ. {calcFiscalYearBE(openDate, policy.fiscal_year_start_month || 1)}
                </span>
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs text-slate-200">
                  ลูกหนี้สัญญายืมเงินคงค้าง (บาท)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEdit || openingLocked}
                  value={openLoan}
                  onChange={(e) => setOpenLoan(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="md:col-span-6">
                <label className="mb-1 block text-xs text-slate-200">หมายเหตุ / อ้างอิงงบ</label>
                <input
                  disabled={!canEdit || openingLocked}
                  value={openNote}
                  onChange={(e) => setOpenNote(e.target.value)}
                  placeholder="เช่น ยอดยกมาจากรายงานเงินคงเหลือสิ้นปี 2569"
                  className={inputCls}
                />
              </div>
            </div>

            {/* ตาราง 2 ฝั่ง: แหล่งถือเงินจริง vs กองทุน */}
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {/* ซ้าย: เงินสด + ธนาคาร */}
              <div className="rounded-xl border border-cyan-400/35 bg-[#0a1128]/70 p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-cyan-200">
                  <Wallet className="h-4 w-4" />
                  ฝั่งที่ 1: แหล่งถือเงินจริง (เงินสด & ธนาคาร)
                </h3>
                <div className="space-y-2.5">
                  {displayedAccountsForOpening.map((row) => {
                    const key = row.id ?? 'CASH';
                    const draft = accDrafts[key] ?? { amount: '0', passbook: '', note: '' };
                    return (
                      <div
                        key={key}
                        className="space-y-1.5 rounded-lg border border-white/15 bg-[#002B49]/70 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-white">{row.label}</div>
                            <div className="font-mono text-[10px] text-slate-300">{row.sub}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-300">ยอดยกมา (บาท)</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={!canEdit || openingLocked}
                              value={draft.amount}
                              onChange={(e) =>
                                setAccDrafts((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, amount: e.target.value },
                                }))
                              }
                              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 font-mono text-xs text-white disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-300">
                              ยอดสมุดคู่ฝาก/นับจริง (ไม่บังคับ)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={!canEdit || openingLocked}
                              value={draft.passbook}
                              onChange={(e) =>
                                setAccDrafts((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, passbook: e.target.value },
                                }))
                              }
                              placeholder="เทียบ Statement"
                              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 font-mono text-xs text-white disabled:opacity-60"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ขวา: กองทุน */}
              <div className="rounded-xl border border-emerald-400/35 bg-[#0a1128]/70 p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-emerald-200">
                  <Coins className="h-4 w-4" />
                  ฝั่งที่ 2: ยอดยกมาแยกตามกองทุน
                </h3>
                {displayedFundsForOpening.length === 0 ? (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-950/70 p-4 text-xs text-amber-100">
                    ยังไม่มีกองทุนที่เปิดใช้งานในสมาคมนี้ กรุณาไปสร้างกองทุนที่หน้า{' '}
                    <Link
                      href={`/smartassociation/${encodeURIComponent(slug)}/finance/categories`}
                      className="font-bold underline"
                    >
                      กองทุน & หมวดรับ–จ่าย
                    </Link>{' '}
                    ก่อนครับ
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {displayedFundsForOpening.map((f) => {
                      const draft = fundDrafts[f.id] ?? { amount: '0', note: '' };
                      return (
                        <div
                          key={f.id}
                          className="space-y-1.5 rounded-lg border border-white/15 bg-[#002B49]/70 p-2.5"
                        >
                          <div className="text-xs font-semibold text-white">
                            [{f.code}] {f.name_th}
                            {f.is_restricted && (
                              <span className="ml-1.5 rounded border border-amber-400/60 px-1.5 py-0.5 text-[10px] text-amber-200">
                                เฉพาะกิจ
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-slate-300">ยอดยกมา (บาท)</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={!canEdit || openingLocked}
                                value={draft.amount}
                                onChange={(e) =>
                                  setFundDrafts((prev) => ({
                                    ...prev,
                                    [f.id]: { ...draft, amount: e.target.value },
                                  }))
                                }
                                className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 font-mono text-xs text-white disabled:opacity-60"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-300">หมายเหตุ</label>
                              <input
                                disabled={!canEdit || openingLocked}
                                value={draft.note}
                                onChange={(e) =>
                                  setFundDrafts((prev) => ({
                                    ...prev,
                                    [f.id]: { ...draft, note: e.target.value },
                                  }))
                                }
                                className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white disabled:opacity-60"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ปุ่มบันทึก / ยืนยัน / ยกเลิก */}
            {canEdit && (
              <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
                {openingLocked && openingReport ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setCancelReason('');
                      setCancelModalOpen(true);
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-950 px-4 text-xs font-bold text-amber-100 hover:bg-amber-900"
                  >
                    <Ban className="h-4 w-4" />
                    ยกเลิกยอดยกมาใบนี้เพื่อกรอกใหม่
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => submitOpening('DRAFT')}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-400/60 bg-[#0a1128] px-4 text-xs font-bold text-cyan-100 hover:border-cyan-300 disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" />
                      บันทึกฉบับร่าง (DRAFT)
                    </button>
                    <button
                      type="button"
                      disabled={isPending || !recon.isBalanced || displayedFundsForOpening.length === 0}
                      onClick={() => setConfirmPostOpen(true)}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      ยืนยันและล็อกยอดยกมา (POSTED)
                    </button>
                  </>
                )}
              </div>
            )}
          </section>

          {/* ประวัติยอดยกมาที่เคยยกเลิก */}
          {cancelledOpenings.length > 0 && (
            <section className="rounded-2xl border border-white/15 bg-[#002B49] p-4">
              <h3 className="mb-2 text-xs font-bold text-slate-200">
                ประวัติยอดยกมาที่ถูกยกเลิก (Audit Trail)
              </h3>
              <ul className="space-y-1 text-xs text-slate-300">
                {cancelledOpenings.map((c) => (
                  <li key={c.id}>
                    วันที่ {formatThaiShortDate(c.report_date)} (ปี {c.fiscal_year_be}) •{' '}
                    {formatBaht(c.total_balance)} บาท — เหตุผล: {c.cancel_reason || '-'}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Modal ยืนยันปิดงวด POSTED */}
      {confirmPostOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmPostOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#facc15] bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-[#facc15]">
              <Lock className="h-5 w-5" />
              ยืนยันล็อกยอดยกมาตั้งต้น (Day-0)
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              ณ วันที่ <strong>{formatThaiShortDate(openDate)}</strong> ยอดรวมสมดุลทั้งสองฝั่งเท่ากับ{' '}
              <strong className="font-mono text-emerald-200">
                {formatBaht(recon.actualTotal)} บาท
              </strong>{' '}
              (ผลต่าง 0.00) เมื่อกดยืนยันแล้วจะเปลี่ยนสถานะเป็น <strong>POSTED</strong>{' '}
              และแก้ไขตัวเลขโดยตรงไม่ได้ (ต้องยกเลิกพร้อมระบุเหตุผลเพื่อออกชุดใหม่)
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPostOpen(false)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                กลับไปตรวจสอบ
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => submitOpening('POST')}
                className="rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
              >
                {isPending ? 'กำลังบันทึก...' : 'ยืนยันล็อกยอดยกมา'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal ยกเลิกยอดยกมา */}
      {cancelModalOpen && openingReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setCancelModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-amber-200">
              <Ban className="h-5 w-5" />
              ยกเลิกยอดยกมาตั้งต้น (Day-0)
            </h3>
            <p className="text-xs text-slate-200">
              กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร ระบบจะเก็บใบเดิมไว้ในประวัติ Audit Trail
              แล้วเปิดให้กรอกยอดยกมาชุดใหม่
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="เช่น ปรับยอดสมุดบัญชีธนาคารกรุงไทยให้ตรง Statement"
              className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending || cancelReason.trim().length < 2}
                onClick={() =>
                  startTransition(async () => {
                    const res = await cancelOpeningBalanceAction({
                      slug,
                      reportId: openingReport.id,
                      cancelReason,
                    });
                    setCancelModalOpen(false);
                    handleActionResult(res);
                  })
                }
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
              >
                ยืนยันยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}