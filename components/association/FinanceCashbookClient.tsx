// components/association/FinanceCashbookClient.tsx
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  Download,
  Printer,
  Scale,
  Search,
} from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import type { CashbookResultDTO } from '@/lib/association/finance-ledger-engine';
import { formatBaht } from '@/lib/association/finance-settings-types';
import {
  escapeCsvCell,
  PAYMENT_METHOD_LABELS,
  TX_MODE_META,
} from '@/lib/association/finance-tx-types';
import {
  applyDigitMode,
  formatBahtByDigitMode,
  formatThaiFullDate,
  normalizeDigitMode,
  type DigitMode,
} from '@/lib/association/thai-baht-text';

interface Props {
  slug: string;
  associationName: string;
  logoUrl: string | null;
  defaultDigitMode: string | null;
  currentRole: string;
  data: CashbookResultDTO;
}

const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

export function FinanceCashbookClient({
  slug,
  associationName,
  logoUrl,
  defaultDigitMode,
  currentRole,
  data,
}: Props) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'LEDGER' | 'CATEGORY'>('LEDGER');
  const [digitMode, setDigitMode] = useState<DigitMode>(() =>
    normalizeDigitMode(defaultDigitMode)
  );
  const [search, setSearch] = useState('');

  const [fromDraft, setFromDraft] = useState(data.fromDate);
  const [toDraft, setToDraft] = useState(data.toDate);
  const [fundDraft, setFundDraft] = useState(data.fundFilter);
  const [accountDraft, setAccountDraft] = useState(data.accountFilter);

  const fundById = useMemo(
    () => new Map(data.funds.map((f) => [f.id, f])),
    [data.funds]
  );
  const catById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories]
  );

  const activeFundLabel =
    data.fundFilter === 'ALL'
      ? 'ทุกกองทุน'
      : fundById.get(data.fundFilter)?.name_th ?? 'กองทุนที่เลือก';

  const activeAccountLabel =
    data.accountFilter === 'ALL'
      ? 'เงินสดและทุกบัญชีธนาคาร'
      : data.accountFilter === 'CASH'
      ? 'เฉพาะเงินสดในมือ'
      : (() => {
          const b = data.bankAccounts.find((x) => x.id === data.accountFilter);
          return b ? `${b.bank_code} • ${b.account_no} (${b.account_name})` : 'บัญชีธนาคาร';
        })();

  const displayedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter((r) =>
      `${r.tx_no ?? ''} ${r.description} ${r.payee_or_payer ?? ''} ${r.reference_no ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [data.rows, search]);

  const isFundScoped = data.fundFilter !== 'ALL';
  const showCashCols = !isFundScoped && data.accountFilter !== 'ALL' ? data.accountFilter === 'CASH' : !isFundScoped;
  const showBankCols = !isFundScoped && data.accountFilter !== 'ALL' ? data.accountFilter !== 'CASH' : !isFundScoped;

  function applyFilter() {
    const sp = new URLSearchParams();
    sp.set('from', fromDraft);
    sp.set('to', toDraft);
    if (fundDraft !== 'ALL') sp.set('fund', fundDraft);
    if (accountDraft !== 'ALL') sp.set('account', accountDraft);
    router.push(`/smartassociation/${encodeURIComponent(slug)}/finance/cashbook?${sp.toString()}`);
  }

  function exportCsv() {
    const headers = [
      'วันที่',
      'เลขที่เอกสาร',
      'ประเภท',
      'รายการ',
      'ผู้รับ/ผู้จ่าย',
      'กองทุน',
      'หมวดหมู่',
      'ช่องทาง',
      'เงินสดเข้า',
      'เงินสดออก',
      'เงินสดคงเหลือ',
      'ธนาคารเข้า',
      'ธนาคารออก',
      'ธนาคารคงเหลือ',
      'ยอดคงเหลือรวม',
    ];
    const rows = data.rows.map((r) => [
      r.tx_date,
      r.tx_no ?? '',
      TX_MODE_META[r.tx_mode].shortTh,
      r.description,
      r.payee_or_payer ?? '',
      fundById.get(r.fund_type_id)?.name_th ?? '',
      r.finance_category_id ? catById.get(r.finance_category_id)?.name_th ?? '' : '',
      r.payment_method ? PAYMENT_METHOD_LABELS[r.payment_method] ?? r.payment_method : '',
      r.cash_in.toFixed(2),
      r.cash_out.toFixed(2),
      r.cash_bal.toFixed(2),
      r.bank_in.toFixed(2),
      r.bank_out.toFixed(2),
      r.bank_bal.toFixed(2),
      (isFundScoped ? r.scoped_bal : r.running_total).toFixed(2),
    ]);
    const csv =
      '\uFEFF' +
      [headers.map(escapeCsvCell).join(','), ...rows.map((row) => row.map(escapeCsvCell).join(','))].join(
        '\r\n'
      );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cashbook-${slug}-${data.fromDate}-to-${data.toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5 print:space-y-3">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Screen Header */}
      <header className="rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl print:hidden">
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
              <BookOpen className="h-6 w-6 shrink-0 text-[#facc15]" />
              บัญชีบันทึกรับ–จ่าย (สมุดเงินสด & เงินฝากธนาคาร)
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Cashbook Ledger — แยกการฝาก–ถอน/โอนภายในออกจากรายรับ–รายจ่ายสุทธิ
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 font-bold text-[#0a1128] hover:bg-amber-300"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ A4 แนวนอน
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={data.rows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-[#0d3b43] px-3 py-2 font-semibold text-emerald-100 hover:bg-[#114c56] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/daily-report`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-[#0a1128] px-3 py-2 font-semibold text-cyan-100 hover:border-cyan-300"
            >
              <Scale className="h-3.5 w-3.5" />
              รายงานคงเหลือประจำวัน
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

      {/* Filter Bar */}
      <section className="rounded-2xl border border-white/15 bg-[#002B49] p-4 shadow-lg print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] text-slate-300">ตั้งแต่วันที่</label>
            <input
              type="date"
              value={fromDraft}
              onChange={(e) => setFromDraft(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark]"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] text-slate-300">ถึงวันที่</label>
            <input
              type="date"
              value={toDraft}
              onChange={(e) => setToDraft(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark]"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] text-slate-300">กองทุน</label>
            <select
              value={fundDraft}
              onChange={(e) => setFundDraft(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark]"
            >
              <option value="ALL" style={optStyle}>
                ทุกกองทุน (รวม)
              </option>
              {data.funds.map((f) => (
                <option key={f.id} value={f.id} style={optStyle}>
                  [{f.code}] {f.name_th}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] text-slate-300">บัญชีเงินสด/ธนาคาร</label>
            <select
              value={accountDraft}
              onChange={(e) => setAccountDraft(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark]"
            >
              <option value="ALL" style={optStyle}>
                เงินสด & ทุกบัญชีธนาคาร
              </option>
              <option value="CASH" style={optStyle}>
                เฉพาะเงินสดในมือ
              </option>
              {data.bankAccounts.map((b) => (
                <option key={b.id} value={b.id} style={optStyle}>
                  {b.bank_code} • {b.account_no}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end lg:col-span-2">
            <button
              type="button"
              onClick={applyFilter}
              className="h-9 w-full rounded-lg bg-[#facc15] px-4 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
            >
              แสดงบัญชีรับ–จ่าย
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['LEDGER', 'สมุดรับ–จ่าย (รวมโอนธนาคาร)'],
                ['CATEGORY', 'สรุปรับ–จ่ายแยกหมวดหมู่'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setViewMode(k)}
                className={`rounded-lg border px-3 py-1.5 font-semibold ${
                  viewMode === k
                    ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                    : 'border-white/25 bg-[#0a1128] text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1">
              {(
                [
                  ['ARABIC', '0-9'],
                  ['THAI', '๐-๙'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDigitMode(m)}
                  className={`rounded border px-2 py-1 text-[11px] font-bold ${
                    digitMode === m
                      ? 'border-cyan-300 bg-cyan-300 text-[#0a1128]'
                      : 'border-white/25 bg-[#0a1128] text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {viewMode === 'LEDGER' && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="กรองคำในตาราง..."
                  className="h-8 w-44 rounded-lg border border-white/25 bg-[#0a1128] pl-8 pr-2 text-xs text-white placeholder:text-slate-400"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* KPI (Screen) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5 print:hidden">
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3">
          <div className="text-[11px] text-slate-200">
            ยอดยกมา ({formatThaiFullDate(data.fromDate, digitMode)})
          </div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {formatBaht(isFundScoped ? data.openingScoped : data.openingTotal)}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-400/50 bg-[#0d3b43] p-3">
          <div className="text-[11px] text-emerald-100">รายรับจริง (ไม่รวมโอน)</div>
          <div className="mt-1 font-mono text-base font-bold text-[#34d399]">
            +{formatBaht(data.realIncome)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3">
          <div className="text-[11px] text-amber-100">รายจ่ายจริง (ไม่รวมโอน)</div>
          <div className="mt-1 font-mono text-base font-bold text-[#facc15]">
            −{formatBaht(data.realExpense)}
          </div>
        </div>
        <div className="rounded-xl border border-cyan-400/40 bg-[#0d3b43] p-3">
          <div className="text-[11px] text-cyan-100">ยอดโอน/ฝาก–ถอนภายใน</div>
          <div className="mt-1 font-mono text-base font-bold text-[#38bdf8]">
            {formatBaht(data.transferVolume)}
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-emerald-400/70 bg-emerald-950/85 p-3 lg:col-span-1">
          <div className="text-[11px] text-emerald-100">ยอดคงเหลือยกไป</div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {formatBaht(isFundScoped ? data.closingScoped : data.closingTotal)}
          </div>
        </div>
      </section>

      {!data.anchorDate && (
        <div className="rounded-xl border border-amber-400/60 bg-amber-950/85 px-4 py-2.5 text-xs text-amber-100 print:hidden">
          ยังไม่พบยอดยกมา Day-0 หรือรายงานที่ปิดงวดก่อนวันที่ {formatThaiFullDate(data.fromDate)} ระบบคำนวณยอดยกมาจาก 0.00 บาท
        </div>
      )}

      {/* Printable Sheet */}
      <article className="overflow-hidden rounded-2xl border border-white/15 bg-white p-4 text-[#0a1128] shadow-xl sm:p-5 print:rounded-none print:border-none print:p-0 print:shadow-none">
        {/* Print Header */}
        <header className="mb-3 flex items-center justify-between gap-3 border-b-2 border-[#0a1128] pb-2.5">
          <div className="flex items-center gap-2.5">
            {logoUrl && (
              <img src={logoUrl} alt={associationName} className="h-12 w-12 object-contain" />
            )}
            <div>
              <p className="text-xs font-semibold text-slate-600">{associationName}</p>
              <h2 className="text-base font-bold text-[#0a1128]">
                {viewMode === 'LEDGER'
                  ? 'บัญชีบันทึกรับ–จ่าย (สมุดเงินสด / เงินฝากธนาคาร)'
                  : 'สรุปรายรับ–รายจ่ายแยกตามหมวดหมู่'}
              </h2>
              <p className="text-[11px] text-slate-700">
                ระหว่างวันที่ {formatThaiFullDate(data.fromDate, digitMode)} ถึง{' '}
                {formatThaiFullDate(data.toDate, digitMode)} • กองทุน: {activeFundLabel} • บัญชี:{' '}
                {activeAccountLabel}
              </p>
            </div>
          </div>
          {data.anchorDate && (
            <p className="text-right text-[10px] text-slate-600">
              ฐานยอดยกมาจากงวด
              <br />
              {formatThaiFullDate(data.anchorDate, digitMode)}
            </p>
          )}
        </header>

        {viewMode === 'LEDGER' ? (
          <>
            {search.trim() && (
              <p className="mb-2 text-[11px] text-amber-800 print:hidden">
                กำลังกรองคำค้น “{search}” — คอลัมน์ยอดคงเหลือสะสมยังคำนวณจากรายการทั้งหมดในงวดครับ
              </p>
            )}
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[820px] border-collapse text-[10.5px] print:min-w-0">
                <thead>
                  <tr className="bg-slate-100 text-[#0a1128]">
                    <th rowSpan={2} className="w-20 border border-slate-500 px-1.5 py-1 text-center">
                      วันที่
                    </th>
                    <th rowSpan={2} className="w-24 border border-slate-500 px-1.5 py-1 text-center">
                      เลขที่เอกสาร
                    </th>
                    <th rowSpan={2} className="border border-slate-500 px-2 py-1 text-left">
                      รายการ / ผู้รับ–จ่าย / กองทุน
                    </th>
                    {isFundScoped ? (
                      <th colSpan={3} className="border border-slate-500 px-1 py-1 text-center">
                        ความเคลื่อนไหวกองทุน (บาท)
                      </th>
                    ) : (
                      <>
                        {showCashCols && (
                          <th colSpan={3} className="border border-slate-500 px-1 py-1 text-center">
                            เงินสดในมือ (บาท)
                          </th>
                        )}
                        {showBankCols && (
                          <th colSpan={3} className="border border-slate-500 px-1 py-1 text-center">
                            เงินฝากธนาคาร (บาท)
                          </th>
                        )}
                        {showCashCols && showBankCols && (
                          <th rowSpan={2} className="w-24 border border-slate-500 px-1.5 py-1 text-right">
                            รวมคงเหลือ
                          </th>
                        )}
                      </>
                    )}
                  </tr>
                  <tr className="bg-slate-100 text-[10px]">
                    {isFundScoped ? (
                      <>
                        <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">เข้า</th>
                        <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">ออก</th>
                        <th className="w-24 border border-slate-500 px-1 py-0.5 text-right">คงเหลือ</th>
                      </>
                    ) : (
                      <>
                        {showCashCols && (
                          <>
                            <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">รับ</th>
                            <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">จ่าย</th>
                            <th className="w-22 border border-slate-500 px-1 py-0.5 text-right">คงเหลือ</th>
                          </>
                        )}
                        {showBankCols && (
                          <>
                            <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">รับ</th>
                            <th className="w-20 border border-slate-500 px-1 py-0.5 text-right">จ่าย</th>
                            <th className="w-22 border border-slate-500 px-1 py-0.5 text-right">คงเหลือ</th>
                          </>
                        )}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {/* แถวยอดยกมา */}
                  <tr className="bg-amber-50 font-bold">
                    <td className="border border-slate-400 px-1.5 py-1 text-center">
                      {applyDigitMode(data.fromDate.slice(8, 10) + '/' + data.fromDate.slice(5, 7), digitMode)}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">-</td>
                    <td className="border border-slate-400 px-2 py-1">ยอดยกมา (Balance B/F)</td>
                    {isFundScoped ? (
                      <>
                        <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                          {formatBahtByDigitMode(data.openingScoped, digitMode)}
                        </td>
                      </>
                    ) : (
                      <>
                        {showCashCols && (
                          <>
                            <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                            <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                            <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                              {formatBahtByDigitMode(data.openingCash, digitMode)}
                            </td>
                          </>
                        )}
                        {showBankCols && (
                          <>
                            <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                            <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                            <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                              {formatBahtByDigitMode(data.openingBank, digitMode)}
                            </td>
                          </>
                        )}
                        {showCashCols && showBankCols && (
                          <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                            {formatBahtByDigitMode(data.openingTotal, digitMode)}
                          </td>
                        )}
                      </>
                    )}
                  </tr>

                  {displayedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isFundScoped ? 6 : showCashCols && showBankCols ? 10 : 6}
                        className="border border-slate-400 px-3 py-6 text-center text-slate-500"
                      >
                        ไม่มีรายการที่ลงบัญชีแล้ว (POSTED) ในช่วงวันที่ที่เลือก
                      </td>
                    </tr>
                  ) : (
                    displayedRows.map((r) => {
                      const f = fundById.get(r.fund_type_id);
                      const cf = r.counter_fund_type_id
                        ? fundById.get(r.counter_fund_type_id)
                        : null;
                      const cat = r.finance_category_id
                        ? catById.get(r.finance_category_id)
                        : null;
                      return (
                        <tr key={r.id} className="break-inside-avoid">
                          <td className="whitespace-nowrap border border-slate-400 px-1.5 py-1 text-center font-mono">
                            {applyDigitMode(
                              `${r.tx_date.slice(8, 10)}/${r.tx_date.slice(5, 7)}/${Number(r.tx_date.slice(0, 4)) + 543}`,
                              digitMode
                            )}
                          </td>
                          <td className="whitespace-nowrap border border-slate-400 px-1.5 py-1 text-center font-mono">
                            {r.tx_no ? applyDigitMode(r.tx_no, digitMode) : '-'}
                          </td>
                          <td className="border border-slate-400 px-2 py-1">
                            <span className="font-semibold">{r.description}</span>
                            <div className="text-[9.5px] text-slate-600">
                              {[
                                TX_MODE_META[r.tx_mode].shortTh,
                                r.payee_or_payer ? r.payee_or_payer : '',
                                f ? `[${f.code}]${cf ? `→[${cf.code}]` : ''}` : '',
                                cat ? cat.name_th : '',
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          </td>
                          {isFundScoped ? (
                            <>
                              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                {r.scoped_in > 0 ? formatBahtByDigitMode(r.scoped_in, digitMode) : ''}
                              </td>
                              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                {r.scoped_out > 0 ? formatBahtByDigitMode(r.scoped_out, digitMode) : ''}
                              </td>
                              <td className="border border-slate-400 px-1.5 py-1 text-right font-mono font-semibold">
                                {formatBahtByDigitMode(r.scoped_bal, digitMode)}
                              </td>
                            </>
                          ) : (
                            <>
                              {showCashCols && (
                                <>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {r.cash_in > 0 ? formatBahtByDigitMode(r.cash_in, digitMode) : ''}
                                  </td>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {r.cash_out > 0 ? formatBahtByDigitMode(r.cash_out, digitMode) : ''}
                                  </td>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {formatBahtByDigitMode(r.cash_bal, digitMode)}
                                  </td>
                                </>
                              )}
                              {showBankCols && (
                                <>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {r.bank_in > 0 ? formatBahtByDigitMode(r.bank_in, digitMode) : ''}
                                  </td>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {r.bank_out > 0 ? formatBahtByDigitMode(r.bank_out, digitMode) : ''}
                                  </td>
                                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                                    {formatBahtByDigitMode(r.bank_bal, digitMode)}
                                  </td>
                                </>
                              )}
                              {showCashCols && showBankCols && (
                                <td className="border border-slate-400 px-1.5 py-1 text-right font-mono font-semibold">
                                  {formatBahtByDigitMode(r.running_total, digitMode)}
                                </td>
                              )}
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}

                  {/* แถวสรุปท้ายงวด */}
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={3} className="border border-slate-500 px-2 py-1.5 text-right">
                      รวมเคลื่อนไหว / คงเหลือยกไป (Balance C/F)
                    </td>
                    {isFundScoped ? (
                      <>
                        <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                          {formatBahtByDigitMode(
                            data.rows.reduce((s, r) => s + r.scoped_in, 0),
                            digitMode
                          )}
                        </td>
                        <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                          {formatBahtByDigitMode(
                            data.rows.reduce((s, r) => s + r.scoped_out, 0),
                            digitMode
                          )}
                        </td>
                        <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                          {formatBahtByDigitMode(data.closingScoped, digitMode)}
                        </td>
                      </>
                    ) : (
                      <>
                        {showCashCols && (
                          <>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.totalCashIn, digitMode)}
                            </td>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.totalCashOut, digitMode)}
                            </td>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.closingCash, digitMode)}
                            </td>
                          </>
                        )}
                        {showBankCols && (
                          <>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.totalBankIn, digitMode)}
                            </td>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.totalBankOut, digitMode)}
                            </td>
                            <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                              {formatBahtByDigitMode(data.closingBank, digitMode)}
                            </td>
                          </>
                        )}
                        {showCashCols && showBankCols && (
                          <td className="border border-slate-500 px-1.5 py-1.5 text-right font-mono">
                            {formatBahtByDigitMode(data.closingTotal, digitMode)}
                          </td>
                        )}
                      </>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[10.5px] text-slate-700">
              <span>
                <strong>รายรับจริง (ไม่รวมโอน):</strong>{' '}
                {formatBahtByDigitMode(data.realIncome, digitMode)} บาท
              </span>
              <span>
                <strong>รายจ่ายจริง (ไม่รวมโอน):</strong>{' '}
                {formatBahtByDigitMode(data.realExpense, digitMode)} บาท
              </span>
              <span>
                <strong>ฝาก/ถอน/โอนภายใน:</strong>{' '}
                {formatBahtByDigitMode(data.transferVolume, digitMode)} บาท
              </span>
              {data.adjustmentNet !== 0 && (
                <span>
                  <strong>ปรับปรุงสุทธิ:</strong>{' '}
                  {formatBahtByDigitMode(data.adjustmentNet, digitMode)} บาท
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(['INCOME', 'EXPENSE'] as const).map((dir) => {
              const items = data.categorySummary.filter((c) => c.direction === dir);
              const total = dir === 'INCOME' ? data.realIncome : data.realExpense;
              return (
                <div key={dir}>
                  <h3 className="mb-1.5 text-xs font-bold text-[#0a1128]">
                    {dir === 'INCOME' ? 'สรุปรายรับแยกหมวดหมู่' : 'สรุปรายจ่ายแยกหมวดหมู่'}
                  </h3>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 px-2 py-1 text-left">หมวดหมู่</th>
                        <th className="w-16 border border-slate-400 px-2 py-1 text-center">รายการ</th>
                        <th className="w-28 border border-slate-400 px-2 py-1 text-right">จำนวนเงิน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="border border-slate-400 px-2 py-4 text-center text-slate-500">
                            ไม่มีรายการ
                          </td>
                        </tr>
                      ) : (
                        items.map((c) => (
                          <tr key={`${dir}:${c.category_id ?? 'NONE'}`}>
                            <td className="border border-slate-400 px-2 py-1">
                              {c.code !== '-' ? `[${c.code}] ` : ''}
                              {c.name_th}
                            </td>
                            <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                              {applyDigitMode(c.tx_count, digitMode)}
                            </td>
                            <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                              {formatBahtByDigitMode(c.total_amount, digitMode)}
                            </td>
                          </tr>
                        ))
                      )}
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={2} className="border border-slate-500 px-2 py-1 text-right">
                          รวม{dir === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}
                        </td>
                        <td className="border border-slate-500 px-2 py-1 text-right font-mono">
                          {formatBahtByDigitMode(total, digitMode)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4">
          <NiiVaaWatermarkFooter printMode />
        </div>
      </article>
    </div>
  );
}