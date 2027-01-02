// components/association/FinanceDailyReportClient.tsx
'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpen,
  Calendar,
  CheckCircle2,
  Coins,
  Edit3,
  Info,
  Lock,
  Printer,
  RefreshCw,
  Save,
  Scale,
  Wallet,
  X,
} from 'lucide-react';
import type { DailyReportSnapshotDTO } from '@/lib/association/finance-ledger-engine';
import {
  cancelDailyReportAction,
  saveDailyReportAction,
} from '@/lib/association/finance-report-actions';
import {
  formatBaht,
  formatThaiShortDate,
  parseMoneyInput,
} from '@/lib/association/finance-settings-types';

interface RecentReportRow {
  id: string;
  report_date: string;
  fiscal_year_be: number;
  cash_balance: number;
  bank_balance: number;
  loan_balance: number;
  total_balance: number;
  status: string;
}

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canEdit: boolean;
  snapshot: DailyReportSnapshotDTO;
  recentReports: RecentReportRow[];
}

export function FinanceDailyReportClient({
  slug,
  associationName,
  currentRole,
  canEdit,
  snapshot,
  recentReports,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [dateDraft, setDateDraft] = useState(snapshot.reportDate);
  const [reportNote, setReportNote] = useState(snapshot.reportNote ?? '');
  const [accInputs, setAccInputs] = useState<
    Record<string, { passbook: string; note: string }>
  >(() => {
    const m: Record<string, { passbook: string; note: string }> = {};
    for (const al of snapshot.accountLines) {
      m[al.key] = {
        passbook:
          al.passbook_balance !== null && al.passbook_balance !== undefined
            ? String(al.passbook_balance)
            : '',
        note: al.note ?? '',
      };
    }
    return m;
  });
  const [fundNotes, setFundNotes] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const fl of snapshot.fundLines) {
      m[fl.fund_type_id] = fl.note ?? '';
    }
    return m;
  });

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmPostOpen, setConfirmPostOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [loanModalOpen, setLoanModalOpen] = useState(false);

  const snapKey = `${snapshot.reportDate}:${snapshot.existingReportId ?? 'none'}:${snapshot.status}:${snapshot.updatedAt ?? 'none'}`;
  useEffect(() => {
    setDateDraft(snapshot.reportDate);
    setReportNote(snapshot.reportNote ?? '');
    const am: Record<string, { passbook: string; note: string }> = {};
    for (const al of snapshot.accountLines) {
      am[al.key] = {
        passbook:
          al.passbook_balance !== null && al.passbook_balance !== undefined
            ? String(al.passbook_balance)
            : '',
        note: al.note ?? '',
      };
    }
    setAccInputs(am);
    const fm: Record<string, string> = {};
    for (const fl of snapshot.fundLines) {
      fm[fl.fund_type_id] = fl.note ?? '';
    }
    setFundNotes(fm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapKey]);

  useEffect(() => {
    if (!confirmPostOpen && !cancelModalOpen && !loanModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmPostOpen(false);
        setCancelModalOpen(false);
        setLoanModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmPostOpen, cancelModalOpen, loanModalOpen]);

  const isLocked = snapshot.status === 'POSTED';
  const beforeOpening = Boolean(
    snapshot.openingDate && snapshot.reportDate <= snapshot.openingDate
  );
  const canModifyThisDate =
    canEdit && !isLocked && !beforeOpening && !snapshot.hasNewerClosedReport;

  function goToDate(nextDate: string) {
    if (!nextDate) return;
    router.push(
      `/smartassociation/${encodeURIComponent(slug)}/finance/daily-report?date=${encodeURIComponent(nextDate)}`
    );
  }

  function submitReport(mode: 'DRAFT' | 'POST') {
    setFeedback(null);
    setConfirmPostOpen(false);
    startTransition(async () => {
      const res = await saveDailyReportAction({
        slug,
        reportDate: snapshot.reportDate,
        reportNote,
        mode,
        accountInputs: snapshot.accountLines.map((al) => ({
          bankAccountId: al.bank_account_id,
          passbookBalance: accInputs[al.key]?.passbook ?? '',
          note: accInputs[al.key]?.note ?? '',
        })),
        fundInputs: snapshot.fundLines.map((fl) => ({
          fundTypeId: fl.fund_type_id,
          note: fundNotes[fl.fund_type_id] ?? '',
        })),
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'บันทึกรายงานไม่สำเร็จ' });
        return;
      }
      setFeedback({ ok: true, text: res.message ?? 'บันทึกเรียบร้อยแล้ว' });
      router.refresh();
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
              <Scale className="h-6 w-6 shrink-0 text-[#facc15]" />
              รายงานเงินคงเหลือประจำวัน (Daily Balance Report)
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              กระทบยอด 2 ฝั่งอัตโนมัติ (Diff = 0.00) ก่อนปิดงวดล็อกวันและพิมพ์รายงาน A4
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/print/daily-report/${snapshot.reportDate}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 font-bold text-[#0a1128] hover:bg-amber-300"
            >
              <Printer className="h-4 w-4" />
              พิมพ์รายงาน A4
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/cashbook`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-[#0d3b43] px-3 py-2 font-semibold text-emerald-100 hover:bg-[#114c56]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              สมุดรับ–จ่าย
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

        {/* Date Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-cyan-200" />
            <span className="font-semibold text-slate-200">เลือกวันที่รายงาน:</span>
            <input
              type="date"
              value={dateDraft}
              onChange={(e) => setDateDraft(e.target.value)}
              className="h-9 rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white [color-scheme:dark]"
            />
            <button
              type="button"
              onClick={() => goToDate(dateDraft)}
              className="h-9 rounded-lg bg-cyan-400 px-3 font-bold text-[#0a1128] hover:bg-cyan-300"
            >
              โหลดวันที่นี้
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-300">
              ปีบัญชี พ.ศ. {snapshot.fiscalYearBe} • รายการ POSTED วันนี้ {snapshot.dayTxCount} รายการ
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                snapshot.status === 'POSTED'
                  ? 'border-emerald-400/70 bg-emerald-950 text-emerald-100'
                  : snapshot.status === 'DRAFT'
                  ? 'border-amber-400/70 bg-amber-950 text-amber-100'
                  : 'border-cyan-400/60 bg-cyan-950 text-cyan-100'
              }`}
            >
              {snapshot.status === 'POSTED' ? (
                <>
                  <Lock className="h-3 w-3" />
                  ปิดงวดแล้ว (POSTED)
                </>
              ) : snapshot.status === 'DRAFT' ? (
                <>
                  <Edit3 className="h-3 w-3" />
                  ฉบับร่าง (DRAFT)
                </>
              ) : (
                'ยังไม่ปิดงวด (OPEN)'
              )}
            </span>
          </div>
        </div>
      </header>

      {/* Equation KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-slate-200">เงินสดในมือ</div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {formatBaht(snapshot.cashBalance)}
          </div>
        </div>
        <div className="rounded-xl border border-cyan-400/45 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-cyan-100">รวมเงินฝากธนาคาร</div>
          <div className="mt-1 font-mono text-base font-bold text-[#38bdf8]">
            {formatBaht(snapshot.bankBalance)}
          </div>
        </div>
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-slate-200">รวมถือเงินจริง (+ ยืม {formatBaht(snapshot.loanBalance)})</div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {formatBaht(snapshot.actualTotal)}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-400/45 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-emerald-100">รวมยอดทุกกองทุน</div>
          <div className="mt-1 font-mono text-base font-bold text-[#34d399]">
            {formatBaht(snapshot.fundTotal)}
          </div>
        </div>
        <div
          className={`col-span-2 rounded-xl border p-3.5 lg:col-span-1 ${
            snapshot.isBalanced
              ? 'border-emerald-400/80 bg-emerald-950/90'
              : 'border-amber-400/80 bg-amber-950/90'
          }`}
        >
          <div className="text-[11px] text-slate-100">ผลต่างกระทบยอด (Diff)</div>
          <div
            className={`mt-1 flex items-center gap-1.5 font-mono text-base font-bold ${
              snapshot.isBalanced ? 'text-[#34d399]' : 'text-[#facc15]'
            }`}
          >
            {snapshot.isBalanced ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{formatBaht(snapshot.diffBalance)}</span>
          </div>
        </div>
      </section>

      {/* Alerts */}
      {!snapshot.openingDate && !isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-4 py-3 text-xs text-amber-100">
          <span>
            สมาคมนี้ยังไม่ได้ตั้งค่า <strong>ยอดยกมาตั้งต้น (Day-0)</strong> ยอดยกมาจึงเริ่มต้นจาก 0.00 บาท
          </span>
          <Link
            href={`/smartassociation/${encodeURIComponent(slug)}/finance/settings`}
            className="rounded-lg bg-[#facc15] px-3 py-1.5 font-bold text-[#0a1128]"
          >
            ไปตั้งค่ายอดยกมา
          </Link>
        </div>
      )}

      {beforeOpening && !isLocked && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-4 py-3 text-xs text-amber-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" />
          <span>
            วันที่นี้ตรงกับหรือมาก่อนวันที่ยอดยกมา Day-0 ({formatThaiShortDate(snapshot.openingDate)})
            จึงไม่สามารถปิดรายงานประจำวันซ้ำได้ กรุณาเลือกวันถัดไป
          </span>
        </div>
      )}

      {snapshot.hasNewerClosedReport && !isLocked && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-4 py-3 text-xs text-amber-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" />
          <span>
            มีการปิดรายงานวันที่ใหม่กว่า ({formatThaiShortDate(snapshot.newerClosedDate)}) ไปแล้ว
            ไม่สามารถบันทึกหรือปิดงวดแทรกย้อนหลังได้
          </span>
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
          <button type="button" onClick={() => setFeedback(null)} className="rounded p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main 2-Side Tables */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Funds */}
        <section className="overflow-hidden rounded-2xl border border-emerald-400/40 bg-[#002B49] shadow-xl lg:col-span-6">
          <div className="border-b border-white/15 bg-[#092b31] px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-200">
              <Coins className="h-4 w-4" />
              ฝั่งที่ 2: ยอดคงเหลือแยกตามกองทุน
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-b border-white/15 bg-[#0a1128]/70 text-amber-200">
                <tr>
                  <th className="px-3 py-2.5">กองทุน</th>
                  <th className="px-2 py-2.5 text-right">ยกมา</th>
                  <th className="px-2 py-2.5 text-right">รับ</th>
                  <th className="px-2 py-2.5 text-right">จ่าย</th>
                  <th className="px-2 py-2.5 text-right">โอน/ปรับ</th>
                  <th className="px-3 py-2.5 text-right">คงเหลือ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {snapshot.fundLines.map((fl) => {
                  const netOther =
                    fl.transfer_in - fl.transfer_out + fl.adjustment_net;
                  return (
                    <tr key={fl.fund_type_id}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">
                          [{fl.code}] {fl.name_th}
                        </div>
                        <input
                          disabled={!canModifyThisDate}
                          value={fundNotes[fl.fund_type_id] ?? ''}
                          onChange={(e) =>
                            setFundNotes((prev) => ({
                              ...prev,
                              [fl.fund_type_id]: e.target.value,
                            }))
                          }
                          placeholder="หมายเหตุท้ายบรรทัด (ถ้ามี)"
                          className="mt-1 h-7 w-full rounded border border-white/20 bg-[#0a1128] px-2 text-[11px] text-slate-200 placeholder:text-slate-500 disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-slate-200">
                        {formatBaht(fl.opening_balance)}
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-emerald-200">
                        {fl.income_amount > 0 ? formatBaht(fl.income_amount) : '-'}
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-amber-200">
                        {fl.expense_amount > 0 ? formatBaht(fl.expense_amount) : '-'}
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-cyan-200">
                        {netOther !== 0 ? formatBaht(netOther) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top font-mono font-bold text-white">
                        {formatBaht(fl.closing_balance)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#0a1128] font-bold">
                  <td colSpan={5} className="px-3 py-2.5 text-right text-emerald-200">
                    รวมทุกกองทุน
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-200">
                    {formatBaht(snapshot.fundTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Cash + Banks + Loans */}
        <section className="overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#002B49] shadow-xl lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-[#092b31] px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-cyan-200">
              <Wallet className="h-4 w-4" />
              ฝั่งที่ 1: เงินสด ธนาคาร & ลูกหนี้เงินยืม
            </h2>
            {snapshot.pendingLoans.length > 0 && (
              <button
                type="button"
                onClick={() => setLoanModalOpen(true)}
                className="rounded-lg border border-amber-400/60 bg-amber-950 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-900"
              >
                ดูสัญญายืมค้าง ({snapshot.pendingLoans.length})
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-b border-white/15 bg-[#0a1128]/70 text-amber-200">
                <tr>
                  <th className="px-3 py-2.5">ที่เก็บเงิน / บัญชี</th>
                  <th className="px-2 py-2.5 text-right">ยกมา</th>
                  <th className="px-2 py-2.5 text-right">รับ/เข้า</th>
                  <th className="px-2 py-2.5 text-right">จ่าย/ออก</th>
                  <th className="px-3 py-2.5 text-right">คงเหลือ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {snapshot.accountLines.map((al) => {
                  const rawPb = accInputs[al.key]?.passbook ?? '';
                  const pbNum = parseMoneyInput(rawPb, { allowEmpty: true });
                  const hasPbDiff = pbNum !== null && rawPb.trim() !== '';
                  const pbDiff = hasPbDiff ? pbNum - al.closing_balance : 0;

                  return (
                    <tr key={al.key}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{al.label}</div>
                        <div className="font-mono text-[10px] text-slate-300">{al.sub_label}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={!canModifyThisDate}
                            value={rawPb}
                            onChange={(e) =>
                              setAccInputs((prev) => ({
                                ...prev,
                                [al.key]: {
                                  passbook: e.target.value,
                                  note: prev[al.key]?.note ?? '',
                                },
                              }))
                            }
                            placeholder={
                              al.bank_account_id === null ? 'ยอดนับเงินสดจริง' : 'ยอดสมุดคู่ฝาก'
                            }
                            className="h-7 w-36 rounded border border-white/20 bg-[#0a1128] px-2 font-mono text-[11px] text-cyan-100 placeholder:text-slate-500 disabled:opacity-60"
                          />
                          {hasPbDiff && (
                            <span
                              className={`font-mono text-[10px] font-bold ${
                                Math.abs(pbDiff) < 0.005
                                  ? 'text-emerald-300'
                                  : 'text-amber-300'
                              }`}
                            >
                              {Math.abs(pbDiff) < 0.005
                                ? 'ตรง Statement'
                                : `ต่าง ${formatBaht(pbDiff)}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-slate-200">
                        {formatBaht(al.opening_balance)}
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-emerald-200">
                        {al.in_amount > 0 ? formatBaht(al.in_amount) : '-'}
                      </td>
                      <td className="px-2 py-2.5 text-right align-top font-mono text-amber-200">
                        {al.out_amount > 0 ? formatBaht(al.out_amount) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top font-mono font-bold text-white">
                        {formatBaht(al.closing_balance)}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td colSpan={4} className="px-3 py-2.5 text-slate-200">
                    ลูกหนี้สัญญายืมเงินทดรองคงค้าง (ยกมาจากงวดฐาน)
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-white">
                    {formatBaht(snapshot.loanBalance)}
                  </td>
                </tr>
                <tr className="bg-[#0a1128] font-bold">
                  <td colSpan={4} className="px-3 py-2.5 text-right text-cyan-200">
                    รวมแหล่งถือเงินจริงทั้งสิ้น
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-cyan-200">
                    {formatBaht(snapshot.actualTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Document Ranges Summary */}
      <section className="rounded-2xl border border-white/15 bg-[#002B49] p-4 shadow-lg">
        <h3 className="mb-3 text-sm font-bold text-amber-200">
          สรุปช่วงเลขที่เอกสารประจำวันที่ {formatThaiShortDate(snapshot.reportDate)}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {snapshot.docSummaries.map((d) => (
            <div
              key={d.prefix}
              className="rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs"
            >
              <div className="font-semibold text-white">{d.label}</div>
              <div className="mt-1 text-slate-300">
                POSTED: <strong className="text-emerald-200">{d.countPosted}</strong> ฉบับ •
                ยกเลิก: <strong className="text-amber-200">{d.countCancelled}</strong>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-cyan-200">
                {d.firstNo ? `${d.firstNo} → ${d.lastNo}` : 'ไม่มีเอกสารวันนี้'}
              </div>
              <div className="mt-1 font-mono text-xs font-bold text-white">
                รวม {formatBaht(d.totalPosted)} ฿
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Report Note & Actions */}
      <section className="rounded-2xl border border-white/15 bg-[#002B49] p-5 shadow-lg">
        <label className="mb-1.5 block text-xs font-semibold text-slate-200">
          หมายเหตุประจำวัน (แสดงในหน้าพิมพ์ A4)
        </label>
        <textarea
          rows={2}
          disabled={!canModifyThisDate}
          value={reportNote}
          onChange={(e) => setReportNote(e.target.value)}
          placeholder="เช่น นำฝากเงินสดค่าบำรุงเข้าบัญชีกรุงไทยหลังเวลาทำการ รอปรับยอดสมุดวันถัดไป"
          className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none disabled:opacity-60"
        />

        {canEdit && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
            {isLocked && snapshot.existingReportId && !snapshot.hasNewerClosedReport && (
              <button
                type="button"
                onClick={() => {
                  setCancelReason('');
                  setCancelModalOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-950 px-4 text-xs font-bold text-amber-100 hover:bg-amber-900"
              >
                <Ban className="h-4 w-4" />
                ยกเลิกปิดงวดวันนี้เพื่อแก้ไข
              </button>
            )}

            {canModifyThisDate && (
              <>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => submitReport('DRAFT')}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-400/60 bg-[#0a1128] px-4 text-xs font-bold text-cyan-100 hover:border-cyan-300 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  บันทึกฉบับร่าง (DRAFT)
                </button>
                <button
                  type="button"
                  disabled={isPending || !snapshot.isBalanced}
                  onClick={() => setConfirmPostOpen(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  ปิดงวดและล็อกวันนี้ (POSTED)
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {/* Recent Closed Reports */}
      {recentReports.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49] shadow-lg">
          <div className="border-b border-white/15 bg-[#092b31] px-4 py-3 text-sm font-bold text-white">
            ประวัติรายงานเงินคงเหลือประจำวันล่าสุด
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-white/15 bg-[#0a1128]/70 text-amber-200">
                <tr>
                  <th className="px-4 py-2.5">วันที่</th>
                  <th className="px-3 py-2.5 text-right">เงินสด</th>
                  <th className="px-3 py-2.5 text-right">ธนาคาร</th>
                  <th className="px-3 py-2.5 text-right">เงินยืม</th>
                  <th className="px-3 py-2.5 text-right">รวมทั้งสิ้น</th>
                  <th className="px-3 py-2.5 text-center">สถานะ</th>
                  <th className="px-4 py-2.5 text-right">เปิด / พิมพ์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {recentReports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-medium text-white">
                      {formatThaiShortDate(r.report_date)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                      {formatBaht(r.cash_balance)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-cyan-200">
                      {formatBaht(r.bank_balance)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                      {formatBaht(r.loan_balance)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-200">
                      {formatBaht(r.total_balance)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          r.status === 'POSTED'
                            ? 'border-emerald-400/60 bg-emerald-950 text-emerald-200'
                            : 'border-amber-400/60 bg-amber-950 text-amber-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => goToDate(r.report_date)}
                          className="rounded border border-cyan-400/50 bg-[#0a1128] px-2 py-1 text-[11px] text-cyan-100"
                        >
                          เปิดดู
                        </button>
                        <Link
                          href={`/smartassociation/${encodeURIComponent(slug)}/print/daily-report/${r.report_date}`}
                          target="_blank"
                          className="rounded border border-white/25 bg-[#0a1128] px-2 py-1 text-[11px] text-slate-100"
                        >
                          พิมพ์ A4
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Confirm Post Modal */}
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
              ยืนยันปิดงวดวันที่ {formatThaiShortDate(snapshot.reportDate)}
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              ยอดคงเหลือทั้งสองฝั่งสมดุลกันที่{' '}
              <strong className="font-mono text-emerald-200">
                {formatBaht(snapshot.actualTotal)} บาท
              </strong>{' '}
              (ผลต่าง 0.00) เมื่อปิดงวดแล้วจะไม่สามารถลงรายการรับ–จ่ายย้อนหลังวันที่นี้ได้
              และยอดนี้จะกลายเป็นยอดยกมาของวันถัดไปอัตโนมัติครับ
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPostOpen(false)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => submitReport('POST')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                {isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                ยืนยันปิดงวด POSTED
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelModalOpen && snapshot.existingReportId && (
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
              ยกเลิกปิดงวดวันที่ {formatThaiShortDate(snapshot.reportDate)}
            </h3>
            <p className="text-xs text-slate-200">
              ระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร ระบบจะเก็บใบเดิมไว้ใน Audit Trail
              แล้วปลดล็อกให้แก้ไขรายการของวันนี้ได้ครับ
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="เช่น พบใบสำคัญจ่ายค้างบันทึก 1 ใบ"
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
                    const res = await cancelDailyReportAction({
                      slug,
                      reportId: snapshot.existingReportId!,
                      cancelReason,
                    });
                    setCancelModalOpen(false);
                    if (!res.ok) {
                      setFeedback({ ok: false, text: res.error ?? 'ยกเลิกไม่สำเร็จ' });
                      return;
                    }
                    setFeedback({ ok: true, text: res.message ?? 'ยกเลิกเรียบร้อยแล้ว' });
                    router.refresh();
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

      {/* Pending Loans Reference Modal */}
      {loanModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLoanModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-[#38bdf8]/70 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <h3 className="text-base font-bold text-cyan-200">
                สัญญายืมเงินทดรองคงค้าง (assoc.loan_contracts)
              </h3>
              <button
                type="button"
                onClick={() => setLoanModalOpen(false)}
                className="rounded-lg border border-white/25 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/15 text-amber-200">
                  <tr>
                    <th className="py-2 pr-2">เลขสัญญา / วันที่</th>
                    <th className="py-2 pr-2">ผู้ยืม / วัตถุประสงค์</th>
                    <th className="py-2 pr-2 text-right">วงเงิน</th>
                    <th className="py-2 text-right">คงค้าง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {snapshot.pendingLoans.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-2">
                        <div className="font-mono text-amber-200">{l.contract_no || '-'}</div>
                        <div className="text-[11px] text-slate-300">
                          {formatThaiShortDate(l.contract_date)}
                        </div>
                      </td>
                      <td className="py-2 pr-2">
                        <div className="font-semibold text-white">{l.borrower_name}</div>
                        <div className="text-[11px] text-slate-300">{l.purpose}</div>
                      </td>
                      <td className="py-2 pr-2 text-right font-mono">
                        {formatBaht(l.principal_amount)}
                      </td>
                      <td className="py-2 text-right font-mono font-bold text-amber-200">
                        {formatBaht(l.outstanding_amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td colSpan={3} className="py-2 text-right text-cyan-200">
                      รวมค้างชำระตามทะเบียนสัญญา
                    </td>
                    <td className="py-2 text-right font-mono text-cyan-200">
                      {formatBaht(snapshot.pendingLoansTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}