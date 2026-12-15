"use client";

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  CalendarCheck, Save, Loader2, ArrowLeft, Printer, Search,
  AlertTriangle, CheckCircle2, Smartphone, BarChart3, Table2,
  Send, Sparkles, Lock, Unlock, Layers, FileText, Settings2,
  RotateCcw, Users
} from 'lucide-react';
import {
  getGradebookAttendanceData,
  getSmartSchoolContextForGradebook,
  saveGradebookAttendanceData,
  type SmartSchoolGradebookContext
} from '../gradebook/actions';

// สถานะการเข้าเรียน: '/' = มาเรียน, 'ข' = ขาด, 'ล' = ลากิจ, 'ป' = ลาป่วย, 'ก' = กิจกรรมโรงเรียน (นับเวลาเรียนเหมือน '/')
type AttendanceMark = '/' | 'ข' | 'ล' | 'ป' | 'ก';
type FontNumeralMode = 'TH_NEW' | 'TH_IT9';
type TableLayoutMode = 'STANDARD_20W' | 'COMPACT_ACTIVE_ONLY';

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const THAI_SHORT_MONTHS = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];
const DAY_LABELS = ['จ', 'อ', 'พ', 'พฤ', 'ศ'];
const DAY_FULL_LABELS = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];

const STATUS_META: Record<
  AttendanceMark,
  { label: string; short: string; countsAsPresent: boolean; cellBg: string; badgeClass: string; activeBtnClass: string }
> = {
  '/': {
    label: 'มาเรียน',
    short: 'มา',
    countsAsPresent: true,
    cellBg: 'bg-white text-emerald-800',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
    activeBtnClass: 'bg-emerald-600 text-white border-emerald-300 shadow'
  },
  'ข': {
    label: 'ขาดเรียน',
    short: 'ขาด',
    countsAsPresent: false,
    cellBg: 'bg-rose-100 text-rose-800 font-bold',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
    activeBtnClass: 'bg-rose-600 text-white border-rose-300 shadow'
  },
  'ล': {
    label: 'ลากิจ',
    short: 'ลา',
    countsAsPresent: false,
    cellBg: 'bg-amber-100 text-amber-800 font-bold',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    activeBtnClass: 'bg-amber-500 text-slate-950 border-amber-200 shadow'
  },
  'ป': {
    label: 'ลาป่วย',
    short: 'ป่วย',
    countsAsPresent: false,
    cellBg: 'bg-sky-100 text-sky-800 font-bold',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
    activeBtnClass: 'bg-sky-600 text-white border-sky-300 shadow'
  },
  'ก': {
    label: 'กิจกรรมโรงเรียน',
    short: 'กิจกรรม',
    countsAsPresent: true,
    cellBg: 'bg-teal-100 text-teal-800 font-bold',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/50',
    activeBtnClass: 'bg-teal-600 text-white border-teal-300 shadow'
  }
};

function formatNumeral(val: string | number | null | undefined, mode: FontNumeralMode): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (mode === 'TH_IT9') {
    return str.replace(/[0-9]/g, d => THAI_DIGITS[Number(d)]);
  }
  return str.replace(/[๐-๙]/g, d => {
    const idx = THAI_DIGITS.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });
}

function getMondayOfDateIso(isoStr: string): string {
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return '2026-05-18';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon...
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().split('T')[0];
}

function addDaysIso(isoStr: string, days: number): string {
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().split('T')[0];
}

function parseIsoParts(isoStr: string) {
  const [y, m, d] = isoStr.split('-').map(Number);
  return { year: y, month: m, day: d, buddhistYear: y + 543 };
}

function buildBookCompositeKey(gb: any): string {
  return [
    String(gb?.subject_code || '').trim(),
    String(gb?.grade_level || '').trim(),
    String(gb?.room || '').trim(),
    String(gb?.term || '').trim()
  ].join('|');
}

function isGradebookSessionUnlocked(gb: any): boolean {
  if (typeof window === 'undefined' || !gb) return false;
  if (!gb.pin_code) return true;
  if (gb.id && sessionStorage.getItem(`niivaa_gb_unlocked_${gb.id}`) === '1') return true;
  const compKey = buildBookCompositeKey(gb);
  if (compKey !== '|||' && sessionStorage.getItem(`niivaa_gb_key_${compKey}`) === '1') return true;
  return false;
}

function markGradebookSessionUnlocked(gb: any) {
  if (typeof window === 'undefined' || !gb) return;
  if (gb.id) sessionStorage.setItem(`niivaa_gb_unlocked_${gb.id}`, '1');
  const compKey = buildBookCompositeKey(gb);
  if (compKey !== '|||') sessionStorage.setItem(`niivaa_gb_key_${compKey}`, '1');
}

interface StoredAttendanceConfig {
  semesterStartIso: string; // วันจันทร์สัปดาห์ที่ 1
  periodsPerWeek: number;   // จำนวนคาบ/สัปดาห์ (เช่น 2)
  // เก็บรายการคาบที่บันทึกแล้ว: { "W1_D0_P1": { recordedAt: string, overrides: { [studentCode]: 'ข' | 'ล' | 'ป' | 'ก' } } }
  sessions: Record<
    string,
    {
      recordedAt?: string;
      overrides: Record<string, AttendanceMark>;
    }
  >;
}

/** แปลงคำสั่งด่วน เช่น "ข 3, 7, 12 ป 5 ล 2 ก 10-12" เป็นรายการ { seatNo, mark } */
function parseQuickMobileCommand(rawCmd: string): Array<{ seatNo: number; mark: AttendanceMark }> {
  const cleaned = rawCmd.trim();
  if (!cleaned) return [];

  // จับกลุ่มคำสั่งสถานะตามด้วยเลขที่ เช่น "ข 1, 2, 5-7" หรือ "ขาด 3" หรือ "ป่วย 4"
  const tokenRegex = /(ขาด|ลากิจ|ลาป่วย|กิจกรรม|มาเรียน|มา|ข|ล|ป|ก|\/)\s*([0-9,\s\-–]+)/gi;
  const results: Array<{ seatNo: number; mark: AttendanceMark }> = [];
  let match: RegExpExecArray | null;

  const mapWordToMark = (word: string): AttendanceMark => {
    const w = word.trim();
    if (w === 'ขาด' || w === 'ข') return 'ข';
    if (w === 'ลากิจ' || w === 'ลา' || w === 'ล') return 'ล';
    if (w === 'ลาป่วย' || w === 'ป่วย' || w === 'ป') return 'ป';
    if (w === 'กิจกรรม' || w === 'ก') return 'ก';
    return '/';
  };

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const mark = mapWordToMark(match[1]);
    const numsPart = match[2];
    const parts = numsPart.split(/[,\s]+/).filter(Boolean);
    for (const part of parts) {
      if (part.includes('-') || part.includes('–')) {
        const [a, b] = part.split(/[-–]/).map(n => parseInt(n, 10));
        if (Number.isFinite(a) && Number.isFinite(b) && a <= b && b - a <= 100) {
          for (let n = a; n <= b; n++) results.push({ seatNo: n, mark });
        }
      } else {
        const n = parseInt(part, 10);
        if (Number.isFinite(n) && n > 0) results.push({ seatNo: n, mark });
      }
    }
  }

  return results;
}

function GradebookAttendanceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryGbId = searchParams?.get('gbId') || null;

  const [schoolCtx, setSchoolCtx] = useState<SmartSchoolGradebookContext | null>(null);
  const [isCtxReady, setIsCtxReady] = useState(false);

  // Lobby กรณีเปิดหน้านี้โดยไม่ได้ส่ง ?gbId
  const [lobbyBooks, setLobbyBooks] = useState<any[]>([]);
  const [isLobbyLoading, setIsLobbyLoading] = useState(false);
  const [authModal, setAuthModal] = useState({ isOpen: false, gradebook: null as any, pin: '', error: '' });

  // Editor State
  const [activeGbId, setActiveGbId] = useState<string | null>(queryGbId);
  const [isLoading, setIsLoading] = useState(Boolean(queryGbId));
  const [isSaving, setIsSaving] = useState(false);

  // แท็บหลัก (ออกแบบ Mobile-First): เช็กชื่อด่วน | แดชบอร์ด & แจ้งเตือน <80% | ตาราง 20 สัปดาห์ & พิมพ์ A4
  const [mobileTab, setMobileTab] = useState<'CHECKIN' | 'DASHBOARD' | 'SHEET_PRINT'>('CHECKIN');

  const [headerInfo, setHeaderInfo] = useState({
    school_name: '',
    subject_code: '',
    subject_name: '',
    teacher_name: '',
    grade_level: 'ม.1',
    room: '1',
    term: '1/2569'
  });

  const [students, setStudents] = useState<
    Array<{ id: string; seatNo: number; studentCode: string; name: string }>
  >([]);

  // การตั้งค่าและข้อมูลเวลาเรียน 20 สัปดาห์
  const [attConfig, setAttConfig] = useState<StoredAttendanceConfig>({
    semesterStartIso: '2026-05-18',
    periodsPerWeek: 2,
    sessions: {}
  });

  // ตัวเลือกคาบเรียนปัจจุบันสำหรับหน้าเช็กชื่อด่วน
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0); // 0=จ .. 4=ศ
  const [selectedPeriodNo, setSelectedPeriodNo] = useState<number>(1);
  const [quickCmdText, setQuickCmdText] = useState<string>('');
  const [quickCmdFeedback, setQuickCmdFeedback] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyRiskFilter, setOnlyRiskFilter] = useState<boolean>(false);

  // ตั้งค่าตารางพิมพ์ 20 สัปดาห์
  const [fontMode, setFontMode] = useState<FontNumeralMode>('TH_NEW');
  const [tableLayoutMode, setTableLayoutMode] = useState<TableLayoutMode>('STANDARD_20W');

  const fmt = (v: string | number | null | undefined) => formatNumeral(v, fontMode);

  // 1. โหลดบริบทผู้ใช้
  useEffect(() => {
    const init = async () => {
      const res = await getSmartSchoolContextForGradebook();
      if (res.success && res.data) setSchoolCtx(res.data);
      setIsCtxReady(true);
    };
    init();
  }, []);

  // 2. โหลดรายการเล่ม ปพ.5 หากเข้าหน้านี้โดยตรงแบบไม่มี ?gbId
  useEffect(() => {
    if (!isCtxReady || activeGbId) return;
    const loadLobby = async () => {
      setIsLobbyLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('gradebooks')
          .select('*')
          .eq('teacher_id', user.id)
          .order('updated_at', { ascending: false });
        if (data) setLobbyBooks(data);
      }
      setIsLobbyLoading(false);
    };
    loadLobby();
  }, [isCtxReady, activeGbId]);

  // 3. โหลดข้อมูลสมุด ปพ.5 และเวลาเรียน
  useEffect(() => {
    if (!isCtxReady || !activeGbId) return;
    const loadData = async () => {
      setIsLoading(true);
      const res = await getGradebookAttendanceData(activeGbId);
      if (!res.success || !res.data) {
        alert(res.error || 'ไม่พบข้อมูลสมุด ปพ.5');
        setActiveGbId(null);
        setIsLoading(false);
        return;
      }

      const { context, gradebook: gb, students: rawStds } = res.data;

      if (!isGradebookSessionUnlocked(gb)) {
        setAuthModal({ isOpen: true, gradebook: gb, pin: '', error: '' });
        setIsLoading(false);
        return;
      }

      markGradebookSessionUnlocked(gb);
      setSchoolCtx(context);

      setHeaderInfo({
        school_name: (context.hasSchool && context.schoolName) ? context.schoolName : (gb.school_name || ''),
        subject_code: gb.subject_code || '',
        subject_name: gb.subject_name || '',
        teacher_name: gb.teacher_name || context.teacherName || '',
        grade_level: gb.grade_level || 'ม.1',
        room: gb.room || '1',
        term: gb.term || '1/2569'
      });

      const mappedStds = (rawStds || []).map((s: any, idx: number) => ({
        id: String(s.id),
        seatNo: Number(s.order_number) || idx + 1,
        studentCode: String(s.student_code || '').trim(),
        name: String(s.student_name || '').trim()
      }));
      setStudents(mappedStds);

      const colsCfg = gb.columns_config || {};
      const savedAtt = colsCfg.attendance_config;
      const coverPeriods = parseInt(String(colsCfg.cover_config?.periodsPerWeek || ''), 10);
      const defaultStart = String(gb.term || '').startsWith('2') ? '2026-11-02' : '2026-05-18';

      if (savedAtt) {
        setAttConfig({
          semesterStartIso: savedAtt.semesterStartIso || defaultStart,
          periodsPerWeek: Number(savedAtt.periodsPerWeek) || coverPeriods || 2,
          sessions: savedAtt.sessions || {}
        });
      } else {
        setAttConfig({
          semesterStartIso: defaultStart,
          periodsPerWeek: coverPeriods || 2,
          sessions: {}
        });
      }

      setIsLoading(false);
    };
    loadData();
  }, [isCtxReady, activeGbId]);

  // สร้างปฏิทิน 20 สัปดาห์ (สัปดาห์ละ 5 วัน จันทร์ - ศุกร์)
  const weeksCalendar = useMemo(() => {
    const week1Mon = getMondayOfDateIso(attConfig.semesterStartIso || '2026-05-18');
    return Array.from({ length: 20 }, (_, wIdx) => {
      const weekNo = wIdx + 1;
      const days = Array.from({ length: 5 }, (_, dIdx) => {
        const iso = addDaysIso(week1Mon, wIdx * 7 + dIdx);
        const parts = parseIsoParts(iso);
        return {
          dayIndex: dIdx,
          dayShort: DAY_LABELS[dIdx],
          dayFull: DAY_FULL_LABELS[dIdx],
          iso,
          dayNum: parts.day,
          monthShort: THAI_SHORT_MONTHS[parts.month - 1] || '',
          buddhistYear: parts.buddhistYear
        };
      });

      const firstMonth = days[0].monthShort;
      const lastMonth = days[4].monthShort;
      const monthHeader = firstMonth === lastMonth ? firstMonth : `${firstMonth}/${lastMonth}`;

      return {
        weekNo,
        monthHeader,
        days
      };
    });
  }, [attConfig.semesterStartIso]);

  // คีย์คาบเรียนที่กำลังเช็กชื่ออยู่ตอนนี้
  const currentSessionKey = `W${selectedWeek}_D${selectedDayIdx}_P${selectedPeriodNo}`;
  const currentSessionObj = attConfig.sessions[currentSessionKey];
  const isCurrentSessionRecorded = Boolean(currentSessionObj);

  // วันที่ของคาบที่กำลังเลือก
  const currentSelectedDayInfo = weeksCalendar[selectedWeek - 1]?.days[selectedDayIdx];

  // ตั้งค่าสถานะนักเรียน 1 คนในคาบที่เลือก (หากยังไม่ได้บันทึกคาบนี้ ระบบจะเปิดคาบให้อัตโนมัติโดยคนอื่นเป็น '/' ทั้งหมด)
  const handleSetStudentMark = (studentCode: string, mark: AttendanceMark) => {
    setAttConfig(prev => {
      const existingSession = prev.sessions[currentSessionKey] || {
        recordedAt: new Date().toISOString(),
        overrides: {}
      };
      const nextOverrides = { ...existingSession.overrides };
      if (mark === '/') {
        delete nextOverrides[studentCode];
      } else {
        nextOverrides[studentCode] = mark;
      }
      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [currentSessionKey]: {
            recordedAt: existingSession.recordedAt || new Date().toISOString(),
            overrides: nextOverrides
          }
        }
      };
    });
  };

  // สลับสถานะเมื่อแตะการ์ดนักเรียนบนมือถือ ('/' -> 'ข' -> 'ล' -> 'ป' -> 'ก' -> '/')
  const handleCycleStudentMark = (studentCode: string) => {
    const order: AttendanceMark[] = ['/', 'ข', 'ล', 'ป', 'ก'];
    const cur: AttendanceMark = currentSessionObj?.overrides?.[studentCode] || '/';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    handleSetStudentMark(studentCode, next);
  };

  // บันทึกคาบนี้โดยลง '/' ทุกคนที่ไม่ได้ระบุขาด/ลา
  const handleMarkAllPresentForCurrentSession = () => {
    setAttConfig(prev => ({
      ...prev,
      sessions: {
        ...prev.sessions,
        [currentSessionKey]: {
          recordedAt: new Date().toISOString(),
          overrides: prev.sessions[currentSessionKey]?.overrides || {}
        }
      }
    }));
  };

  // ประมวลผลคำสั่งด่วนทางโทรศัพท์ เช่น "ข 3, 7 ป 5 ล 2 ก 10"
  const handleApplyQuickCommand = () => {
    const parsed = parseQuickMobileCommand(quickCmdText);
    if (parsed.length === 0) {
      setQuickCmdFeedback('รูปแบบไม่ถูกต้อง ตัวอย่าง: ข 3, 7 ป 5 ล 2 ก 10');
      return;
    }

    const seatToCode = new Map<number, string>();
    students.forEach(s => seatToCode.set(s.seatNo, s.studentCode));

    let appliedCount = 0;
    const summaryParts: string[] = [];

    setAttConfig(prev => {
      const existingSession = prev.sessions[currentSessionKey] || {
        recordedAt: new Date().toISOString(),
        overrides: {}
      };
      const nextOverrides = { ...existingSession.overrides };

      for (const item of parsed) {
        const code = seatToCode.get(item.seatNo);
        if (!code) continue;
        appliedCount += 1;
        if (item.mark === '/') {
          delete nextOverrides[code];
        } else {
          nextOverrides[code] = item.mark;
        }
        summaryParts.push(`เลขที่ ${item.seatNo}=${item.mark}`);
      }

      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [currentSessionKey]: {
            recordedAt: existingSession.recordedAt || new Date().toISOString(),
            overrides: nextOverrides
          }
        }
      };
    });

    if (appliedCount > 0) {
      setQuickCmdFeedback(`อัปเดตแล้ว ${appliedCount} รายการ (${summaryParts.join(', ')}) — รายอื่นนับมาเรียน (/) อัตโนมัติ`);
      setQuickCmdText('');
    } else {
      setQuickCmdFeedback('ไม่พบเลขที่นักเรียนที่ระบุในห้องนี้');
    }
  };

  // เลือกวันและคาบปัจจุบันอัตโนมัติเทียบกับวันเปิดภาคเรียน
  const handleJumpToToday = () => {
    const todayIso = new Date().toISOString().split('T')[0];
    for (const wk of weeksCalendar) {
      const foundDay = wk.days.find(d => d.iso === todayIso);
      if (foundDay) {
        setSelectedWeek(wk.weekNo);
        setSelectedDayIdx(foundDay.dayIndex);
        return;
      }
    }
    alert('วันที่ปัจจุบันอยู่นอกช่วง 20 สัปดาห์ของภาคเรียนนี้ (สามารถเลือกสัปดาห์และวันเองได้)');
  };

  // เรียงลำดับคาบที่บันทึกทั้งหมดเพื่อคำนวณตัวเลขสะสมในแถว ชม. และสรุปรายคน
  const recordedSessionKeysSorted = useMemo(() => {
    return Object.keys(attConfig.sessions).sort((a, b) => {
      const pa = a.match(/^W(\d+)_D(\d+)_P(\d+)$/);
      const pb = b.match(/^W(\d+)_D(\d+)_P(\d+)$/);
      if (!pa || !pb) return a.localeCompare(b);
      const wDiff = Number(pa[1]) - Number(pb[1]);
      if (wDiff !== 0) return wDiff;
      const dDiff = Number(pa[2]) - Number(pb[2]);
      if (dDiff !== 0) return dDiff;
      return Number(pa[3]) - Number(pb[3]);
    });
  }, [attConfig.sessions]);

  // คำนวณสถิติเวลาเรียนสะสมของนักเรียนแต่ละคน + แจ้งเตือนต่ำกว่า 80%
  const studentAttendanceStats = useMemo(() => {
    const totalRecorded = recordedSessionKeysSorted.length;
    const totalFullSemester = 20 * (Number(attConfig.periodsPerWeek) || 2);
    const maxMissAllowed = Math.floor(totalFullSemester * 0.2);

    return students.map(st => {
      let present = 0;
      let activity = 0;
      let absent = 0;
      let personalLeave = 0;
      let sickLeave = 0;

      for (const sKey of recordedSessionKeysSorted) {
        const mark: AttendanceMark = attConfig.sessions[sKey]?.overrides?.[st.studentCode] || '/';
        if (mark === '/') present += 1;
        else if (mark === 'ก') activity += 1;
        else if (mark === 'ข') absent += 1;
        else if (mark === 'ล') personalLeave += 1;
        else if (mark === 'ป') sickLeave += 1;
      }

      const attended = present + activity;
      const missed = absent + personalLeave + sickLeave;
      const percent = totalRecorded > 0 ? Math.round((attended / totalRecorded) * 1000) / 10 : 100;
      const isBelow80 = totalRecorded > 0 && percent < 80;
      const remainingMissQuota = maxMissAllowed - missed;

      return {
        ...st,
        present,
        activity,
        absent,
        personalLeave,
        sickLeave,
        attended,
        missed,
        totalRecorded,
        totalFullSemester,
        percent,
        isBelow80,
        remainingMissQuota
      };
    });
  }, [students, recordedSessionKeysSorted, attConfig.sessions, attConfig.periodsPerWeek]);

  const atRiskStudents = useMemo(
    () => studentAttendanceStats.filter(s => s.isBelow80),
    [studentAttendanceStats]
  );

  // สร้างข้อมูลสำหรับตารางพิมพ์ 20 สัปดาห์ (คำนวณเลขสะสมแถว ชม. และสถานะแต่ละวัน)
  const cumulativeHourByWeekDay = useMemo(() => {
    const map: Record<string, number> = {};
    let running = 0;
    for (const sKey of recordedSessionKeysSorted) {
      running += 1;
      const m = sKey.match(/^W(\d+)_D(\d+)_P(\d+)$/);
      if (m) {
        const wdKey = `W${m[1]}_D${m[2]}`;
        map[wdKey] = running;
      }
    }
    return map;
  }, [recordedSessionKeysSorted]);

  // กรองรายชื่อในหน้าเช็กชื่อด่วน
  const filteredCheckinStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentAttendanceStats.filter(st => {
      if (onlyRiskFilter && !st.isBelow80) return false;
      if (!q) return true;
      return `${st.seatNo} ${st.studentCode} ${st.name}`.toLowerCase().includes(q);
    });
  }, [studentAttendanceStats, searchQuery, onlyRiskFilter]);

  const handleSaveAttendance = async () => {
    if (!activeGbId) return;
    setIsSaving(true);
    try {
      // บันทึกคาบปัจจุบันรวมเข้าไปด้วยเสมอเมื่อกดปุ่มบันทึก
      const nextSessions = {
        ...attConfig.sessions,
        [currentSessionKey]: {
          recordedAt: attConfig.sessions[currentSessionKey]?.recordedAt || new Date().toISOString(),
          overrides: attConfig.sessions[currentSessionKey]?.overrides || {}
        }
      };
      const payloadConfig: StoredAttendanceConfig = {
        ...attConfig,
        sessions: nextSessions
      };
      setAttConfig(payloadConfig);

      const res = await saveGradebookAttendanceData({
        gbId: activeGbId,
        attendanceConfig: payloadConfig
      });
      if (res.success) {
        alert('บันทึกเวลาเรียนเรียบร้อยแล้ว!');
      } else {
        alert('บันทึกไม่สำเร็จ: ' + res.error);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAuthSubmit = () => {
    if (authModal.pin === authModal.gradebook?.pin_code) {
      markGradebookSessionUnlocked(authModal.gradebook);
      const id = authModal.gradebook.id;
      setAuthModal({ isOpen: false, gradebook: null, pin: '', error: '' });
      setActiveGbId(id);
    } else {
      setAuthModal(p => ({ ...p, error: 'รหัสผ่านไม่ถูกต้อง' }));
    }
  };

  // --- LOBBY ---
  if (!activeGbId) {
    return (
      <div className="min-h-screen bg-[#060E1E] text-white p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-4xl space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-black text-[#98FB98]">แบบบันทึกเวลาเรียน 20 สัปดาห์ (ปพ.5)</h1>
            <p className="text-sm text-gray-400">เลือกรายวิชาเพื่อเช็กชื่อผ่านโทรศัพท์ ดูแดชบอร์ดเวลาเรียนสะสม หรือสั่งพิมพ์ A4</p>
          </div>

          {isLobbyLoading ? (
            <div className="text-center py-12 text-teal-300">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" /> กำลังโหลดสมุดบันทึก ปพ.5...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {lobbyBooks.map(gb => (
                <div
                  key={gb.id}
                  onClick={() => {
                    if (isGradebookSessionUnlocked(gb)) setActiveGbId(gb.id);
                    else setAuthModal({ isOpen: true, gradebook: gb, pin: '', error: '' });
                  }}
                  className="bg-[#0B192E] border border-teal-500/35 hover:border-[#98FB98] rounded-2xl p-5 cursor-pointer transition space-y-2"
                >
                  <div className="flex justify-between items-center text-xs">
                    <span className="px-2.5 py-0.5 rounded bg-white/5 text-amber-300 font-mono font-bold">
                      {gb.subject_code || 'N/A'}
                    </span>
                    {isGradebookSessionUnlocked(gb) ? <Unlock size={14} className="text-emerald-400" /> : <Lock size={14} className="text-gray-400" />}
                  </div>
                  <div className="font-bold text-base text-white truncate">{gb.subject_name || 'ยังไม่ระบุชื่อวิชา'}</div>
                  <div className="text-xs text-gray-300">{gb.grade_level} {gb.room ? `ห้อง ${gb.room}` : ''} • ภาคเรียน {gb.term || '-'}</div>
                </div>
              ))}
            </div>
          )}

          <div className="text-center">
            <button
              onClick={() => router.push('/smartexam/gradebook')}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-2"
            >
              <ArrowLeft size={15} /> กลับหน้าสมุดบันทึก ปพ.5
            </button>
          </div>
        </div>

        {authModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
            <div className="bg-slate-900 border border-white/15 rounded-3xl p-7 max-w-sm w-full text-center space-y-4">
              <Lock size={28} className="mx-auto text-amber-400" />
              <h2 className="text-lg font-bold">ป้อนรหัสความปลอดภัย</h2>
              <input
                type="password"
                maxLength={6}
                value={authModal.pin}
                onChange={e => setAuthModal({ ...authModal, pin: e.target.value, error: '' })}
                onKeyDown={e => e.key === 'Enter' && handleAuthSubmit()}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-4 py-3 text-center text-2xl tracking-[0.5em] font-mono"
              />
              {authModal.error && <p className="text-xs text-red-400">{authModal.error}</p>}
              <div className="flex gap-2">
                <button onClick={() => setAuthModal({ ...authModal, isOpen: false })} className="flex-1 py-2.5 bg-white/10 rounded-xl font-bold text-xs">ยกเลิก</button>
                <button onClick={handleAuthSubmit} className="flex-1 py-2.5 bg-amber-500 text-black rounded-xl font-bold text-xs">เปิดสมุด</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#060E1E] text-teal-300 flex items-center justify-center font-bold">
        <Loader2 className="w-8 h-8 animate-spin mr-2" /> กำลังโหลดแบบบันทึกเวลาเรียน 20 สัปดาห์...
      </div>
    );
  }

  const sarabunFont =
    fontMode === 'TH_IT9'
      ? "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif"
      : "'TH Sarabun New', 'Sarabun', sans-serif";

  // ฟังก์ชันเรนเดอร์ตารางบันทึกเวลาเรียน 10 สัปดาห์ (ใช้ร่วมกันทั้งหน้า 1: สัปดาห์ที่ 1-10 และหน้า 2: สัปดาห์ที่ 11-20)
  const renderAttendancePrintSheet = (
    pageIndex: 1 | 2,
    weekSlice: typeof weeksCalendar,
    includeStudentCode: boolean,
    includeSummaryCol: boolean
  ) => {
    // กรณีเลือกโหมดกระชับ (ตัดช่องวันที่ไม่ได้บันทึกออก)
    const activeDayKeysSet = new Set<string>();
    if (tableLayoutMode === 'COMPACT_ACTIVE_ONLY') {
      for (const sKey of recordedSessionKeysSorted) {
        const m = sKey.match(/^W(\d+)_D(\d+)_P(\d+)$/);
        if (m) activeDayKeysSet.add(`W${m[1]}_D${m[2]}`);
      }
    }

    const processedWeeks = weekSlice.map(wk => {
      const visibleDays =
        tableLayoutMode === 'COMPACT_ACTIVE_ONLY'
          ? wk.days.filter(d => activeDayKeysSet.has(`W${wk.weekNo}_D${d.dayIndex}`))
          : wk.days;
      return {
        ...wk,
        visibleDays: visibleDays.length > 0 ? visibleDays : wk.days
      };
    });

    const totalDayCols = processedWeeks.reduce((sum, w) => sum + w.visibleDays.length, 0);

    return (
      <article
        className={`bg-white text-black shadow-2xl mx-auto p-[0.65cm] w-full max-w-[210mm] print:shadow-none print:p-0 print:max-w-none ${
          pageIndex === 2 ? 'att-print-page-break mt-6 print:mt-0' : ''
        }`}
        style={{
          fontFamily: sarabunFont,
          fontSize: '10.5pt',
          lineHeight: 1.12
        }}
      >
        {/* หัวกระดาษแต่ละแผ่น */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1 font-bold text-[11pt]">
          <span>
            แบบบันทึกเวลาเรียน (สัปดาห์ที่ {fmt(weekSlice[0].weekNo)} – {fmt(weekSlice[weekSlice.length - 1].weekNo)})
          </span>
          <span>
            {fmt(headerInfo.school_name)} • วิชา {fmt(headerInfo.subject_name)} ({fmt(headerInfo.subject_code)}) ชั้น {fmt(`${headerInfo.grade_level}/${headerInfo.room}`)} ภาคเรียนที่ {fmt(headerInfo.term)}
          </span>
        </div>

        <table className="w-full table-fixed border-collapse border border-black text-center text-[9.5pt]">
          <thead>
            {/* แถวหัวตารางที่ 1: เลขที่ | เลขประจำตัว | ชื่อ - สกุล | เวลาเรียน X คาบ/สัปดาห์ | รวมเวลา */}
            <tr className="font-bold">
              <th
                rowSpan={5}
                className="border border-black py-1 px-0.5 w-[24px] leading-tight"
              >
                เล<br />ข<br />ที่
              </th>
              {includeStudentCode && (
                <th
                  rowSpan={5}
                  className="border border-black py-1 px-0.5 w-[44px] leading-tight"
                >
                  เลข<br />ประจำ<br />ตัว
                </th>
              )}
              <th
                rowSpan={5}
                className={`border border-black py-1 px-1 ${includeStudentCode ? 'w-[125px]' : 'w-[138px]'}`}
              >
                ชื่อ - สกุล
              </th>
              <th colSpan={totalDayCols} className="border border-black py-0.5 px-1 text-[11pt]">
                เวลาเรียน &nbsp;&nbsp; {fmt(attConfig.periodsPerWeek)} &nbsp;&nbsp; คาบ / สัปดาห์
              </th>
              {includeSummaryCol && (
                <th rowSpan={2} className="border border-black py-0.5 px-0.5 w-[36px] text-[8.5pt] leading-tight">
                  รวมเวลา
                </th>
              )}
            </tr>

            {/* แถวหัวตารางที่ 2: ส (เลขสัปดาห์) */}
            <tr className="font-bold">
              {processedWeeks.map((wk, idx) => (
                <th
                  key={`wk_${wk.weekNo}`}
                  colSpan={wk.visibleDays.length}
                  className="border border-black py-0.5 px-0.5"
                >
                  {idx === 0 ? `ส  ${fmt(wk.weekNo)}` : fmt(wk.weekNo)}
                </th>
              ))}
            </tr>

            {/* แถวหัวตารางที่ 3: ด (ชื่อย่อเดือน) */}
            <tr className="font-bold text-[8.5pt]">
              {processedWeeks.map((wk, idx) => (
                <th
                  key={`mo_${wk.weekNo}`}
                  colSpan={wk.visibleDays.length}
                  className="border border-black py-0.5 px-0.5 truncate"
                >
                  {idx === 0 ? `ด ${wk.monthHeader}` : wk.monthHeader}
                </th>
              ))}
              {includeSummaryCol && (
                <th className="border border-black py-0.5 px-0.5 text-[8pt] leading-tight">
                  ปลายภาค
                </th>
              )}
            </tr>

            {/* แถวหัวตารางที่ 4: ว (แถวบน เลขวันที่) */}
            <tr className="text-[7.5pt]">
              {processedWeeks.map(wk =>
                wk.visibleDays.map(d => (
                  <th key={`dt_${wk.weekNo}_${d.dayIndex}`} className="border border-black py-0.5 px-0 font-normal">
                    {fmt(d.dayNum)}
                  </th>
                ))
              )}
              {includeSummaryCol && (
                <th rowSpan={2} className="border border-black py-0.5 px-0.5 text-[8pt]">
                  (คาบ)
                </th>
              )}
            </tr>

            {/* แถวหัวตารางที่ 5: ว (แถวล่าง ตัวย่อวัน จ อ พ พฤ ศ) & แถว ชม. */}
            <tr className="text-[7.5pt] font-bold">
              {processedWeeks.map(wk =>
                wk.visibleDays.map(d => (
                  <th key={`dl_${wk.weekNo}_${d.dayIndex}`} className="border border-black py-0.5 px-0">
                    {d.dayShort}
                  </th>
                ))
              )}
            </tr>

            {/* แถว ชม. (จำนวนชั่วโมง/คาบสะสม) */}
            <tr className="text-[8pt] font-bold bg-gray-50">
              <td
                colSpan={includeStudentCode ? 3 : 2}
                className="border border-black py-0.5 px-1 text-right"
              >
                ชม. สะสม
              </td>
              {processedWeeks.map(wk =>
                wk.visibleDays.map(d => {
                  const cum = cumulativeHourByWeekDay[`W${wk.weekNo}_D${d.dayIndex}`];
                  return (
                    <td key={`cum_${wk.weekNo}_${d.dayIndex}`} className="border border-black py-0.5 px-0">
                      {cum ? fmt(cum) : ''}
                    </td>
                  );
                })
              )}
              {includeSummaryCol && (
                <td className="border border-black py-0.5 px-0.5">
                  {fmt(recordedSessionKeysSorted.length)}
                </td>
              )}
            </tr>
          </thead>

          <tbody>
            {studentAttendanceStats.map(st => (
              <tr key={st.id} className={st.isBelow80 ? 'bg-rose-50/60 print:bg-transparent' : ''}>
                <td className="border border-black py-0.5 px-0.5">{fmt(st.seatNo)}</td>
                {includeStudentCode && (
                  <td className="border border-black py-0.5 px-0.5 text-[8.5pt]">{fmt(st.studentCode)}</td>
                )}
                <td className="border border-black py-0.5 px-1 text-left whitespace-nowrap truncate">
                  {fmt(st.name)}
                </td>

                {processedWeeks.map(wk =>
                  wk.visibleDays.map(d => {
                    // ดึงสถานะของวันนั้น (หากวันนั้นมีหลายคาบ ให้แสดงสถานะที่บันทึกไว้)
                    const matchingKeys = recordedSessionKeysSorted.filter(k =>
                      k.startsWith(`W${wk.weekNo}_D${d.dayIndex}_`)
                    );
                    if (matchingKeys.length === 0) {
                      return (
                        <td
                          key={`cell_${st.id}_${wk.weekNo}_${d.dayIndex}`}
                          className="border border-black py-0.5 px-0"
                        />
                      );
                    }
                    const marks = matchingKeys.map(
                      k => attConfig.sessions[k]?.overrides?.[st.studentCode] || '/'
                    );
                    // แสดงสัญลักษณ์หลักของวันนั้น
                    const primaryMark = marks.find(m => m !== '/') || '/';
                    const displayStr = marks.length > 1 && new Set(marks).size > 1 ? marks.join('') : primaryMark;
                    const bgClass = STATUS_META[primaryMark].cellBg;

                    return (
                      <td
                        key={`cell_${st.id}_${wk.weekNo}_${d.dayIndex}`}
                        className={`border border-black py-0.5 px-0 text-[8.5pt] ${bgClass}`}
                      >
                        {displayStr}
                      </td>
                    );
                  })
                )}

                {includeSummaryCol && (
                  <td className="border border-black py-0.5 px-0.5 font-bold">
                    {fmt(st.attended)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {/* ท้ายกระดาษแผ่นที่ 2: คำอธิบายสัญลักษณ์และลายเซ็นครูผู้สอน */}
        {pageIndex === 2 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[9.5pt]">
            <div>
              <strong>หมายเหตุสัญลักษณ์:</strong> &nbsp;
              <strong>/</strong> = มาเรียน &nbsp;&nbsp;
              <strong>ก</strong> = กิจกรรมโรงเรียน (นับเวลาเรียน) &nbsp;&nbsp;
              <strong>ข</strong> = ขาดเรียน &nbsp;&nbsp;
              <strong>ล</strong> = ลากิจ &nbsp;&nbsp;
              <strong>ป</strong> = ลาป่วย
            </div>
            <div className="font-bold">
              ลงชื่อ......................................................ครูผู้สอน ({fmt(headerInfo.teacher_name)})
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#060E1E] text-white pb-24 print:p-0 print:m-0 print:bg-white">
      {/* CSS พิมพ์ A4 แนวตั้ง 2 หน้าพอดี */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 0.6cm 0.7cm;
          }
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
          .att-print-page-break {
            break-before: page !important;
            page-break-before: always !important;
          }
          tr {
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* NAVBAR ด้านบน (ซ่อนตอนพิมพ์) */}
      <nav className="sticky top-0 z-40 border-b border-teal-500/30 bg-[#071324]/95 backdrop-blur px-3 md:px-6 h-14 md:h-16 flex items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => router.push(`/smartexam/gradebook?gbId=${activeGbId}`)}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold inline-flex items-center gap-1 text-gray-200"
          >
            <ArrowLeft size={15} /> <span className="hidden sm:inline">ปพ.5 ส่วนที่ 1</span>
          </button>
          <button
            type="button"
            onClick={() => router.push(`/smartexam/gradebook-cover?gbId=${activeGbId}`)}
            className="hidden md:inline-flex px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-bold items-center gap-1 text-amber-300"
          >
            <FileText size={15} /> หน้าปก ปพ.5
          </button>
          <div className="min-w-0">
            <h1 className="text-sm md:text-base font-black text-[#98FB98] truncate flex items-center gap-1.5">
              <CalendarCheck size={18} /> บันทึกเวลาเรียน 20 สัปดาห์
            </h1>
            <div className="text-[11px] text-teal-200 truncate">
              {headerInfo.subject_code} {headerInfo.subject_name} • {headerInfo.grade_level}/{headerInfo.room}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {atRiskStudents.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileTab('DASHBOARD')}
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-300 text-xs font-bold inline-flex items-center gap-1 animate-pulse"
              title="มีนักเรียนเวลาเรียนต่ำกว่า 80%"
            >
              <AlertTriangle size={14} />
              <span>&lt;80%: {atRiskStudents.length} คน</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveAttendance}
            disabled={isSaving}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-lg"
          >
            {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>บันทึก</span>
          </button>
        </div>
      </nav>

      {/* แถบสลับ 3 มุมมองหลัก (กดง่ายบนโทรศัพท์) */}
      <div className="max-w-6xl mx-auto px-3 md:px-6 pt-3 no-print">
        <div className="grid grid-cols-3 gap-1.5 bg-[#0B192E] p-1.5 rounded-2xl border border-teal-500/35 text-xs">
          <button
            type="button"
            onClick={() => setMobileTab('CHECKIN')}
            className={`py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition ${
              mobileTab === 'CHECKIN'
                ? 'bg-teal-600 text-white shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Smartphone size={15} />
            <span>เช็กชื่อด่วน (มือถือ)</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('DASHBOARD')}
            className={`py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition relative ${
              mobileTab === 'DASHBOARD'
                ? 'bg-teal-600 text-white shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <BarChart3 size={15} />
            <span>สรุปเวลาเรียน & เตือน</span>
            {atRiskStudents.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {atRiskStudents.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('SHEET_PRINT')}
            className={`py-2.5 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition ${
              mobileTab === 'SHEET_PRINT'
                ? 'bg-teal-600 text-white shadow'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Table2 size={15} />
            <span>ตาราง 20 สัปดาห์ / พิมพ์ A4</span>
          </button>
        </div>
      </div>

      {/* ======================================================================== */}
      {/* แท็บที่ 1: เช็กชื่อด่วนบนโทรศัพท์ (Default มาเรียน / ทุกคน + สั่งงานด้วยเลขที่) */}
      {/* ======================================================================== */}
      {mobileTab === 'CHECKIN' && (
        <div className="max-w-4xl mx-auto px-3 md:px-6 mt-4 space-y-4 no-print">
          {/* กล่องเลือก สัปดาห์ / วันที่ / คาบที่ */}
          <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#98FB98] flex items-center gap-1.5">
                <CalendarCheck size={16} /> เลือกสัปดาห์ วันที่ และคาบเรียน
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleJumpToToday}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-bold"
                >
                  ไปวันที่วันนี้
                </button>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    isCurrentSessionRecorded
                      ? 'bg-emerald-950 border-emerald-400/50 text-[#98FB98]'
                      : 'bg-amber-950/60 border-amber-400/40 text-amber-200'
                  }`}
                >
                  {isCurrentSessionRecorded ? '✓ บันทึกคาบนี้แล้ว' : 'ยังไม่บันทึก (ตั้งต้นมาเรียน / ทุกคน)'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">สัปดาห์ที่ (1–20)</label>
                <select
                  value={selectedWeek}
                  onChange={e => setSelectedWeek(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-2.5 py-2 text-white font-bold"
                >
                  {weeksCalendar.map(w => (
                    <option key={w.weekNo} value={w.weekNo}>
                      สัปดาห์ที่ {w.weekNo} ({w.monthHeader})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-gray-400 block mb-1">วัน / วันที่</label>
                <select
                  value={selectedDayIdx}
                  onChange={e => setSelectedDayIdx(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-2.5 py-2 text-white font-bold"
                >
                  {(weeksCalendar[selectedWeek - 1]?.days || []).map(d => (
                    <option key={d.dayIndex} value={d.dayIndex}>
                      {d.dayShort}. {d.dayNum} {d.monthShort}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-gray-400 block mb-1">คาบที่ (ต่อสัปดาห์)</label>
                <select
                  value={selectedPeriodNo}
                  onChange={e => setSelectedPeriodNo(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-2.5 py-2 text-white font-bold"
                >
                  {Array.from({ length: Math.max(1, attConfig.periodsPerWeek) }, (_, i) => i + 1).map(p => (
                    <option key={p} value={p}>
                      คาบที่ {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* แถบสั่งงานด่วนด้วยเลขที่บนโทรศัพท์ */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <label className="text-xs font-bold text-amber-300 flex items-center justify-between">
                <span>สั่งงานด่วนด้วยเลขที่ (ที่ไม่ระบุจะลง / นับเวลาเรียนให้อัตโนมัติ):</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickCmdText}
                  onChange={e => setQuickCmdText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleApplyQuickCommand()}
                  placeholder="เช่น ข 3, 7  ป 5  ล 2  ก 10"
                  className="flex-1 bg-slate-950 border border-amber-400/40 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-300"
                />
                <button
                  type="button"
                  onClick={handleApplyQuickCommand}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shrink-0 shadow"
                >
                  <Send size={14} /> ใช้คำสั่ง
                </button>
              </div>
              {quickCmdFeedback && (
                <div className="text-[11px] text-[#98FB98] bg-emerald-950/60 border border-emerald-500/30 rounded-lg px-3 py-1.5">
                  {quickCmdFeedback}
                </div>
              )}
            </div>
          </div>

          {/* แถบค้นหาและปุ่มยืนยันมาเรียนครบทุกคน */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขที่ หรือชื่อนักเรียน..."
                className="w-full bg-[#0B192E] border border-white/15 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleMarkAllPresentForCurrentSession}
              className="px-3.5 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-[#98FB98] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 size={15} /> ยืนยันคาบนี้มาเรียนครบทุกคน (/)
            </button>
          </div>

          {/* รายชื่อนักเรียนแบบการ์ดสัมผัสขนาดใหญ่ กดง่ายด้วยนิ้วโป้ง */}
          <div className="space-y-2">
            {filteredCheckinStudents.map(st => {
              const currentMark: AttendanceMark =
                currentSessionObj?.overrides?.[st.studentCode] || '/';

              const cardTint =
                currentMark === 'ข'
                  ? 'bg-rose-950/50 border-rose-400/60'
                  : currentMark === 'ล'
                    ? 'bg-amber-950/45 border-amber-400/60'
                    : currentMark === 'ป'
                      ? 'bg-sky-950/50 border-sky-400/60'
                      : currentMark === 'ก'
                        ? 'bg-teal-950/60 border-teal-400/60'
                        : 'bg-[#0B192E] border-white/10';

              return (
                <div
                  key={st.id}
                  className={`rounded-2xl p-3 border transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${cardTint}`}
                >
                  {/* ข้อมูลนักเรียน (แตะที่ชื่อเพื่อสลับสถานะวนรอบได้ทันที) */}
                  <div
                    onClick={() => handleCycleStudentMark(st.studentCode)}
                    className="flex items-center justify-between sm:justify-start gap-3 cursor-pointer select-none min-w-0"
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-950 border border-white/15 flex items-center justify-center font-black text-sm text-cyan-300 shrink-0">
                      {st.seatNo}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">{st.name}</div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] mt-0.5">
                        <span className="text-gray-400 font-mono">{st.studentCode}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            st.isBelow80
                              ? 'bg-rose-500/25 text-rose-300 border border-rose-400/50'
                              : 'bg-white/5 text-gray-300'
                          }`}
                        >
                          สะสม {st.attended}/{st.totalRecorded} ({st.percent}%)
                          {st.isBelow80 ? ' • ต่ำกว่า 80%' : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ปุ่มเลือกสถานะ 5 ปุ่มใหญ่สำหรับโทรศัพท์ */}
                  <div className="grid grid-cols-5 gap-1.5 shrink-0">
                    {(['/', 'ข', 'ล', 'ป', 'ก'] as AttendanceMark[]).map(m => {
                      const isActive = currentMark === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleSetStudentMark(st.studentCode, m)}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-black text-center transition ${
                            isActive
                              ? STATUS_META[m].activeBtnClass
                              : 'bg-slate-950/80 border-white/10 text-gray-400 hover:text-white'
                          }`}
                        >
                          <div>{m}</div>
                          <div className="text-[9px] font-normal leading-tight">{STATUS_META[m].short}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* แถบบันทึกด่วนลอยด้านล่างหน้าจอโทรศัพท์ */}
          <div className="fixed bottom-3 left-3 right-3 max-w-4xl mx-auto z-30 bg-[#071324]/95 backdrop-blur-md border border-teal-400/50 rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-bold text-white">
                สัปดาห์ {selectedWeek} ({currentSelectedDayInfo?.dayShort}. {currentSelectedDayInfo?.dayNum} {currentSelectedDayInfo?.monthShort}) คาบ {selectedPeriodNo}
              </div>
              <div className="text-[11px] text-teal-300">
                บันทึกแล้ว {recordedSessionKeysSorted.length} คาบ • นักเรียน {students.length} คน
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveAttendance}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-lg shrink-0"
            >
              {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              บันทึกเวลาเรียน
            </button>
          </div>
        </div>
      )}

      {/* ======================================================================== */}
      {/* แท็บที่ 2: แดชบอร์ดสรุปเวลาเรียนสะสม & แจ้งเตือนต่ำกว่า 80%                  */}
      {/* ======================================================================== */}
      {mobileTab === 'DASHBOARD' && (
        <div className="max-w-5xl mx-auto px-3 md:px-6 mt-4 space-y-4 no-print">
          {/* การ์ดสรุปภาพรวม 4 ช่อง */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4">
              <div className="text-gray-400 flex items-center gap-1.5"><Users size={14} /> นักเรียนทั้งหมด</div>
              <div className="text-2xl font-black text-white mt-1">{students.length} <span className="text-xs font-normal text-gray-400">คน</span></div>
            </div>

            <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4">
              <div className="text-gray-400">คาบเรียนที่บันทึกแล้ว</div>
              <div className="text-2xl font-black text-[#98FB98] mt-1">
                {recordedSessionKeysSorted.length}{' '}
                <span className="text-xs font-normal text-gray-400">/ {20 * attConfig.periodsPerWeek} คาบ</span>
              </div>
            </div>

            <div className="bg-[#0B192E] border border-emerald-500/40 rounded-2xl p-4">
              <div className="text-gray-400">เวลาเรียนปกติ (≥ 80%)</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                {students.length - atRiskStudents.length} <span className="text-xs font-normal text-gray-400">คน</span>
              </div>
            </div>

            <div className="bg-rose-950/60 border border-rose-400/60 rounded-2xl p-4">
              <div className="text-rose-200 font-bold flex items-center gap-1">
                <AlertTriangle size={14} /> ต่ำกว่า 80% (เสี่ยง มส.)
              </div>
              <div className="text-2xl font-black text-rose-400 mt-1">
                {atRiskStudents.length} <span className="text-xs font-normal text-rose-200">คน</span>
              </div>
            </div>
          </div>

          {/* แถบแจ้งเตือนกลุ่มเสี่ยง < 80% */}
          {atRiskStudents.length > 0 && (
            <div className="bg-rose-950/70 border border-rose-400/60 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5 text-rose-200">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-rose-300">
                    แจ้งเตือน: พบนักเรียนที่มีสัดส่วนเวลาเรียนต่ำกว่า 80% จำนวน {atRiskStudents.length} คน
                  </div>
                  <p className="mt-0.5">
                    รายชื่อ: {atRiskStudents.map(s => `เลขที่ ${s.seatNo} ${s.name} (${s.percent}%)`).join(', ')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOnlyRiskFilter(p => !p)}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold shrink-0"
              >
                {onlyRiskFilter ? 'แสดงนักเรียนทุกคน' : 'กรองเฉพาะกลุ่มเสี่ยง < 80%'}
              </button>
            </div>
          )}

          {/* ตารางแดชบอร์ดเวลาเรียนสะสมรายบุคคล */}
          <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm text-[#98FB98]">ตารางสรุปเวลาเรียนสะสมรายบุคคล</span>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ / เลขที่..."
                className="bg-slate-950 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#002B49] text-teal-200">
                  <tr>
                    <th className="p-3 text-center w-14">เลขที่</th>
                    <th className="p-3">ชื่อ - นามสกุล</th>
                    <th className="p-3 text-center">มา (/)</th>
                    <th className="p-3 text-center">กิจกรรม (ก)</th>
                    <th className="p-3 text-center text-rose-300">ขาด (ข)</th>
                    <th className="p-3 text-center text-amber-300">ลากิจ (ล)</th>
                    <th className="p-3 text-center text-sky-300">ลาป่วย (ป)</th>
                    <th className="p-3 text-center font-bold">รวมเวลาเรียน</th>
                    <th className="p-3 text-center font-bold">ร้อยละ (%)</th>
                    <th className="p-3 text-center">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredCheckinStudents.map(st => (
                    <tr key={st.id} className={st.isBelow80 ? 'bg-rose-950/40' : 'hover:bg-white/5'}>
                      <td className="p-3 text-center font-bold text-cyan-300">{st.seatNo}</td>
                      <td className="p-3 font-medium text-white whitespace-nowrap">{st.name}</td>
                      <td className="p-3 text-center text-emerald-300 font-bold">{st.present}</td>
                      <td className="p-3 text-center text-teal-300 font-bold">{st.activity}</td>
                      <td className="p-3 text-center text-rose-300 font-bold">{st.absent}</td>
                      <td className="p-3 text-center text-amber-300 font-bold">{st.personalLeave}</td>
                      <td className="p-3 text-center text-sky-300 font-bold">{st.sickLeave}</td>
                      <td className="p-3 text-center font-black text-white">
                        {st.attended} / {st.totalRecorded}
                      </td>
                      <td className="p-3 text-center font-black">
                        <span className={st.isBelow80 ? 'text-rose-400' : 'text-[#98FB98]'}>
                          {st.percent}%
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {st.isBelow80 ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 font-bold inline-flex items-center gap-1">
                            <AlertTriangle size={12} /> ต่ำกว่า 80%
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-bold">
                            ปกติ (ขาดได้อีก {Math.max(0, st.remainingMissQuota)} คาบ)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================== */}
      {/* แท็บที่ 3: ตาราง 20 สัปดาห์ & พิมพ์ A4 แนวตั้ง 2 หน้า (สัปดาห์ 1-10 / 11-20)   */}
      {/* ======================================================================== */}
      {mobileTab === 'SHEET_PRINT' && (
        <div className="max-w-6xl mx-auto px-3 md:px-6 mt-4 space-y-4 print:max-w-none print:p-0 print:m-0">
          {/* แถบตั้งค่าตารางและสั่งพิมพ์ A4 แนวตั้ง 2 หน้า (ซ่อนตอนพิมพ์) */}
          <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="text-gray-400 block mb-1">วันเปิดภาคเรียน (สัปดาห์ที่ 1)</label>
                <input
                  type="date"
                  value={attConfig.semesterStartIso}
                  onChange={e =>
                    setAttConfig(p => ({
                      ...p,
                      semesterStartIso: getMondayOfDateIso(e.target.value)
                    }))
                  }
                  className="bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">คาบเรียน / สัปดาห์</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={attConfig.periodsPerWeek}
                  onChange={e =>
                    setAttConfig(p => ({
                      ...p,
                      periodsPerWeek: Math.max(1, Math.min(10, Number(e.target.value) || 2))
                    }))
                  }
                  className="w-24 bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-center font-bold"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">รูปแบบช่องตาราง</label>
                <select
                  value={tableLayoutMode}
                  onChange={e => setTableLayoutMode(e.target.value as TableLayoutMode)}
                  className="bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                >
                  <option value="STANDARD_20W">แบบมาตรฐาน 20 สัปดาห์ (5 วัน/สัปดาห์)</option>
                  <option value="COMPACT_ACTIVE_ONLY">แบบกระชับเฉพาะวันที่สอนจริง (ตัดช่องว่างออก)</option>
                </select>
              </div>

              <div>
                <label className="text-gray-400 block mb-1">ตัวเลขในเอกสาร</label>
                <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setFontMode('TH_NEW')}
                    className={`px-2.5 py-1 rounded font-bold ${fontMode === 'TH_NEW' ? 'bg-amber-400 text-black' : 'text-gray-300'}`}
                  >
                    อารบิก (1 2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontMode('TH_IT9')}
                    className={`px-2.5 py-1 rounded font-bold ${fontMode === 'TH_IT9' ? 'bg-amber-400 text-black' : 'text-gray-300'}`}
                  >
                    เลขไทย (๑ ๒)
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-105 text-slate-950 font-black inline-flex items-center gap-2 shadow-lg"
            >
              <Printer size={16} /> พิมพ์ A4 แนวตั้ง 2 หน้า / บันทึก PDF
            </button>
          </div>

          {/* แผ่นที่ 1: สัปดาห์ที่ 1 – 10 (A4 แนวตั้ง) */}
          <div className="overflow-x-auto print:overflow-visible">
            {renderAttendancePrintSheet(1, weeksCalendar.slice(0, 10), true, false)}
          </div>

          {/* แผ่นที่ 2: สัปดาห์ที่ 11 – 20 + สรุปรวมเวลาเรียน (A4 แนวตั้ง) */}
          <div className="overflow-x-auto print:overflow-visible">
            {renderAttendancePrintSheet(2, weeksCalendar.slice(10, 20), false, true)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GradebookAttendancePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060E1E] text-teal-300 flex items-center justify-center font-bold">กำลังโหลดระบบบันทึกเวลาเรียน...</div>}>
      <GradebookAttendanceContent />
    </Suspense>
  );
}