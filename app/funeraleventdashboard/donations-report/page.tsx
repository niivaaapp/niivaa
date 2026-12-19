'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import {
  type DonationAssignmentLike,
  parseCashAmount,
  parseDonatedItems,
} from '@/components/DonationSummaryCard';
import { ArrowLeft, Printer, Loader2, Eye, EyeOff, Gift } from 'lucide-react';

interface SessionRow {
  id: string;
  title: string;
  session_date: string;
}

const THAI_NUMS = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const THAI_POS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

function readThaiIntGroup(numStr: string): string {
  let out = '';
  const len = numStr.length;
  for (let i = 0; i < len; i++) {
    const d = Number(numStr[i]);
    const pos = len - i - 1;
    if (d === 0) continue;
    if (pos === 1 && d === 1) out += 'สิบ';
    else if (pos === 1 && d === 2) out += 'ยี่สิบ';
    else if (pos === 0 && d === 1 && len > 1 && numStr.slice(0, -1).replace(/0/g, '').length > 0) out += 'เอ็ด';
    else out += THAI_NUMS[d] + THAI_POS[pos];
  }
  return out;
}

function readThaiInt(nStr: string): string {
  const cleaned = nStr.replace(/^0+/, '');
  if (!cleaned) return '';
  if (cleaned.length > 6) {
    const high = cleaned.slice(0, cleaned.length - 6);
    const low = cleaned.slice(cleaned.length - 6);
    const highText = readThaiInt(high) + 'ล้าน';
    const lowClean = low.replace(/^0+/, '');
    if (!lowClean) return highText;
    if (lowClean === '1') return highText + 'เอ็ด';
    return highText + readThaiIntGroup(lowClean);
  }
  return readThaiIntGroup(cleaned);
}

function toThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'ศูนย์บาทถ้วน';
  const [intPart, decPart] = amount.toFixed(2).split('.');
  const bahtText = readThaiInt(intPart) || 'ศูนย์';
  const satangText = readThaiInt(decPart);
  return satangText ? `${bahtText}บาท${satangText}สตางค์` : `${bahtText}บาทถ้วน`;
}

function formatNum(n: number): string {
  return n.toLocaleString('th-TH', { maximumFractionDigits: 2 });
}

function DonationsReportContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id') || '';

  const [eventData, setEventData] = useState<any>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [rows, setRows] = useState<DonationAssignmentLike[]>([]);
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [showCashInPrint, setShowCashInPrint] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }

    const loadData = async () => {
      setIsLoading(true);
      try {
        const [evtRes, sessRes, donRes] = await Promise.all([
          supabase.from('events').select('*').eq('id', eventId).single(),
          supabase
            .from('funeral_sessions')
            .select('id, title, session_date')
            .eq('event_id', eventId)
            .order('session_date', { ascending: true }),
          supabase
            .from('funeral_role_assignments')
            .select(`
              id, session_id, role_type, group_name, sequence_order, note, extra_details,
              event_attendees ( prefix, fullname, position, organization )
            `)
            .eq('event_id', eventId)
            .eq('role_type', 'donation_recipient')
            .order('sequence_order', { ascending: true }),
        ]);

        if (evtRes.data) setEventData(evtRes.data);
        if (sessRes.data) setSessions(sessRes.data as SessionRow[]);
        if (donRes.data) setRows(donRes.data as DonationAssignmentLike[]);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [eventId, supabase]);

  const summary = useMemo(() => {
    const filtered =
      sessionFilter === 'all' ? rows : rows.filter((r) => r.session_id === sessionFilter);

    let totalCash = 0;
    let totalItemQty = 0;
    const itemMap = new Map<string, { name: string; qty: number; unit: string }>();
    const orgTypeMap = new Map<string, number>();

    const parsed = filtered.map((item) => {
      const extra = item.extra_details || {};
      const att = item.event_attendees;
      const orgName =
        extra.org_name?.trim() ||
        att?.organization?.trim() ||
        item.group_name?.trim() ||
        att?.fullname?.trim() ||
        'ไม่ระบุหน่วยงาน';
      const orgType = extra.org_type?.trim() || 'ไม่ระบุประเภท';
      orgTypeMap.set(orgType, (orgTypeMap.get(orgType) || 0) + 1);

      const repFullname = `${att?.prefix || ''}${att?.fullname || ''}`.trim();
      const showRep = Boolean(repFullname && repFullname !== orgName);
      const locationText = [
        extra.district?.trim() ? `อ.${extra.district.trim()}` : '',
        extra.province?.trim() ? `จ.${extra.province.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const cash = parseCashAmount(extra);
      const items = parseDonatedItems(extra);
      totalCash += cash;

      for (const it of items) {
        totalItemQty += it.qty;
        const unit = (it.unit || 'ชิ้น').trim();
        const key = `${it.name.toLowerCase()}__${unit.toLowerCase()}`;
        const prev = itemMap.get(key);
        if (prev) prev.qty += it.qty;
        else itemMap.set(key, { name: it.name, qty: it.qty, unit });
      }

      return {
        id: item.id,
        orgName,
        orgType: extra.org_type?.trim() || '',
        affiliation: extra.affiliation?.trim() || '',
        locationText,
        repName: showRep ? repFullname : '',
        repPosition: showRep ? att?.position?.trim() || '' : '',
        sourceNote: extra.source_note?.trim() || '',
        cash,
        items,
      };
    });

    return {
      items: parsed,
      totalCash,
      totalItemQty,
      itemTotals: Array.from(itemMap.values()),
      orgTypeCounts: Array.from(orgTypeMap.entries()),
    };
  }, [rows, sessionFilter]);

  const printedAt = new Date().toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-200 flex items-center justify-center p-6">
        ไม่พบรหัสงาน (event_id)
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 print:bg-white print:text-slate-900 font-sans pb-12 print:pb-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page { size: A4 portrait; margin: 12mm; }
            @media print {
              html, body { background: #ffffff !important; color: #0f172a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .a4-sheet { box-shadow: none !important; border: none !important; border-radius: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
            }
          `,
        }}
      />

      {/* แถบควบคุมด้านบน (ซ่อนตอนพิมพ์) */}
      <div className="print:hidden sticky top-0 z-30 bg-[#0b1430]/95 backdrop-blur-md border-b border-white/10 px-4 py-3">
        <div className="max-w-[210mm] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/funeraleventdashboard/roles?event_id=${encodeURIComponent(eventId)}`}
              className="p-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-slate-200"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <h1 className="text-sm font-black text-cyan-300 flex items-center gap-1.5">
                <Gift size={16} /> รายงานสรุปการมอบทุนและสิ่งของ (A4 แนวตั้ง)
              </h1>
              <p className="text-[11px] text-slate-400">จัดหน้าพร้อมพิมพ์เพื่อมอบให้ผู้เกี่ยวข้องตรวจสอบ</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sessions.length > 1 && (
              <select
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value)}
                className="bg-black/60 border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-200 outline-none"
              >
                <option value="all">รวมทุกรอบพิธี</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowCashInPrint((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all ${
                showCashInPrint
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-800 border-white/15 text-slate-300'
              }`}
            >
              {showCashInPrint ? <Eye size={14} /> : <EyeOff size={14} />}
              {showCashInPrint ? 'แสดงจำนวนเงิน' : 'ซ่อนจำนวนเงิน'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center gap-1.5 border border-cyan-400/40 shadow-lg"
            >
              <Printer size={15} /> พิมพ์เอกสาร A4
            </button>
          </div>
        </div>
      </div>

      {/* ตัวแผ่นกระดาษ A4 แนวตั้ง */}
      <div className="px-3 sm:px-6 pt-6 print:p-0">
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-cyan-400">
            <Loader2 size={28} className="animate-spin" />
            <span className="text-sm font-bold">กำลังประมวลผลรายงาน...</span>
          </div>
        ) : (
          <article className="a4-sheet max-w-[210mm] mx-auto bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-10 space-y-6">
            {/* หัวกระดาษแบบเรียบหรู */}
            <header className="relative border-b-2 border-slate-900 pb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-block px-2.5 py-0.5 rounded-full bg-teal-900 text-teal-100 text-[10px] font-bold tracking-wider uppercase">
                    รายงานสรุปยอดมอบทุนและสิ่งของเพื่อสาธารณกุศล
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                    {eventData?.title || 'งานบำเพ็ญกุศลและพิธีฌาปนกิจ'}
                  </h2>
                  {eventData?.meta_data?.deceased_name && (
                    <p className="text-sm font-bold text-slate-700">
                      อุทิศแด่: {eventData.meta_data.deceased_name}
                    </p>
                  )}
                  <p className="text-xs text-slate-600">
                    {eventData?.location_hotel || eventData?.meta_data?.merit_venue_name || ''}
                    {eventData?.location_province ? ` จ.${eventData.location_province}` : ''}
                  </p>
                </div>

                <div className="text-right text-[11px] text-slate-500 shrink-0">
                  <div className="font-bold text-slate-700">วันที่พิมพ์รายงาน</div>
                  <div>{printedAt}</div>
                  {sessionFilter !== 'all' && (
                    <div className="mt-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                      {sessions.find((s) => s.id === sessionFilter)?.title}
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* กล่องตัวเลขสรุปด้านบน */}
            <section className={`grid gap-3 ${showCashInPrint ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-3.5 break-inside-avoid">
                <div className="text-[11px] font-bold text-slate-500">จำนวนหน่วยงานที่รับมอบ</div>
                <div className="text-2xl font-black text-slate-900 mt-0.5 font-mono">
                  {summary.items.length} <span className="text-xs font-sans font-bold text-slate-600">หน่วยงาน</span>
                </div>
                {summary.orgTypeCounts.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {summary.orgTypeCounts.map(([type, count]) => (
                      <span
                        key={type}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-bold"
                      >
                        {type} {count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {showCashInPrint && (
                <div className="rounded-xl border border-teal-700/30 bg-teal-50/70 p-3.5 break-inside-avoid">
                  <div className="text-[11px] font-bold text-teal-800">ยอดเงินมอบทุนรวมทั้งสิ้น</div>
                  <div className="text-2xl font-black text-teal-950 mt-0.5 font-mono">
                    {formatNum(summary.totalCash)}{' '}
                    <span className="text-xs font-sans font-bold text-teal-800">บาท</span>
                  </div>
                  <div className="text-[10px] text-teal-900/80 mt-1.5 font-semibold leading-snug">
                    ({toThaiBahtText(summary.totalCash)})
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-amber-700/30 bg-amber-50/60 p-3.5 break-inside-avoid">
                <div className="text-[11px] font-bold text-amber-900">ยอดสิ่งของที่มอบรวม</div>
                <div className="text-2xl font-black text-slate-900 mt-0.5 font-mono">
                  {formatNum(summary.totalItemQty)}{' '}
                  <span className="text-xs font-sans font-bold text-slate-700">หน่วย</span>
                </div>
                {summary.itemTotals.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {summary.itemTotals.map((agg) => (
                      <span
                        key={`${agg.name}-${agg.unit}`}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-amber-400/50 text-slate-800 font-bold"
                      >
                        {agg.name} {formatNum(agg.qty)} {agg.unit}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* ตารางรายชื่อหน่วยงาน (ออกแบบลงตัวกับ A4 แนวตั้ง) */}
            <section>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-1.5 border border-slate-900 text-center w-9">ที่</th>
                    <th className="py-2 px-2.5 border border-slate-900 text-left">
                      หน่วยงาน / สังกัด / ที่ตั้ง / ผู้รับมอบ
                    </th>
                    {showCashInPrint && (
                      <th className="py-2 px-2 border border-slate-900 text-right w-24 whitespace-nowrap">
                        จำนวนเงิน (บาท)
                      </th>
                    )}
                    <th className="py-2 px-2 border border-slate-900 text-left w-40">
                      สิ่งของที่มอบและจำนวน
                    </th>
                    <th className="py-2 px-1.5 border border-slate-900 text-center w-20 whitespace-nowrap">
                      ลงชื่อรับมอบ
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {summary.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showCashInPrint ? 5 : 4}
                        className="py-10 text-center border border-slate-300 text-slate-500"
                      >
                        ยังไม่มีรายการหน่วยงานรับมอบในงานนี้
                      </td>
                    </tr>
                  ) : (
                    summary.items.map((row, idx) => (
                      <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="py-2 px-1.5 border border-slate-300 text-center font-mono font-bold align-top">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-300 align-top space-y-0.5">
                          <div className="font-bold text-slate-900 text-xs leading-snug">
                            {row.orgName}
                            {row.orgType && (
                              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-200/80 text-slate-700">
                                {row.orgType}
                              </span>
                            )}
                          </div>
                          {(row.affiliation || row.locationText) && (
                            <div className="text-[10px] text-slate-600">
                              {[row.affiliation, row.locationText].filter(Boolean).join(' • ')}
                            </div>
                          )}
                          {row.repName && (
                            <div className="text-[10px] text-slate-700">
                              ผู้รับมอบ: <span className="font-semibold">{row.repName}</span>
                              {row.repPosition ? ` (${row.repPosition})` : ''}
                            </div>
                          )}
                          {row.sourceNote && (
                            <div className="text-[9.5px] text-slate-500 italic">
                              หมายเหตุ: {row.sourceNote}
                            </div>
                          )}
                        </td>

                        {showCashInPrint && (
                          <td className="py-2 px-2 border border-slate-300 text-right font-mono font-bold align-top whitespace-nowrap">
                            {row.cash > 0 ? formatNum(row.cash) : '-'}
                          </td>
                        )}

                        <td className="py-2 px-2 border border-slate-300 align-top">
                          {row.items.length > 0 ? (
                            <ul className="space-y-0.5">
                              {row.items.map((it, i) => (
                                <li key={`${row.id}-it-${i}`} className="flex justify-between gap-2">
                                  <span>{it.name}</span>
                                  <span className="font-mono font-bold whitespace-nowrap">
                                    {formatNum(it.qty)} {it.unit}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-2 px-1.5 border border-slate-300 align-bottom text-center">
                          <div className="border-b border-dotted border-slate-400 h-6 mx-1" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>

                {summary.items.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 font-black text-slate-900">
                      <td colSpan={2} className="py-2.5 px-2.5 border border-slate-400 text-right">
                        รวมทั้งสิ้น ({summary.items.length} หน่วยงาน)
                      </td>
                      {showCashInPrint && (
                        <td className="py-2.5 px-2 border border-slate-400 text-right font-mono text-xs whitespace-nowrap">
                          {formatNum(summary.totalCash)}
                        </td>
                      )}
                      <td className="py-2.5 px-2 border border-slate-400 text-[10px]" colSpan={2}>
                        {summary.itemTotals.length > 0
                          ? summary.itemTotals
                              .map((agg) => `${agg.name} ${formatNum(agg.qty)} ${agg.unit}`)
                              .join(' • ')
                          : 'ไม่มีสิ่งของ'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </section>

            {/* ช่องลงชื่อผู้เกี่ยวข้องตรวจสอบท้ายแผ่น */}
            <footer className="pt-8 grid grid-cols-3 gap-4 text-center text-[11px] break-inside-avoid">
              {['ผู้จัดทำรายงาน', 'ผู้ตรวจสอบ', 'ตัวแทนเจ้าภาพ'].map((roleLabel) => (
                <div key={roleLabel} className="space-y-2">
                  <div className="pt-6 border-b border-dotted border-slate-500 mx-2" />
                  <div className="text-slate-600">( .................................................. )</div>
                  <div className="font-bold text-slate-800">{roleLabel}</div>
                  <div className="text-[10px] text-slate-500">วันที่ ....... / ....... / .......</div>
                </div>
              ))}
            </footer>
          </article>
        )}
      </div>
    </div>
  );
}

export default function DonationsReportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#020617] text-cyan-400 flex items-center justify-center font-bold">
          กำลังโหลดรายงาน...
        </div>
      }
    >
      <RouteGuard allowedRoles={['admin', 'mc']}>
        <DonationsReportContent />
      </RouteGuard>
    </Suspense>
  );
}