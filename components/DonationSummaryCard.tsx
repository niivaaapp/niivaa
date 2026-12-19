'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Gift, Printer, ChevronDown, ChevronRight } from 'lucide-react';

export interface DonatedItemEntry {
  name: string;
  qty: number;
  unit?: string;
}

export interface DonationAssignmentLike {
  id: string;
  session_id?: string;
  role_type: string;
  group_name?: string | null;
  sequence_order?: number;
  note?: string | null;
  extra_details?: {
    org_name?: string;
    org_type?: string;
    affiliation?: string;
    district?: string;
    province?: string;
    cash_amount?: string;
    cash_amount_num?: number;
    items?: string;
    donated_items?: DonatedItemEntry[];
    source_note?: string;
    [key: string]: any;
  } | null;
  event_attendees?: {
    prefix?: string;
    fullname?: string;
    position?: string;
    organization?: string;
  } | null;
}

interface DonationSummaryCardProps {
  assignments: DonationAssignmentLike[];
  eventId?: string;
  title?: string;
  showCashAmount?: boolean;     // false = ซ่อนจำนวนเงิน (สำหรับจอพิธีกร / จอสาธารณะ)
  reportHref?: string;          // ลิงก์ไปหน้าสรุปพิมพ์ A4 แนวตั้ง
  collapsible?: boolean;        // เปิดให้พับ/กางได้ (ค่าเริ่มต้น: true)
  defaultCollapsed?: boolean;   // พับไว้ตั้งแต่เปิดหน้าหรือไม่ (ค่าเริ่มต้น: false)
  headerExtra?: React.ReactNode;
  className?: string;
}

const toArabicDigits = (s: string) =>
  s.replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50));

export function parseCashAmount(extra?: DonationAssignmentLike['extra_details']): number {
  if (!extra) return 0;
  if (typeof extra.cash_amount_num === 'number' && Number.isFinite(extra.cash_amount_num)) {
    return extra.cash_amount_num;
  }
  const raw = typeof extra.cash_amount === 'string' ? toArabicDigits(extra.cash_amount) : '';
  if (!raw.trim()) return 0;
  const cleaned = raw.replace(/,/g, '');
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  return match ? parseFloat(match[0]) : 0;
}

export function parseDonatedItems(extra?: DonationAssignmentLike['extra_details']): DonatedItemEntry[] {
  if (!extra) return [];

  if (Array.isArray(extra.donated_items) && extra.donated_items.length > 0) {
    return extra.donated_items
      .filter((it) => it && String(it.name || '').trim() !== '')
      .map((it) => ({
        name: String(it.name).trim(),
        qty: Number.isFinite(Number(it.qty)) && Number(it.qty) > 0 ? Number(it.qty) : 0,
        unit: String(it.unit || 'ชิ้น').trim() || 'ชิ้น',
      }))
      .filter((it) => it.qty > 0);
  }

  const rawText = typeof extra.items === 'string' ? toArabicDigits(extra.items).trim() : '';
  if (!rawText) return [];

  return rawText
    .split(/[,;\n/]+|\s+และ\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s]+)?$/);
      if (m) {
        return {
          name: m[1].trim(),
          qty: parseFloat(m[2]),
          unit: (m[3] || 'ชิ้น').trim(),
        };
      }
      return { name: part, qty: 1, unit: 'รายการ' };
    });
}

export function formatDonationItemsSummary(items: DonatedItemEntry[]): string {
  return items
    .map((it) => `${it.name} ${it.qty.toLocaleString('th-TH', { maximumFractionDigits: 2 })} ${it.unit || 'ชิ้น'}`)
    .join(', ');
}

function formatNumber(n: number): string {
  return n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
}

export default function DonationSummaryCard({
  assignments,
  eventId,
  title = 'รายชื่อหน่วยงานที่รับมอบทุนบริจาคและสิ่งของจากเจ้าภาพ',
  showCashAmount = true,
  reportHref,
  collapsible = true,
  defaultCollapsed = false,
  headerExtra,
  className = '',
}: DonationSummaryCardProps) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  const { rows, totalCash, itemTotals, totalItemQty } = useMemo(() => {
    const donationItems = assignments
      .filter((a) => a.role_type === 'donation_recipient')
      .sort(
        (a, b) =>
          (a.sequence_order ?? 0) - (b.sequence_order ?? 0) ||
          a.id.localeCompare(b.id)
      );

    let cashSum = 0;
    let qtySum = 0;
    const aggregateMap = new Map<string, { name: string; qty: number; unit: string }>();

    const parsedRows = donationItems.map((item) => {
      const extra = item.extra_details || {};
      const att = item.event_attendees;
      const orgName =
        extra.org_name?.trim() ||
        att?.organization?.trim() ||
        item.group_name?.trim() ||
        att?.fullname?.trim() ||
        'ไม่ระบุหน่วยงาน';

      const repFullname = `${att?.prefix || ''}${att?.fullname || ''}`.trim();
      const showRep = Boolean(repFullname && repFullname !== orgName);

      const metaParts = [
        extra.org_type?.trim(),
        extra.affiliation?.trim(),
        [
          extra.district?.trim() ? `อ.${extra.district.trim()}` : '',
          extra.province?.trim() ? `จ.${extra.province.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' '),
      ].filter(Boolean);

      const cash = parseCashAmount(extra);
      const items = parseDonatedItems(extra);

      cashSum += cash;
      for (const it of items) {
        qtySum += it.qty;
        const unit = (it.unit || 'ชิ้น').trim();
        const key = `${it.name.toLowerCase()}__${unit.toLowerCase()}`;
        const prev = aggregateMap.get(key);
        if (prev) prev.qty += it.qty;
        else aggregateMap.set(key, { name: it.name, qty: it.qty, unit });
      }

      return {
        id: item.id,
        orgName,
        repName: showRep ? repFullname : '',
        repPosition: showRep ? att?.position?.trim() || '' : '',
        metaLine: metaParts.join(' • '),
        cash,
        items,
        rawItemsFallback: !items.length && extra.items?.trim() ? extra.items.trim() : '',
      };
    });

    return {
      rows: parsedRows,
      totalCash: cashSum,
      itemTotals: Array.from(aggregateMap.values()),
      totalItemQty: qtySum,
    };
  }, [assignments]);

  const resolvedReportHref =
    reportHref ??
    (eventId
      ? `/funeraleventdashboard/donations-report?event_id=${encodeURIComponent(eventId)}`
      : '');

  return (
    <section
      className={`bg-[#0b1430]/90 backdrop-blur-md border border-teal-500/35 border-l-[5px] border-l-teal-400 rounded-2xl overflow-hidden shadow-xl ${className}`}
    >
      {/* Header (กดชื่อหรือปุ่มลูกศรเพื่อพับ/กางได้) */}
      <div className="px-4 sm:px-5 py-3.5 bg-teal-950/35 border-b border-teal-500/25 flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => collapsible && setIsCollapsed((c) => !c)}
          className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
            collapsible ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
          }`}
          title={collapsible ? (isCollapsed ? 'กดเพื่อกางตารางสรุป' : 'กดเพื่อพับตารางสรุป') : undefined}
        >
          <div className="p-2 rounded-xl bg-black/40 text-teal-300 shrink-0">
            <Gift size={17} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-teal-300 leading-snug">
              {title}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                รวม <strong className="text-cyan-300">{rows.length}</strong> หน่วยงาน
              </span>
              {showCashAmount && (
                <span>
                  • เงินรวม <strong className="text-amber-300">{formatNumber(totalCash)}</strong> บาท
                </span>
              )}
              {totalItemQty > 0 && (
                <span>
                  • สิ่งของรวม <strong className="text-emerald-300">{formatNumber(totalItemQty)}</strong> หน่วย
                </span>
              )}
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {headerExtra}

          {resolvedReportHref && (
            <Link
              href={resolvedReportHref}
              className="px-3 py-1.5 rounded-xl bg-teal-600/25 hover:bg-teal-600/45 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer size={13} /> สรุปยอด / พิมพ์ A4
            </Link>
          )}

          {collapsible && (
            <button
              type="button"
              onClick={() => setIsCollapsed((c) => !c)}
              className="p-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-teal-300 border border-white/10 transition-colors"
              title={isCollapsed ? 'กางการ์ด' : 'พับการ์ด'}
            >
              {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
          )}
        </div>
      </div>

      {/* เนื้อหาตาราง (ซ่อนเมื่อพับ) */}
      {!isCollapsed && (
        rows.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-400">
            ยังไม่มีรายชื่อหน่วยงานรับมอบในรายการนี้ — เพิ่มได้ที่การ์ด{' '}
            <strong className="text-teal-300">ตัวแทนหน่วยงานรับมอบเงินบริจาค / สิ่งของ</strong>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[520px]">
              <thead className="bg-[#020617]/80 text-slate-300 text-[11px] font-black border-b border-white/10">
                <tr>
                  <th className="py-2.5 px-3 text-center w-14">ลำดับ</th>
                  <th className="py-2.5 px-4">ชื่อหน่วยงาน</th>
                  {showCashAmount && (
                    <th className="py-2.5 px-4 text-right w-36 whitespace-nowrap">จำนวนเงิน (บาท)</th>
                  )}
                  <th className="py-2.5 px-4 w-56">จำนวนสิ่งของ (เช่น พัดลม)</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/10">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-white/5 transition-colors align-top">
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-cyan-300">
                      {idx + 1}
                    </td>

                    <td className="py-2.5 px-4">
                      <div className="font-bold text-white leading-snug">{row.orgName}</div>
                      {row.metaLine && (
                        <div className="text-[11px] text-teal-300/90 mt-0.5">{row.metaLine}</div>
                      )}
                      {row.repName && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          ผู้รับมอบ: {row.repName}
                          {row.repPosition ? ` (${row.repPosition})` : ''}
                        </div>
                      )}
                    </td>

                    {showCashAmount && (
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-300 whitespace-nowrap">
                        {row.cash > 0 ? formatNumber(row.cash) : '-'}
                      </td>
                    )}

                    <td className="py-2.5 px-4">
                      {row.items.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.items.map((it, i) => (
                            <span
                              key={`${row.id}-it-${i}`}
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-500/30 text-emerald-200 text-[11px] font-bold"
                            >
                              {it.name} {formatNumber(it.qty)} {it.unit}
                            </span>
                          ))}
                        </div>
                      ) : row.rawItemsFallback ? (
                        <span className="text-slate-300 text-xs">{row.rawItemsFallback}</span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* แถวเลขรวมยอด */}
              <tfoot className="bg-[#020617]/95 border-t-2 border-teal-500/40 font-black">
                <tr>
                  <td colSpan={2} className="py-3 px-4 text-right text-cyan-300">
                    รวมยอดทั้งสิ้น ({rows.length} หน่วยงาน)
                  </td>

                  {showCashAmount && (
                    <td className="py-3 px-4 text-right font-mono text-base text-amber-300 whitespace-nowrap">
                      {formatNumber(totalCash)}
                    </td>
                  )}

                  <td className="py-3 px-4">
                    {itemTotals.length > 0 ? (
                      <div className="space-y-1">
                        <div className="flex flex-wrap gap-1">
                          {itemTotals.map((agg) => (
                            <span
                              key={`${agg.name}-${agg.unit}`}
                              className="inline-block px-2 py-0.5 rounded-md bg-cyan-950/70 border border-cyan-400/35 text-cyan-200 text-[11px]"
                            >
                              {agg.name} {formatNumber(agg.qty)} {agg.unit}
                            </span>
                          ))}
                        </div>
                        <div className="text-[11px] text-emerald-300">
                          รวมทั้งหมด {formatNumber(totalItemQty)} หน่วย
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500 font-bold text-xs">ไม่มีสิ่งของ</span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )
      )}
    </section>
  );
}