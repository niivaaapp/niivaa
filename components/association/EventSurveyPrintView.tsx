// components/association/EventSurveyPrintView.tsx
'use client';

import { Printer } from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import {
  inferGenderFallback,
  type SurveyResponseDTO,
  type SurveySummaryStats,
} from '@/lib/association/survey-types';

interface Props {
  associationName: string;
  logoUrl: string | null;
  surveyTitle: string;
  eventDateText: string;
  locationText: string | null;
  printedAtText: string;
  summary: SurveySummaryStats;
  responses: SurveyResponseDTO[];
}

const TRAVEL_TH: Record<string, string> = {
  CLUB_BUS: 'รถส่วนกลาง',
  CARPOOL: 'ร่วมรถ',
  SELF_DRIVE: 'รถตนเอง',
};

export function EventSurveyPrintView({
  associationName,
  logoUrl,
  surveyTitle,
  eventDateText,
  locationText,
  printedAtText,
  summary,
  responses,
}: Props) {
  const attending = responses.filter((r) => r.attendance_status === 'ATTENDING');
  const notAttending = responses.filter((r) => r.attendance_status === 'NOT_ATTENDING');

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

      {/* ปุ่มพิมพ์ (ซ่อนตอนสั่งพิมพ์จริง) */}
      <div className="mx-auto mb-3 flex max-w-[210mm] justify-end px-2 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0a1128] px-4 py-2 text-sm font-bold text-white hover:bg-[#13224a]"
        >
          <Printer className="h-4 w-4" />
          พิมพ์รายงาน / บันทึกเป็น PDF (A4)
        </button>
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
          <p className="text-right text-[10px] text-slate-500">
            พิมพ์เมื่อ<br />{printedAtText}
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
              สมาชิก {summary.attendingMembers.female} / ผู้ติดตาม {summary.attendingCompanions.female}
            </p>
          </div>
          <div className="rounded border-2 border-[#0a1128] bg-slate-50 p-2">
            <p className="font-semibold text-[#0a1128]">รวมเข้าร่วมทั้งหมด</p>
            <p className="text-xl font-bold text-[#0a1128]">{summary.attendingGrand.total} คน</p>
            <p className="text-[10px] text-slate-600">
              สมาชิก {summary.attendingMembers.total} / ผู้ติดตาม {summary.attendingCompanions.total}
            </p>
          </div>
          <div className="rounded border border-slate-400 p-2">
            <p className="text-slate-600">ไม่เข้าร่วม / ยังไม่ตอบ</p>
            <p className="text-lg font-bold text-[#0a1128]">
              {summary.notAttendingMembers} / {summary.pendingMembers}
            </p>
            <p className="text-[10px] text-slate-500">ยังไม่แน่ใจ {summary.undecidedMembers} คน</p>
          </div>
        </section>

        {/* สรุปการเดินทาง & ที่พัก & ขนาดเสื้อ */}
        <section className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
          <div className="rounded border border-slate-300 p-2">
            <p className="mb-1 font-bold text-[#0a1128]">การเดินทาง (สมาชิก)</p>
            <p>รถส่วนกลางชมรม: {summary.travelCounts.CLUB_BUS} คน</p>
            <p>จับกลุ่มร่วมรถ: {summary.travelCounts.CARPOOL} คน</p>
            <p>รถตนเองลำพัง: {summary.travelCounts.SELF_DRIVE} คน</p>
          </div>
          <div className="rounded border border-slate-300 p-2">
            <p className="mb-1 font-bold text-[#0a1128]">ความต้องการที่พัก</p>
            <p>จับคู่สมาชิก: {summary.hotelRooms.pairMember} ราย</p>
            <p>พักคู่ผู้ติดตาม: {summary.hotelRooms.pairCompanion} ราย</p>
            <p>พักเดี่ยว: {summary.hotelRooms.single} ราย</p>
          </div>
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
        </section>

        {/* ตารางรายชื่อผู้เข้าร่วม */}
        <section className="mt-4">
          <h2 className="mb-1.5 text-sm font-bold text-[#0a1128]">
            รายชื่อผู้แจ้งความจำนงเข้าร่วมงาน ({attending.length} ราย / รวมผู้ติดตาม {summary.attendingGrand.total} คน)
          </h2>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-[#0a1128]">
                <th className="border border-slate-400 px-1.5 py-1 text-center">ที่</th>
                <th className="border border-slate-400 px-1.5 py-1 text-center">เลขสมาชิก</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">ชื่อ–สกุล / ผู้ติดตาม</th>
                <th className="border border-slate-400 px-1.5 py-1 text-center">เพศ</th>
                <th className="border border-slate-400 px-1.5 py-1 text-center">เดินทาง</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">ที่พัก / หมายเหตุ</th>
                <th className="border border-slate-400 px-1.5 py-1 text-center">เสื้อ</th>
                <th className="border border-slate-400 px-1.5 py-1 text-center">ลงชื่อ</th>
              </tr>
            </thead>
            <tbody>
              {attending.map((r, idx) => {
                const g = inferGenderFallback(r.member_gender, r.member_name);
                return (
                  <tr key={r.id} className="break-inside-avoid">
                    <td className="border border-slate-400 px-1.5 py-1 text-center">{idx + 1}</td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
                      {r.member_no ?? '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1">
                      <span className="font-semibold">{r.member_name}</span>
                      {r.companions.length > 0 && (
                        <div className="text-[10px] text-slate-700">
                          + {r.companions.map((c) => `${c.full_name}${c.shirt_size ? ` (${c.shirt_size})` : ''}`).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">
                      {g === 'M' ? 'ช' : g === 'F' ? 'ญ' : '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center">
                      {r.travel_mode ? TRAVEL_TH[r.travel_mode] : '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-[10px]">
                      {[r.roommate_name ? `คู่: ${r.roommate_name}` : '', r.roommate_note ?? '', r.member_note ?? '']
                        .filter(Boolean)
                        .join(' | ') || '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
                      {r.shirt_size ?? '-'}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 w-20">&nbsp;</td>
                  </tr>
                );
              })}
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

        {/* ช่องลงนามผู้จัดทำ */}
        <section className="mt-8 grid grid-cols-2 gap-8 break-inside-avoid text-center text-xs">
          <div>
            <p>ลงชื่อ .......................................................</p>
            <p className="mt-1">(.......................................................)</p>
            <p className="text-[11px] text-slate-600">ผู้สรุปข้อมูล / นายทะเบียน</p>
          </div>
          <div>
            <p>ลงชื่อ .......................................................</p>
            <p className="mt-1">(.......................................................)</p>
            <p className="text-[11px] text-slate-600">ประธานชมรม / ผู้รับรอง</p>
          </div>
        </section>

        {/* ลายน้ำ POWERED BY NiiVaa SmartAssociation - niivaa.com สี dark navy */}
        <NiiVaaWatermarkFooter printMode />
      </article>
    </div>
  );
}