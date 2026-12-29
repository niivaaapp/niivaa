// components/association/EventSurveyClient.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Bus,
  Car,
  CheckCircle2,
  Hotel,
  KeyRound,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Shirt,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import { SurveySummaryPopup } from './SurveySummaryPopup';
import type {
  AttendanceStatus,
  GenderCode,
  SurveyCompanionDTO,
  SurveyConfig,
  SurveyMemberOption,
  SurveyResponseDTO,
  SurveySummaryStats,
  TravelMode,
  RoomType,
} from '@/lib/association/survey-types';

interface Props {
  slug: string;
  eventId: string;
  associationName: string;
  associationLogoUrl: string | null;
  surveyTitle: string;
  surveyDescription: string | null;
  announcementText: string | null;
  bannerUrl: string | null;
  contactLineUrl: string | null;
  contactPhone: string | null;
  eventFee: number;
  allowUndecided: boolean;
  showPublicSummary: boolean;
  config: SurveyConfig;
  isUnlocked: boolean;
  members: SurveyMemberOption[]; // ว่างจนกว่าจะปลดล็อก PIN ฝั่ง server
  existingResponses: SurveyResponseDTO[];
  summary: SurveySummaryStats;
  onVerifyPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onSubmitResponse: (payload: {
    memberId: string;
    attendanceStatus: AttendanceStatus;
    travelMode: TravelMode | null;
    travelPickupPoint: string | null;
    carpoolGroupNote: string | null;
    hotelNeeded: boolean;
    roomType: RoomType | null;
    roommateMemberId: string | null;
    roommateNote: string | null;
    shirtSize: string | null;
    companions: SurveyCompanionDTO[];
    memberNote: string | null;
    newQuestionMessage: string | null;
  }) => Promise<{ ok: boolean; error?: string; estimatedFee?: number }>;
}

export function EventSurveyClient(props: Props) {
  const {
    slug,
    eventId,
    associationName,
    associationLogoUrl,
    surveyTitle,
    surveyDescription,
    announcementText,
    bannerUrl,
    contactLineUrl,
    contactPhone,
    eventFee,
    allowUndecided,
    showPublicSummary,
    config,
    isUnlocked,
    members,
    existingResponses,
    summary,
    onVerifyPin,
    onSubmitResponse,
  } = props;

  const [isPending, startTransition] = useTransition();
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);

  // ค้นหาสมาชิก + Popup ยืนยันชื่อและรูปขนาดใหญ่สำหรับผู้สูงวัย
  const [memberSearch, setMemberSearch] = useState('');
  const [pendingConfirmMember, setPendingConfirmMember] = useState<SurveyMemberOption | null>(null);
  const [confirmedMember, setConfirmedMember] = useState<SurveyMemberOption | null>(null);

  // สถานะฟอร์มสำรวจ
  const [status, setStatus] = useState<AttendanceStatus>('ATTENDING');
  const [travelMode, setTravelMode] = useState<TravelMode | null>(config.survey_travel ? 'CLUB_BUS' : null);
  const [pickupPoint, setPickupPoint] = useState('');
  const [carpoolNote, setCarpoolNote] = useState('');
  const [hotelNeeded, setHotelNeeded] = useState(false);
  const [roomType, setRoomType] = useState<RoomType>('PAIR_MEMBER');
  const [roommateMemberId, setRoommateMemberId] = useState('');
  const [roommateNote, setRoommateNote] = useState('');
  const [shirtSize, setShirtSize] = useState('');
  const [companions, setCompanions] = useState<SurveyCompanionDTO[]>([]);
  const [memberNote, setMemberNote] = useState('');
  const [questionMsg, setQuestionMsg] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string; fee?: number } | null>(null);

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      const sa = (a.member_no ?? '').trim();
      const sb = (b.member_no ?? '').trim();
      if (!sa && !sb) {
        return a.full_name.localeCompare(b.full_name, 'th');
      }
      if (!sa) return 1;
      if (!sb) return -1;
      const noCmp = sa.localeCompare(sb, 'th', {
        numeric: true,
        sensitivity: 'base',
      });
      if (noCmp !== 0) return noCmp;
      return a.full_name.localeCompare(b.full_name, 'th');
    });
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return sortedMembers;
    return sortedMembers.filter((m) =>
      `${m.member_no ?? ''} ${m.full_name}`.toLowerCase().includes(q)
    );
  }, [sortedMembers, memberSearch]);

  const currentMemberHistory = useMemo(
    () =>
      confirmedMember
        ? existingResponses.find((r) => r.member_id === confirmedMember.id) ?? null
        : null,
    [confirmedMember, existingResponses]
  );

  function loadExistingIntoForm(m: SurveyMemberOption) {
    const prev = existingResponses.find((r) => r.member_id === m.id);
    if (!prev) {
      setStatus('ATTENDING');
      setTravelMode(config.survey_travel ? 'CLUB_BUS' : null);
      setPickupPoint('');
      setCarpoolNote('');
      setHotelNeeded(false);
      setRoomType('PAIR_MEMBER');
      setRoommateMemberId('');
      setRoommateNote('');
      setShirtSize('');
      setCompanions([]);
      setMemberNote('');
      return;
    }
    setStatus(prev.attendance_status);
    setTravelMode(prev.travel_mode);
    setPickupPoint(prev.travel_pickup_point ?? '');
    setCarpoolNote(prev.carpool_group_note ?? '');
    setHotelNeeded(prev.hotel_needed);
    setRoomType(prev.room_type ?? 'PAIR_MEMBER');
    setRoommateMemberId(prev.roommate_member_id ?? '');
    setRoommateNote(prev.roommate_note ?? '');
    setShirtSize(prev.shirt_size ?? '');
    setCompanions(prev.companions ?? []);
    setMemberNote(prev.member_note ?? '');
  }

  const estimatedTotalFee = useMemo(() => {
    if (!config.collect_fee || status !== 'ATTENDING') return 0;
    const compUnit = config.companion_fee > 0 ? config.companion_fee : eventFee;
    return eventFee + companions.length * compUnit;
  }, [config.collect_fee, config.companion_fee, eventFee, companions.length, status]);

  function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    startTransition(async () => {
      const res = await onVerifyPin(pinInput);
      if (!res.ok) setPinError(res.error ?? 'รหัส PIN 4 หลักไม่ถูกต้อง');
    });
  }

  function handleSaveSurvey(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmedMember) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await onSubmitResponse({
        memberId: confirmedMember.id,
        attendanceStatus: status,
        travelMode: status === 'ATTENDING' && config.survey_travel ? travelMode : null,
        travelPickupPoint: pickupPoint || null,
        carpoolGroupNote: carpoolNote || null,
        hotelNeeded: status === 'ATTENDING' && config.survey_hotel ? hotelNeeded : false,
        roomType: hotelNeeded ? roomType : 'NO_ROOM',
        roommateMemberId: roomType === 'PAIR_MEMBER' && roommateMemberId ? roommateMemberId : null,
        roommateNote: roommateNote || null,
        shirtSize: status === 'ATTENDING' && config.survey_shirt ? shirtSize || null : null,
        companions: status === 'ATTENDING' && config.allow_companions ? companions : [],
        memberNote: memberNote || null,
        newQuestionMessage: questionMsg.trim() || null,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'บันทึกข้อมูลไม่สำเร็จ' });
        return;
      }
      setQuestionMsg('');
      setFeedback({
        ok: true,
        text: 'บันทึกความจำนงเข้าร่วมกิจกรรมเรียบร้อยแล้ว ขอบคุณครับ',
        fee: res.estimatedFee ?? estimatedTotalFee,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const inputCls =
    'h-12 w-full rounded-xl border border-white/25 bg-[#0a1128] px-3.5 text-base text-white placeholder:text-slate-400 focus:border-[#98FB98] focus:outline-none';

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      <div className="mx-auto max-w-3xl px-4 py-5">
        {/* แบนเนอร์ + หัวข้อสำรวจ */}
        <header className="overflow-hidden rounded-2xl border border-cyan-300/35 bg-[#002B49] shadow-xl">
          {bannerUrl && (
            <img
              src={bannerUrl}
              alt={surveyTitle}
              className="max-h-64 w-full object-cover"
            />
          )}
          <div className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {associationLogoUrl && (
                  <img
                    src={associationLogoUrl}
                    alt={associationName}
                    className="h-12 w-12 rounded-full border border-white/40 bg-white object-contain p-0.5"
                  />
                )}
                <div>
                  <p className="text-xs text-cyan-200">{associationName}</p>
                  <h1 className="text-xl font-bold text-white sm:text-2xl">{surveyTitle}</h1>
                </div>
              </div>

              {/* ปุ่ม Popup สรุปจำนวนผู้เข้าร่วม (สี Amber/Teal แตกต่างแต่กลมกลืน) */}
              {isUnlocked && showPublicSummary && (
                <button
                  type="button"
                  onClick={() => setSummaryOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-[#f59e0b] bg-[#0d3b43] px-4 py-2 text-sm font-bold text-amber-100 shadow hover:bg-[#114c56]"
                >
                  <Users className="h-4 w-4 text-[#fcd34d]" />
                  สรุปผู้เข้าร่วม ({summary.attendingGrand.total})
                </button>
              )}
            </div>

            {surveyDescription && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200 sm:text-base">
                {surveyDescription}
              </p>
            )}

            {/* ประกาศปักหมุดทางเดียวจากแอดมิน */}
            {announcementText && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
                <span className="font-bold text-amber-300">ประกาศจากผู้จัดงาน: </span>
                {announcementText}
              </div>
            )}
          </div>
        </header>

        {/* ด่านรหัส PIN 4 หลัก (กรณีเร่งด่วนยังไม่ได้บันทึกอีเมลสมาชิก) */}
        {!isUnlocked ? (
          <form
            onSubmit={handlePinSubmit}
            className="mx-auto mt-6 max-w-md space-y-4 rounded-2xl border border-[#98FB98]/50 bg-[#002B49] p-6 text-center shadow-lg"
          >
            <KeyRound className="mx-auto h-10 w-10 text-[#98FB98]" />
            <h2 className="text-lg font-bold text-white">กรอกรหัส PIN 4 หลักเพื่อเข้าตอบแบบสำรวจ</h2>
            <p className="text-sm text-slate-300">
              ใช้รหัสที่แอดมินแจ้งในกลุ่ม LINE ของชมรม เพื่อคุ้มครองข้อมูลและรูปภาพสมาชิก
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="mx-auto h-14 w-48 rounded-xl border-2 border-cyan-300/60 bg-[#0a1128] text-center font-mono text-3xl tracking-[0.5em] text-white focus:border-[#98FB98] focus:outline-none"
            />
            {pinError && <p className="text-sm text-amber-200">{pinError}</p>}
            <button
              type="submit"
              disabled={isPending || pinInput.length !== 4}
              className="h-12 w-full rounded-xl bg-[#facc15] text-base font-bold text-[#0a1128] disabled:opacity-50"
            >
              {isPending ? 'กำลังตรวจสอบ...' : 'เข้าสู่แบบสำรวจ'}
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-5">
            {feedback && (
              <div
                className={`rounded-2xl border p-4 text-sm sm:text-base ${
                  feedback.ok
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                    : 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                }`}
              >
                <p className="font-bold">{feedback.text}</p>
                {feedback.ok && config.collect_fee && (feedback.fee ?? 0) > 0 && (
                  <Link
                    href={`/a/${encodeURIComponent(slug)}/payments/other?eventId=${encodeURIComponent(eventId)}`}
                    className="mt-3 inline-flex items-center rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128]"
                  >
                    ไปหน้าแจ้งโอนค่าใช้จ่าย ({feedback.fee?.toLocaleString('th-TH')} บาท) →
                  </Link>
                )}
              </div>
            )}

            {/* ขั้นตอนที่ 1: ค้นหาและเลือกรายชื่อสมาชิก */}
            <section className="space-y-3 rounded-2xl border border-white/15 bg-[#002B49] p-5">
              <h2 className="text-base font-bold text-white sm:text-lg">
                1. ค้นหาชื่อหรือเลขทะเบียนสมาชิกของท่าน
              </h2>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อ นามสกุล หรือเลขที่สมาชิก..."
                  className={`${inputCls} pl-11`}
                />
              </div>
<div className="flex items-center justify-between text-xs text-slate-300">
                <span>
                  {memberSearch.trim()
                    ? `พบ ${filteredMembers.length} จากทั้งหมด ${sortedMembers.length} คน`
                    : `แสดงรายชื่อทั้งหมด ${sortedMembers.length} คน (เรียงตามเลขที่สมาชิก)`}
                </span>
                {memberSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setMemberSearch('')}
                    className="text-cyan-200 underline hover:text-white"
                  >
                    ล้างคำค้นหา
                  </button>
                )}
              </div>
              <div className="max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0a1128]/70 p-1.5">
                {filteredMembers.map((m) => {
                  const answered = existingResponses.find((r) => r.member_id === m.id);
                  const selected = confirmedMember?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPendingConfirmMember(m)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-base transition ${
                        selected
                          ? 'bg-emerald-500/25 text-white ring-1 ring-emerald-300'
                          : 'text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      <span>
                        <span className="mr-2 font-mono text-sm text-cyan-300">
                          {m.member_no ? `[${m.member_no}]` : ''}
                        </span>
                        <span className="font-semibold">{m.full_name}</span>
                      </span>
                      {answered && (
                        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-amber-200">
                          {answered.attendance_status === 'ATTENDING' ? 'ตอบ: เข้าร่วม' : 'ตอบแล้ว'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {confirmedMember && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-4 py-3">
                  <div className="flex items-center gap-3">
                    {confirmedMember.photo_url ? (
                      <img
                        src={confirmedMember.photo_url}
                        alt={confirmedMember.full_name}
                        className="h-12 w-12 rounded-full border-2 border-emerald-300 object-cover"
                      />
                    ) : (
                      <UserCheck className="h-8 w-8 text-emerald-300" />
                    )}
                    <div>
                      <p className="text-xs text-emerald-200">กำลังตอบในชื่อ</p>
                      <p className="text-base font-bold text-white">
                        {confirmedMember.member_no ? `[${confirmedMember.member_no}] ` : ''}
                        {confirmedMember.full_name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmedMember(null)}
                    className="rounded-lg border border-white/25 px-3 py-1.5 text-xs text-slate-200 hover:text-white"
                  >
                    เปลี่ยนคน
                  </button>
                </div>
              )}
            </section>

            {/* ขั้นตอนที่ 2: แบบฟอร์มสำรวจ (แสดงหลังยืนยันตัวตนแล้ว) */}
            {confirmedMember && (
              <form
                onSubmit={handleSaveSurvey}
                className="space-y-5 rounded-2xl border border-white/15 bg-[#002B49] p-5"
              >
                <h2 className="text-base font-bold text-white sm:text-lg">
                  2. แจ้งความจำนงการเข้าร่วมกิจกรรม
                </h2>

                {/* ปุ่มใหญ่สำหรับผู้สูงวัย */}
                <div className={`grid gap-3 ${allowUndecided ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                  <button
                    type="button"
                    onClick={() => setStatus('ATTENDING')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-4 text-lg font-bold transition ${
                      status === 'ATTENDING'
                        ? 'border-emerald-300 bg-emerald-500/25 text-white'
                        : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                    }`}
                  >
                    <CheckCircle2 className="h-6 w-6 text-emerald-300" />
                    เข้าร่วมงาน
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('NOT_ATTENDING')}
                    className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-4 text-lg font-bold transition ${
                      status === 'NOT_ATTENDING'
                        ? 'border-amber-300 bg-amber-500/20 text-white'
                        : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                    }`}
                  >
                    <XCircle className="h-6 w-6 text-amber-300" />
                    ไม่เข้าร่วมงาน
                  </button>
                  {allowUndecided && (
                    <button
                      type="button"
                      onClick={() => setStatus('UNDECIDED')}
                      className={`rounded-2xl border-2 py-4 text-lg font-bold transition ${
                        status === 'UNDECIDED'
                          ? 'border-cyan-300 bg-cyan-500/20 text-white'
                          : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                      }`}
                    >
                      ยังไม่แน่ใจ
                    </button>
                  )}
                </div>

                {/* แสดงหัวข้อเสริมเฉพาะเมื่อเลือก "เข้าร่วมงาน" */}
                {status === 'ATTENDING' && (
                  <div className="space-y-5 border-t border-white/15 pt-4">
                    {/* การเดินทาง */}
                    {config.survey_travel && (
                      <div className="space-y-2.5">
                        <label className="flex items-center gap-2 text-sm font-bold text-white">
                          <Bus className="h-4 w-4 text-cyan-300" /> วิธีเดินทางของท่าน
                        </label>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {(
                            [
                              ['CLUB_BUS', 'รถส่วนกลางชมรม', Bus],
                              ['CARPOOL', 'จับกลุ่มร่วมรถ', Users],
                              ['SELF_DRIVE', 'รถตนเองลำพัง', Car],
                            ] as const
                          ).map(([k, label, Icon]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setTravelMode(k)}
                              className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold ${
                                travelMode === k
                                  ? 'border-[#98FB98] bg-white/15 text-white'
                                  : 'border-white/20 bg-black/20 text-slate-300'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                              {label}
                            </button>
                          ))}
                        </div>
                        {travelMode === 'CLUB_BUS' && config.travel_pickup_points.length > 0 && (
                          <select
                            className={inputCls}
                            value={pickupPoint}
                            onChange={(e) => setPickupPoint(e.target.value)}
                          >
                            <option value="">-- เลือกจุดขึ้นรถส่วนกลาง --</option>
                            {config.travel_pickup_points.map((pt) => (
                              <option key={pt} value={pt}>
                                {pt}
                              </option>
                            ))}
                          </select>
                        )}
                        {travelMode === 'CARPOOL' && (
                          <input
                            className={inputCls}
                            value={carpoolNote}
                            onChange={(e) => setCarpoolNote(e.target.value)}
                            placeholder="ระบุชื่อกลุ่มหรือชื่อสมาชิกที่ร่วมรถด้วยกัน..."
                          />
                        )}
                      </div>
                    )}

                    {/* ขนาดเสื้อ */}
                    {config.survey_shirt && (
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm font-bold text-white">
                          <Shirt className="h-4 w-4 text-cyan-300" /> ขนาดเสื้อของสมาชิก
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {config.shirt_sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setShirtSize(sz)}
                              className={`min-w-[56px] rounded-xl border px-3 py-2.5 text-sm font-bold ${
                                shirtSize === sz
                                  ? 'border-[#98FB98] bg-white/15 text-white'
                                  : 'border-white/20 bg-black/20 text-slate-200'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ที่พักโรงแรม */}
                    {config.survey_hotel && (
                      <div className="space-y-2.5 rounded-xl border border-white/15 bg-black/20 p-4">
                        <label className="flex items-center gap-2.5 text-sm font-bold text-white">
                          <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={hotelNeeded}
                            onChange={(e) => setHotelNeeded(e.target.checked)}
                          />
                          <Hotel className="h-4 w-4 text-cyan-300" />
                          ต้องการจองที่พักโรงแรม
                        </label>
                        {hotelNeeded && (
                          <div className="space-y-2.5 pt-1">
                            <select
                              className={inputCls}
                              value={roomType}
                              onChange={(e) => setRoomType(e.target.value as RoomType)}
                            >
                              <option value="PAIR_MEMBER">จับคู่พักกับสมาชิกท่านอื่น</option>
                              <option value="PAIR_COMPANION">พักคู่กับคู่สมรส / ผู้ติดตาม</option>
                              <option value="SINGLE">พักเดี่ยว</option>
                            </select>
                            {roomType === 'PAIR_MEMBER' && (
                              <select
                                className={inputCls}
                                value={roommateMemberId}
                                onChange={(e) => setRoommateMemberId(e.target.value)}
                              >
                                <option value="">-- เลือกสมาชิกที่ต้องการจับคู่ (หรือให้ผู้จัดจับให้) --</option>
                                {members
                                  .filter((m) => m.id !== confirmedMember.id)
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.member_no ? `[${m.member_no}] ` : ''}
                                      {m.full_name}
                                    </option>
                                  ))}
                              </select>
                            )}
                            <input
                              className={inputCls}
                              value={roommateNote}
                              onChange={(e) => setRoommateNote(e.target.value)}
                              placeholder="หมายเหตุที่พัก เช่น ขอชั้นล่าง / ไม่สูบบุหรี่..."
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* ผู้ติดตาม (คู่สมรส / ครอบครัว) */}
                    {config.allow_companions && (
                      <div className="space-y-3 rounded-xl border border-white/15 bg-black/20 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white">
                            ผู้ติดตาม (คู่สมรส / ครอบครัว) สูงสุด {config.max_companions} ท่าน
                          </span>
                          {companions.length < config.max_companions && (
                            <button
                              type="button"
                              onClick={() =>
                                setCompanions((prev) => [
                                  ...prev,
                                  {
                                    full_name: '',
                                    relationship: 'SPOUSE',
                                    gender: null,
                                    shirt_size: null,
                                  },
                                ])
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/60 px-3 py-1.5 text-xs font-semibold text-cyan-100"
                            >
                              <Plus className="h-3.5 w-3.5" /> เพิ่มผู้ติดตาม
                            </button>
                          )}
                        </div>
                        {companions.map((comp, idx) => (
                          <div
                            key={idx}
                            className="grid gap-2 rounded-lg border border-white/10 bg-[#0a1128]/70 p-3 sm:grid-cols-12"
                          >
                            <input
                              required
                              className={`${inputCls} sm:col-span-5`}
                              placeholder="ชื่อ–สกุล ผู้ติดตาม"
                              value={comp.full_name}
                              onChange={(e) =>
                                setCompanions((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, full_name: e.target.value } : x))
                                )
                              }
                            />
                            <select
                              className={`${inputCls} sm:col-span-3`}
                              value={comp.gender ?? ''}
                              onChange={(e) =>
                                setCompanions((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, gender: (e.target.value || null) as GenderCode }
                                      : x
                                  )
                                )
                              }
                            >
                              <option value="">ระบุเพศ</option>
                              <option value="M">ชาย</option>
                              <option value="F">หญิง</option>
                            </select>
                            {config.survey_shirt && (
                              <select
                                className={`${inputCls} sm:col-span-3`}
                                value={comp.shirt_size ?? ''}
                                onChange={(e) =>
                                  setCompanions((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, shirt_size: e.target.value || null } : x
                                    )
                                  )
                                }
                              >
                                <option value="">ไซส์เสื้อ</option>
                                {config.shirt_sizes.map((sz) => (
                                  <option key={sz} value={sz}>
                                    {sz}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => setCompanions((prev) => prev.filter((_, i) => i !== idx))}
                              className="flex items-center justify-center rounded-lg border border-red-400/50 text-red-200 sm:col-span-1"
                              aria-label="ลบผู้ติดตาม"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* สรุปค่าใช้จ่ายโดยประมาณ (ถ้ากิจกรรมมีการเก็บเงิน) */}
                    {config.collect_fee && (
                      <div className="rounded-xl border border-[#98FB98]/50 bg-emerald-500/10 p-4 text-sm">
                        <div className="flex items-baseline justify-between">
                          <span className="text-slate-200">ค่าใช้จ่ายโดยประมาณ ({1 + companions.length} ท่าน)</span>
                          <span className="text-xl font-bold text-[#98FB98]">
                            {estimatedTotalFee.toLocaleString('th-TH')} บาท
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">
                          หลังกดบันทึกแล้ว ระบบจะแสดงปุ่มไปหน้าแจ้งโอนเงินพร้อมแนบสลิป
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* หมายเหตุ + ข้อความสอบถามแอดมินแบบส่วนตัว (แทนแชทกลุ่ม) */}
                <div className="space-y-3 border-t border-white/15 pt-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-200">
                      หมายเหตุเพิ่มเติม (ถ้ามี)
                    </label>
                    <input
                      className={inputCls}
                      value={memberNote}
                      onChange={(e) => setMemberNote(e.target.value)}
                      placeholder="เช่น แพ้อาหารทะเล / ขอมาถึงช่วงบ่าย..."
                    />
                  </div>
                  <div className="rounded-xl border border-cyan-300/35 bg-cyan-500/10 p-3.5">
                    <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-cyan-100">
                      <MessageSquare className="h-4 w-4" />
                      ส่งข้อความส่วนตัวถึงแอดมิน (เห็นเฉพาะท่านกับผู้จัด)
                    </label>
                    {currentMemberHistory?.messages?.length ? (
                      <div className="mb-2 max-h-36 space-y-1.5 overflow-y-auto rounded-lg bg-[#0a1128]/70 p-2 text-xs">
                        {currentMemberHistory.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg px-2.5 py-1.5 ${
                              msg.sender_role === 'ADMIN'
                                ? 'bg-amber-500/20 text-amber-100'
                                : 'bg-cyan-500/20 text-cyan-50'
                            }`}
                          >
                            <span className="font-bold">
                              {msg.sender_role === 'ADMIN' ? 'แอดมิน: ' : 'ท่าน: '}
                            </span>
                            {msg.message_text}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <input
                      className={inputCls}
                      value={questionMsg}
                      onChange={(e) => setQuestionMsg(e.target.value)}
                      placeholder="ฝากคำถามถึงผู้จัดงาน (ไม่บังคับ)..."
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="h-14 w-full rounded-2xl bg-[#facc15] text-lg font-bold text-[#0a1128] shadow-lg transition disabled:opacity-50"
                >
                  {isPending ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันและบันทึกแบบสำรวจ'}
                </button>
              </form>
            )}

            {/* ปุ่มติดต่อแอดมินทาง LINE / โทรศัพท์ */}
            {(contactLineUrl || contactPhone) && (
              <div className="flex flex-wrap justify-center gap-2.5 pt-1 text-sm">
                {contactLineUrl && (
                  <a
                    href={contactLineUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 px-4 py-2 font-semibold text-emerald-100"
                  >
                    สอบถามในกลุ่ม LINE ชมรม
                  </a>
                )}
                {contactPhone && (
                  <a
                    href={`tel:${contactPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-4 py-2 text-slate-100"
                  >
                    <Phone className="h-4 w-4" />
                    โทร {contactPhone}
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* ลายน้ำส่วนล่าง POWERED BY NiiVaa SmartAssociation - niivaa.com สี dark navy */}
        <NiiVaaWatermarkFooter />
      </div>

      {/* Popup ยืนยันชื่อและรูปภาพสมาชิกขนาดใหญ่ (ออกแบบสำหรับผู้สูงอายุ) */}
      {pendingConfirmMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPendingConfirmMember(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-3xl border-2 border-[#98FB98] bg-[#002B49] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium text-cyan-200">กรุณาตรวจสอบว่าเป็นท่านจริงหรือไม่</p>
            <div className="mx-auto my-4 flex h-44 w-44 items-center justify-center overflow-hidden rounded-full border-4 border-[#98FB98] bg-[#0a1128] shadow-lg">
              {pendingConfirmMember.photo_url ? (
                <img
                  src={pendingConfirmMember.photo_url}
                  alt={pendingConfirmMember.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserCheck className="h-20 w-20 text-slate-400" />
              )}
            </div>
            {pendingConfirmMember.member_no && (
              <p className="font-mono text-base font-bold text-[#fcd34d]">
                เลขที่สมาชิก: {pendingConfirmMember.member_no}
              </p>
            )}
            <p className="mt-1 text-2xl font-bold leading-snug text-white">
              {pendingConfirmMember.full_name}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPendingConfirmMember(null)}
                className="h-12 rounded-xl border-2 border-white/30 text-base font-semibold text-slate-200"
              >
                ไม่ใช่ชื่อฉัน
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = pendingConfirmMember;
                  setConfirmedMember(chosen);
                  loadExistingIntoForm(chosen);
                  setPendingConfirmMember(null);
                  setFeedback(null);
                }}
                className="h-12 rounded-xl bg-emerald-400 text-base font-bold text-[#0a1128]"
              >
                ใช่ ชื่อฉันเอง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup สรุปจำนวนผู้เข้าร่วมแยกชาย / หญิง / รวม */}
      <SurveySummaryPopup
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title={surveyTitle}
        summary={summary}
        responses={existingResponses}
      />
    </div>
  );
}