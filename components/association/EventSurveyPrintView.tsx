// components/association/EventSurveyPrintView.tsx
'use client';

import { useMemo, useState } from 'react';
import { Eye, Printer } from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import {
  inferGenderFallback,
  type SurveyResponseDTO,
  type SurveySummaryStats,
} from '@/lib/association/survey-types';

interface Props {
  associationName: string;
  associationType?: string | null;
  logoUrl: string | null;
  surveyTitle: string;
  eventDateText: string;
  locationText: string | null;
  printedAtText: string;
  summary: SurveySummaryStats;
  responses: SurveyResponseDTO[];
  surveyConfig?: Record<string, unknown> | null;
  boardTermLabel?: string | null;
  secretaryName?: string | null;
  secretarySigUrl?: string | null;
  leaderName?: string | null;
  leaderSigUrl?: string | null;
}

const TRAVEL_TH: Record<string, string> = {
  CLUB_BUS: 'รถส่วนกลาง',
  CARPOOL: 'ร่วมรถ',
  SELF_DRIVE: 'รถตนเอง',
};

const LEADER_TITLE_PRESETS = [
  'นายกสมาคม',
  'ประธานชมรม',
  'ประธานรุ่น',
  'ประธานมูลนิธิ',
] as const;

const SUMMARY_GRID_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

function compareMemberNo(a?: string | null, b?: string | null): number {
  const sa = (a ?? '').trim();
  const sb = (b ?? '').trim();
  if (!sa && !sb) return 0;
  if (!sa) return 1;
  if (!sb) return -1;
  return sa.localeCompare(sb, 'th', { numeric: true, sensitivity: 'base' });
}

function detectDefaultLeaderTitle(
  assocType?: string | null,
  assocName?: string | null
): string {
  const t = (assocType ?? '').trim().toUpperCase();
  const n = (assocName ?? '').trim();

  if (t.includes('FOUNDATION') || t === 'มูลนิธิ') return 'ประธานมูลนิธิ';
  if (t.includes('ALUMNI') || t.includes('COHORT') || t.includes('CLASS') || t === 'รุ่น') {
    return 'ประธานรุ่น';
  }
  if (t.includes('CLUB') || t === 'ชมรม') return 'ประธานชมรม';
  if (t.includes('ASSOC') || t === 'สมาคม') return 'นายกสมาคม';

  if (n.includes('มูลนิธิ')) return 'ประธานมูลนิธิ';
  if (n.includes('สมาคม')) return 'นายกสมาคม';
  if (n.includes('รุ่น')) return 'ประธานรุ่น';
  if (n.includes('ชมรม')) return 'ประธานชมรม';
  return 'นายกสมาคม';
}

function readConfigBool(
  cfg: Record<string, unknown> | null | undefined,
  keys: string[]
): boolean | null {
  if (!cfg) return null;
  for (const key of keys) {
    if (typeof cfg[key] === 'boolean') return cfg[key] as boolean;
  }
  return null;
}

function hasPositiveFeeConfig(cfg: Record<string, unknown> | null | undefined): boolean {
  if (!cfg) return false;
  const boolFlag = readConfigBool(cfg, [
    'survey_payment',
    'collect_payment',
    'has_fee',
    'enable_payment',
  ]);
  if (boolFlag === true) return true;
  for (const key of ['member_fee', 'companion_fee', 'fee_per_person', 'estimated_fee']) {
    if (typeof cfg[key] === 'number' && (cfg[key] as number) > 0) return true;
  }
  return false;
}

function extractOptionalPayment(r: SurveyResponseDTO): {
  status: 'PAID' | 'PENDING' | 'OTHER' | null;
  amount: number | null;
  text: string | null;
} {
  const rec = r as unknown as Record<string, unknown>;
  const rawStatus =
    typeof rec.payment_status === 'string' ? rec.payment_status.trim().toUpperCase() : '';
  const rawAmount =
    typeof rec.paid_amount === 'number'
      ? (rec.paid_amount as number)
      : typeof rec.estimated_fee === 'number'
      ? (rec.estimated_fee as number)
      : typeof rec.fee_amount === 'number'
      ? (rec.fee_amount as number)
      : null;

  const amount = rawAmount !== null && rawAmount > 0 ? rawAmount : null;
  if (rawStatus === 'PAID' || rawStatus === 'VERIFIED') {
    return {
      status: 'PAID',
      amount,
      text: amount !== null ? `ชำระแล้ว (${amount.toLocaleString('th-TH')} ฿)` : 'ชำระแล้ว',
    };
  }
  if (rawStatus === 'PENDING' || rawStatus === 'WAITING') {
    return {
      status: 'PENDING',
      amount,
      text: amount !== null ? `รอตรวจ (${amount.toLocaleString('th-TH')} ฿)` : 'รอตรวจ',
    };
  }
  if (amount !== null) {
    return {
      status: 'OTHER',
      amount,
      text: `${amount.toLocaleString('th-TH')} ฿`,
    };
  }
  return { status: null, amount: null, text: null };
}

export function EventSurveyPrintView({
  associationName,
  associationType,
  logoUrl,
  surveyTitle,
  eventDateText,
  locationText,
  printedAtText,
  summary,
  responses,
  surveyConfig,
  boardTermLabel,
  secretaryName,
  secretarySigUrl,
  leaderName,
  leaderSigUrl,
}: Props) {
  const attending = useMemo(
    () =>
      responses
        .filter((r) => r.attendance_status === 'ATTENDING')
        .sort((a, b) => {
          const cmp = compareMemberNo(a.member_no, b.member_no);
          return cmp !== 0 ? cmp : a.member_name.localeCompare(b.member_name, 'th');
        }),
    [responses]
  );

  const notAttending = useMemo(
    () =>
      responses
        .filter((r) => r.attendance_status === 'NOT_ATTENDING')
        .sort((a, b) => {
          const cmp = compareMemberNo(a.member_no, b.member_no);
          return cmp !== 0 ? cmp : a.member_name.localeCompare(b.member_name, 'th');
        }),
    [responses]
  );

  const dataPresence = useMemo(() => {
    const hasTravel =
      attending.some((r) => Boolean(r.travel_mode)) ||
      summary.travelCounts.CLUB_BUS +
        summary.travelCounts.CARPOOL +
        summary.travelCounts.SELF_DRIVE >
        0;
    const hasHotel =
      attending.some((r) => Boolean(r.roommate_name || r.roommate_note)) ||
      summary.hotelRooms.pairMember +
        summary.hotelRooms.pairCompanion +
        summary.hotelRooms.single >
        0;
    const hasShirt =
      attending.some(
        (r) => Boolean(r.shirt_size) || r.companions.some((c) => Boolean(c.shirt_size))
      ) || Object.keys(summary.shirtCounts).length > 0;
    const hasNote = attending.some((r) => Boolean((r.member_note ?? '').trim()));

    let paidCount = 0;
    let pendingCount = 0;
    let totalAmount = 0;
    let hasPayment = false;
    for (const r of attending) {
      const p = extractOptionalPayment(r);
      if (p.text) hasPayment = true;
      if (p.status === 'PAID') paidCount += 1;
      else if (p.status === 'PENDING') pendingCount += 1;
      if (p.amount !== null) totalAmount += p.amount;
    }

    return {
      hasTravel,
      hasHotel,
      hasShirt,
      hasNote,
      hasPayment,
      paidCount,
      pendingCount,
      totalAmount,
    };
  }, [attending, summary]);

  // ค่าเริ่มต้นของตัวเลือกแสดง/ซ่อน: เปิดอัตโนมัติเฉพาะหัวข้อที่มีการสำรวจหรือมีข้อมูล
  const [showPosition, setShowPosition] = useState<boolean>(false);
  const [showTravel, setShowTravel] = useState<boolean>(() => {
    const flag = readConfigBool(surveyConfig, ['survey_travel']);
    return flag === null ? dataPresence.hasTravel : flag || dataPresence.hasTravel;
  });
 
  const [showHotel, setShowHotel] = useState<boolean>(() => {
    const flag = readConfigBool(surveyConfig, ['survey_hotel']);
    return flag === null ? dataPresence.hasHotel : flag || dataPresence.hasHotel;
  });
  const [showShirt, setShowShirt] = useState<boolean>(() => {
    const flag = readConfigBool(surveyConfig, ['survey_shirt']);
    return flag === null ? dataPresence.hasShirt : flag || dataPresence.hasShirt;
  });
  const [showPayment, setShowPayment] = useState<boolean>(
    () => hasPositiveFeeConfig(surveyConfig) || dataPresence.hasPayment
  );
  const [showNote, setShowNote] = useState<boolean>(() => dataPresence.hasNote);
  const [showSignCol, setShowSignCol] = useState<boolean>(true);

  // ส่วนลงนาม: ดึงค่าเริ่มต้นจาก board_terms และปรับแก้ก่อนพิมพ์ได้
  const [secretaryNameDraft, setSecretaryNameDraft] = useState<string>(
    (secretaryName ?? '').trim()
  );
  const [secretaryTitleDraft, setSecretaryTitleDraft] = useState<string>('เลขานุการ');
  const [leaderNameDraft, setLeaderNameDraft] = useState<string>(
    (leaderName ?? '').trim()
  );
  const [leaderTitleDraft, setLeaderTitleDraft] = useState<string>(() =>
    detectDefaultLeaderTitle(associationType, associationName)
  );
  const [showSignatures, setShowSignatures] = useState<boolean>(false);

  const visibleSummaryCount =
    Number(showTravel) + Number(showHotel) + Number(showShirt) + Number(showPayment);

  const visibleColCount =
    4 + // ที่, เลขสมาชิก, ชื่อ-สกุล, เพศ
    Number(showPosition) +
    Number(showTravel) +
    Number(showHotel) +
    Number(showShirt) +
    Number(showPayment) +
    Number(showNote) +
    Number(showSignCol);

  const hasAnySigImage = Boolean(secretarySigUrl || leaderSigUrl);
 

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
          }
        }
      `}</style>

      {/* แผงควบคุมก่อนพิมพ์ (ซ่อนเมื่อสั่งพิมพ์จริง) */}
      <div className="mx-auto mb-4 max-w-[210mm] space-y-3 rounded-2xl border border-amber-400/50 bg-[#002B49] p-4 text-white shadow-lg print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Eye className="h-4 w-4 text-[#facc15]" />
            <span>ตั้งค่ามุมมองและผู้ลงนามก่อนพิมพ์ (ไม่บันทึกทับฐานข้อมูล)</span>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128] shadow transition hover:bg-amber-300"
          >
            <Printer className="h-4 w-4" />
            พิมพ์รายงาน / บันทึกเป็น PDF (A4)
          </button>
        </div>

        {/* เลือกเปิด-ปิดข้อมูลเสริม */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/15 bg-[#0a1128]/70 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-cyan-200">แสดงข้อมูลในรายงาน:</span>
          {[
            { label: 'ตำแหน่งก่อนเกษียณ', checked: showPosition, onChange: setShowPosition},
            { label: 'การเดินทาง', checked: showTravel, onChange: setShowTravel },
            { label: 'ห้องพัก/ที่พัก', checked: showHotel, onChange: setShowHotel },
            { label: 'ขนาดเสื้อ', checked: showShirt, onChange: setShowShirt },
            { label: 'การชำระเงิน', checked: showPayment, onChange: setShowPayment },
            { label: 'หมายเหตุ', checked: showNote, onChange: setShowNote },
            { label: 'ช่องลงชื่อในตาราง', checked: showSignCol, onChange: setShowSignCol },
          ].map((item) => (
            <label key={item.label} className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.onChange(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#facc15]"
              />
              <span>{item.label}</span>
            </label>
          ))}
          {hasAnySigImage && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-amber-200">
              <input
                type="checkbox"
                checked={showSignatures}
                onChange={(e) => setShowSignatures(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#facc15]"
              />
              <span>แสดงรูปลายเซ็นดิจิทัล</span>
            </label>
          )}
        </div>

        {/* ตั้งค่าผู้ลงนาม */}
        <div className="grid gap-3 rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-semibold text-cyan-200">ผู้ลงนามฝั่งซ้าย (เลขานุการ)</span>
              {boardTermLabel && (
                <span className="text-[11px] text-slate-300">วาระ: {boardTermLabel}</span>
              )}
            </div>
            <input
              type="text"
              value={secretaryNameDraft}
              onChange={(e) => setSecretaryNameDraft(e.target.value)}
              placeholder="เว้นว่างไว้หากต้องการเส้นประสำหรับเขียนเอง"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
            <input
              type="text"
              value={secretaryTitleDraft}
              onChange={(e) => setSecretaryTitleDraft(e.target.value)}
              placeholder="ตำแหน่ง เช่น เลขานุการ"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold text-amber-200">
              ผู้ลงนามฝั่งขวา (ผู้นำหน่วยงาน)
            </span>
            <input
              type="text"
              value={leaderNameDraft}
              onChange={(e) => setLeaderNameDraft(e.target.value)}
              placeholder="เว้นว่างไว้หากต้องการเส้นประสำหรับเขียนเอง"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {LEADER_TITLE_PRESETS.map((preset) => {
                const active = leaderTitleDraft.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLeaderTitleDraft(preset)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                        : 'border-white/25 bg-[#002B49] text-slate-100 hover:border-amber-300'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={leaderTitleDraft}
              onChange={(e) => setLeaderTitleDraft(e.target.value)}
              placeholder="พิมพ์ตำแหน่งเพิ่มเติมได้ เช่น ประธานรุ่น 2530"
              className="h-8 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* แผ่น A4 */}
      <article className="mx-auto w-full max-w-[210mm] bg-white p-8 shadow-lg print:max-w-none print:p-0 print:shadow-none">
        {/* หัวรายงาน */}
        <header className="flex items-center justify-between gap-4 border-b-2 border-[#0a1128] pb-3">
          <div className="flex items-center gap-3">
            {logoUrl && (
              <img src={logoUrl} alt={associationName} className="h-14 w-14 object-contain" />
            )}
            <div>
              <p className="text-xs font-semibold text-slate-600">{associationName}</p>
              <h1 className="text-lg font-bold text-[#0a1128]">
                สรุปผลการสำรวจ: {surveyTitle}
              </h1>
              <p className="text-xs text-slate-700">
                วันที่จัดงาน: {eventDateText}
                {locationText ? ` • สถานที่: ${locationText}` : ''}
              </p>
            </div>
          </div>
          <p className="shrink-0 text-right text-[10px] text-slate-500">
            พิมพ์เมื่อ
            <br />
            {printedAtText}
          </p>
        </header>

        {/* กล่องสรุป ชาย / หญิง / รวม */}
        <section className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded border border-slate-400 p-2">
            <p className="text-slate-600">ชาย (รวมผู้ติดตาม)</p>
            <p className="text-xl font-bold text-[#0a1128]">{summary.attendingGrand.male} คน</p>
            <p className="text-[10px] text-slate-500">
              สมาชิก {summary.attendingMembers.male} / ผู้ติดตาม {summary.attendingCompanions.male}
            </p>
          </div>
          <div className="rounded border border-slate-400 p-2">
            <p className="text-slate-600">หญิง (รวมผู้ติดตาม)</p>
            <p className="text-xl font-bold text-[#0a1128]">{summary.attendingGrand.female} คน</p>
            <p className="text-[10px] text-slate-500">
              สมาชิก {summary.attendingMembers.female} / ผู้ติดตาม{' '}
              {summary.attendingCompanions.female}
            </p>
          </div>
          <div className="rounded border-2 border-[#0a1128] bg-slate-50 p-2">
            <p className="font-semibold text-[#0a1128]">รวมเข้าร่วมทั้งหมด</p>
            <p className="text-xl font-bold text-[#0a1128]">{summary.attendingGrand.total} คน</p>
            <p className="text-[10px] text-slate-600">
              สมาชิก {summary.attendingMembers.total} / ผู้ติดตาม{' '}
              {summary.attendingCompanions.total}
            </p>
          </div>
          <div className="rounded border border-slate-400 p-2">
            <p className="text-slate-600">ไม่เข้าร่วม / ยังไม่ตอบ</p>
            <p className="text-lg font-bold text-[#0a1128]">
              {summary.notAttendingMembers} / {summary.pendingMembers}
            </p>
            <p className="text-[10px] text-slate-500">
              ยังไม่แน่ใจ {summary.undecidedMembers} คน
            </p>
          </div>
        </section>

        {/* กล่องสรุปเสริม (ซ่อนทั้งแถบถ้าปิดทั้งหมด) */}
        {visibleSummaryCount > 0 && (
          <section
            className={`mt-3 grid gap-2 text-[11px] ${SUMMARY_GRID_CLASS[visibleSummaryCount] ?? 'grid-cols-3'}`}
          >
            {showTravel && (
              <div className="rounded border border-slate-300 p-2">
                <p className="mb-1 font-bold text-[#0a1128]">การเดินทาง (สมาชิก)</p>
                <p>รถส่วนกลางชมรม: {summary.travelCounts.CLUB_BUS} คน</p>
                <p>จับกลุ่มร่วมรถ: {summary.travelCounts.CARPOOL} คน</p>
                <p>รถตนเองลำพัง: {summary.travelCounts.SELF_DRIVE} คน</p>
              </div>
            )}
            {showHotel && (
              <div className="rounded border border-slate-300 p-2">
                <p className="mb-1 font-bold text-[#0a1128]">ความต้องการที่พัก</p>
                <p>จับคู่สมาชิก: {summary.hotelRooms.pairMember} ราย</p>
                <p>พักคู่ผู้ติดตาม: {summary.hotelRooms.pairCompanion} ราย</p>
                <p>พักเดี่ยว: {summary.hotelRooms.single} ราย</p>
              </div>
            )}
            {showShirt && (
              <div className="rounded border border-slate-300 p-2">
                <p className="mb-1 font-bold text-[#0a1128]">สรุปขนาดเสื้อ (รวมผู้ติดตาม)</p>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono">
                  {Object.keys(summary.shirtCounts).length === 0
                    ? '-'
                    : Object.entries(summary.shirtCounts).map(([sz, cnt]) => (
                        <span key={sz}>
                          {sz}:<strong>{cnt}</strong>
                        </span>
                      ))}
                </div>
              </div>
            )}
            {showPayment && (
              <div className="rounded border border-slate-300 p-2">
                <p className="mb-1 font-bold text-[#0a1128]">สรุปการชำระเงิน</p>
                <p>ชำระแล้ว: {dataPresence.paidCount} ราย</p>
                <p>รอตรวจสอบ: {dataPresence.pendingCount} ราย</p>
                <p>
                  ยอดรวม:{' '}
                  {dataPresence.totalAmount > 0
                    ? `${dataPresence.totalAmount.toLocaleString('th-TH')} บาท`
                    : '-'}
                </p>
              </div>
            )}
          </section>
        )}

        {/* ตารางรายชื่อผู้เข้าร่วม */}
        <section className="mt-4">
          <h2 className="mb-1.5 text-sm font-bold text-[#0a1128]">
            รายชื่อผู้แจ้งความจำนงเข้าร่วมงาน ({attending.length} ราย / รวมผู้ติดตาม{' '}
            {summary.attendingGrand.total} คน)
          </h2>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-[#0a1128]">
                <th className="w-9 border border-slate-400 px-1.5 py-1 text-center">ที่</th>
                <th className="w-16 border border-slate-400 px-1.5 py-1 text-center">เลขสมาชิก</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">
                  ชื่อ–สกุล / ผู้ติดตาม
                </th>
                {showPosition && (
                  <th className="border border-slate-400 px-1.5 py-1 text-left">
                    ตำแหน่งก่อนเกษียณ
                  </th>
                )}
                <th className="w-10 border border-slate-400 px-1.5 py-1 text-center">เพศ</th>
                {showTravel && (
                  <th className="border border-slate-400 px-1.5 py-1 text-center">เดินทาง</th>
                )}
                {showHotel && (
                  <th className="border border-slate-400 px-1.5 py-1 text-left">ที่พัก</th>
                )}
                {showShirt && (
                  <th className="w-12 border border-slate-400 px-1.5 py-1 text-center">เสื้อ</th>
                )}
                {showPayment && (
                  <th className="border border-slate-400 px-1.5 py-1 text-center">การชำระเงิน</th>
                )}
                {showNote && (
                  <th className="border border-slate-400 px-1.5 py-1 text-left">หมายเหตุ</th>
                )}
                {showSignCol && (
                  <th className="w-20 border border-slate-400 px-1.5 py-1 text-center">ลงชื่อ</th>
                )}
              </tr>
            </thead>
            <tbody>
              {attending.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColCount}
                    className="border border-slate-400 px-2 py-6 text-center text-slate-500"
                  >
                    ยังไม่มีผู้แจ้งความจำนงเข้าร่วมงาน
                  </td>
                </tr>
              ) : (
                attending.map((r, idx) => {
                  const g = inferGenderFallback(r.member_gender, r.member_name);
                  const payment = showPayment ? extractOptionalPayment(r) : null;
                  const hotelText = [
                    r.roommate_name ? `คู่: ${r.roommate_name}` : '',
                    r.roommate_note ?? '',
                  ]
                    .filter(Boolean)
                    .join(' | ');

                  return (
                    <tr key={r.id} className="break-inside-avoid">
                      <td className="border border-slate-400 px-1.5 py-1 text-center">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
                        {r.member_no ?? '-'}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1">
                        <span className="font-semibold">{r.member_name}</span>
                        {r.companions.length > 0 && (
                          <div className="text-[10px] text-slate-700">
                            +{' '}
                            {r.companions
                              .map(
                                (c) =>
                                  `${c.full_name}${
                                    showShirt && c.shirt_size ? ` (${c.shirt_size})` : ''
                                  }`
                              )
                              .join(', ')}
                          </div>
                        )}
                      </td>
                      {showPosition && (
                        <td className="border border-slate-400 px-1.5 py-1 text-[10px] leading-snug">
                          {(r.position_before_retire ?? '').trim() || '-'}
                        </td>
                      )}
                      <td className="border border-slate-400 px-1.5 py-1 text-center">
                        {g === 'M' ? 'ช' : g === 'F' ? 'ญ' : '-'}
                      </td>
                      {showTravel && (
                        <td className="border border-slate-400 px-1.5 py-1 text-center">
                          {r.travel_mode ? TRAVEL_TH[r.travel_mode] ?? r.travel_mode : '-'}
                        </td>
                      )}
                      {showHotel && (
                        <td className="border border-slate-400 px-1.5 py-1 text-[10px]">
                          {hotelText || '-'}
                        </td>
                      )}
                      {showShirt && (
                        <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
                          {r.shirt_size ?? '-'}
                        </td>
                      )}
                      {showPayment && (
                        <td className="border border-slate-400 px-1.5 py-1 text-center text-[10px]">
                          {payment?.text ?? '-'}
                        </td>
                      )}
                      {showNote && (
                        <td className="border border-slate-400 px-1.5 py-1 text-[10px]">
                          {(r.member_note ?? '').trim() || '-'}
                        </td>
                      )}
                      {showSignCol && (
                        <td className="w-20 border border-slate-400 px-1.5 py-1">&nbsp;</td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>

        {notAttending.length > 0 && (
          <section className="mt-4 break-inside-avoid">
            <h2 className="mb-1 text-xs font-bold text-[#0a1128]">
              รายชื่อผู้แจ้งไม่เข้าร่วมงาน ({notAttending.length} ราย)
            </h2>
            <p className="text-[10.5px] leading-relaxed text-slate-700">
              {notAttending
                .map((r) => `${r.member_no ? `[${r.member_no}] ` : ''}${r.member_name}`)
                .join('  •  ')}
            </p>
          </section>
        )}

        {/* ช่องลงนามเลขานุการ & ผู้นำหน่วยงาน */}
        <section className="mt-8 grid grid-cols-2 gap-8 break-inside-avoid text-center text-xs">
          <div className="flex flex-col items-center">
            {showSignatures && secretarySigUrl ? (
              <img
                src={secretarySigUrl}
                alt="ลายเซ็นเลขานุการ"
                className="mb-0.5 h-10 max-w-[140px] object-contain"
              />
            ) : (
              <div className="h-6" />
            )}
            <p>ลงชื่อ .......................................................</p>
            <p className="mt-1">
              {secretaryNameDraft.trim()
                ? `(${secretaryNameDraft.trim()})`
                : '(.......................................................)'}
            </p>
            <p className="text-[11px] text-slate-700">
              {secretaryTitleDraft.trim() || 'เลขานุการ'}
            </p>
          </div>

          <div className="flex flex-col items-center">
            {showSignatures && leaderSigUrl ? (
              <img
                src={leaderSigUrl}
                alt={`ลายเซ็น${leaderTitleDraft.trim() || 'ผู้นำหน่วยงาน'}`}
                className="mb-0.5 h-10 max-w-[140px] object-contain"
              />
            ) : (
              <div className="h-6" />
            )}
            <p>ลงชื่อ .......................................................</p>
            <p className="mt-1">
              {leaderNameDraft.trim()
                ? `(${leaderNameDraft.trim()})`
                : '(.......................................................)'}
            </p>
            <p className="text-[11px] text-slate-700">
              {leaderTitleDraft.trim() || 'นายกสมาคม'}
            </p>
          </div>
        </section>

        {/* ลายน้ำ POWERED BY NiiVaa SmartAssociation - niivaa.com สี dark navy */}
        <NiiVaaWatermarkFooter printMode />
      </article>
    </div>
  );
}