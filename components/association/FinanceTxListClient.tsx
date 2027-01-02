// components/association/FinanceTxListClient.tsx
'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatBaht,
  formatThaiShortDate,
  fromSatang,
  toSatang,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  cancelTransactionAction,
  deleteDraftTransactionAction,
  postDraftTransactionAction,
} from '@/lib/association/finance-tx-actions';
import {
  escapeCsvCell,
  PAYMENT_METHOD_LABELS,
  TX_MODE_META,
  TX_MODE_VALUES,
  type TxListItemDTO,
  type TxMode,
  type TxStatus,
} from '@/lib/association/finance-tx-types';

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canEdit: boolean;
  defaultFiscalYearBe: number;
  funds: FundTypeOption[];
  categories: FinanceCategoryOption[];
  bankAccounts: BankAccountRow[];
  initialItems: TxListItemDTO[];
}

const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

export function FinanceTxListClient({
  slug,
  associationName,
  currentRole,
  canEdit,
  defaultFiscalYearBe,
  funds,
  categories,
  bankAccounts,
  initialItems,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // ตัวกรอง
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<'ALL' | string>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | TxMode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TxStatus>('ALL');
  const [fundFilter, setFundFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Feedback & Modals
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    warning?: string;
  } | null>(null);
  const [detailItem, setDetailItem] = useState<TxListItemDTO | null>(null);
  const [confirmPost, setConfirmPost] = useState<TxListItemDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<TxListItemDTO | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TxListItemDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!detailItem && !confirmPost && !confirmDelete && !cancelTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailItem(null);
        setConfirmPost(null);
        setConfirmDelete(null);
        setCancelTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailItem, confirmPost, confirmDelete, cancelTarget]);

  const fundById = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const bankById = useMemo(() => new Map(bankAccounts.map((b) => [b.id, b])), [bankAccounts]);

  const yearOptions = useMemo(() => {
    const s = new Set<number>([defaultFiscalYearBe]);
    for (const item of initialItems) s.add(item.fiscal_year_be);
    return Array.from(s).sort((a, b) => b - a);
  }, [initialItems, defaultFiscalYearBe]);

  function accountName(id: string | null): string {
    if (!id) return 'เงินสดในมือ';
    const b = bankById.get(id);
    return b ? `${b.bank_code} • ${b.account_no}` : 'บัญชีธนาคาร';
  }

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (yearFilter !== 'ALL' && String(item.fiscal_year_be) !== yearFilter) return false;
      if (modeFilter !== 'ALL' && item.tx_mode !== modeFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (
        fundFilter !== 'ALL' &&
        item.fund_type_id !== fundFilter &&
        item.counter_fund_type_id !== fundFilter
      ) {
        return false;
      }
      if (accountFilter !== 'ALL') {
        if (accountFilter === 'CASH') {
          const involvesCash =
            item.bank_account_id === null ||
            (item.tx_type === 'TRANSFER' && item.counter_account_id === null);
          if (!involvesCash) return false;
        } else {
          const matchesBank =
            item.bank_account_id === accountFilter ||
            item.counter_account_id === accountFilter;
          if (!matchesBank) return false;
        }
      }
      if (dateFrom && item.tx_date < dateFrom) return false;
      if (dateTo && item.tx_date > dateTo) return false;
      if (!q) return true;
      return `${item.tx_no ?? ''} ${item.receipt_no ?? ''} ${item.description} ${item.payee_or_payer ?? ''} ${item.reference_no ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    initialItems,
    search,
    yearFilter,
    modeFilter,
    statusFilter,
    fundFilter,
    accountFilter,
    dateFrom,
    dateTo,
  ]);

  // คำนวณ KPI แบบจำนวนเต็มสตางค์เฉพาะรายการ POSTED ตามตัวกรอง
  const kpi = useMemo(() => {
    let incomeSatang = 0;
    let expenseSatang = 0;
    let transferSatang = 0;
    let draftCount = 0;
    let cancelledCount = 0;

    for (const item of filteredItems) {
      if (item.status === 'DRAFT') {
        draftCount += 1;
        continue;
      }
      if (item.status === 'CANCELLED') {
        cancelledCount += 1;
        continue;
      }
      const s = toSatang(item.amount);
      if (item.tx_type === 'INCOME') incomeSatang += s;
      else if (item.tx_type === 'EXPENSE') expenseSatang += s;
      else if (item.tx_type === 'TRANSFER') transferSatang += s;
    }

    return {
      income: fromSatang(incomeSatang),
      expense: fromSatang(expenseSatang),
      net: fromSatang(incomeSatang - expenseSatang),
      transfer: fromSatang(transferSatang),
      draftCount,
      cancelledCount,
    };
  }, [filteredItems]);

  function exportCsv() {
    const headers = [
      'วันที่',
      'ปีบัญชี พ.ศ.',
      'เลขที่รายการ',
      'เลขที่ใบเสร็จ',
      'ประเภท',
      'สถานะ',
      'กองทุน',
      'กองทุนปลายทาง',
      'บัญชี/ต้นทาง',
      'ปลายทาง',
      'หมวดหมู่',
      'รายละเอียด',
      'ผู้รับ/ผู้จ่าย',
      'ช่องทาง',
      'จำนวนเงิน (บาท)',
      'เลขอ้างอิง',
      'เหตุผลยกเลิก',
    ];
    const rows = filteredItems.map((item) => {
      const f = fundById.get(item.fund_type_id);
      const cf = item.counter_fund_type_id ? fundById.get(item.counter_fund_type_id) : null;
      const cat = item.finance_category_id ? catById.get(item.finance_category_id) : null;
      return [
        item.tx_date,
        item.fiscal_year_be,
        item.tx_no ?? '',
        item.receipt_no ?? '',
        TX_MODE_META[item.tx_mode].shortTh,
        item.status,
        f ? f.name_th : '',
        cf ? cf.name_th : '',
        accountName(item.bank_account_id),
        item.tx_type === 'TRANSFER' ? accountName(item.counter_account_id) : '',
        cat ? cat.name_th : '',
        item.description,
        item.payee_or_payer ?? '',
        item.payment_method ? PAYMENT_METHOD_LABELS[item.payment_method] ?? item.payment_method : '',
        item.amount.toFixed(2),
        item.reference_no ?? '',
        item.cancel_reason ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transactions-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleActionDone(res: {
    ok: boolean;
    message?: string;
    warning?: string;
    error?: string;
  }) {
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'ดำเนินการไม่สำเร็จ' });
      return;
    }
    setFeedback({
      ok: true,
      text: res.message ?? 'ดำเนินการเรียบร้อยแล้ว',
      warning: res.warning,
    });
    router.refresh();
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
              <FileText className="h-6 w-6 shrink-0 text-[#facc15]" />
              ทะเบียนรายการรับ–จ่าย ฝาก–ถอน & โอนเงิน
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Financial Transactions — ค้นหา ตรวจสอบ ลงบัญชีจริง และยกเลิกเอกสารตาม Audit Trail
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {canEdit && (
              <Link
                href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions/new`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 font-bold text-[#0a1128] shadow hover:bg-amber-300"
              >
                <Plus className="h-4 w-4" />
                บันทึกรายการใหม่
              </Link>
            )}
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-[#0d3b43] px-3 py-2 font-semibold text-emerald-100 hover:bg-[#114c56] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/settings`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ตั้งค่าการเงิน
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-white hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              แดชบอร์ด
            </Link>
          </div>
        </div>
      </header>

      {/* KPI */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-emerald-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-emerald-100">รายรับรวม (POSTED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#34d399]">
            +{formatBaht(kpi.income)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-amber-100">รายจ่ายรวม (POSTED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#facc15]">
            −{formatBaht(kpi.expense)}
          </div>
        </div>
        <div className="rounded-xl border border-cyan-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-cyan-100">รับ–จ่ายสุทธิ</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#38bdf8]">
            {formatBaht(kpi.net)}
          </div>
        </div>
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-slate-200">ฝาก/ถอน/โอนภายใน</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {formatBaht(kpi.transfer)}
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-white/20 bg-[#0d3b43] p-3.5 lg:col-span-1">
          <div className="text-[11px] text-slate-200">ฉบับร่าง / ยกเลิก</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {kpi.draftCount} / {kpi.cancelledCount}
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
              : 'border-amber-400/70 bg-amber-950/90 text-amber-100'
          }`}
        >
          <div className="space-y-1">
            <p className="font-semibold">{feedback.text}</p>
            {feedback.warning && <p className="text-xs text-amber-200">{feedback.warning}</p>}
          </div>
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

      {/* Filter Bar */}
      <section className="rounded-2xl border border-white/15 bg-[#002B49] p-4 shadow-lg">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ รายละเอียด ชื่อผู้รับ–จ่าย..."
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-1"
          >
            <option value="ALL" style={optStyle}>
              ทุกปี พ.ศ.
            </option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)} style={optStyle}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'ALL' | TxMode)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกประเภท
            </option>
            {TX_MODE_VALUES.map((m) => (
              <option key={m} value={m} style={optStyle}>
                {TX_MODE_META[m].shortTh}
              </option>
            ))}
          </select>

          <select
            value={fundFilter}
            onChange={(e) => setFundFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกกองทุน
            </option>
            {funds.map((f) => (
              <option key={f.id} value={f.id} style={optStyle}>
                [{f.code}] {f.name_th}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              เงินสด & ทุกบัญชี
            </option>
            <option value="CASH" style={optStyle}>
              เฉพาะเงินสดในมือ
            </option>
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id} style={optStyle}>
                {b.bank_code} • {b.account_no}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TxStatus)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกสถานะ
            </option>
            <option value="POSTED" style={optStyle}>
              POSTED (ลงบัญชีแล้ว)
            </option>
            <option value="DRAFT" style={optStyle}>
              DRAFT (ฉบับร่าง)
            </option>
            <option value="CANCELLED" style={optStyle}>
              CANCELLED (ยกเลิก)
            </option>
          </select>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-200">
          <span>ช่วงวันที่:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 rounded-lg border border-white/25 bg-[#0a1128] px-2 text-xs text-white [color-scheme:dark]"
          />
          <span>ถึง</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 rounded-lg border border-white/25 bg-[#0a1128] px-2 text-xs text-white [color-scheme:dark]"
          />
          {(dateFrom || dateTo || search || modeFilter !== 'ALL' || statusFilter !== 'ALL' || fundFilter !== 'ALL' || accountFilter !== 'ALL' || yearFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setYearFilter('ALL');
                setModeFilter('ALL');
                setStatusFilter('ALL');
                setFundFilter('ALL');
                setAccountFilter('ALL');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-cyan-200 underline hover:text-white"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          )}
          <span className="ml-auto text-slate-300">
            แสดง {filteredItems.length} จาก {initialItems.length} รายการ
          </span>
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49] shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
            <thead className="border-b border-white/15 bg-[#092b31] text-xs text-amber-200">
              <tr>
                <th className="px-3.5 py-3">วันที่ / เลขที่</th>
                <th className="px-3 py-3">ประเภท</th>
                <th className="px-3 py-3">รายละเอียด / ผู้รับ–จ่าย</th>
                <th className="px-3 py-3">กองทุน & บัญชี</th>
                <th className="px-3 py-3 text-right">จำนวนเงิน (฿)</th>
                <th className="px-3 py-3 text-center">สถานะ</th>
                <th className="px-3.5 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-300">
                    ไม่พบรายการที่ตรงกับตัวกรอง
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const meta = TX_MODE_META[item.tx_mode];
                  const fund = fundById.get(item.fund_type_id);
                  const counterFund = item.counter_fund_type_id
                    ? fundById.get(item.counter_fund_type_id)
                    : null;
                  const amtClass =
                    item.status === 'CANCELLED'
                      ? 'text-slate-400 line-through'
                      : item.tx_type === 'INCOME' ||
                        (item.tx_type === 'ADJUSTMENT' && item.adjustment_direction === 'IN')
                      ? 'text-[#34d399]'
                      : item.tx_type === 'EXPENSE' ||
                        (item.tx_type === 'ADJUSTMENT' && item.adjustment_direction === 'OUT')
                      ? 'text-[#facc15]'
                      : 'text-cyan-200';

                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-white/5 ${
                        item.status === 'CANCELLED' ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-3.5 py-3 align-top">
                        <div className="whitespace-nowrap text-xs text-slate-200">
                          {formatThaiShortDate(item.tx_date)}
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-semibold text-amber-200">
                          {item.tx_no || 'ยังไม่ลงเลข'}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.shortTh}
                          {item.tx_type === 'ADJUSTMENT' && item.adjustment_direction
                            ? ` (${item.adjustment_direction === 'IN' ? '+' : '−'})`
                            : ''}
                        </span>
                      </td>

                      <td className="max-w-[260px] px-3 py-3 align-top">
                        <div className="line-clamp-2 text-xs font-semibold text-white">
                          {item.description}
                        </div>
                        {item.payee_or_payer && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-300">
                            {item.payee_or_payer}
                          </div>
                        )}
                        {item.status === 'CANCELLED' && item.cancel_reason && (
                          <div className="mt-0.5 text-[11px] text-amber-200">
                            ยกเลิก: {item.cancel_reason}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top text-[11px] text-slate-200">
                        <div>
                          {fund ? `[${fund.code}] ${fund.name_th}` : '-'}
                          {counterFund ? ` → [${counterFund.code}]` : ''}
                        </div>
                        <div className="mt-0.5 font-mono text-cyan-100">
                          {accountName(item.bank_account_id)}
                          {item.tx_type === 'TRANSFER'
                            ? ` → ${accountName(item.counter_account_id)}`
                            : ''}
                        </div>
                      </td>

                      <td
                        className={`whitespace-nowrap px-3 py-3 text-right align-top font-mono text-sm font-bold ${amtClass}`}
                      >
                        {item.tx_type === 'INCOME' ||
                        (item.tx_type === 'ADJUSTMENT' && item.adjustment_direction === 'IN')
                          ? '+'
                          : item.tx_type === 'EXPENSE' ||
                            (item.tx_type === 'ADJUSTMENT' && item.adjustment_direction === 'OUT')
                          ? '−'
                          : ''}
                        {formatBaht(item.amount)}
                      </td>

                      <td className="px-3 py-3 text-center align-top">
                        {item.status === 'POSTED' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            POSTED
                          </span>
                        )}
                        {item.status === 'DRAFT' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            <Edit3 className="h-3 w-3" />
                            DRAFT
                          </span>
                        )}
                        {item.status === 'CANCELLED' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-400/40 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            <Ban className="h-3 w-3" />
                            CANCELLED
                          </span>
                        )}
                      </td>

                      <td className="px-3.5 py-3 text-right align-top">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="rounded-lg border border-white/25 bg-[#0a1128] p-1.5 text-slate-100 hover:border-cyan-300"
                            title="ดูรายละเอียด"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {canEdit && item.status === 'DRAFT' && (
                            <>
                              <Link
                                href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions/new?edit=${item.id}`}
                                className="rounded-lg border border-cyan-400/50 bg-[#0a1128] p-1.5 text-cyan-200 hover:border-cyan-300"
                                title="แก้ไขฉบับร่าง"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => setConfirmPost(item)}
                                className="rounded-lg bg-[#facc15] px-2 py-1 text-[11px] font-bold text-[#0a1128] hover:bg-amber-300"
                                title="ลงบัญชีจริง"
                              >
                                POST
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(item)}
                                className="rounded-lg border border-amber-400/50 bg-amber-950 p-1.5 text-amber-200 hover:bg-amber-900"
                                title="ลบฉบับร่าง"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}

                          {canEdit && item.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReason('');
                                setCancelTarget(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950 px-2 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900"
                              title="ยกเลิกรายการ"
                            >
                              <Ban className="h-3 w-3" />
                              ยกเลิก
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detail Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-[#38bdf8]/70 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {TX_MODE_META[detailItem.tx_mode].labelTh}
                </h3>
                <p className="font-mono text-xs text-amber-200">
                  {detailItem.tx_no || 'DRAFT (ยังไม่มีเลขที่)'} •{' '}
                  {formatThaiShortDate(detailItem.tx_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded-lg border border-white/25 p-1 hover:border-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">จำนวนเงิน</span>
                <span className="font-mono text-base font-bold text-emerald-200">
                  {formatBaht(detailItem.amount)} บาท
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">สถานะ</span>
                <span className="font-bold text-white">{detailItem.status}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">กองทุน</span>
                <span>{fundById.get(detailItem.fund_type_id)?.name_th ?? '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">บัญชี</span>
                <span className="font-mono">
                  {accountName(detailItem.bank_account_id)}
                  {detailItem.tx_type === 'TRANSFER'
                    ? ` → ${accountName(detailItem.counter_account_id)}`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">ผู้รับ / ผู้จ่าย</span>
                <span>{detailItem.payee_or_payer || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-300">เลขอ้างอิง</span>
                <span className="font-mono">{detailItem.reference_no || '-'}</span>
              </div>
              {detailItem.receipt_no && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-300">ใบเสร็จรับเงิน</span>
                  <span className="font-mono text-emerald-200">
                    {detailItem.receipt_no} ({detailItem.receipt_status || '-'})
                  </span>
                </div>
              )}
              <div className="rounded-lg border border-white/15 bg-[#0a1128] p-3 text-slate-100">
                {detailItem.description}
              </div>
              {detailItem.cancel_reason && (
                <div className="rounded-lg border border-amber-400/60 bg-amber-950/80 p-3 text-amber-100">
                  <strong>เหตุผลที่ยกเลิก:</strong> {detailItem.cancel_reason}
                </div>
              )}
              {detailItem.attachment_url && (
                <div className="space-y-2 pt-2">
                  <img
                    src={detailItem.attachment_url}
                    alt="หลักฐานแนบ"
                    className="max-h-56 rounded-lg border border-white/20 object-contain"
                  />
                  <a
                    href={detailItem.attachment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-200 underline"
                  >
                    เปิดภาพต้นฉบับ <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Post Modal */}
      {confirmPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmPost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#facc15] bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-[#facc15]">
              <Lock className="h-5 w-5" />
              ยืนยันลงบัญชีจริง (POSTED)
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              ลงบัญชีรายการ <strong>{confirmPost.description}</strong> ยอด{' '}
              <strong className="font-mono text-emerald-200">
                {formatBaht(confirmPost.amount)} บาท
              </strong>{' '}
              และออกเลขที่เอกสารอัตโนมัติใช่หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPost(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await postDraftTransactionAction({
                      slug,
                      txId: confirmPost.id,
                    });
                    setConfirmPost(null);
                    handleActionDone(res);
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                {isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                ยืนยัน POST
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Draft Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-amber-200">
              <Trash2 className="h-5 w-5" />
              ยืนยันลบรายการฉบับร่าง (DRAFT)
            </h3>
            <p className="text-xs text-slate-200">
              ต้องการลบฉบับร่าง <strong>{confirmDelete.description}</strong> ยอด{' '}
              <strong className="font-mono">{formatBaht(confirmDelete.amount)} บาท</strong>{' '}
              หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await deleteDraftTransactionAction({
                      slug,
                      txId: confirmDelete.id,
                    });
                    setConfirmDelete(null);
                    handleActionDone(res);
                  })
                }
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                ยืนยันลบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Posted Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setCancelTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-amber-200">
              <Ban className="h-5 w-5" />
              ยกเลิกรายการ ({cancelTarget.tx_no || 'ไม่มีเลขที่'})
            </h3>
            <p className="text-xs text-slate-200">
              ระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร ระบบจะเก็บเลขที่และรายการเดิมไว้เป็น Audit Trail
              (หากมีใบเสร็จรับเงินผูกอยู่จะถูกยกเลิกพร้อมกัน)
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="เช่น กรอกจำนวนเงินผิด ยกเลิกเพื่อออกใบใหม่"
              className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending || cancelReason.trim().length < 2}
                onClick={() =>
                  startTransition(async () => {
                    const res = await cancelTransactionAction({
                      slug,
                      txId: cancelTarget.id,
                      cancelReason,
                    });
                    setCancelTarget(null);
                    handleActionDone(res);
                  })
                }
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0a1128] disabled:opacity-50"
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