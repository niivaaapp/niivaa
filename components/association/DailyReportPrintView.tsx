// components/association/DailyReportPrintView.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, Printer } from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import type { DailyReportSnapshotDTO } from '@/lib/association/finance-ledger-engine';
import {
  applyDigitMode,
  formatBahtByDigitMode,
  formatThaiFullDate,
  normalizeDigitMode,
  type DigitMode,
} from '@/lib/association/thai-baht-text';

interface Props {
  slug: string;
  association: {
    name_th: string;
    assoc_type: string | null;
    logo_url: string | null;
    seal_image_url: string | null;
    default_digit_mode: string | null;
  };
  signatories: {
    treasurer_name: string | null;
    treasurer_sig_url: string | null;
    president_name: string | null;
    president_sig_url: string | null;
  };
  snapshot: DailyReportSnapshotDTO;
}

const LEADER_PRESETS = [
  'นายกสมาคม',
  'ประธานชมรม',
  'ประธานรุ่น',
  'ประธานมูลนิธิ',
] as const;

function detectDefaultLeaderTitle(
  assocType?: string | null,
  assocName?: string | null
): string {
  const t = (assocType ?? '').trim().toUpperCase();
  const n = (assocName ?? '').trim();
  if (t.includes('FOUNDATION') || t === 'มูลนิธิ' || n.includes('มูลนิธิ')) return 'ประธานมูลนิธิ';
  if (t.includes('ALUMNI') || t.includes('COHORT') || t === 'รุ่น' || n.includes('รุ่น')) {
    return 'ประธานรุ่น';
  }
  if (t.includes('CLUB') || t === 'ชมรม') return 'ประธานชมรม';
  return 'นายกสมาคม';
}

export function DailyReportPrintView({
  slug,
  association,
  signatories,
  snapshot,
}: Props) {
  const [digitMode, setDigitMode] = useState<DigitMode>(() =>
    normalizeDigitMode(association.default_digit_mode)
  );
  const [showDocSummary, setShowDocSummary] = useState(true);
  const [showPassbookCol, setShowPassbookCol] = useState(true);
  const [showCustodyCommittee, setShowCustodyCommittee] = useState(true);
  const [showDigitalSigs, setShowDigitalSigs] = useState(false);
  const [showSeal, setShowSeal] = useState(false);

  const [treasurerName, setTreasurerName] = useState(
    (signatories.treasurer_name ?? '').trim()
  );
  const [leaderName, setLeaderName] = useState(
    (signatories.president_name ?? '').trim()
  );
  const [leaderTitle, setLeaderTitle] = useState(() =>
    detectDefaultLeaderTitle(association.assoc_type, association.name_th)
  );
  const [custody1, setCustody1] = useState('');
  const [custody2, setCustody2] = useState('');
  const [custody3, setCustody3] = useState('');

  return (
    <div className="min-h-screen bg-slate-200 py-6 text-[#0a1128] print:bg-white print:py-0">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Controls */}
      <div className="mx-auto mb-4 max-w-[210mm] space-y-3 rounded-2xl border border-amber-400/50 bg-[#002B49] p-4 text-white shadow-lg print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Eye className="h-4 w-4 text-[#facc15]" />
            <span>ตั้งค่าการพิมพ์รายงานเงินคงเหลือประจำวัน (A4)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/daily-report?date=${snapshot.reportDate}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับหน้ารายงาน
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128] hover:bg-amber-300"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ / บันทึก PDF (A4)
            </button>
          </div>
        </div>

        <p className="text-[11px] text-amber-200 sm:hidden">
          หากเปิดผ่านแชท LINE ให้กดเปิดใน Safari หรือ Chrome ก่อนสั่งพิมพ์ / บันทึก PDF
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/15 bg-[#0a1128]/70 px-3 py-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-cyan-200">ตัวเลข:</span>
            {(['ARABIC', 'THAI'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDigitMode(m)}
                className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                  digitMode === m
                    ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                    : 'border-white/25 bg-[#002B49] text-slate-100'
                }`}
              >
                {m === 'ARABIC' ? '0-9' : '๐-๙'}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showPassbookCol}
              onChange={(e) => setShowPassbookCol(e.target.checked)}
              className="accent-[#facc15]"
            />
            ช่องยอดสมุดคู่ฝาก
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showDocSummary}
              onChange={(e) => setShowDocSummary(e.target.checked)}
              className="accent-[#facc15]"
            />
            สรุปช่วงเลขเอกสาร
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showCustodyCommittee}
              onChange={(e) => setShowCustodyCommittee(e.target.checked)}
              className="accent-[#facc15]"
            />
            กรรมการเก็บรักษาเงิน 3 ท่าน
          </label>
          {(signatories.treasurer_sig_url || signatories.president_sig_url) && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showDigitalSigs}
                onChange={(e) => setShowDigitalSigs(e.target.checked)}
                className="accent-[#facc15]"
              />
              ลายเซ็นดิจิทัล
            </label>
          )}
          {association.seal_image_url && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSeal}
                onChange={(e) => setShowSeal(e.target.checked)}
                className="accent-[#facc15]"
              />
              ตราประทับ
            </label>
          )}
        </div>

        <div className="grid gap-2 rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-cyan-200">เหรัญญิก / ผู้จัดทำ</span>
            <input
              value={treasurerName}
              onChange={(e) => setTreasurerName(e.target.value)}
              placeholder="เว้นว่างไว้เพื่อเขียนชื่อเอง"
              className="h-8 w-full rounded border border-white/25 bg-[#002B49] px-2 text-xs text-white"
            />
          </div>
          <div>
            <span className="mb-1 block text-amber-200">ผู้อนุมัติ / ผู้รับทราบ</span>
            <input
              value={leaderName}
              onChange={(e) => setLeaderName(e.target.value)}
              placeholder="เว้นว่างไว้เพื่อเขียนชื่อเอง"
              className="h-8 w-full rounded border border-white/25 bg-[#002B49] px-2 text-xs text-white"
            />
            <div className="mt-1 flex flex-wrap gap-1">
              {LEADER_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setLeaderTitle(p)}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    leaderTitle === p
                      ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                      : 'border-white/25 bg-[#002B49] text-slate-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {showCustodyCommittee && (
            <div className="grid gap-2 sm:col-span-2 sm:grid-cols-3">
              {[
                ['กรรมการเก็บรักษาเงิน คนที่ 1', custody1, setCustody1],
                ['กรรมการเก็บรักษาเงิน คนที่ 2', custody2, setCustody2],
                ['กรรมการเก็บรักษาเงิน คนที่ 3', custody3, setCustody3],
              ].map(([lbl, val, setter]) => (
                <div key={lbl as string}>
                  <span className="mb-0.5 block text-[11px] text-slate-300">
                    {lbl as string}
                  </span>
                  <input
                    value={val as string}
                    onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                    placeholder="เว้นว่างไว้เพื่อเซ็นสด"
                    className="h-8 w-full rounded border border-white/25 bg-[#002B49] px-2 text-xs text-white"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* A4 Sheet */}
      <article className="relative mx-auto w-full max-w-[210mm] overflow-hidden bg-white p-5 text-[10.5px] shadow-lg sm:p-7 print:max-w-none print:p-0 print:shadow-none">
        {snapshot.status !== 'POSTED' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="-rotate-12 rounded-xl border-4 border-amber-700 px-6 py-2 text-3xl font-bold text-amber-700 opacity-15">
              {snapshot.status === 'DRAFT' ? 'ฉบับร่าง / DRAFT' : 'ร่างตรวจสอบ (ยังไม่ปิดงวด)'}
            </div>
          </div>
        )}

        {/* Header */}
        <header className="relative flex items-center justify-between gap-3 border-b-2 border-[#0a1128] pb-2.5">
          <div className="flex items-center gap-3">
            {association.logo_url && (
              <img
                src={association.logo_url}
                alt={association.name_th}
                className="h-14 w-14 object-contain"
              />
            )}
            <div>
              <p className="text-xs font-semibold text-slate-700">{association.name_th}</p>
              <h1 className="text-base font-bold text-[#0a1128]">
                รายงานเงินคงเหลือประจำวัน
              </h1>
              <p className="text-[11px] text-slate-700">
                ประจำวันที่ {formatThaiFullDate(snapshot.reportDate, digitMode)} • ปีบัญชี พ.ศ.{' '}
                {applyDigitMode(snapshot.fiscalYearBe, digitMode)}
              </p>
            </div>
          </div>
          <div className="text-right text-[10px] text-slate-600">
            <p className="font-bold text-[#0a1128]">
              {snapshot.status === 'POSTED' ? 'ปิดงวดแล้ว' : snapshot.status === 'DRAFT' ? 'ฉบับร่าง' : 'ยังไม่ปิดงวด'}
            </p>
            <p>
              ผลต่างกระทบยอด: {formatBahtByDigitMode(snapshot.diffBalance, digitMode)}
            </p>
          </div>
        </header>

        {/* Funds Table */}
        <section className="relative mt-3">
          <h2 className="mb-1 text-[11px] font-bold text-[#0a1128]">
            1. รายละเอียดเงินคงเหลือแยกตามประเภทกองทุน
          </h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-500 px-2 py-1 text-left">กองทุน</th>
                <th className="w-24 border border-slate-500 px-1.5 py-1 text-right">ยกมา</th>
                <th className="w-20 border border-slate-500 px-1.5 py-1 text-right">รับ</th>
                <th className="w-20 border border-slate-500 px-1.5 py-1 text-right">จ่าย</th>
                <th className="w-20 border border-slate-500 px-1.5 py-1 text-right">โอน/ปรับ</th>
                <th className="w-24 border border-slate-500 px-1.5 py-1 text-right">คงเหลือยกไป</th>
                <th className="w-28 border border-slate-500 px-1.5 py-1 text-left">หมายเหตุ</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.fundLines.map((fl) => {
                const other = fl.transfer_in - fl.transfer_out + fl.adjustment_net;
                return (
                  <tr key={fl.fund_type_id}>
                    <td className="border border-slate-400 px-2 py-1">
                      [{fl.code}] {fl.name_th}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                      {formatBahtByDigitMode(fl.opening_balance, digitMode)}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                      {fl.income_amount > 0 ? formatBahtByDigitMode(fl.income_amount, digitMode) : '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                      {fl.expense_amount > 0 ? formatBahtByDigitMode(fl.expense_amount, digitMode) : '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                      {other !== 0 ? formatBahtByDigitMode(other, digitMode) : '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono font-bold">
                      {formatBahtByDigitMode(fl.closing_balance, digitMode)}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-[9.5px]">
                      {fl.note || ''}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-slate-100 font-bold">
                <td colSpan={5} className="border border-slate-500 px-2 py-1 text-right">
                  รวมเงินคงเหลือทุกกองทุน (ฝั่งที่ 2)
                </td>
                <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">
                  {formatBahtByDigitMode(snapshot.fundTotal, digitMode)}
                </td>
                <td className="border border-slate-500 px-1.5 py-1 text-[9.5px]">บาท</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Accounts Table */}
        <section className="relative mt-3">
          <h2 className="mb-1 text-[11px] font-bold text-[#0a1128]">
            2. รายละเอียดแหล่งถือเงินจริง (เงินสด / เงินฝากธนาคาร / ลูกหนี้เงินยืม)
          </h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-500 px-2 py-1 text-left">รายการ / เลขที่บัญชี</th>
                <th className="w-24 border border-slate-500 px-1.5 py-1 text-right">ยกมา</th>
                <th className="w-20 border border-slate-500 px-1.5 py-1 text-right">รับ/เข้า</th>
                <th className="w-20 border border-slate-500 px-1.5 py-1 text-right">จ่าย/ออก</th>
                <th className="w-24 border border-slate-500 px-1.5 py-1 text-right">คงเหลือตามบัญชี</th>
                {showPassbookCol && (
                  <th className="w-24 border border-slate-500 px-1.5 py-1 text-right">
                    สมุดคู่ฝาก/นับจริง
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {snapshot.accountLines.map((al) => (
                <tr key={al.key}>
                  <td className="border border-slate-400 px-2 py-1">
                    <span className="font-semibold">{al.label}</span>
                    {al.bank_account_id !== null && (
                      <span className="ml-1.5 font-mono text-[9.5px] text-slate-600">
                        ({applyDigitMode(al.sub_label, digitMode)})
                      </span>
                    )}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                    {formatBahtByDigitMode(al.opening_balance, digitMode)}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                    {al.in_amount > 0 ? formatBahtByDigitMode(al.in_amount, digitMode) : '-'}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                    {al.out_amount > 0 ? formatBahtByDigitMode(al.out_amount, digitMode) : '-'}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1 text-right font-mono font-bold">
                    {formatBahtByDigitMode(al.closing_balance, digitMode)}
                  </td>
                  {showPassbookCol && (
                    <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                      {al.passbook_balance !== null && al.passbook_balance !== undefined
                        ? formatBahtByDigitMode(al.passbook_balance, digitMode)
                        : '-'}
                    </td>
                  )}
                </tr>
              ))}
              <tr>
                <td colSpan={4} className="border border-slate-400 px-2 py-1">
                  ลูกหนี้สัญญายืมเงินทดรองคงค้าง
                </td>
                <td className="border border-slate-400 px-1.5 py-1 text-right font-mono">
                  {formatBahtByDigitMode(snapshot.loanBalance, digitMode)}
                </td>
                {showPassbookCol && (
                  <td className="border border-slate-400 px-1.5 py-1 text-right">-</td>
                )}
              </tr>
              <tr className="bg-slate-100 font-bold">
                <td colSpan={4} className="border border-slate-500 px-2 py-1 text-right">
                  รวมแหล่งถือเงินจริงทั้งสิ้น (ฝั่งที่ 1) • ผลต่าง ={' '}
                  {formatBahtByDigitMode(snapshot.diffBalance, digitMode)}
                </td>
                <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">
                  {formatBahtByDigitMode(snapshot.actualTotal, digitMode)}
                </td>
                {showPassbookCol && (
                  <td className="border border-slate-500 px-1.5 py-1 text-[9.5px]">บาท</td>
                )}
              </tr>
            </tbody>
          </table>
        </section>

        {/* Doc summary */}
        {showDocSummary && (
          <section className="relative mt-3">
            <h2 className="mb-1 text-[11px] font-bold text-[#0a1128]">
              3. สรุปช่วงเลขที่เอกสารประจำวัน
            </h2>
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">ประเภทเอกสาร</th>
                  <th className="border border-slate-400 px-2 py-1 text-center">ช่วงเลขที่</th>
                  <th className="w-16 border border-slate-400 px-2 py-1 text-center">POSTED</th>
                  <th className="w-16 border border-slate-400 px-2 py-1 text-center">ยกเลิก</th>
                  <th className="w-24 border border-slate-400 px-2 py-1 text-right">ยอดรวม (บาท)</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.docSummaries.map((d) => (
                  <tr key={d.prefix}>
                    <td className="border border-slate-400 px-2 py-1">{d.label}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                      {d.firstNo ? applyDigitMode(`${d.firstNo} – ${d.lastNo}`, digitMode) : '-'}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                      {applyDigitMode(d.countPosted, digitMode)}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                      {applyDigitMode(d.countCancelled, digitMode)}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                      {formatBahtByDigitMode(d.totalPosted, digitMode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {snapshot.reportNote && (
          <p className="relative mt-2.5 rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-[10px]">
            <strong>หมายเหตุ:</strong> {snapshot.reportNote}
          </p>
        )}

        {/* Custody Committee Signatories */}
        {showCustodyCommittee && (
          <section className="relative mt-5 break-inside-avoid">
            <p className="mb-3 text-center text-[10.5px] font-semibold text-slate-700">
              คณะกรรมการเก็บรักษาเงินได้ตรวจสอบเงินสดคงเหลือและเอกสารหลักฐานแล้วถูกต้องตรงกัน
            </p>
            <div className="grid grid-cols-3 gap-4 text-center text-[10px]">
              {[custody1, custody2, custody3].map((name, idx) => (
                <div key={idx} className="flex flex-col items-center">
                  <div className="h-6" />
                  <p>ลงชื่อ ......................................</p>
                  <p className="mt-0.5">
                    {name.trim()
                      ? `(${name.trim()})`
                      : '(......................................)'}
                  </p>
                  <p className="text-slate-600">
                    กรรมการเก็บรักษาเงิน คนที่ {applyDigitMode(idx + 1, digitMode)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Treasurer & Leader Signatories */}
        <section className="relative mt-6 grid grid-cols-2 gap-8 break-inside-avoid text-center text-[10.5px]">
          <div className="flex flex-col items-center">
            {showDigitalSigs && signatories.treasurer_sig_url ? (
              <img
                src={signatories.treasurer_sig_url}
                alt="ลายเซ็นเหรัญญิก"
                className="h-9 max-w-[120px] object-contain"
              />
            ) : (
              <div className="h-7" />
            )}
            <p>ลงชื่อ ...................................................</p>
            <p className="mt-0.5">
              {treasurerName.trim()
                ? `(${treasurerName.trim()})`
                : '(...................................................)'}
            </p>
            <p className="text-slate-700">เหรัญญิก / ผู้จัดทำ</p>
          </div>

          <div className="relative flex flex-col items-center">
            {showSeal && association.seal_image_url && (
              <img
                src={association.seal_image_url}
                alt="ตราประทับ"
                className="pointer-events-none absolute -top-2 left-0 h-14 w-14 object-contain opacity-75"
              />
            )}
            {showDigitalSigs && signatories.president_sig_url ? (
              <img
                src={signatories.president_sig_url}
                alt="ลายเซ็นผู้อนุมัติ"
                className="h-9 max-w-[120px] object-contain"
              />
            ) : (
              <div className="h-7" />
            )}
            <p>ลงชื่อ ...................................................</p>
            <p className="mt-0.5">
              {leaderName.trim()
                ? `(${leaderName.trim()})`
                : '(...................................................)'}
            </p>
            <p className="text-slate-700">{leaderTitle} / ผู้รับทราบ</p>
          </div>
        </section>

        <div className="mt-4">
          <NiiVaaWatermarkFooter printMode />
        </div>
      </article>
    </div>
  );
}