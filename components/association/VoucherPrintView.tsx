// components/association/VoucherPrintView.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, Printer } from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import type { VoucherPrintDataDTO } from '@/lib/association/finance-voucher-types';
import {
  applyDigitMode,
  formatBahtByDigitMode,
  formatThaiFullDate,
  normalizeDigitMode,
  thaiBahtText,
  type DigitMode,
} from '@/lib/association/thai-baht-text';

const APPROVER_TITLE_PRESETS = [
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
  if (t.includes('ASSOC') || t === 'สมาคม' || n.includes('สมาคม')) return 'นายกสมาคม';
  return 'นายกสมาคม';
}

export function VoucherPrintView({ data }: { data: VoucherPrintDataDTO }) {
  const [digitMode, setDigitMode] = useState<DigitMode>(() =>
    normalizeDigitMode(data.association.default_digit_mode)
  );
  const [preparerName, setPreparerName] = useState(
    (data.signatories.preparer_name ?? '').trim()
  );
  const [treasurerName, setTreasurerName] = useState(
    (data.signatories.treasurer_name ?? '').trim()
  );
  const [approverName, setApproverName] = useState(
    (data.signatories.approver_name ?? '').trim()
  );
  const [approverTitle, setApproverTitle] = useState(() =>
    detectDefaultLeaderTitle(data.association.assoc_type, data.association.name_th)
  );
  const [showDigitalSigs, setShowDigitalSigs] = useState(false);
  const [showSeal, setShowSeal] = useState(false);
  const [showAttachment, setShowAttachment] = useState(Boolean(data.attachment_url));

  const isCancelled = data.status === 'CANCELLED';
  const isDraft = data.status === 'DRAFT';

  const methods: Array<{ code: string; label: string }> = [
    { code: 'CASH', label: 'เงินสด' },
    { code: 'TRANSFER', label: 'โอนเงินธนาคาร' },
    { code: 'CHEQUE', label: 'เช็คธนาคาร' },
  ];
  const activeMethod = data.payment_method ?? (data.bank_account_no ? 'TRANSFER' : 'CASH');

  return (
    <div className="min-h-screen bg-slate-200 py-6 text-[#0a1128] print:bg-white print:py-0">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* แผงควบคุมก่อนพิมพ์ (ซ่อนเมื่อสั่งพิมพ์) */}
      <div className="mx-auto mb-4 max-w-[210mm] space-y-3 rounded-2xl border border-amber-400/50 bg-[#002B49] p-4 text-white shadow-lg print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Eye className="h-4 w-4 text-[#facc15]" />
            <span>ตั้งค่าการพิมพ์ใบสำคัญจ่าย (A4)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/smartassociation/${encodeURIComponent(data.slug)}/finance/vouchers`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับทะเบียนใบสำคัญจ่าย
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128] shadow hover:bg-amber-300"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ / บันทึก PDF (A4)
            </button>
          </div>
        </div>

        <p className="text-[11px] text-amber-200 sm:hidden">
          หากเปิดผ่านแชท LINE ให้กดเปิดใน Safari หรือ Chrome ก่อนสั่งพิมพ์ / บันทึก PDF
        </p>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 px-3 py-2 text-xs">
          <span className="font-semibold text-cyan-200">ตัวเลข:</span>
          {(
            [
              ['ARABIC', 'เลขอารบิก (0-9)'],
              ['THAI', 'เลขไทย (๐-๙)'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDigitMode(key)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                digitMode === key
                  ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                  : 'border-white/25 bg-[#002B49] text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}

          {(data.signatories.treasurer_sig_url || data.signatories.approver_sig_url) && (
            <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showDigitalSigs}
                onChange={(e) => setShowDigitalSigs(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#facc15]"
              />
              แสดงลายเซ็นดิจิทัล
            </label>
          )}
          {data.association.seal_image_url && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSeal}
                onChange={(e) => setShowSeal(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#facc15]"
              />
              แสดงตราประทับ
            </label>
          )}
          {data.attachment_url && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showAttachment}
                onChange={(e) => setShowAttachment(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#facc15]"
              />
              พิมพ์ภาพบิลหลักฐานแนบ
            </label>
          )}
        </div>

        <div className="grid gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs sm:grid-cols-3">
          <div className="space-y-1">
            <span className="font-semibold text-cyan-200">ผู้ขอเบิก / ผู้จัดทำ</span>
            <input
              type="text"
              value={preparerName}
              onChange={(e) => setPreparerName(e.target.value)}
              placeholder="เว้นว่างไว้เพื่อเขียนชื่อเอง"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400"
            />
          </div>
          <div className="space-y-1">
            <span className="font-semibold text-cyan-200">ผู้จ่ายเงิน (เหรัญญิก)</span>
            <input
              type="text"
              value={treasurerName}
              onChange={(e) => setTreasurerName(e.target.value)}
              placeholder="เว้นว่างไว้เพื่อเขียนชื่อเอง"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400"
            />
          </div>
          <div className="space-y-1">
            <span className="font-semibold text-amber-200">ผู้อนุมัติ</span>
            <input
              type="text"
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              placeholder="เว้นว่างไว้เพื่อเขียนชื่อเอง"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {APPROVER_TITLE_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setApproverTitle(p)}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    approverTitle === p
                      ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                      : 'border-white/25 bg-[#002B49] text-slate-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* แผ่น A4 */}
      <article className="mx-auto w-full max-w-[210mm] bg-white p-4 shadow-lg sm:p-8 print:max-w-none print:p-0 print:shadow-none">
        <div className="relative overflow-hidden rounded border border-slate-400 p-5 text-xs sm:p-7">
          {(isCancelled || isDraft) && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`-rotate-12 rounded-xl border-4 px-6 py-2 text-center text-4xl font-bold tracking-widest opacity-20 ${
                  isCancelled
                    ? 'border-red-700 text-red-700'
                    : 'border-amber-700 text-amber-700'
                }`}
              >
                {isCancelled ? 'ยกเลิก / CANCELLED' : 'ฉบับร่าง / DRAFT'}
              </div>
            </div>
          )}

          {/* หัวเอกสาร */}
          <header className="relative flex items-start justify-between gap-4 border-b-2 border-[#0a1128] pb-3">
            <div className="flex items-start gap-3">
              {data.association.logo_url && (
                <img
                  src={data.association.logo_url}
                  alt={data.association.name_th}
                  className="h-16 w-16 shrink-0 object-contain"
                />
              )}
              <div className="space-y-0.5 leading-snug">
                <p className="text-base font-bold text-[#0a1128]">{data.association.name_th}</p>
                {data.association.name_en && (
                  <p className="text-[10px] text-slate-600">{data.association.name_en}</p>
                )}
                {data.association.address_text && (
                  <p className="text-[10px] text-slate-700">
                    {applyDigitMode(data.association.address_text, digitMode)}
                  </p>
                )}
                <p className="text-[10px] text-slate-600">
                  {[
                    data.association.phone
                      ? `โทร. ${applyDigitMode(data.association.phone, digitMode)}`
                      : '',
                    data.association.registration_no
                      ? `เลขทะเบียน: ${applyDigitMode(data.association.registration_no, digitMode)}`
                      : '',
                    data.association.tax_id
                      ? `เลขผู้เสียภาษี: ${applyDigitMode(data.association.tax_id, digitMode)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join('  •  ')}
                </p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <h1 className="text-xl font-bold text-[#0a1128]">ใบสำคัญจ่าย</h1>
              <p className="text-[10px] font-semibold tracking-wider text-slate-600">
                PAYMENT VOUCHER
              </p>
            </div>
          </header>

          {/* ข้อมูลผู้รับเงิน / เลขที่ */}
          <section className="relative mt-3 grid gap-2 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-7">
              <p>
                <span className="font-semibold text-slate-700">จ่ายให้แก่: </span>
                <span className="font-bold text-[#0a1128]">{data.payee_name}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-700">กองทุน: </span>
                <span>{data.fund_name}</span>
                {data.category_name ? ` • หมวด: ${data.category_name}` : ''}
              </p>
              {data.event_title && (
                <p>
                  <span className="font-semibold text-slate-700">กิจกรรม: </span>
                  <span>{data.event_title}</span>
                </p>
              )}
            </div>
            <div className="space-y-1 sm:col-span-5 sm:text-right">
              <p>
                <span className="font-semibold text-slate-700">เลขที่: </span>
                <span className="font-mono font-bold text-[#0a1128]">
                  {data.voucher_no ? applyDigitMode(data.voucher_no, digitMode) : 'ร่าง (ยังไม่ออกเลข)'}
                </span>
              </p>
              <p>
                <span className="font-semibold text-slate-700">วันที่: </span>
                <span>{formatThaiFullDate(data.voucher_date, digitMode)}</span>
              </p>
              <p className="text-[10px] text-slate-600">
                ปีบัญชี พ.ศ. {applyDigitMode(data.fiscal_year_be, digitMode)}
                {data.is_recurring ? ' • รายจ่ายประจำ' : ''}
              </p>
            </div>
          </section>

          {/* ตารางรายละเอียดการจ่าย */}
          <section className="relative mt-3 overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[480px] border-collapse print:min-w-0">
              <thead>
                <tr className="bg-slate-100 text-[#0a1128]">
                  <th className="w-10 border border-slate-500 px-2 py-2 text-center">ที่</th>
                  <th className="border border-slate-500 px-3 py-2 text-left">รายการจ่ายเงิน</th>
                  <th className="w-36 border border-slate-500 px-3 py-2 text-right">
                    จำนวนเงิน (บาท)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-2 py-3 text-center align-top">
                    {applyDigitMode(1, digitMode)}
                  </td>
                  <td className="min-h-[80px] border border-slate-400 px-3 py-3 align-top leading-relaxed">
                    {applyDigitMode(data.description, digitMode)}
                  </td>
                  <td className="border border-slate-400 px-3 py-3 text-right align-top font-mono font-bold">
                    {formatBahtByDigitMode(data.amount, digitMode)}
                  </td>
                </tr>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={2} className="border border-slate-500 px-3 py-2">
                    <span className="text-slate-700">รวมเป็นเงินทั้งสิ้น (ตัวอักษร): </span>
                    <span className="text-[#0a1128]">({thaiBahtText(data.amount)})</span>
                  </td>
                  <td className="border border-slate-500 px-3 py-2 text-right font-mono text-[#0a1128]">
                    {formatBahtByDigitMode(data.amount, digitMode)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {isCancelled && data.cancel_reason && (
            <div className="relative mt-2 rounded border border-red-400 bg-red-50 px-3 py-1.5 text-[11px] text-red-900">
              <strong>เหตุผลการยกเลิก:</strong> {data.cancel_reason}
            </div>
          )}

          {/* วิธีจ่ายเงิน */}
          <section className="relative mt-4 space-y-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span className="font-semibold text-slate-700">จ่ายโดย:</span>
              {methods.map((m) => (
                <span key={m.code} className="inline-flex items-center gap-1">
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border border-slate-600 text-[9px] font-bold">
                    {activeMethod === m.code ? '✓' : ''}
                  </span>
                  <span>{m.label}</span>
                </span>
              ))}
            </div>
            {(data.bank_label || data.bank_account_no) && (
              <p className="text-[11px] text-slate-700">
                บัญชี: {data.bank_label ?? ''}{' '}
                {data.bank_account_no
                  ? `เลขที่ ${applyDigitMode(data.bank_account_no, digitMode)}`
                  : ''}
              </p>
            )}
            {data.reference_no && (
              <p className="font-mono text-[11px] text-slate-700">
                เลขอ้างอิง/เช็ค/สลิป: {data.reference_no}
              </p>
            )}
          </section>

          {/* ช่องลงนาม 4 ช่อง */}
          <section className="relative mt-8 grid grid-cols-2 gap-x-6 gap-y-8 break-inside-avoid text-center text-[11px]">
            <div className="flex flex-col items-center">
              <div className="h-9" />
              <p>ลงชื่อ ................................................</p>
              <p className="mt-1">
                {preparerName.trim()
                  ? `(${preparerName.trim()})`
                  : '(................................................)'}
              </p>
              <p className="text-slate-700">ผู้ขอเบิก / ผู้จัดทำ</p>
            </div>

            <div className="relative flex flex-col items-center">
              {showSeal && data.association.seal_image_url && (
                <img
                  src={data.association.seal_image_url}
                  alt="ตราประทับสมาคม"
                  className="pointer-events-none absolute -top-2 left-0 h-16 w-16 object-contain opacity-75"
                />
              )}
              {showDigitalSigs && data.signatories.treasurer_sig_url ? (
                <img
                  src={data.signatories.treasurer_sig_url}
                  alt="ลายเซ็นเหรัญญิก"
                  className="h-9 max-w-[130px] object-contain"
                />
              ) : (
                <div className="h-9" />
              )}
              <p>ลงชื่อ ................................................</p>
              <p className="mt-1">
                {treasurerName.trim()
                  ? `(${treasurerName.trim()})`
                  : '(................................................)'}
              </p>
              <p className="text-slate-700">ผู้จ่ายเงิน / เหรัญญิก</p>
            </div>

            <div className="flex flex-col items-center">
              {showDigitalSigs && data.signatories.approver_sig_url ? (
                <img
                  src={data.signatories.approver_sig_url}
                  alt="ลายเซ็นผู้อนุมัติ"
                  className="h-9 max-w-[130px] object-contain"
                />
              ) : (
                <div className="h-9" />
              )}
              <p>ลงชื่อ ................................................</p>
              <p className="mt-1">
                {approverName.trim()
                  ? `(${approverName.trim()})`
                  : '(................................................)'}
              </p>
              <p className="text-slate-700">{approverTitle.trim() || 'นายกสมาคม'} / ผู้อนุมัติ</p>
            </div>

            <div className="flex flex-col items-center">
              <div className="h-9" />
              <p>ลงชื่อ ................................................</p>
              <p className="mt-1">({data.payee_name || '................................................'})</p>
              <p className="text-slate-700">ผู้รับเงิน</p>
            </div>
          </section>

          {/* พื้นที่/ภาพแนบหลักฐาน */}
          {showAttachment && data.attachment_url && (
            <section className="mt-6 break-inside-avoid border-t border-dashed border-slate-400 pt-4">
              <p className="mb-2 text-[11px] font-bold text-[#0a1128]">
                หลักฐานการจ่ายเงินแนบท้าย (บิล / ใบเสร็จร้านค้า / สลิปโอนเงิน)
              </p>
              <img
                src={data.attachment_url}
                alt="หลักฐานใบสำคัญจ่าย"
                className="mx-auto max-h-[340px] rounded border border-slate-300 object-contain"
              />
            </section>
          )}
        </div>

        <div className="mt-3">
          <NiiVaaWatermarkFooter printMode />
        </div>
      </article>
    </div>
  );
}