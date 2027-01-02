// components/association/FinanceReceiptsClient.tsx
'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Lock,
  Plus,
  Printer,
  Receipt,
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
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  cancelReceiptAction,
  deleteDraftReceiptAction,
  postDraftReceiptAction,
} from '@/lib/association/finance-receipt-actions';
import {
  RECEIPT_SOURCE_LABELS,
  type ReceiptListItemDTO,
} from '@/lib/association/finance-receipt-types';
import {
  escapeCsvCell,
  PAYMENT_METHOD_LABELS,
  RECEIPT_SOURCE_OPTIONS,
  type ReceiptSource,
  type TxStatus,
} from '@/lib/association/finance-tx-types';

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canManage: boolean;
  defaultFiscalYearBe: number;
  funds: FundTypeOption[];
  bankAccounts: BankAccountRow[];
  initialItems: ReceiptListItemDTO[];
}

const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

export function FinanceReceiptsClient({
  slug,
  associationName,
  currentRole,
  canManage,
  defaultFiscalYearBe,
  funds,
  bankAccounts,
  initialItems,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<'ALL' | string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | ReceiptSource>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TxStatus>('ALL');
  const [fundFilter, setFundFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    warning?: string;
  } | null>(null);
  const [confirmPost, setConfirmPost] = useState<ReceiptListItemDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ReceiptListItemDTO | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ReceiptListItemDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!confirmPost && !confirmDelete && !cancelTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmPost(null);
        setConfirmDelete(null);
        setCancelTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmPost, confirmDelete, cancelTarget]);

  const fundById = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
  const bankById = useMemo(() => new Map(bankAccounts.map((b) => [b.id, b])), [bankAccounts]);

  const yearOptions = useMemo(() => {
    const s = new Set<number>([defaultFiscalYearBe]);
    for (const item of initialItems) s.add(item.fiscal_year_be);
    return Array.from(s).sort((a, b) => b - a);
  }, [initialItems, defaultFiscalYearBe]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (yearFilter !== 'ALL' && String(item.fiscal_year_be) !== yearFilter) return false;
      if (sourceFilter !== 'ALL' && item.receipt_source !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (fundFilter !== 'ALL' && item.fund_type_id !== fundFilter) return false;
      if (dateFrom && item.receipt_date < dateFrom) return false;
      if (dateTo && item.receipt_date > dateTo) return false;
      if (!q) return true;
      return `${item.receipt_no ?? ''} ${item.payer_name} ${item.member_no ?? ''} ${item.note ?? ''} ${item.verify_token} ${item.slip_ref_trans_id ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    initialItems,
    search,
    yearFilter,
    sourceFilter,
    statusFilter,
    fundFilter,
    dateFrom,
    dateTo,
  ]);

  const kpi = useMemo(() => {
    let postedSatang = 0;
    let postedCount = 0;
    let draftCount = 0;
    let cancelledCount = 0;

    for (const item of filteredItems) {
      if (item.status === 'POSTED') {
        postedCount += 1;
        postedSatang += toSatang(item.total_amount);
      } else if (item.status === 'DRAFT') {
        draftCount += 1;
      } else if (item.status === 'CANCELLED') {
        cancelledCount += 1;
      }
    }

    return {
      postedAmount: fromSatang(postedSatang),
      postedCount,
      draftCount,
      cancelledCount,
    };
  }, [filteredItems]);

  function exportCsv() {
    const headers = [
      'วันที่ใบเสร็จ',
      'ปีบัญชี พ.ศ.',
      'เลขที่ใบเสร็จ',
      'สถานะ',
      'ประเภทรายรับ',
      'เลขสมาชิก',
      'ผู้จ่ายเงิน',
      'กองทุน',
      'ช่องทาง',
      'บัญชีธนาคาร',
      'ยอดเงิน (บาท)',
      'เลขอ้างอิงสลิป',
      'รหัสตรวจสอบ',
      'หมายเหตุ',
      'เหตุผลยกเลิก',
    ];
    const rows = filteredItems.map((item) => {
      const f = item.fund_type_id ? fundById.get(item.fund_type_id) : null;
      const b = item.bank_account_id ? bankById.get(item.bank_account_id) : null;
      return [
        item.receipt_date,
        item.fiscal_year_be,
        item.receipt_no ?? '',
        item.status,
        RECEIPT_SOURCE_LABELS[item.receipt_source] ?? item.receipt_source,
        item.member_no ?? '',
        item.payer_name,
        f ? f.name_th : '',
        item.payment_method ? PAYMENT_METHOD_LABELS[item.payment_method] ?? item.payment_method : '',
        b ? `${b.bank_code} ${b.account_no}` : 'เงินสด',
        item.total_amount.toFixed(2),
        item.slip_ref_trans_id ?? '',
        item.verify_token,
        item.note ?? '',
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
    a.download = `receipts-${slug}.csv`;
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
              <Receipt className="h-6 w-6 shrink-0 text-[#facc15]" />
              ทะเบียนใบเสร็จรับเงิน & พิมพ์เอกสาร A4
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Receipts Registry — พิมพ์ต้นฉบับ / สำเนา / คู่ในแผ่น A4 เดียว และตรวจประวัติการยกเลิก
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {canManage && (
              <Link
                href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions/new?type=RECEIVE`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 font-bold text-[#0a1128] shadow hover:bg-amber-300"
              >
                <Plus className="h-4 w-4" />
                ออกใบเสร็จ / รับเงินใหม่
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
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ทะเบียนรับ–จ่าย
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
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-emerald-100">ยอดรวมใบเสร็จที่ POSTED</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#34d399]">
            {formatBaht(kpi.postedAmount)} ฿
          </div>
        </div>
        <div className="rounded-xl border border-cyan-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-cyan-100">ออกเลขแล้ว (POSTED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#38bdf8]">
            {kpi.postedCount} ใบ
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-amber-100">ฉบับร่าง (DRAFT)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#facc15]">
            {kpi.draftCount} ใบ
          </div>
        </div>
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-slate-200">ยกเลิกแล้ว (CANCELLED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {kpi.cancelledCount} ใบ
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
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ใบเสร็จ ชื่อผู้จ่าย เลขสมาชิก รหัสตรวจสอบ..."
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกปีบัญชี พ.ศ.
            </option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)} style={optStyle}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'ALL' | ReceiptSource)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกประเภทรายรับ
            </option>
            {RECEIPT_SOURCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} style={optStyle}>
                {o.label}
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TxStatus)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกสถานะ
            </option>
            <option value="POSTED" style={optStyle}>
              POSTED
            </option>
            <option value="DRAFT" style={optStyle}>
              DRAFT
            </option>
            <option value="CANCELLED" style={optStyle}>
              CANCELLED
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
          <span className="ml-auto text-slate-300">
            แสดง {filteredItems.length} จาก {initialItems.length} ใบ
          </span>
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49] shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
            <thead className="border-b border-white/15 bg-[#092b31] text-xs text-amber-200">
              <tr>
                <th className="px-3.5 py-3">เลขที่ / วันที่</th>
                <th className="px-3 py-3">ผู้จ่ายเงิน / ประเภท</th>
                <th className="px-3 py-3">กองทุน / ช่องทาง</th>
                <th className="px-3 py-3 text-right">ยอดเงิน (฿)</th>
                <th className="px-3 py-3 text-center">สถานะ</th>
                <th className="px-3.5 py-3 text-right">พิมพ์ / จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-300">
                    ยังไม่มีใบเสร็จรับเงินที่ตรงกับตัวกรอง
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const fund = item.fund_type_id ? fundById.get(item.fund_type_id) : null;
                  const bank = item.bank_account_id ? bankById.get(item.bank_account_id) : null;
                  const printBase = `/smartassociation/${encodeURIComponent(slug)}/print/receipt/${item.id}`;

                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-white/5 ${
                        item.status === 'CANCELLED' ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-3.5 py-3 align-top">
                        <div className="font-mono text-xs font-bold text-amber-200">
                          {item.receipt_no || 'ยังไม่ลงเลข'}
                        </div>
                        <div className="mt-0.5 whitespace-nowrap text-xs text-slate-200">
                          {formatThaiShortDate(item.receipt_date)}
                        </div>
                        {item.coverage_year_be && (
                          <div className="text-[10px] text-cyan-200">
                            คุ้มครองปี พ.ศ. {item.coverage_year_be}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="text-xs font-semibold text-white">
                          {item.member_no ? (
                            <span className="mr-1 font-mono text-cyan-200">
                              [{item.member_no}]
                            </span>
                          ) : null}
                          {item.payer_name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-300">
                          {RECEIPT_SOURCE_LABELS[item.receipt_source] ?? item.receipt_source}
                          {item.item_count > 1 ? ` • ${item.item_count} รายการย่อย` : ''}
                        </div>
                        {item.status === 'CANCELLED' && item.cancel_reason && (
                          <div className="mt-0.5 text-[11px] text-amber-200">
                            ยกเลิก: {item.cancel_reason}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top text-[11px] text-slate-200">
                        <div>{fund ? `[${fund.code}] ${fund.name_th}` : '-'}</div>
                        <div className="mt-0.5 text-cyan-100">
                          {item.payment_method
                            ? PAYMENT_METHOD_LABELS[item.payment_method] ?? item.payment_method
                            : '-'}
                          {bank ? ` (${bank.bank_code} ${bank.account_no})` : ''}
                        </div>
                        {item.slip_url && (
                          <a
                            href={item.slip_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-cyan-200 underline hover:text-white"
                          >
                            ดูสลิปแนบ <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </td>

                      <td
                        className={`whitespace-nowrap px-3 py-3 text-right align-top font-mono text-sm font-bold ${
                          item.status === 'CANCELLED'
                            ? 'text-slate-400 line-through'
                            : 'text-[#34d399]'
                        }`}
                      >
                        {formatBaht(item.total_amount)}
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
                          <Link
                            href={printBase}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/60 bg-[#0a1128] px-2 py-1 text-[11px] font-semibold text-cyan-100 hover:border-cyan-300"
                            title="พิมพ์ใบเสร็จ A4 (ต้นฉบับ)"
                          >
                            <Printer className="h-3 w-3" />
                            พิมพ์
                          </Link>
                          <Link
                            href={`${printBase}?copy=dual`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-[#0a1128] px-2 py-1 text-[11px] text-slate-100 hover:border-cyan-300"
                            title="พิมพ์ต้นฉบับ + สำเนา 2 ใบใน 1 แผ่น A4"
                          >
                            <Copy className="h-3 w-3" />
                            2 ใบ/A4
                          </Link>

                          {canManage && item.status === 'DRAFT' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmPost(item)}
                                className="rounded-lg bg-[#facc15] px-2 py-1 text-[11px] font-bold text-[#0a1128] hover:bg-amber-300"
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

                          {canManage && item.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReason('');
                                setCancelTarget(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950 px-2 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900"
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

      {/* Confirm POST Modal */}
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
              ยืนยันออกเลขใบเสร็จรับเงิน (POSTED)
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              ออกเลข <code>RC-{confirmPost.fiscal_year_be}-XXXX</code> สำหรับผู้จ่าย{' '}
              <strong>{confirmPost.payer_name}</strong> ยอด{' '}
              <strong className="font-mono text-emerald-200">
                {formatBaht(confirmPost.total_amount)} บาท
              </strong>{' '}
              หรือไม่? (หากมีรายการรับ–จ่าย DRAFT ที่ผูกอยู่จะถูก POST พร้อมกัน)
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
                    const res = await postDraftReceiptAction({
                      slug,
                      receiptId: confirmPost.id,
                    });
                    setConfirmPost(null);
                    handleActionDone(res);
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                {isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                ยืนยันออกเลข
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
              ยืนยันลบใบเสร็จฉบับร่าง (DRAFT)
            </h3>
            <p className="text-xs text-slate-200">
              ต้องการลบใบเสร็จร่างของ <strong>{confirmDelete.payer_name}</strong> ยอด{' '}
              <strong className="font-mono">
                {formatBaht(confirmDelete.total_amount)} บาท
              </strong>{' '}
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
                    const res = await deleteDraftReceiptAction({
                      slug,
                      receiptId: confirmDelete.id,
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

      {/* Cancel Receipt Modal */}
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
              ยกเลิกใบเสร็จ ({cancelTarget.receipt_no || 'DRAFT'})
            </h3>
            <p className="text-xs text-slate-200">
              ระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร ระบบจะประทับลายน้ำ{' '}
              <strong>ยกเลิก</strong> บนหน้าพิมพ์และยกเลิกรายการบัญชีที่ผูกไว้พร้อมกัน
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="เช่น ออกชื่อผู้จ่ายผิด ยกเลิกเพื่อออกใบเสร็จใหม่"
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
                    const res = await cancelReceiptAction({
                      slug,
                      receiptId: cancelTarget.id,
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