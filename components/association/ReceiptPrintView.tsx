// components/association/ReceiptPrintView.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, Printer } from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import {
  RECEIPT_SOURCE_LABELS,
  type ReceiptPrintDataDTO,
} from '@/lib/association/finance-receipt-types';
import {
  applyDigitMode,
  formatBahtByDigitMode,
  formatThaiFullDate,
  normalizeDigitMode,
  thaiBahtText,
  type DigitMode,
} from '@/lib/association/thai-baht-text';

type PrintLayoutMode = 'FULL' | 'HALF_DUAL';
type CopyType = 'ORIGINAL' | 'COPY';

interface Props {
  data: ReceiptPrintDataDTO;
  initialLayout?: PrintLayoutMode;
  initialCopyType?: CopyType;
}

function ReceiptSheet({
  data,
  copyType,
  digitMode,
  compact,
  receiverName,
  receiverTitle,
  showDigitalSig,
  showSeal,
}: {
  data: ReceiptPrintDataDTO;
  copyType: CopyType;
  digitMode: DigitMode;
  compact: boolean;
  receiverName: string;
  receiverTitle: string;
  showDigitalSig: boolean;
  showSeal: boolean;
}) {
  const isCancelled = data.status === 'CANCELLED';
  const isDraft = data.status === 'DRAFT';

  const padCls = compact ? 'p-4 text-[10.5px]' : 'p-7 text-xs';
  const titleCls = compact ? 'text-base' : 'text-xl';
  const headerNameCls = compact ? 'text-sm' : 'text-base';
  const logoCls = compact ? 'h-11 w-11' : 'h-16 w-16';
  const cellPad = compact ? 'px-2 py-1' : 'px-3 py-2';

  const methods: Array<{ code: string; label: string }> = [
    { code: 'CASH', label: 'เงินสด' },
    { code: 'TRANSFER', label: 'โอนเงินธนาคาร' },
    { code: 'PROMPTPAY', label: 'พร้อมเพย์' },
    { code: 'CHEQUE', label: 'เช็ค' },
  ];

  const rows =
    data.items.length > 0
      ? data.items
      : [
          {
            id: 'fallback',
            line_order: 1,
            item_label:
              data.note?.trim() ||
              RECEIPT_SOURCE_LABELS[data.receipt_source] ||
              'รายการรับเงิน',
            fund_name: null,
            coverage_year_be: data.coverage_year_be,
            amount: data.total_amount,
          },
        ];

  return (
    <div
      className={`relative overflow-hidden rounded border border-slate-400 bg-white text-[#0a1128] ${padCls}`}
    >
      {/* ลายน้ำ CANCELLED / DRAFT */}
      {(isCancelled || isDraft) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`-rotate-12 rounded-xl border-4 px-6 py-2 text-center font-bold tracking-widest opacity-20 ${
              isCancelled
                ? 'border-red-700 text-red-700'
                : 'border-amber-700 text-amber-700'
            } ${compact ? 'text-2xl' : 'text-4xl'}`}
          >
            {isCancelled ? 'ยกเลิก / CANCELLED' : 'ฉบับร่าง / DRAFT'}
          </div>
        </div>
      )}

      {/* ส่วนหัวเอกสาร */}
      <div className="relative flex items-start justify-between gap-3 border-b-2 border-[#0a1128] pb-2.5">
        <div className="flex items-start gap-2.5">
          {data.association.logo_url && (
            <img
              src={data.association.logo_url}
              alt={data.association.name_th}
              className={`${logoCls} shrink-0 object-contain`}
            />
          )}
          <div className="space-y-0.5 leading-snug">
            <p className={`${headerNameCls} font-bold text-[#0a1128]`}>
              {data.association.name_th}
            </p>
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
                data.association.email ? `อีเมล: ${data.association.email}` : '',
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
          <span
            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${
              copyType === 'ORIGINAL'
                ? 'border-[#0a1128] bg-[#0a1128] text-white'
                : 'border-slate-500 bg-slate-100 text-[#0a1128]'
            }`}
          >
            {copyType === 'ORIGINAL' ? 'ต้นฉบับ / ORIGINAL' : 'สำเนา / COPY'}
          </span>
          <h1 className={`${titleCls} mt-1 font-bold text-[#0a1128]`}>ใบเสร็จรับเงิน</h1>
          <p className="text-[9.5px] font-semibold tracking-wider text-slate-600">RECEIPT</p>
        </div>
      </div>

      {/* เลขที่ / วันที่ / ผู้จ่ายเงิน */}
      <div className={`relative grid gap-2 sm:grid-cols-12 ${compact ? 'mt-2' : 'mt-3'}`}>
        <div className="space-y-1 sm:col-span-7">
          <p>
            <span className="font-semibold text-slate-700">ได้รับเงินจาก: </span>
            <span className="font-bold text-[#0a1128]">{data.payer_name}</span>
            {data.member_no && (
              <span className="ml-1.5 font-mono text-[10px] text-slate-700">
                (เลขสมาชิก {applyDigitMode(data.member_no, digitMode)})
              </span>
            )}
          </p>
          <p>
            <span className="font-semibold text-slate-700">ประเภทรายรับ: </span>
            <span>{RECEIPT_SOURCE_LABELS[data.receipt_source] ?? data.receipt_source}</span>
            {data.event_title ? ` • ${data.event_title}` : ''}
          </p>
        </div>

        <div className="space-y-1 sm:col-span-5 sm:text-right">
          <p>
            <span className="font-semibold text-slate-700">เลขที่: </span>
            <span className="font-mono font-bold text-[#0a1128]">
              {data.receipt_no ? applyDigitMode(data.receipt_no, digitMode) : 'ร่าง (ยังไม่ออกเลข)'}
            </span>
          </p>
          <p>
            <span className="font-semibold text-slate-700">วันที่: </span>
            <span>{formatThaiFullDate(data.receipt_date, digitMode)}</span>
          </p>
          <p className="text-[10px] text-slate-600">
            ปีบัญชี พ.ศ. {applyDigitMode(data.fiscal_year_be, digitMode)}
          </p>
        </div>
      </div>

      {/* ตารางรายการ */}
      <div className={`relative overflow-x-auto print:overflow-visible ${compact ? 'mt-2' : 'mt-3'}`}>
        <table className="w-full min-w-[480px] border-collapse print:min-w-0">
          <thead>
            <tr className="bg-slate-100 text-[#0a1128]">
              <th className={`w-10 border border-slate-500 text-center ${cellPad}`}>ที่</th>
              <th className={`border border-slate-500 text-left ${cellPad}`}>รายการ</th>
              <th className={`w-36 border border-slate-500 text-left ${cellPad}`}>กองทุน</th>
              <th className={`w-28 border border-slate-500 text-right ${cellPad}`}>
                จำนวนเงิน (บาท)
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, idx) => (
              <tr key={item.id}>
                <td className={`border border-slate-400 text-center ${cellPad}`}>
                  {applyDigitMode(idx + 1, digitMode)}
                </td>
                <td className={`border border-slate-400 ${cellPad}`}>
                  <span>{applyDigitMode(item.item_label, digitMode)}</span>
                  {item.coverage_year_be && (
                    <span className="ml-1 text-[10px] text-slate-600">
                      (ประจำปี พ.ศ. {applyDigitMode(item.coverage_year_be, digitMode)})
                    </span>
                  )}
                </td>
                <td className={`border border-slate-400 text-[10px] text-slate-700 ${cellPad}`}>
                  {item.fund_name || '-'}
                </td>
                <td className={`border border-slate-400 text-right font-mono ${cellPad}`}>
                  {formatBahtByDigitMode(item.amount, digitMode)}
                </td>
              </tr>
            ))}

            {/* แถวรวมสุทธิ + ตัวอักษรภาษาไทย */}
            <tr className="bg-slate-50 font-bold">
              <td colSpan={3} className={`border border-slate-500 ${cellPad}`}>
                <span className="text-slate-700">ตัวอักษร: </span>
                <span className="text-[#0a1128]">({thaiBahtText(data.total_amount)})</span>
              </td>
              <td className={`border border-slate-500 text-right font-mono text-[#0a1128] ${cellPad}`}>
                {formatBahtByDigitMode(data.total_amount, digitMode)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* เหตุผลยกเลิกถ้ามี */}
      {isCancelled && data.cancel_reason && (
        <div className="relative mt-2 rounded border border-red-400 bg-red-50 px-3 py-1.5 text-[10.5px] text-red-900">
          <strong>เหตุผลการยกเลิก:</strong> {data.cancel_reason}
        </div>
      )}

      {/* ช่องทางชำระเงิน & ผู้รับเงิน */}
      <div className={`relative grid gap-3 sm:grid-cols-12 ${compact ? 'mt-2.5' : 'mt-5'}`}>
        <div className="space-y-1 sm:col-span-7">
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-700">ชำระโดย:</span>
            {methods.map((m) => {
              const checked = data.payment_method === m.code;
              return (
                <span key={m.code} className="inline-flex items-center gap-1">
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border border-slate-600 text-[9px] font-bold">
                    {checked ? '✓' : ''}
                  </span>
                  <span>{m.label}</span>
                </span>
              );
            })}
          </div>

          {(data.bank_label || data.bank_account_no) && (
            <p className="text-[10px] text-slate-700">
              บัญชี: {data.bank_label ?? ''}{' '}
              {data.bank_account_no
                ? `เลขที่ ${applyDigitMode(data.bank_account_no, digitMode)}`
                : ''}
            </p>
          )}

          {data.slip_ref_trans_id && (
            <p className="font-mono text-[10px] text-slate-700">
              อ้างอิงสลิป: {data.slip_ref_trans_id}
            </p>
          )}

          <p className="pt-1 font-mono text-[9.5px] text-slate-500">
            รหัสตรวจสอบเอกสาร (Verify Token): {data.verify_token}
          </p>
        </div>

        <div className="relative flex flex-col items-center justify-end text-center sm:col-span-5">
          {showSeal && data.association.seal_image_url && (
            <img
              src={data.association.seal_image_url}
              alt="ตราประทับสมาคม"
              className={`pointer-events-none absolute -top-2 left-2 opacity-75 object-contain ${
                compact ? 'h-12 w-12' : 'h-16 w-16'
              }`}
            />
          )}
          {showDigitalSig && data.signatory.receiver_sig_url ? (
            <img
              src={data.signatory.receiver_sig_url}
              alt="ลายเซ็นผู้รับเงิน"
              className={`${compact ? 'h-8' : 'h-10'} max-w-[130px] object-contain`}
            />
          ) : (
            <div className={compact ? 'h-5' : 'h-8'} />
          )}
          <p>ลงชื่อ .......................................................</p>
          <p className="mt-0.5">
            {receiverName.trim()
              ? `(${receiverName.trim()})`
              : '(.......................................................)'}
          </p>
          <p className="text-[10px] text-slate-700">
            {receiverTitle.trim() || 'เหรัญญิก / ผู้รับเงิน'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function ReceiptPrintView({
  data,
  initialLayout = 'FULL',
  initialCopyType = 'ORIGINAL',
}: Props) {
  const [layout, setLayout] = useState<PrintLayoutMode>(initialLayout);
  const [copyType, setCopyType] = useState<CopyType>(initialCopyType);
  const [digitMode, setDigitMode] = useState<DigitMode>(() =>
    normalizeDigitMode(data.association.default_digit_mode)
  );
  const [receiverName, setReceiverName] = useState(
    (data.signatory.receiver_name ?? '').trim()
  );
  const [receiverTitle, setReceiverTitle] = useState('เหรัญญิก / ผู้รับเงิน');
  const [showDigitalSig, setShowDigitalSig] = useState(false);
  const [showSeal, setShowSeal] = useState(false);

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

      {/* แผงควบคุมก่อนพิมพ์ (ซ่อนเมื่อสั่งพิมพ์) */}
      <div className="mx-auto mb-4 max-w-[210mm] space-y-3 rounded-2xl border border-amber-400/50 bg-[#002B49] p-4 text-white shadow-lg print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Eye className="h-4 w-4 text-[#facc15]" />
            <span>ตั้งค่าการพิมพ์ใบเสร็จรับเงิน (A4)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/smartassociation/${encodeURIComponent(data.slug)}/finance/receipts`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-white hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับทะเบียนใบเสร็จ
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

        <div className="grid gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <span className="font-semibold text-cyan-200">รูปแบบหน้ากระดาษ</span>
            <div className="flex gap-1.5">
              {(
                [
                  ['FULL', 'เต็มหน้า A4'],
                  ['HALF_DUAL', 'ต้นฉบับ+สำเนา (2 ใบ/A4)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLayout(key)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                    layout === key
                      ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                      : 'border-white/25 bg-[#002B49] text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {layout === 'FULL' && (
            <div className="space-y-1">
              <span className="font-semibold text-cyan-200">ประเภทฉบับ</span>
              <div className="flex gap-1.5">
                {(
                  [
                    ['ORIGINAL', 'ต้นฉบับ'],
                    ['COPY', 'สำเนา'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCopyType(key)}
                    className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold ${
                      copyType === key
                        ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                        : 'border-white/25 bg-[#002B49] text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <span className="font-semibold text-cyan-200">รูปแบบตัวเลข</span>
            <div className="flex gap-1.5">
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
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                    digitMode === key
                      ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                      : 'border-white/25 bg-[#002B49] text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="font-semibold text-amber-200">
              ผู้รับเงิน (แก้ไขก่อนพิมพ์ได้)
            </span>
            <input
              type="text"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="เว้นว่างไว้หากต้องการเส้นประเซ็นชื่อ"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <span className="font-semibold text-amber-200">ตำแหน่งผู้รับเงิน</span>
            <input
              type="text"
              value={receiverTitle}
              onChange={(e) => setReceiverTitle(e.target.value)}
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white focus:border-[#facc15] focus:outline-none"
            />
          </div>
          {(data.signatory.receiver_sig_url || data.association.seal_image_url) && (
            <div className="flex flex-wrap gap-4 sm:col-span-2">
              {data.signatory.receiver_sig_url && (
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showDigitalSig}
                    onChange={(e) => setShowDigitalSig(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#facc15]"
                  />
                  แสดงลายเซ็นดิจิทัลเหรัญญิก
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
                  แสดงตราประทับสมาคม
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      {/* แผ่นพิมพ์ A4 */}
      <article className="mx-auto w-full max-w-[210mm] bg-white p-4 shadow-lg sm:p-6 print:max-w-none print:p-0 print:shadow-none">
        {layout === 'FULL' ? (
          <>
            <ReceiptSheet
              data={data}
              copyType={copyType}
              digitMode={digitMode}
              compact={false}
              receiverName={receiverName}
              receiverTitle={receiverTitle}
              showDigitalSig={showDigitalSig}
              showSeal={showSeal}
            />
            <div className="mt-4">
              <NiiVaaWatermarkFooter printMode />
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <ReceiptSheet
              data={data}
              copyType="ORIGINAL"
              digitMode={digitMode}
              compact
              receiverName={receiverName}
              receiverTitle={receiverTitle}
              showDigitalSig={showDigitalSig}
              showSeal={showSeal}
            />

            <div className="flex items-center gap-2 text-[10px] text-slate-500">
              <span className="flex-1 border-t border-dashed border-slate-500" />
              <span>✂ ตัดตามรอยประ (ด้านบน: ต้นฉบับ / ด้านล่าง: สำเนา)</span>
              <span className="flex-1 border-t border-dashed border-slate-500" />
            </div>

            <ReceiptSheet
              data={data}
              copyType="COPY"
              digitMode={digitMode}
              compact
              receiverName={receiverName}
              receiverTitle={receiverTitle}
              showDigitalSig={showDigitalSig}
              showSeal={showSeal}
            />

            <NiiVaaWatermarkFooter printMode />
          </div>
        )}
      </article>
    </div>
  );
}