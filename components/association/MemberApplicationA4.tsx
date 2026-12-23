// components/association/MemberApplicationA4.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, PenTool, Printer, UserCheck } from 'lucide-react';

export type DigitMode = 'arabic' | 'thai';

export interface BeneficiaryPrintData {
    fullName: string;
    nationalId: string | null;
    address: string | null;
    relation: string | null;
    phone: string | null;
}

export interface MemberApplicationPrintData {
    memberNo: string | null;
    fullName: string;
    displayNameNoTitle: string;
    positionBeforeRetire: string | null;
    nationalId: string | null;
    nationalIdMasked: boolean;
    birthDateIso: string | null;
    phone: string | null;
    email: string | null;
    idAddress: string | null;
    idPostalCode: string | null;
    currentAddrSameAsId: boolean;
    currentAddress: string | null;
    appliedDateIso: string | null;
    photoUrl: string | null;
    spouseName: string | null;
    spouseAge: number | null;
    spousePhone: string | null;
    spouseAddress: string | null;
    emergencyName: string | null;
    emergencyPhone: string | null;
    emergencyRelation: string | null;
    emergencyAddress: string | null;
    beneficiary1: BeneficiaryPrintData | null;
    beneficiary2: BeneficiaryPrintData | null;
    successorName: string | null;
    successorRelation: string | null;
    successorPhone: string | null;
    successorAddress: string | null;
    witness1Name: string | null;
    witness2Name: string | null;
    approvedDateIso: string | null;
}

export interface ApplicationBoardPrintData {
    presidentName: string | null;
    presidentSigUrl: string | null;
    registrarName: string | null;
    registrarSigUrl: string | null;
}

interface MemberApplicationA4Props {
    association: {
        nameTh: string;
        slug: string;
        logoUrl: string | null;
        clause5Text: string;
    };
    member: MemberApplicationPrintData | null;
    board: ApplicationBoardPrintData;
    backHref: string;
    defaultDigitMode?: DigitMode;
    printedDateIso: string;
}

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];

function toDigits(value: string, mode: DigitMode): string {
    if (mode === 'arabic') return value;
    return value.replace(/[0-9]/g, (d) => THAI_DIGITS[Number(d)]);
}

function formatThaiFullDate(iso: string | null | undefined, mode: DigitMode): string {
    if (!iso) return '';
    const datePart = iso.slice(0, 10);
    const d = new Date(`${datePart}T00:00:00+07:00`);
    if (Number.isNaN(d.getTime())) return toDigits(iso, mode);
    const text = d.toLocaleDateString('th-TH', {
        timeZone: 'Asia/Bangkok',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
    return toDigits(text, mode);
}

function formatNationalIdDisplay(raw: string | null | undefined, mode: DigitMode): string {
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 13) {
        const formatted = `${digits[0]}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits[12]}`;
        return toDigits(formatted, mode);
    }
    return toDigits(raw, mode);
}

function DottedField({
    value,
    minWidth = 'min-w-[80px]',
    grow = false,
    align = 'left',
}: {
    value?: string | null;
    minWidth?: string;
    grow?: boolean;
    align?: 'left' | 'center';
}) {
    const hasValue = Boolean(value && value.trim().length > 0);
    return (
        <span
            className={[
                'inline-block border-b border-dotted border-black px-1.5 leading-[1.22]',
                minWidth,
                grow ? 'flex-1' : '',
                align === 'center' ? 'text-center' : 'text-left',
                hasValue ? 'font-medium text-black' : 'text-transparent select-none',
            ].join(' ')}
        >
            {hasValue ? value : '\u00A0'}
        </span>
    );
}

export function MemberApplicationA4({
    association,
    member,
    board,
    backHref,
    defaultDigitMode = 'arabic',
    printedDateIso,
}: MemberApplicationA4Props) {
    const [digitMode, setDigitMode] = useState<DigitMode>(defaultDigitMode);
    const [blankMode, setBlankMode] = useState<boolean>(member === null);
    const [showDigitalSig, setShowDigitalSig] = useState<boolean>(false);
    const [writtenPlace, setWrittenPlace] = useState<'office' | 'home' | null>(null);
    const m = blankMode ? null : member;
    const n = (v?: string | null) => (v ? toDigits(v, digitMode) : '');
    const d = (iso?: string | null) => formatThaiFullDate(iso, digitMode);

    const memberNoText = m?.memberNo ? n(m.memberNo) : '';
    const applicantDisplayName = m?.fullName || '';
    const applicantSigName = m?.fullName || '';
    const idCardText = m?.nationalId ? formatNationalIdDisplay(m.nationalId, digitMode) : '';
    const birthText = m?.birthDateIso ? d(m.birthDateIso) : '';
    const appliedText = m?.appliedDateIso ? d(m.appliedDateIso) : '';
    const approvedText = m?.approvedDateIso ? d(m.approvedDateIso) : '';

    const b1 = m?.beneficiary1 ?? null;
    const b2 = m?.beneficiary2 ?? null;
    const sameAddrChecked = m ? m.currentAddrSameAsId : false;
    const diffAddrChecked = m ? !m.currentAddrSameAsId && Boolean(m.currentAddress) : false;

    return (
        <div className="min-h-screen bg-[#020817] pb-12 text-white print:min-h-0 print:bg-white print:pb-0 print:text-black">
            <style>{`
        .assoc-app-font {
          font-family: 'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', 'Noto Sans Thai', sans-serif;
          font-size: 11.5pt;
          line-height: 1.24;
        }
        .a4-sheet {
          width: 210mm;
          min-height: 297mm;
          padding: 29mm 12mm 8mm 12mm; /* เดิม 19mm — เพิ่มขอบบนอีก +10mm (รวม +2 ซม.) */
          margin: 0 auto;
          background: #ffffff;
          color: #000000;
          box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
          box-sizing: border-box;
        }
        @page {
          size: A4 portrait;
          margin: 27mm 12mm 7mm 12mm; /* เดิม 17mm — เพิ่มขอบบนอีก +10mm (รวม +2 ซม.) */
        }
        @media print {
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .a4-sheet {
            width: auto !important;
            min-height: auto !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>

            {/* Control Toolbar (Hidden on Print) */}
            <div className="no-print sticky top-0 z-30 border-b border-cyan-400/30 bg-[#041428]/95 px-4 py-3 backdrop-blur-md">
                <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                            href={backHref}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-[#0a1128] px-3.5 py-2 text-xs font-semibold text-white transition hover:border-[#98FB98]"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            กลับทะเบียนสมาชิก
                        </Link>
                        <div className="text-xs text-slate-300">
                            <p className="font-bold text-white">
                                {member ? `ใบสมัครสมาชิก: ${member.fullName}` : 'ใบสมัครสมาชิกเปล่า (A4)'}
                            </p>
                            <p className="text-[11px] text-cyan-200/80">
                                พิมพ์เมื่อ {formatThaiFullDate(printedDateIso, digitMode)}
                                {member?.nationalIdMasked ? ' • ซ่อนเลขบัตรบางส่วนตามสิทธิ์ PDPA' : ''}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* Filled vs Blank Toggle */}
                        {member && (
                            <div className="inline-flex overflow-hidden rounded-xl border border-white/20 bg-[#0a1128] text-[11px] font-semibold">
                                <button
                                    type="button"
                                    onClick={() => setBlankMode(false)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 transition ${!blankMode ? 'bg-[#008080] text-white' : 'text-slate-300 hover:text-white'
                                        }`}
                                >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    ข้อมูลสมาชิก
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBlankMode(true)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 transition ${blankMode ? 'bg-[#008080] text-white' : 'text-slate-300 hover:text-white'
                                        }`}
                                >
                                    <FileText className="h-3.5 w-3.5" />
                                    ใบเปล่า
                                </button>
                            </div>
                        )}

                        {/* Arabic vs Thai Digits */}
                        <div className="inline-flex overflow-hidden rounded-xl border border-white/20 bg-[#0a1128] text-[11px] font-semibold">
                            <button
                                type="button"
                                onClick={() => setDigitMode('arabic')}
                                className={`px-2.5 py-1.5 transition ${digitMode === 'arabic'
                                    ? 'bg-[#008080] text-white'
                                    : 'text-slate-300 hover:text-white'
                                    }`}
                            >
                                อารบิก (123)
                            </button>
                            <button
                                type="button"
                                onClick={() => setDigitMode('thai')}
                                className={`px-2.5 py-1.5 transition ${digitMode === 'thai'
                                    ? 'bg-[#008080] text-white'
                                    : 'text-slate-300 hover:text-white'
                                    }`}
                            >
                                เลขไทย (๐-๙)
                            </button>
                        </div>

                        {/* Digital Signature Toggle */}
                        {(board.presidentSigUrl || board.registrarSigUrl) && (
                            <button
                                type="button"
                                onClick={() => setShowDigitalSig((v) => !v)}
                                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${showDigitalSig
                                    ? 'border-[#98FB98]/70 bg-[#008080]/35 text-[#98FB98]'
                                    : 'border-white/20 bg-[#0a1128] text-slate-300 hover:border-cyan-400'
                                    }`}
                            >
                                <PenTool className="h-3.5 w-3.5" />
                                {showDigitalSig ? 'ซ่อนลายเซ็นดิจิทัล' : 'ใส่ลายเซ็นกรรมการ'}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#98FB98]/60 bg-gradient-to-r from-[#0284c7] to-[#008080] px-3.5 py-2 text-xs font-bold text-white shadow hover:brightness-110"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            พิมพ์ A4 / บันทึก PDF
                        </button>
                    </div>
                </div>
            </div>

            {/* Preview Wrapper */}
            <div className="px-3 pt-6 print:p-0">
                <article className="a4-sheet assoc-app-font relative">
                    {/* Header Row: Left Member No | Center Emblem & Title | Right Photo Box */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                        {/* Left: Member No only */}
                        <div className="pt-1 text-[11.5pt]">
                            <p className="flex items-baseline gap-1">
                                <span className="shrink-0 font-bold">เลขทะเบียนสมาชิก</span>
                                <DottedField value={memberNoText} minWidth="min-w-[68px]" align="center" />
                            </p>
                        </div>

                        {/* Center: Emblem + Official Heading */}
                        <div className="px-2 text-center">
                            {association.logoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={association.logoUrl}
                                    alt={association.nameTh}
                                    className="mx-auto h-[62px] w-[62px] object-contain"
                                />
                            ) : (
                                <div className="mx-auto flex h-[58px] w-[58px] items-center justify-center rounded-full border border-black/40 text-[9.5pt]">
                                    ตราชมรม
                                </div>
                            )}
                            <h1 className="mt-1 text-[19pt] font-bold leading-tight tracking-tight text-black">
                                ใบสมัครสมาชิก
                            </h1>
                            <h2 className="text-[14.5pt] font-bold leading-snug text-black">
                                {association.nameTh}
                            </h2>
                        </div>

                        {/* Right: Member Photo Frame (27x34mm) */}
                        <div className="flex flex-col items-end">
                            <div className="flex h-[34mm] w-[27mm] flex-col items-center justify-center overflow-hidden rounded-md border-[1.2px] border-black/80 bg-white text-center">
                                {m?.photoUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={m.photoUrl}
                                        alt={m.fullName}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <>
                                        <span className="text-[11pt] font-semibold text-black/80">ภาพของสมาชิก</span>
                                        <span className="mt-0.5 text-[9.5pt] text-black/60">
                                            ({toDigits('1.5', digitMode)} นิ้ว)
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Row Above Divider: Written Place Checkboxes + Date | Specimen Signature */}
                    <div className="mt-1.5 flex items-end justify-between gap-3">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11pt] text-black">
                            <span className="shrink-0 font-semibold">เขียนที่</span>
                            <button
                                type="button"
                                onClick={() =>
                                    setWrittenPlace((prev) => (prev === 'office' ? null : 'office'))
                                }
                                aria-pressed={writtenPlace === 'office'}
                                className="inline-flex shrink-0 cursor-pointer appearance-none items-center gap-1 border-0 bg-transparent p-0 text-[10.5pt] leading-none text-black print:cursor-default"
                            >
                                <span className="inline-flex h-[11px] w-[11px] shrink-0 items-center justify-center border border-black bg-white text-[8.5pt] font-bold leading-none">
                                    {writtenPlace === 'office' ? '✓' : ''}
                                </span>
                                <span>สนง.ชมรม</span>
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    setWrittenPlace((prev) => (prev === 'home' ? null : 'home'))
                                }
                                aria-pressed={writtenPlace === 'home'}
                                className="inline-flex shrink-0 cursor-pointer appearance-none items-center gap-1 border-0 bg-transparent p-0 text-[10.5pt] leading-none text-black print:cursor-default"
                            >
                                <span className="inline-flex h-[11px] w-[11px] shrink-0 items-center justify-center border border-black bg-white text-[8.5pt] font-bold leading-none">
                                    {writtenPlace === 'home' ? '✓' : ''}
                                </span>
                                <span>บ้าน</span>
                            </button>
                            <span className="ml-1.5 shrink-0 font-semibold">วันที่</span>
                            <DottedField
                                value={appliedText}
                                minWidth="min-w-[42mm]"
                                align="center"
                            />
                        </div>

                        <div className="flex w-[42mm] shrink-0 items-baseline gap-1 text-[10.5pt] text-black">
                            <span className="shrink-0">ลายมือชื่อ</span>
                            <span className="flex-1 border-b border-dotted border-black">&nbsp;</span>
                        </div>
                    </div>

                    <hr className="my-2 border-t border-black" />

                    {/* Main Clauses 1–9 */}
                    <div className="space-y-1 text-[11.5pt] leading-[1.24]">
                        {/* ข้อ 1 */}
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <span className="shrink-0 font-bold">ข้อ {toDigits('1', digitMode)}.</span>
                                <span className="shrink-0">ข้าพเจ้า (คำนำหน้า/ยศ–ชื่อ–สกุล)</span>
                                <DottedField value={applicantDisplayName} minWidth="min-w-[190px]" grow />
                                <span className="shrink-0">ตำแหน่งก่อนเกษียณ</span>
                                <DottedField value={n(m?.positionBeforeRetire)} minWidth="min-w-[155px]" grow />
                            </div>
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-4">
                                <span className="shrink-0">เลขประจำตัวประชาชน</span>
                                <DottedField value={idCardText} minWidth="min-w-[165px]" align="center" />
                                <span className="shrink-0">วัน/เดือน/ปี เกิด</span>
                                <DottedField value={birthText} minWidth="min-w-[160px]" align="center" grow />
                            </div>
                        </div>

                        {/* ข้อ 2 */}
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="shrink-0 font-bold">ข้อ {toDigits('2', digitMode)}.</span>
                            <span className="shrink-0">หมายเลขโทรศัพท์</span>
                            <DottedField value={n(m?.phone)} minWidth="min-w-[165px]" align="center" />
                            <span className="shrink-0">อีเมล (Email)</span>
                            <DottedField value={m?.email ?? ''} minWidth="min-w-[210px]" grow />
                        </div>

                        {/* ข้อ 3 */}
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="shrink-0 font-bold">ข้อ {toDigits('3', digitMode)}.</span>
                            <span className="shrink-0">ที่อยู่ตามบัตรประจำตัวประชาชน</span>
                            <DottedField value={n(m?.idAddress)} minWidth="min-w-[260px]" grow />
                            <span className="shrink-0">รหัสไปรษณีย์</span>
                            <DottedField value={n(m?.idPostalCode)} minWidth="min-w-[78px]" align="center" />
                        </div>

                        {/* ข้อ 4 */}
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="shrink-0 font-bold">ข้อ {toDigits('4', digitMode)}.</span>
                            <span className="shrink-0">ที่อยู่ปัจจุบัน</span>
                            <span className="inline-flex shrink-0 items-center gap-1">
                                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-black text-[9.5pt] leading-none">
                                    {sameAddrChecked ? '✓' : ''}
                                </span>
                                <span>ตามบัตรประจำตัวประชาชน</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1">
                                <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-black text-[9.5pt] leading-none">
                                    {diffAddrChecked ? '✓' : ''}
                                </span>
                                <span>แตกต่าง (ระบุ)</span>
                            </span>
                            <DottedField
                                value={diffAddrChecked ? n(m?.currentAddress) : ''}
                                minWidth="min-w-[190px]"
                                grow
                            />
                        </div>

                        {/* ข้อ 5 */}
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="shrink-0 font-bold">ข้อ {toDigits('5', digitMode)}.</span>
                            <span>{toDigits(association.clause5Text, digitMode)}</span>
                            <span className="shrink-0">เมื่อวันที่</span>
                            <DottedField value={appliedText} minWidth="min-w-[140px]" align="center" grow />
                        </div>

                        {/* ข้อ 6 */}
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <span className="shrink-0 font-bold">ข้อ {toDigits('6', digitMode)}.</span>
                                <span className="shrink-0">คู่สมรส ชื่อ–สกุล</span>
                                <DottedField value={m?.spouseName ?? ''} minWidth="min-w-[205px]" grow />
                                <span className="shrink-0">อายุ</span>
                                <DottedField
                                    value={m?.spouseAge ? n(String(m.spouseAge)) : ''}
                                    minWidth="min-w-[44px]"
                                    align="center"
                                />
                                <span className="shrink-0">ปี</span>
                                <span className="shrink-0">หมายเลขโทรศัพท์</span>
                                <DottedField value={n(m?.spousePhone)} minWidth="min-w-[120px]" align="center" />
                            </div>
                            <div className="flex items-baseline gap-x-1.5 pl-4">
                                <span className="shrink-0">ที่อยู่</span>
                                <DottedField value={n(m?.spouseAddress)} minWidth="min-w-[250px]" grow />
                            </div>
                        </div>

                        {/* ข้อ 7 */}
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <span className="shrink-0 font-bold">ข้อ {toDigits('7', digitMode)}.</span>
                                <span className="shrink-0">บุคคลที่ติดต่อได้กรณีฉุกเฉิน ชื่อ–สกุล</span>
                                <DottedField value={m?.emergencyName ?? ''} minWidth="min-w-[175px]" grow />
                                <span className="shrink-0">เกี่ยวข้องเป็น</span>
                                <DottedField value={m?.emergencyRelation ?? ''} minWidth="min-w-[95px]" align="center" />
                                <span className="shrink-0">โทร</span>
                                <DottedField value={n(m?.emergencyPhone)} minWidth="min-w-[105px]" align="center" />
                            </div>
                            <div className="flex items-baseline gap-x-1.5 pl-4">
                                <span className="shrink-0">ที่อยู่</span>
                                <DottedField value={n(m?.emergencyAddress)} minWidth="min-w-[250px]" grow />
                            </div>
                        </div>

                        {/* ข้อ 8 */}
                        <div className="space-y-1">
                            <p>
                                <span className="font-bold">ข้อ {toDigits('8', digitMode)}.</span>{' '}
                                ผู้รับประโยชน์ของข้าพเจ้าจากชมรมนี้ เมื่อข้าพเจ้าเสียชีวิต ได้แก่
                            </p>

                            {/* 8.1 */}
                            <div className="space-y-1 rounded border border-black/35 px-2.5 py-1.5">
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className="shrink-0 font-bold">
                                        {toDigits('8.1', digitMode)}
                                    </span>
                                    <span className="shrink-0">ชื่อ–สกุล</span>
                                    <DottedField value={b1?.fullName ?? ''} minWidth="min-w-[185px]" grow />
                                    <span className="shrink-0">เลขบัตรประชาชน</span>
                                    <DottedField
                                        value={b1?.nationalId ? formatNationalIdDisplay(b1.nationalId, digitMode) : ''}
                                        minWidth="min-w-[148px]"
                                        align="center"
                                    />
                                </div>
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-5">
                                    <span className="shrink-0">เกี่ยวข้องเป็น</span>
                                    <DottedField value={b1?.relation ?? ''} minWidth="min-w-[90px]" align="center" />
                                    <span className="shrink-0">โทร</span>
                                    <DottedField value={n(b1?.phone)} minWidth="min-w-[102px]" align="center" />
                                    <span className="shrink-0">ที่อยู่</span>
                                    <DottedField value={n(b1?.address)} minWidth="min-w-[185px]" grow />
                                </div>
                            </div>

                            {/* 8.2 */}
                            <div className="space-y-1 rounded border border-black/35 px-2.5 py-1.5">
                                <p className="text-[12pt] font-semibold leading-tight">
                                    {toDigits('8.2', digitMode)} กรณีบุคคลตามข้อ {toDigits('8.1', digitMode)}{' '}
                                    เสียชีวิตลงก่อน ให้ผู้รับประโยชน์คือ
                                </p>
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-5">
                                    <span className="shrink-0">ชื่อ–สกุล</span>
                                    <DottedField value={b2?.fullName ?? ''} minWidth="min-w-[185px]" grow />
                                    <span className="shrink-0">เลขบัตรประชาชน</span>
                                    <DottedField
                                        value={b2?.nationalId ? formatNationalIdDisplay(b2.nationalId, digitMode) : ''}
                                        minWidth="min-w-[148px]"
                                        align="center"
                                    />
                                </div>
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-5">
                                    <span className="shrink-0">เกี่ยวข้องเป็น</span>
                                    <DottedField value={b2?.relation ?? ''} minWidth="min-w-[90px]" align="center" />
                                    <span className="shrink-0">โทร</span>
                                    <DottedField value={n(b2?.phone)} minWidth="min-w-[102px]" align="center" />
                                    <span className="shrink-0">ที่อยู่</span>
                                    <DottedField value={n(b2?.address)} minWidth="min-w-[185px]" grow />
                                </div>
                            </div>
                        </div>

                        {/* ข้อ 9 */}
                        <div className="space-y-1 pt-0.5">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <span className="shrink-0 font-bold">ข้อ {toDigits('9', digitMode)}.</span>
                                <span className="shrink-0">หากข้าพเจ้าเสียชีวิตแล้ว ข้าพเจ้ายินดีให้</span>
                                <DottedField value={m?.successorName ?? ''} minWidth="min-w-[165px]" grow />
                                <span className="shrink-0">เกี่ยวข้องเป็น</span>
                                <DottedField value={m?.successorRelation ?? ''} minWidth="min-w-[88px]" align="center" />
                                <span className="shrink-0">โทร</span>
                                <DottedField value={n(m?.successorPhone)} minWidth="min-w-[100px]" align="center" />
                            </div>
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pl-4">
                                <span className="shrink-0">ที่อยู่</span>
                                <DottedField value={n(m?.successorAddress)} minWidth="min-w-[205px]" grow />
                                <span className="shrink-0">
                                    สมัครเป็นสมาชิก{association.nameTh}
                                </span>
                            </div>
                        </div>

                        {/* Declaration */}
                        <p className="pt-1.5 indent-8 text-[12.8pt] leading-[1.35]">
                            ข้าพเจ้าได้อ่านและเข้าใจข้อบังคับของ{association.nameTh}แล้ว
                            โดยยินยอมปฏิบัติตามทุกประการ
                            และรับทราบว่าข้อมูลส่วนบุคคลข้างต้นจะถูกนำไปใช้เพื่อการบริหารทะเบียนสมาชิกและสวัสดิการของชมรมตามหลักการคุ้มครองข้อมูลส่วนบุคคล
                        </p>
                    </div>

                    {/* Signature Section */}
                    <div className="mt-3 space-y-2.5 text-[11.5pt]">
                        {/* Row 1: Applicant (Right Aligned) */}
                        <div className="grid grid-cols-2 gap-5">
                            <div />
                            <div className="text-center">
                                <p>
                                    ลงชื่อ{' '}
                                    <span className="inline-block w-[44mm] border-b border-dotted border-black">
                                        &nbsp;
                                    </span>{' '}
                                    ผู้สมัคร
                                </p>
                                <p className="mt-0.5">
                                    ({' '}
                                    <DottedField
                                        value={applicantSigName}
                                        minWidth="min-w-[48mm]"
                                        align="center"
                                    />{' '}
                                    )
                                </p>
                            </div>
                        </div>

                        {/* Row 2: Two Witnesses */}
                        <div className="grid grid-cols-2 gap-5">
                            <div className="text-center">
                                <p>
                                    ลงชื่อ{' '}
                                    <span className="inline-block w-[44mm] border-b border-dotted border-black">
                                        &nbsp;
                                    </span>{' '}
                                    พยาน
                                </p>
                                <p className="mt-0.5">
                                    ({' '}
                                    <DottedField
                                        value={m?.witness1Name ?? ''}
                                        minWidth="min-w-[48mm]"
                                        align="center"
                                    />{' '}
                                    )
                                </p>
                            </div>
                            <div className="text-center">
                                <p>
                                    ลงชื่อ{' '}
                                    <span className="inline-block w-[44mm] border-b border-dotted border-black">
                                        &nbsp;
                                    </span>{' '}
                                    พยาน
                                </p>
                                <p className="mt-0.5">
                                    ({' '}
                                    <DottedField
                                        value={m?.witness2Name ?? ''}
                                        minWidth="min-w-[48mm]"
                                        align="center"
                                    />{' '}
                                    )
                                </p>
                            </div>
                        </div>

                        {/* Row 3: Registrar & President Approval */}
                        <div className="grid grid-cols-2 items-end gap-5 pt-0.5">
                            {/* Left: Registrar */}
                            <div className="pb-2.5 text-center">
                                <div
                                    className={`mb-0.5 flex items-end justify-center ${showDigitalSig && board.registrarSigUrl ? 'h-7' : 'h-3'
                                        }`}
                                >
                                    {showDigitalSig && board.registrarSigUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={board.registrarSigUrl}
                                            alt="ลายเซ็นนายทะเบียน"
                                            className="h-7 max-w-[36mm] object-contain"
                                        />
                                    )}
                                </div>
                                <p>
                                    ลงชื่อ{' '}
                                    <span className="inline-block w-[40mm] border-b border-dotted border-black">
                                        &nbsp;
                                    </span>{' '}
                                    นายทะเบียนชมรม
                                </p>
                                <p className="mt-0.5">
                                    ({' '}
                                    <DottedField
                                        value={board.registrarName ?? ''}
                                        minWidth="min-w-[48mm]"
                                        align="center"
                                    />{' '}
                                    )
                                </p>
                            </div>

                            {/* Right: Approval + President + Date */}
                            <div className="break-inside-avoid rounded-md border border-black/30 px-3 py-1.5 text-center">
                                <p className="mb-0.5 text-[13pt] font-bold tracking-wide text-black">
                                    อนุมัติ
                                </p>
                                <div
                                    className={`mb-0.5 flex items-end justify-center ${showDigitalSig && board.presidentSigUrl ? 'h-7' : 'h-3'
                                        }`}
                                >
                                    {showDigitalSig && board.presidentSigUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={board.presidentSigUrl}
                                            alt="ลายเซ็นประธานชมรม"
                                            className="h-7 max-w-[36mm] object-contain"
                                        />
                                    )}
                                </div>
                                <p>
                                    ลงชื่อ{' '}
                                    <span className="inline-block w-[38mm] border-b border-dotted border-black">
                                        &nbsp;
                                    </span>{' '}
                                    ประธานชมรม
                                </p>
                                <p className="mt-0.5">
                                    ({' '}
                                    <DottedField
                                        value={board.presidentName ?? ''}
                                        minWidth="min-w-[46mm]"
                                        align="center"
                                    />{' '}
                                    )
                                </p>
                                <p className="mt-1">
                                    วันที่{' '}
                                    <DottedField value={approvedText} minWidth="min-w-[44mm]" align="center" />
                                </p>
                            </div>
                        </div>
                    </div>
                </article>
            </div>
        </div>
    );
}