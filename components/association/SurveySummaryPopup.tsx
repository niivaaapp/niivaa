// components/association/SurveySummaryPopup.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Printer, Search, Users, X } from 'lucide-react';
import {
  inferGenderFallback,
  type SurveyResponseDTO,
  type SurveySummaryStats,
} from '@/lib/association/survey-types';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  summary: SurveySummaryStats;
  responses: SurveyResponseDTO[];
  printHref?: string; // ส่งเฉพาะฝั่งแอดมิน หรือซ่อนตามสิทธิ์
}

type TabFilter = 'ATTENDING' | 'NOT_ATTENDING' | 'UNDECIDED' | 'ALL';

const TRAVEL_LABEL: Record<string, string> = {
  CLUB_BUS: 'รถส่วนกลางชมรม',
  CARPOOL: 'จับกลุ่มร่วมรถ',
  SELF_DRIVE: 'รถส่วนตัว',
};

function compareMemberNo(a?: string | null, b?: string | null): number {
  const sa = (a ?? '').trim();
  const sb = (b ?? '').trim();
  if (!sa && !sb) return 0;
  if (!sa) return 1;
  if (!sb) return -1;
  return sa.localeCompare(sb, 'th', { numeric: true, sensitivity: 'base' });
}

export function SurveySummaryPopup({
  open,
  onClose,
  title,
  summary,
  responses,
  printHref,
}: Props) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabFilter>('ATTENDING');

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const activeTab: TabFilter =
    tab === 'UNDECIDED' && summary.undecidedMembers === 0 ? 'ATTENDING' : tab;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...responses]
      .sort((a, b) => {
        const noCmp = compareMemberNo(a.member_no, b.member_no);
        if (noCmp !== 0) return noCmp;
        return a.member_name.localeCompare(b.member_name, 'th');
      })
      .filter((r) => (activeTab === 'ALL' ? true : r.attendance_status === activeTab))
      .filter((r) => {
        if (!q) return true;
        const compNames = r.companions.map((c) => c.full_name).join(' ');
        return `${r.member_no ?? ''} ${r.member_name} ${compNames}`.toLowerCase().includes(q);
      });
  }, [responses, activeTab, search]);

  if (!open) return null;

  const tabOptions: Array<[TabFilter, string]> = [
    ['ATTENDING', `เข้าร่วม (${summary.attendingMembers.total})`],
    ['NOT_ATTENDING', `ไม่เข้าร่วม (${summary.notAttendingMembers})`],
    ...(summary.undecidedMembers > 0
      ? ([['UNDECIDED', `ยังไม่แน่ใจ (${summary.undecidedMembers})`]] as Array<
          [TabFilter, string]
        >)
      : []),
    ['ALL', `ทั้งหมด (${responses.length})`],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="สรุปจำนวนผู้เข้าร่วมกิจกรรม"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-[#f59e0b]/80 bg-[#0d3b43] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header โทน Teal + Amber Gold */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#f59e0b]/40 bg-[#092b31] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Users className="h-5 w-5 shrink-0 text-[#fcd34d]" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">สรุปยอดผู้ตอบแบบสำรวจ</h2>
              <p className="truncate text-xs text-amber-100/90">{title}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {printHref && (
              <Link
                href={printHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#fcd34d]/70 bg-[#f59e0b]/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-[#f59e0b]/30"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์สรุป A4
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/25 p-1.5 text-slate-200 transition hover:border-white hover:text-white"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* เนื้อหากลาง: มือถือเลื่อนต่อเนื่องได้ทั้งก้อน / จอใหญ่ตรึง KPI แล้วเลื่อนเฉพาะตาราง */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:overflow-hidden">
          {/* การ์ดสรุปยอด ชาย / หญิง / รวม */}
          <div className="grid shrink-0 grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-4 sm:p-4">
            <div className="rounded-xl border border-[#38bdf8]/50 bg-[#092b31] p-3 text-center">
              <p className="text-xs font-medium text-sky-200">ชาย (รวมผู้ติดตาม)</p>
              <p className="mt-1 text-3xl font-bold text-[#38bdf8]">{summary.attendingGrand.male}</p>
              <p className="text-[11px] text-slate-300">
                สมาชิก {summary.attendingMembers.male} • ผู้ติดตาม {summary.attendingCompanions.male}
              </p>
            </div>
            <div className="rounded-xl border border-[#fbbf24]/50 bg-[#092b31] p-3 text-center">
              <p className="text-xs font-medium text-amber-200">หญิง (รวมผู้ติดตาม)</p>
              <p className="mt-1 text-3xl font-bold text-[#fbbf24]">
                {summary.attendingGrand.female}
              </p>
              <p className="text-[11px] text-slate-300">
                สมาชิก {summary.attendingMembers.female} • ผู้ติดตาม {summary.attendingCompanions.female}
              </p>
            </div>
            <div className="rounded-xl border border-[#34d399]/60 bg-[#092b31] p-3 text-center">
              <p className="text-xs font-medium text-emerald-200">รวมผู้เข้าร่วมทั้งหมด</p>
              <p className="mt-1 text-3xl font-bold text-[#34d399]">
                {summary.attendingGrand.total}
              </p>
              <p className="text-[11px] text-slate-300">
                สมาชิก {summary.attendingMembers.total} • ผู้ติดตาม {summary.attendingCompanions.total}
                {summary.attendingGrand.unspecified > 0
                  ? ` • ไม่ระบุเพศ ${summary.attendingGrand.unspecified}`
                  : ''}
              </p>
            </div>
            <div className="rounded-xl border border-white/20 bg-[#092b31] p-3 text-center">
              <p className="text-xs font-medium text-slate-200">ไม่เข้าร่วม / ยังไม่ตอบ</p>
              <p className="mt-1 text-2xl font-bold text-white">
                {summary.notAttendingMembers}{' '}
                <span className="text-sm font-normal text-slate-300">
                  / {summary.pendingMembers}
                </span>
              </p>
              {summary.undecidedMembers > 0 && (
                <p className="text-[11px] text-amber-200">
                  ยังไม่แน่ใจ {summary.undecidedMembers} คน
                </p>
              )}
            </div>
          </div>

          {/* สรุปขนาดเสื้อย่อ */}
          {Object.keys(summary.shirtCounts).length > 0 && (
            <div className="mx-3.5 mb-3 flex shrink-0 flex-wrap items-center gap-1.5 rounded-lg border border-white/15 bg-[#092b31]/70 px-3 py-2 text-xs sm:mx-4">
              <span className="mr-1 font-semibold text-[#fcd34d]">สรุปเสื้อ:</span>
              {Object.entries(summary.shirtCounts).map(([size, count]) => (
                <span
                  key={size}
                  className="rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2 py-0.5 font-mono text-amber-100"
                >
                  {size}: {count}
                </span>
              ))}
            </div>
          )}

          {/* แถบค้นหา + ตัวกรองสถานะ */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-y border-white/15 bg-[#092b31]/60 px-3.5 py-2.5 sm:px-4">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ เลขสมาชิก หรือชื่อผู้ติดตาม..."
                className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] pl-9 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-[#fcd34d] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {tabOptions.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                    activeTab === key
                      ? 'border-[#fcd34d] bg-[#f59e0b]/30 text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* ตารางรายชื่อ Scroll ได้ */}
          <div className="overflow-x-auto px-3.5 py-2 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:px-4">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="sticky top-0 bg-[#0d3b43] text-amber-200">
                <tr className="border-b border-[#f59e0b]/30">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">เลขสมาชิก</th>
                  <th className="py-2 pr-2">ชื่อ–สกุล (ผู้ติดตาม)</th>
                  <th className="py-2 pr-2 text-center">เพศ</th>
                  <th className="py-2 pr-2">การเดินทาง</th>
                  <th className="py-2 pr-2 text-center">เสื้อ</th>
                  <th className="py-2 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-300">
                      ไม่พบรายชื่อที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                ) : (
                  filtered.map((r, i) => {
                    const g = inferGenderFallback(r.member_gender, r.member_name);
                    return (
                      <tr key={r.id} className="hover:bg-white/5">
                        <td className="py-2 pr-2 font-mono text-slate-300">{i + 1}</td>
                        <td className="py-2 pr-2 font-mono text-amber-100">{r.member_no ?? '-'}</td>
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-white">{r.member_name}</div>
                          {r.companions.length > 0 && (
                            <div className="mt-0.5 text-[11px] text-emerald-200">
                              + ผู้ติดตาม:{' '}
                              {r.companions
                                .map(
                                  (c) => `${c.full_name}${c.shirt_size ? ` (${c.shirt_size})` : ''}`
                                )
                                .join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-2 pr-2 text-center">
                          {g === 'M' ? 'ชาย' : g === 'F' ? 'หญิง' : 'ไม่ระบุ'}
                        </td>
                        <td className="py-2 pr-2 text-slate-200">
                          {r.travel_mode ? TRAVEL_LABEL[r.travel_mode] ?? r.travel_mode : '-'}
                        </td>
                        <td className="py-2 pr-2 text-center font-mono text-amber-100">
                          {r.shirt_size ?? '-'}
                        </td>
                        <td className="py-2 text-center">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              r.attendance_status === 'ATTENDING'
                                ? 'bg-emerald-500/25 text-emerald-100'
                                : r.attendance_status === 'NOT_ATTENDING'
                                ? 'bg-slate-500/30 text-slate-200'
                                : 'bg-amber-500/25 text-amber-100'
                            }`}
                          >
                            {r.attendance_status === 'ATTENDING'
                              ? 'เข้าร่วม'
                              : r.attendance_status === 'NOT_ATTENDING'
                              ? 'ไม่เข้าร่วม'
                              : 'ยังไม่แน่ใจ'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer คงที่ด้านล่าง */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/15 bg-[#092b31] px-4 py-2.5 text-xs text-slate-200 sm:px-5">
          <span>
            แสดง <strong className="text-white">{filtered.length}</strong> จาก {responses.length}{' '}
            ราย • รวมผู้เข้าร่วมทั้งสิ้น{' '}
            <strong className="text-[#34d399]">{summary.attendingGrand.total} คน</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/25 bg-[#0a1128] px-4 py-1.5 font-semibold text-white transition hover:border-white"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}