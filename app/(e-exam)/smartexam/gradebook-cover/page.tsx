"use client";

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Printer, Save, Loader2, ArrowLeft, Layers, Image as ImageIcon,
  Lock, Unlock, Sparkles, FileCheck2, Calendar, RefreshCw
} from 'lucide-react';
import {
  getGradebookCoverFullData,
  getSmartSchoolContextForGradebook,
  saveGradebookCoverConfig,
  type SmartSchoolGradebookContext
} from '../gradebook/actions';

type FontNumeralMode = 'TH_NEW' | 'TH_IT9';
type PrintBundleMode = 'COVER_ONLY' | 'FULL_BUNDLE';

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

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

function addDaysToIso(isoStr: string, deltaDays: number): string {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return isoStr;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().split('T')[0];
}

function formatIsoToThaiDate(isoStr: string, withSlashes = false): string {
  if (!isoStr) return '....................';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return isoStr;
  const buddhistYear = y + 543;
  if (withSlashes) {
    return `${d} / ${THAI_MONTHS[m - 1]} / ${buddhistYear}`;
  }
  return `${d} ${THAI_MONTHS[m - 1]} ${buddhistYear}`;
}

function inferEducationLevelLabel(gradeLevel: string): string {
  const g = String(gradeLevel || '').trim();
  if (g.startsWith('ป.')) return 'ระดับประถมศึกษา';
  if (g === 'ม.1' || g === 'ม.2' || g === 'ม.3') return 'ระดับชั้นมัธยมศึกษาตอนต้น';
  if (g === 'ม.4' || g === 'ม.5' || g === 'ม.6') return 'ระดับชั้นมัธยมศึกษาตอนปลาย';
  if (g.startsWith('ปวช') || g.startsWith('ปวส')) return 'ระดับอาชีวศึกษา';
  return 'ระดับการศึกษาขั้นพื้นฐาน';
}

function parseTermAndYear(rawTerm: string, defaultYear: string): { termNo: string; academicYear: string } {
  const clean = String(rawTerm || '').trim();
  if (!clean) return { termNo: '1', academicYear: defaultYear || '2569' };
  if (clean.includes('/')) {
    const [t, y] = clean.split('/');
    return {
      termNo: t.trim() || '1',
      academicYear: y.trim() || defaultYear || '2569'
    };
  }
  return { termNo: clean, academicYear: defaultYear || '2569' };
}

function calculateGradeLabel(totalScore: number): '4' | '3.5' | '3' | '2.5' | '2' | '1.5' | '1' | '0' {
  if (totalScore >= 80) return '4';
  if (totalScore >= 75) return '3.5';
  if (totalScore >= 70) return '3';
  if (totalScore >= 65) return '2.5';
  if (totalScore >= 60) return '2';
  if (totalScore >= 55) return '1.5';
  if (totalScore >= 50) return '1';
  return '0';
}

function getModeValue(arr?: (number | null)[]): number | null {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const counts: Record<number, number> = {};
  let maxCount = 0;
  let mode: number | null = null;
  for (const item of arr) {
    if (item === null || item === undefined || item === ('' as any)) continue;
    const n = Number(item);
    if (!Number.isFinite(n)) continue;
    counts[n] = (counts[n] || 0) + 1;
    if (counts[n] > maxCount) {
      maxCount = counts[n];
      mode = n;
    } else if (counts[n] === maxCount && mode !== null && n > mode) {
      mode = n;
    }
  }
  return mode;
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

interface CoverConfigState {
  logoSource: 'AUTO' | 'CUSTOM';
  logoUrl: string;
  showLogo: boolean;
  docTitle: string;
  levelLabel: string;
  schoolLocation: string;
  termNo: string;
  academicYear: string;
  periodsPerWeek: string;
  advisor1Name: string;
  advisor2Name: string;
  countRo: number;
  countMoSo: number;
  countMoPho: number;
  committee1Name: string;
  committee2Name: string;
  committeeIsoDate: string;
  directorIsoDate: string;
  deputyOffsetDays: -1 | 0;
  academicHeadIsoDate: string;
  teacherIsoDate: string;
  deptHeadName: string;
  deptHeadIsoDate: string;
  registrarName: string;
  registrarIsoDate: string;
  academicHeadName: string;
  deputyDirectorName: string;
  directorName: string;
  approvalCheck: 'APPROVED' | 'NOT_APPROVED' | 'NONE';
  showSignerNamesInParens: boolean;
}

function GradebookCoverBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryGbId = searchParams?.get('gbId') || null;
  const queryMode = searchParams?.get('mode') === 'bundle' ? 'FULL_BUNDLE' : 'COVER_ONLY';
  const queryAutoPrint = searchParams?.get('autoprint') === '1';

  const [schoolCtx, setSchoolCtx] = useState<SmartSchoolGradebookContext | null>(null);
  const [isCtxReady, setIsCtxReady] = useState(false);

  const [lobbyBooks, setLobbyBooks] = useState<any[]>([]);
  const [isLobbyLoading, setIsLobbyLoading] = useState(false);
  const [authModal, setAuthModal] = useState({ isOpen: false, gradebook: null as any, pin: '', error: '' });

  const [activeGbId, setActiveGbId] = useState<string | null>(queryGbId);
  const [isLoading, setIsLoading] = useState(Boolean(queryGbId));
  const [isSaving, setIsSaving] = useState(false);
  const [fontMode, setFontMode] = useState<FontNumeralMode>('TH_NEW');
  const [printBundleMode, setPrintBundleMode] = useState<PrintBundleMode>(queryMode);
  const [autoPrintTriggered, setAutoPrintTriggered] = useState(false);

  const [headerInfo, setHeaderInfo] = useState({
    school_name: '',
    department: '',
    subject_code: '',
    subject_name: '',
    credits: '1.0',
    teacher_name: '',
    grade_level: 'ม.1',
    room: '1',
    term: '1/2569'
  });

  const [columnsConfig, setColumnsConfig] = useState<any>({
    preMidterm: [{ id: 'pre_1', name: '1', maxScore: 10 }],
    midterm: [{ id: 'mid_1', name: '1', maxScore: 20 }],
    postMidterm: [{ id: 'post_1', name: '1', maxScore: 10 }],
    final: [{ id: 'fin_1', name: '1', maxScore: 20 }]
  });

  const [students, setStudents] = useState<any[]>([]);
  const [schoolEmployees, setSchoolEmployees] = useState<any[]>([]);

  const defaultDirectorIso = '2026-03-31';
  const defaultAcadHeadIso = addDaysToIso(defaultDirectorIso, -1);
  const defaultTeacherIso = addDaysToIso(defaultAcadHeadIso, -2);

  const [coverCfg, setCoverCfg] = useState<CoverConfigState>({
    logoSource: 'AUTO',
    logoUrl: '',
    showLogo: true,
    docTitle: 'สมุดบันทึกผลการพัฒนาคุณภาพผู้เรียน',
    levelLabel: 'ระดับชั้นมัธยมศึกษาตอนต้น',
    schoolLocation: '',
    termNo: '1',
    academicYear: '2569',
    periodsPerWeek: '3',
    advisor1Name: '',
    advisor2Name: '',
    countRo: 0,
    countMoSo: 0,
    countMoPho: 0,
    committee1Name: '',
    committee2Name: '',
    committeeIsoDate: defaultTeacherIso,
    directorIsoDate: defaultDirectorIso,
    deputyOffsetDays: -1,
    academicHeadIsoDate: defaultAcadHeadIso,
    teacherIsoDate: defaultTeacherIso,
    deptHeadName: '',
    deptHeadIsoDate: defaultTeacherIso,
    registrarName: '',
    registrarIsoDate: defaultTeacherIso,
    academicHeadName: '',
    deputyDirectorName: '',
    directorName: '',
    approvalCheck: 'APPROVED',
    showSignerNamesInParens: false
  });

  const fmt = (v: string | number | null | undefined) => formatNumeral(v, fontMode);

  // อัปเดตวันที่ตามลำดับขั้น (วันที่กรรมการตรวจ = วันเดียวกับครูประจำวิชา)
  const handleDirectorDateChange = (newDirectorIso: string, offsetDays: -1 | 0 = coverCfg.deputyOffsetDays) => {
    if (!newDirectorIso) return;
    const nextAcadHeadIso = addDaysToIso(newDirectorIso, offsetDays);
    const nextTeacherIso = addDaysToIso(nextAcadHeadIso, -2);
    setCoverCfg(prev => ({
      ...prev,
      directorIsoDate: newDirectorIso,
      deputyOffsetDays: offsetDays,
      academicHeadIsoDate: nextAcadHeadIso,
      teacherIsoDate: nextTeacherIso,
      committeeIsoDate: nextTeacherIso,
      deptHeadIsoDate: nextTeacherIso,
      registrarIsoDate: nextTeacherIso
    }));
  };

  const handleTeacherDateChange = (newTeacherIso: string) => {
    if (!newTeacherIso) return;
    const maxAllowedIso = coverCfg.academicHeadIsoDate;
    const clampedIso = maxAllowedIso && newTeacherIso > maxAllowedIso ? maxAllowedIso : newTeacherIso;
    setCoverCfg(prev => ({
      ...prev,
      teacherIsoDate: clampedIso,
      committeeIsoDate: clampedIso,
      deptHeadIsoDate: clampedIso,
      registrarIsoDate: clampedIso
    }));
  };

  useEffect(() => {
    const init = async () => {
      const res = await getSmartSchoolContextForGradebook();
      if (res.success && res.data) setSchoolCtx(res.data);
      setIsCtxReady(true);
    };
    init();
  }, []);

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

  useEffect(() => {
    if (!isCtxReady || !activeGbId) return;
    const loadBookData = async () => {
      setIsLoading(true);
      const res = await getGradebookCoverFullData(activeGbId);
      if (!res.success || !res.data) {
        alert(res.error || 'ไม่พบข้อมูลสมุด ปพ.5');
        setActiveGbId(null);
        setIsLoading(false);
        return;
      }

      const { context, gradebook: gb, students: stdList, schoolEmployees: emps, homeroomAdvisors } = res.data;

      if (!isGradebookSessionUnlocked(gb)) {
        setAuthModal({ isOpen: true, gradebook: gb, pin: '', error: '' });
        setIsLoading(false);
        return;
      }

      markGradebookSessionUnlocked(gb);
      setSchoolCtx(context);
      setSchoolEmployees(emps || []);
      setStudents(stdList || []);

      const colsCfg = gb.columns_config || {};
      setColumnsConfig({
        preMidterm: colsCfg.preMidterm || [{ id: 'pre_1', name: '1', maxScore: 10 }],
        midterm: colsCfg.midterm || [{ id: 'mid_1', name: '1', maxScore: 20 }],
        postMidterm: colsCfg.postMidterm || [{ id: 'post_1', name: '1', maxScore: 10 }],
        final: colsCfg.final || [{ id: 'fin_1', name: '1', maxScore: 20 }]
      });

      const savedCover = colsCfg.cover_config || {};
      const parsedTY = parseTermAndYear(gb.term, context.academicYear);

      const findByRole = (keywords: string[]) =>
        (emps || []).find((e: any) =>
          keywords.some(kw => `${e.role_name} ${e.position_title}`.includes(kw))
        )?.full_name || '';

      const autoDirector = context.directorName || findByRole(['ผู้อำนวยการโรงเรียน', 'ผู้อำนวยการ']);
      const autoDeputyAcad = findByRole(['รองผู้อำนวยการกลุ่มบริหารวิชาการ', 'รองผู้อำนวยการ']);
      const autoAcadHead = findByRole(['หัวหน้ากลุ่มบริหารวิชาการ', 'หัวหน้างานวิชาการ']);
      const autoRegistrar = findByRole(['หัวหน้างานทะเบียน', 'ทะเบียนและวัดผล', 'วัดผล']);

      const effectiveSchoolName = context.hasSchool && context.schoolName
        ? context.schoolName
        : (gb.school_name || '');

      const hasCustomSavedLogo = savedCover.logoSource === 'CUSTOM' && Boolean(savedCover.logoUrl);
      const resolvedLogoSource: 'AUTO' | 'CUSTOM' = hasCustomSavedLogo ? 'CUSTOM' : 'AUTO';
      const resolvedLogoUrl = hasCustomSavedLogo
        ? savedCover.logoUrl
        : (context.schoolLogoUrl || savedCover.logoUrl || '');

      const resolvedTeacherIso = savedCover.teacherIsoDate || defaultTeacherIso;

      setHeaderInfo({
        school_name: effectiveSchoolName,
        department: gb.department || 'วิทยาศาสตร์และเทคโนโลยี',
        subject_code: gb.subject_code || '',
        subject_name: gb.subject_name || '',
        credits: gb.credits || '1.0',
        teacher_name: gb.teacher_name || context.teacherName || '',
        grade_level: gb.grade_level || 'ม.1',
        room: gb.room || '1',
        term: gb.term || `${parsedTY.termNo}/${parsedTY.academicYear}`
      });

      setCoverCfg(prev => ({
        ...prev,
        ...savedCover,
        logoSource: resolvedLogoSource,
        logoUrl: resolvedLogoUrl,
        levelLabel: savedCover.levelLabel || inferEducationLevelLabel(gb.grade_level),
        schoolLocation: savedCover.schoolLocation || context.schoolLocationText || '',
        termNo: savedCover.termNo || parsedTY.termNo,
        academicYear: savedCover.academicYear || parsedTY.academicYear,
        advisor1Name: savedCover.advisor1Name || homeroomAdvisors.advisor1 || '',
        advisor2Name: savedCover.advisor2Name || homeroomAdvisors.advisor2 || '',
        teacherIsoDate: resolvedTeacherIso,
        committeeIsoDate: resolvedTeacherIso,
        registrarName: savedCover.registrarName || autoRegistrar,
        academicHeadName: savedCover.academicHeadName || autoAcadHead,
        deputyDirectorName: savedCover.deputyDirectorName || autoDeputyAcad,
        directorName: savedCover.directorName || autoDirector,
        approvalCheck: savedCover.approvalCheck || 'APPROVED'
      }));

      setIsLoading(false);
    };
    loadBookData();
  }, [isCtxReady, activeGbId]);

  useEffect(() => {
    if (!isLoading && activeGbId && queryAutoPrint && !autoPrintTriggered) {
      setAutoPrintTriggered(true);
      setTimeout(() => {
        window.print();
      }, 500);
    }
  }, [isLoading, activeGbId, queryAutoPrint, autoPrintTriggered]);

  const summaryStats = useMemo(() => {
    const gradeCounts: Record<'4' | '3.5' | '3' | '2.5' | '2' | '1.5' | '1' | '0', number> = {
      '4': 0, '3.5': 0, '3': 0, '2.5': 0, '2': 0, '1.5': 0, '1': 0, '0': 0
    };

    const evalCounts = {
      character: { total: 0, 3: 0, 2: 0, 1: 0, 0: 0 },
      literacy: { total: 0, 3: 0, 2: 0, 1: 0, 0: 0 },
      competency: { total: 0, 3: 0, 2: 0, 1: 0, 0: 0 }
    };

    students.forEach(st => {
      const scoresObj = st.scores || {};
      const totalScore = Object.values(scoresObj).reduce((acc: number, v: any) => acc + (Number(v) || 0), 0);
      const g = calculateGradeLabel(totalScore);
      gradeCounts[g] += 1;

      const ev = st.evaluations || {};
      (['character', 'literacy', 'competency'] as const).forEach(cat => {
        const m = getModeValue(ev[cat]);
        if (m !== null && (m === 0 || m === 1 || m === 2 || m === 3)) {
          evalCounts[cat].total += 1;
          evalCounts[cat][m as 0 | 1 | 2 | 3] += 1;
        }
      });
    });

    const specialTotal = (Number(coverCfg.countRo) || 0) + (Number(coverCfg.countMoSo) || 0) + (Number(coverCfg.countMoPho) || 0);
    return {
      totalStudents: students.length,
      gradeCounts,
      specialTotal,
      evalCounts
    };
  }, [students, coverCfg.countRo, coverCfg.countMoSo, coverCfg.countMoPho]);

  const handleSaveCover = async () => {
    if (!activeGbId) return;
    setIsSaving(true);
    try {
      const res = await saveGradebookCoverConfig({
        gbId: activeGbId,
        headerPatch: headerInfo,
        coverConfig: coverCfg
      });
      if (res.success) {
        alert('บันทึกการตั้งค่าหน้าปก ปพ.5 เรียบร้อยแล้ว!');
      } else {
        alert('บันทึกไม่สำเร็จ: ' + res.error);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTriggerPrint = (mode: PrintBundleMode) => {
    setPrintBundleMode(mode);
    setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverCfg(p => ({
          ...p,
          logoSource: 'CUSTOM',
          logoUrl: reader.result as string,
          showLogo: true
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseAutoSchoolLogo = () => {
    setCoverCfg(p => ({
      ...p,
      logoSource: 'AUTO',
      logoUrl: schoolCtx?.schoolLogoUrl || '',
      showLogo: true
    }));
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

  if (!activeGbId) {
    return (
      <div className="min-h-screen bg-[#060E1E] text-white p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-4xl space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-black text-[#98FB98]">สร้างหน้าปก ปพ.5 & พิมพ์หลอมรวมเล่ม PDF</h1>
            <p className="text-sm text-gray-400">เลือกรายวิชาที่ต้องการจัดทำหน้าปก หรือพิมพ์รวมเล่ม (หน้าปก + ส่วนที่ 1 + ส่วนที่ 2)</p>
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
        <Loader2 className="w-8 h-8 animate-spin mr-2" /> กำลังจัดเตรียมหน้าปกและสรุปผลการเรียน ปพ.5...
      </div>
    );
  }

  const isSchoolMember = Boolean(schoolCtx?.hasSchool);
  const sarabunFont =
    fontMode === 'TH_IT9'
      ? "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif"
      : "'TH Sarabun New', 'Sarabun', sans-serif";

  const preMax = (columnsConfig.preMidterm || []).reduce((s: number, c: any) => s + Number(c.maxScore || 0), 0);
  const midMax = (columnsConfig.midterm || []).reduce((s: number, c: any) => s + Number(c.maxScore || 0), 0);
  const postMax = (columnsConfig.postMidterm || []).reduce((s: number, c: any) => s + Number(c.maxScore || 0), 0);
  const finalMax = (columnsConfig.final || []).reduce((s: number, c: any) => s + Number(c.maxScore || 0), 0);
  const betweenMax = preMax + midMax + postMax;
  const grandMax = betweenMax + finalMax;

  return (
    <div className="min-h-screen bg-[#060E1E] text-white pb-16 print:p-0 print:m-0 print:bg-white">
      <style>{`
        @page coverPortrait {
          size: A4 portrait;
          margin: 0.7cm 0.9cm;
        }
        @page sheetLandscape {
          size: A4 landscape;
          margin: 0.6cm;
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
          #pp5-cover-sheet {
            page: coverPortrait;
            width: 100% !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: 280mm !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .pp5-bundle-page {
            page: sheetLandscape;
            break-before: page !important;
            page-break-before: always !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
          .pp5-bundle-page thead {
            display: table-header-group !important;
          }
          .pp5-bundle-page tr {
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* NAVBAR ด้านบน (ซ่อนตอนพิมพ์) */}
      <nav className="sticky top-0 z-40 border-b border-teal-500/30 bg-[#071324]/95 backdrop-blur px-4 md:px-6 h-16 flex items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => router.push(`/smartexam/gradebook?gbId=${activeGbId}`)}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold inline-flex items-center gap-1.5 text-gray-200"
          >
            <ArrowLeft size={15} /> กลับส่วนที่ 1
          </button>
          <button
            type="button"
            onClick={() => router.push(`/smartexam/gradebook2?gbId=${activeGbId}`)}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-teal-600/20 hover:bg-teal-600/30 border border-teal-400/40 text-xs font-bold items-center gap-1.5 text-[#98FB98]"
          >
            <Layers size={15} /> ไปส่วนที่ 2
          </button>
          <h1 className="text-base md:text-lg font-black text-[#98FB98] flex items-center gap-2 truncate">
            <FileCheck2 size={20} /> หน้าปก ปพ.5
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {/* ปุ่ม Toggle ฟอนต์เลขไทย / เลขอารบิก */}
          <div className="inline-flex rounded-xl bg-slate-950 p-0.5 border border-amber-400/40 text-xs">
            <button
              type="button"
              onClick={() => setFontMode('TH_IT9')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition ${
                fontMode === 'TH_IT9' ? 'bg-amber-400 text-slate-950' : 'text-gray-300 hover:text-white'
              }`}
            >
              เลขไทย (๑ ๒)
            </button>
            <button
              type="button"
              onClick={() => setFontMode('TH_NEW')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition ${
                fontMode === 'TH_NEW' ? 'bg-amber-400 text-slate-950' : 'text-gray-300 hover:text-white'
              }`}
            >
              เลขอารบิก (1 2)
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveCover}
            disabled={isSaving}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow"
          >
            {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span className="hidden md:inline">บันทึกหน้าปก</span>
          </button>

          <button
            type="button"
            onClick={() => handleTriggerPrint('COVER_ONLY')}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Printer size={15} /> พิมพ์เฉพาะปก
          </button>

          <button
            type="button"
            onClick={() => handleTriggerPrint('FULL_BUNDLE')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-105 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-lg"
          >
            <Sparkles size={15} /> พิมพ์รวมเล่ม PDF
          </button>
        </div>
      </nav>

      {/* พื้นที่หลัก: ซ้ายตั้งค่า / ขวาพรีวิว A4 */}
      <div className="max-w-[1560px] mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block print:p-0 print:max-w-none">
        {/* ================= แผงตั้งค่าหน้าปกฝั่งซ้าย (ซ่อนตอนพิมพ์) ================= */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1.5 pb-6 text-xs no-print">
          {/* แถบแสดงตัวตนผู้ใช้ */}
          <div className="rounded-2xl p-3.5 border border-teal-500/40 bg-[#0B192E] flex items-center gap-3">
            <img
              src={isSchoolMember ? '/niivaa_SmartSchool.png' : '/niivaa_smartexam_logo.png'}
              alt="Logo"
              className="h-7 w-auto object-contain bg-slate-950 px-2 py-1 rounded-lg border border-white/10"
            />
            <div className="min-w-0">
              <div className="font-bold text-[#98FB98] truncate">{schoolCtx?.userDisplayName}</div>
              <div className="text-[11px] text-teal-200 truncate">
                {isSchoolMember ? schoolCtx?.schoolName : 'ผู้ใช้อิสระ (ไม่ระบุโรงเรียน)'}
              </div>
            </div>
          </div>

          {/* 1. ข้อมูลหัวปกและโลโก้โรงเรียน (ดึงอัตโนมัติ + เลือกจากเครื่อง) */}
          <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4 space-y-3">
            <div className="font-bold text-sm text-[#98FB98] flex items-center justify-between">
              <span>1. ข้อมูลหัวปกและโลโก้โรงเรียน</span>
              <span className="text-[10px] text-teal-300 font-normal">
                {isSchoolMember ? 'ดึงจาก school_settings' : 'โหมดอิสระ'}
              </span>
            </div>

            {/* กล่องจัดการโลโก้แบบยืดหยุ่น */}
            <div className="bg-slate-950/80 p-3 rounded-xl border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-white">
                  <input
                    type="checkbox"
                    checked={coverCfg.showLogo}
                    onChange={e => setCoverCfg(p => ({ ...p, showLogo: e.target.checked }))}
                    className="accent-teal-400"
                  />
                  <span>แสดงตราโลโก้ด้านบน</span>
                </label>

                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
                    coverCfg.logoSource === 'CUSTOM'
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      : 'bg-teal-950 border-teal-500/40 text-teal-300'
                  }`}
                >
                  {coverCfg.logoSource === 'CUSTOM' ? 'โลโก้ที่เลือกจากเครื่อง' : 'ดึงจากระบบโรงเรียน'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white/95 border border-white/20 flex items-center justify-center overflow-hidden shrink-0">
                  {coverCfg.logoUrl ? (
                    <img src={coverCfg.logoUrl} alt="Logo Preview" className="w-10 h-10 object-contain" />
                  ) : (
                    <span className="text-[9px] text-gray-500 text-center leading-tight">ไม่มี<br />โลโก้</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 flex-1">
                  {isSchoolMember && (
                    <button
                      type="button"
                      onClick={handleUseAutoSchoolLogo}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-600/25 hover:bg-teal-600/40 border border-teal-400/40 text-teal-200 font-bold inline-flex items-center gap-1"
                    >
                      <RefreshCw size={12} /> ดึงอัตโนมัติ
                    </button>
                  )}

                  <label className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/40 text-sky-200 font-bold cursor-pointer inline-flex items-center gap-1">
                    <ImageIcon size={12} /> เลือกจากเครื่อง
                    <input type="file" accept="image/*" onChange={handleLogoFileChange} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="text-gray-400 block mb-1">ชื่อเอกสาร</label>
                <input
                  type="text"
                  value={coverCfg.docTitle}
                  onChange={e => setCoverCfg(p => ({ ...p, docTitle: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">ระดับการศึกษา</label>
                <input
                  type="text"
                  value={coverCfg.levelLabel}
                  onChange={e => setCoverCfg(p => ({ ...p, levelLabel: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-400 block mb-1">ชื่อโรงเรียน</label>
                  <input
                    type="text"
                    value={headerInfo.school_name}
                    onChange={e => setHeaderInfo(p => ({ ...p, school_name: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">อำเภอ จังหวัด</label>
                  <input
                    type="text"
                    value={coverCfg.schoolLocation}
                    onChange={e => setCoverCfg(p => ({ ...p, schoolLocation: e.target.value }))}
                    placeholder="เช่น อำเภอท่าตูม จังหวัดสุรินทร์"
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-gray-400 block mb-1">ชั้น</label>
                  <input
                    type="text"
                    value={headerInfo.grade_level}
                    onChange={e => setHeaderInfo(p => ({ ...p, grade_level: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ห้อง</label>
                  <input
                    type="text"
                    value={headerInfo.room}
                    onChange={e => setHeaderInfo(p => ({ ...p, room: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ภาคเรียน</label>
                  <input
                    type="text"
                    value={coverCfg.termNo}
                    onChange={e => setCoverCfg(p => ({ ...p, termNo: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ปีการศึกษา</label>
                  <input
                    type="text"
                    value={coverCfg.academicYear}
                    onChange={e => setCoverCfg(p => ({ ...p, academicYear: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white text-center font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-gray-400 block mb-1">ชื่อรายวิชา</label>
                  <input
                    type="text"
                    value={headerInfo.subject_name}
                    onChange={e => setHeaderInfo(p => ({ ...p, subject_name: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">รหัสวิชา</label>
                  <input
                    type="text"
                    value={headerInfo.subject_code}
                    onChange={e => setHeaderInfo(p => ({ ...p, subject_code: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white text-center font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-gray-400 block mb-1">กลุ่มสาระการเรียนรู้</label>
                <input
                  type="text"
                  value={headerInfo.department}
                  onChange={e => setHeaderInfo(p => ({ ...p, department: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-400 block mb-1">จำนวนหน่วยกิต</label>
                  <input
                    type="text"
                    value={headerInfo.credits}
                    onChange={e => setHeaderInfo(p => ({ ...p, credits: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">เวลาเรียน (คาบ/สัปดาห์)</label>
                  <input
                    type="text"
                    value={coverCfg.periodsPerWeek}
                    onChange={e => setCoverCfg(p => ({ ...p, periodsPerWeek: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-center font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-gray-400 block mb-1">ครูประจำวิชา</label>
                <input
                  type="text"
                  value={headerInfo.teacher_name}
                  onChange={e => setHeaderInfo(p => ({ ...p, teacher_name: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-gray-400 block mb-1">ครูที่ปรึกษา 1</label>
                  <input
                    type="text"
                    value={coverCfg.advisor1Name}
                    onChange={e => setCoverCfg(p => ({ ...p, advisor1Name: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">ครูที่ปรึกษา 2</label>
                  <input
                    type="text"
                    value={coverCfg.advisor2Name}
                    onChange={e => setCoverCfg(p => ({ ...p, advisor2Name: e.target.value }))}
                    className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1.5 text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. กำหนดวันที่อนุมัติตามลำดับขั้นตอน */}
          <div className="bg-[#0B192E] border border-amber-500/40 rounded-2xl p-4 space-y-3">
            <div className="font-bold text-sm text-amber-300 flex items-center gap-1.5">
              <Calendar size={16} /> 2. กำหนดวันที่อนุมัติ (ยึดวันที่ ผอ. เป็นวันบังคับ)
            </div>

            <div className="p-2.5 rounded-xl bg-slate-950/80 border border-amber-400/30 space-y-2">
              <label className="text-amber-200 font-bold block">
                วันที่ผู้อำนวยการอนุมัติ (วันบังคับหลัก) *
              </label>
              <input
                type="date"
                value={coverCfg.directorIsoDate}
                onChange={e => handleDirectorDateChange(e.target.value)}
                className="w-full bg-[#0B192E] border border-amber-400/50 rounded-lg px-2.5 py-1.5 text-white font-bold"
              />
              <div className="text-[11px] text-gray-300">
                แสดงบนปก: <strong className="text-white">{fmt(formatIsoToThaiDate(coverCfg.directorIsoDate))}</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/10 space-y-2">
              <div className="text-teal-300 font-bold">หัวหน้ากลุ่มบริหารวิชาการ & รองผู้อำนวยการ</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDirectorDateChange(coverCfg.directorIsoDate, -1)}
                  className={`py-1.5 px-2 rounded-lg border font-bold text-center ${
                    coverCfg.deputyOffsetDays === -1
                      ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                      : 'bg-[#0B192E] border-gray-700 text-gray-300'
                  }`}
                >
                  ก่อน ผอ. 1 วัน (ค่าเริ่มต้น)
                </button>
                <button
                  type="button"
                  onClick={() => handleDirectorDateChange(coverCfg.directorIsoDate, 0)}
                  className={`py-1.5 px-2 rounded-lg border font-bold text-center ${
                    coverCfg.deputyOffsetDays === 0
                      ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                      : 'bg-[#0B192E] border-gray-700 text-gray-300'
                  }`}
                >
                  วันเดียวกับ ผอ.
                </button>
              </div>
              <div className="text-[11px] text-gray-300">
                วันที่เสนอพิจารณา: <strong className="text-cyan-300">{fmt(formatIsoToThaiDate(coverCfg.academicHeadIsoDate))}</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/10 space-y-1.5">
              <label className="text-teal-300 font-bold block">
                วันที่ครูประจำวิชา & กรรมการตรวจ (ช้าสุดไม่เกิน {fmt(formatIsoToThaiDate(coverCfg.academicHeadIsoDate))})
              </label>
              <input
                type="date"
                value={coverCfg.teacherIsoDate}
                max={coverCfg.academicHeadIsoDate}
                onChange={e => handleTeacherDateChange(e.target.value)}
                className="w-full bg-[#0B192E] border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
              />
              <div className="text-[11px] text-gray-400">
                ซิงก์ตรงกันทั้งครูประจำวิชาและกรรมการตรวจ: <strong className="text-white">{fmt(formatIsoToThaiDate(coverCfg.teacherIsoDate, true))}</strong>
              </div>
            </div>

            <div className="pt-1 space-y-1.5">
              <label className="text-gray-300 font-bold block">เครื่องหมายเช็คหน้าผลการพิจารณาของ ผอ.:</label>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCoverCfg(p => ({ ...p, approvalCheck: 'APPROVED' }))}
                  className={`py-1.5 rounded-lg border font-bold text-center ${
                    coverCfg.approvalCheck === 'APPROVED'
                      ? 'bg-emerald-900/80 border-emerald-400 text-[#98FB98]'
                      : 'bg-slate-950 border-gray-700 text-gray-400'
                  }`}
                >
                  ✓ อนุมัติ
                </button>
                <button
                  type="button"
                  onClick={() => setCoverCfg(p => ({ ...p, approvalCheck: 'NOT_APPROVED' }))}
                  className={`py-1.5 rounded-lg border font-bold text-center ${
                    coverCfg.approvalCheck === 'NOT_APPROVED'
                      ? 'bg-rose-950 border-rose-400 text-rose-300'
                      : 'bg-slate-950 border-gray-700 text-gray-400'
                  }`}
                >
                  ✓ ไม่อนุมัติ
                </button>
                <button
                  type="button"
                  onClick={() => setCoverCfg(p => ({ ...p, approvalCheck: 'NONE' }))}
                  className={`py-1.5 rounded-lg border font-bold text-center ${
                    coverCfg.approvalCheck === 'NONE'
                      ? 'bg-slate-800 border-gray-400 text-white'
                      : 'bg-slate-950 border-gray-700 text-gray-400'
                  }`}
                >
                  เว้นว่าง
                </button>
              </div>
            </div>
          </div>

          {/* 3. ยอด ร / มส / มผ และรายชื่อผู้ลงนาม */}
          <div className="bg-[#0B192E] border border-teal-500/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#98FB98]">3. ยอด ร / มส / มผ & รายชื่อผู้ลงนาม</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={coverCfg.showSignerNamesInParens}
                  onChange={e => setCoverCfg(p => ({ ...p, showSignerNamesInParens: e.target.checked }))}
                  className="accent-amber-400"
                />
                <span>พิมพ์ชื่อในวงเล็บ</span>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-gray-400 block mb-1 text-center">ร (คน)</label>
                <input
                  type="number"
                  min={0}
                  value={coverCfg.countRo}
                  onChange={e => setCoverCfg(p => ({ ...p, countRo: Number(e.target.value) || 0 }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white text-center font-bold"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1 text-center">มส (คน)</label>
                <input
                  type="number"
                  min={0}
                  value={coverCfg.countMoSo}
                  onChange={e => setCoverCfg(p => ({ ...p, countMoSo: Number(e.target.value) || 0 }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white text-center font-bold"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1 text-center">มผ (คน)</label>
                <input
                  type="number"
                  min={0}
                  value={coverCfg.countMoPho}
                  onChange={e => setCoverCfg(p => ({ ...p, countMoPho: Number(e.target.value) || 0 }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white text-center font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-gray-400 block mb-1">หัวหน้ากลุ่มสาระฯ</label>
                <input
                  type="text"
                  list="school-emp-names"
                  value={coverCfg.deptHeadName}
                  onChange={e => setCoverCfg(p => ({ ...p, deptHeadName: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">หัวหน้าทะเบียนวัดผล</label>
                <input
                  type="text"
                  list="school-emp-names"
                  value={coverCfg.registrarName}
                  onChange={e => setCoverCfg(p => ({ ...p, registrarName: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">หัวหน้ากลุ่มบริหารวิชาการ</label>
                <input
                  type="text"
                  list="school-emp-names"
                  value={coverCfg.academicHeadName}
                  onChange={e => setCoverCfg(p => ({ ...p, academicHeadName: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">รองผู้อำนวยการโรงเรียน</label>
                <input
                  type="text"
                  list="school-emp-names"
                  value={coverCfg.deputyDirectorName}
                  onChange={e => setCoverCfg(p => ({ ...p, deputyDirectorName: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="text-gray-400 block mb-1">ชื่อผู้อำนวยการโรงเรียน</label>
                <input
                  type="text"
                  list="school-emp-names"
                  value={coverCfg.directorName}
                  onChange={e => setCoverCfg(p => ({ ...p, directorName: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/15 rounded-lg px-2 py-1 text-white"
                />
              </div>
            </div>

            <datalist id="school-emp-names">
              {schoolEmployees.map((emp: any, i: number) => (
                <option key={i} value={emp.full_name} />
              ))}
            </datalist>
          </div>
        </aside>

        {/* ================= พรีวิวกระดาษ A4 ฝั่งขวา (1 หน้าพอดี ระยะห่างกระชับ) ================= */}
        <div className="lg:col-span-8 space-y-6 overflow-x-auto print:w-full print:space-y-0">
          {/* แผ่นที่ 1: หน้าปก ปพ.5 (A4 แนวตั้ง 1 หน้าเท่านั้น) */}
          <article
            id="pp5-cover-sheet"
            className="bg-white text-black shadow-2xl mx-auto px-[1.1cm] py-[0.8cm] w-full max-w-[210mm] min-h-[297mm] flex flex-col justify-start print:shadow-none print:p-0 print:max-w-none print:min-h-0"
            style={{
              fontFamily: sarabunFont,
              fontSize: '13.5pt',
              lineHeight: 1.18
            }}
          >
            {/* ส่วนที่ 1: โลโก้ + ข้อมูลรายวิชา */}
            <div className="text-center space-y-0.5">
              {coverCfg.showLogo && coverCfg.logoUrl && (
                <img
                  src={coverCfg.logoUrl}
                  alt="ตราโรงเรียน"
                  className="w-16 h-16 object-contain mx-auto mb-1"
                />
              )}

              <div className="text-[16pt] font-bold">{fmt(coverCfg.docTitle)}</div>
              <div className="text-[14.5pt] font-bold">{fmt(coverCfg.levelLabel)}</div>
              <div className="text-[14.5pt] font-bold">
                {fmt(headerInfo.school_name)}
                {coverCfg.schoolLocation ? ` ${fmt(coverCfg.schoolLocation)}` : ''}
              </div>

              <div className="text-[13.5pt] font-bold">
                ชั้น{headerInfo.grade_level.startsWith('ม.') ? 'มัธยมศึกษาปีที่' : ''}{' '}
                {fmt(`${headerInfo.grade_level}${headerInfo.room ? `/${headerInfo.room}` : ''}`)}{' '}
                ภาคเรียนที่ {fmt(coverCfg.termNo)} ปีการศึกษา {fmt(coverCfg.academicYear)}
              </div>

              <div className="text-[13.5pt] font-bold">
                รายวิชา {fmt(headerInfo.subject_name)} รหัสวิชา {fmt(headerInfo.subject_code)} กลุ่มสาระการเรียนรู้{fmt(headerInfo.department)}
              </div>

              <div className="text-[13.5pt] font-bold">
                จำนวนหน่วยกิต {fmt(headerInfo.credits)} หน่วยกิต เวลาเรียนจำนวน {fmt(coverCfg.periodsPerWeek)} คาบ /สัปดาห์
              </div>

              <div className="text-[13.5pt] font-bold">
                ครูประจำวิชา {fmt(headerInfo.teacher_name)}
              </div>

              {coverCfg.advisor1Name && (
                <div className="text-[13.5pt] font-bold">
                  ครูที่ปรึกษา {fmt('1.')} {fmt(coverCfg.advisor1Name)}
                </div>
              )}
              {coverCfg.advisor2Name && (
                <div className="text-[13.5pt] font-bold">
                  ครูที่ปรึกษา {fmt('2.')}{fmt(coverCfg.advisor2Name)}
                </div>
              )}
            </div>

            {/* ส่วนที่ 2: ตารางสรุปผลการเรียนและผลการประเมิน (เว้นช่วงกระชับ mt-3) */}
            <table className="w-full table-fixed border-collapse border-2 border-black text-[12pt] text-center mt-3">
              <thead>
                <tr className="font-bold h-[24px]">
                  <th className="border border-black py-0.5 px-1 w-[22%]">&nbsp;</th>
                  <th colSpan={11} className="border border-black py-0.5 px-1 w-[54%]">
                    สรุปผลการเรียน
                  </th>
                  <th rowSpan={2} className="border border-black py-0.5 px-1 w-[24%]">
                    หมายเหตุ
                  </th>
                </tr>
                <tr className="font-bold h-[32px]">
                  <th className="border border-black py-0.5 px-1 leading-tight">
                    จำนวนนักเรียน<br />ทั้งหมด
                  </th>
                  <th colSpan={11} className="border border-black py-0.5 px-1">
                    จำนวนนักเรียนที่ได้ผลการเรียน (คน)
                  </th>
                </tr>
              </thead>

              <tbody>
                {/* แถวที่ 1: ยอดนักเรียนทั้งหมด + ระดับ 4..มผ + ช่องหมายเหตุหลอม 7 แถว (rowSpan={7}) */}
                <tr className="font-bold h-[24px]">
                  <td className="border border-black py-0.5 px-1">{fmt(summaryStats.totalStudents)}</td>
                  <td className="border border-black py-0.5">{fmt('4')}</td>
                  <td className="border border-black py-0.5">{fmt('3.5')}</td>
                  <td className="border border-black py-0.5">{fmt('3')}</td>
                  <td className="border border-black py-0.5">{fmt('2.5')}</td>
                  <td className="border border-black py-0.5">{fmt('2')}</td>
                  <td className="border border-black py-0.5">{fmt('1.5')}</td>
                  <td className="border border-black py-0.5">{fmt('1')}</td>
                  <td className="border border-black py-0.5">{fmt('0')}</td>
                  <td className="border border-black py-0.5">ร</td>
                  <td className="border border-black py-0.5">มส</td>
                  <td className="border border-black py-0.5">มผ</td>

                  {/* ช่องหมายเหตุหลอมรวม 7 แถว (วันที่เดียวกับครูประจำวิชา) */}
                  <td rowSpan={7} className="border border-black py-1.5 px-1 align-middle leading-tight">
                    <div className="font-bold mb-2">ตรวจแล้ว ถูกต้อง</div>
                    <div className="mt-2.5">
                      <div>.....................................กรรมการ</div>
                      {coverCfg.showSignerNamesInParens && coverCfg.committee1Name && (
                        <div className="text-[10.5pt] font-normal">({fmt(coverCfg.committee1Name)})</div>
                      )}
                    </div>
                    <div className="mt-2.5">
                      <div>.....................................กรรมการ</div>
                      {coverCfg.showSignerNamesInParens && coverCfg.committee2Name && (
                        <div className="text-[10.5pt] font-normal">({fmt(coverCfg.committee2Name)})</div>
                      )}
                    </div>
                    <div className="mt-3 font-bold">
                      {fmt(formatIsoToThaiDate(coverCfg.teacherIsoDate, true))}
                    </div>
                  </td>
                </tr>

                {/* แถวที่ 2: จำนวนนักเรียนที่ได้แต่ละเกรด */}
                <tr className="font-bold h-[24px]">
                  <td className="border border-black py-0.5 px-1">
                    {summaryStats.specialTotal > 0 ? fmt(`(${summaryStats.specialTotal})`) : ''}
                  </td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['4'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['3.5'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['3'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['2.5'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['2'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['1.5'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['1'])}</td>
                  <td className="border border-black py-0.5">{fmt(summaryStats.gradeCounts['0'])}</td>
                  <td className="border border-black py-0.5">{fmt(coverCfg.countRo)}</td>
                  <td className="border border-black py-0.5">{fmt(coverCfg.countMoSo)}</td>
                  <td className="border border-black py-0.5">{fmt(coverCfg.countMoPho)}</td>
                </tr>

                {/* แถวที่ 3-4: แถวหัวตารางผลการประเมินแทรกตามแบบในภาพ (นักเรียนทั้งหมด | ระดับคุณภาพ 3 2 1 0) */}
                <tr className="font-bold h-[22px]">
                  <td rowSpan={2} className="border border-black py-0.5 px-1 whitespace-nowrap">
                    ผลการประเมิน
                  </td>
                  <td colSpan={2} rowSpan={2} className="border border-black py-0.5 px-0.5 leading-tight">
                    นักเรียน<br />ทั้งหมด
                  </td>
                  <td colSpan={9} className="border border-black py-0.5 px-1">
                    ระดับคุณภาพ
                  </td>
                </tr>
                <tr className="font-bold h-[22px]">
                  <td colSpan={2} className="border border-black py-0.5">{fmt('3')}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt('2')}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt('1')}</td>
                  <td colSpan={3} className="border border-black py-0.5">{fmt('0')}</td>
                </tr>

                {/* แถวที่ 5: คุณลักษณะที่พึงประสงค์ */}
                <tr className="font-bold h-[24px]">
                  <td className="border border-black py-0.5 px-1 text-center whitespace-nowrap">คุณลักษณะที่พึงประสงค์</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.character.total)}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.character[3])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.character[2])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.character[1])}</td>
                  <td colSpan={3} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.character[0])}</td>
                </tr>

                {/* แถวที่ 6: อ่าน คิด เขียน วิเคราะห์ */}
                <tr className="font-bold h-[24px]">
                  <td className="border border-black py-0.5 px-1 text-center whitespace-nowrap">อ่าน คิด เขียน วิเคราะห์</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.literacy.total)}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.literacy[3])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.literacy[2])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.literacy[1])}</td>
                  <td colSpan={3} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.literacy[0])}</td>
                </tr>

                {/* แถวที่ 7: สมรรถนะ */}
                <tr className="font-bold h-[24px]">
                  <td className="border border-black py-0.5 px-1 text-center whitespace-nowrap">สมรรถนะ</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.competency.total)}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.competency[3])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.competency[2])}</td>
                  <td colSpan={2} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.competency[1])}</td>
                  <td colSpan={3} className="border border-black py-0.5">{fmt(summaryStats.evalCounts.competency[0])}</td>
                </tr>
              </tbody>
            </table>

            {/* ส่วนที่ 3: การอนุมัติผลการเรียน 5 กล่องเรียงลงด้านล่าง (เว้นช่วงกระชับ mt-2.5) */}
            <div className="mt-2.5 border-x-2 border-t-2 border-black text-[13pt] font-bold">
              {/* กล่องที่ 1: ครูประจำวิชา/ผู้สอน */}
              <div className="border-b-2 border-black px-2.5 py-1.5">
                <div className="text-left">การอนุมัติผลการเรียน</div>
                <div className="text-center mt-1.5">
                  ลงชื่อ............................................................ครูประจำวิชา/ผู้สอน
                </div>
                {coverCfg.showSignerNamesInParens && headerInfo.teacher_name && (
                  <div className="text-center text-[12pt] font-normal">({fmt(headerInfo.teacher_name)})</div>
                )}
                <div className="text-center">{fmt(formatIsoToThaiDate(coverCfg.teacherIsoDate))}</div>
              </div>

              {/* กล่องที่ 2: หัวหน้ากลุ่มสาระการเรียนรู้ */}
              <div className="border-b-2 border-black px-2.5 py-1.5 text-center">
                <div className="mt-1">
                  ลงชื่อ............................................................หัวหน้ากลุ่มสาระการเรียนรู้
                </div>
                {coverCfg.showSignerNamesInParens && coverCfg.deptHeadName && (
                  <div className="text-[12pt] font-normal">({fmt(coverCfg.deptHeadName)})</div>
                )}
                <div>{fmt(formatIsoToThaiDate(coverCfg.deptHeadIsoDate))}</div>
              </div>

              {/* กล่องที่ 3: หัวหน้างานทะเบียนวัดผล */}
              <div className="border-b-2 border-black px-2.5 py-1.5 text-center">
                <div className="mt-1">
                  ลงชื่อ............................................................หัวหน้างานทะเบียนวัดผล
                </div>
                {coverCfg.showSignerNamesInParens && coverCfg.registrarName && (
                  <div className="text-[12pt] font-normal">({fmt(coverCfg.registrarName)})</div>
                )}
                <div>{fmt(formatIsoToThaiDate(coverCfg.registrarIsoDate))}</div>
              </div>

              {/* กล่องที่ 4: หัวหน้ากลุ่มบริหารวิชาการ + รองผู้อำนวยการโรงเรียน */}
              <div className="border-b-2 border-black px-2.5 py-1.5">
                <div className="text-left">เรียนเสนอเพื่อโปรดพิจารณาอนุมัติ</div>
                <div className="grid grid-cols-2 gap-2 mt-1 text-center">
                  <div>
                    <div>ลงชื่อ........................................หัวหน้ากลุ่มบริหารวิชาการ</div>
                    {coverCfg.showSignerNamesInParens && coverCfg.academicHeadName && (
                      <div className="text-[11.5pt] font-normal">({fmt(coverCfg.academicHeadName)})</div>
                    )}
                  </div>
                  <div>
                    <div>ลงชื่อ........................................รองผู้อำนวยการโรงเรียน</div>
                    {coverCfg.showSignerNamesInParens && coverCfg.deputyDirectorName && (
                      <div className="text-[11.5pt] font-normal">({fmt(coverCfg.deputyDirectorName)})</div>
                    )}
                  </div>
                </div>
                <div className="text-center">{fmt(formatIsoToThaiDate(coverCfg.academicHeadIsoDate))}</div>
              </div>

              {/* กล่องที่ 5: ผู้อำนวยการโรงเรียน + เครื่องหมายเช็ค อนุมัติ */}
              <div className="border-b-2 border-black px-2.5 py-1.5 text-center">
                <div className="flex items-center justify-center gap-12">
                  <span className="inline-flex items-center gap-1">
                    {coverCfg.approvalCheck === 'APPROVED' && (
                      <span className="font-black text-[#1d4ed8] print:text-black text-[15pt] leading-none">✓</span>
                    )}
                    <span>อนุมัติ</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {coverCfg.approvalCheck === 'NOT_APPROVED' && (
                      <span className="font-black text-[#1d4ed8] print:text-black text-[15pt] leading-none">✓</span>
                    )}
                    <span>ไม่อนุมัติ</span>
                  </span>
                </div>
                <div className="mt-1.5">
                  ลงชื่อ ............................................................ผู้อำนวยการ{fmt(headerInfo.school_name)}
                </div>
                {coverCfg.showSignerNamesInParens && coverCfg.directorName && (
                  <div className="text-[12pt] font-normal">({fmt(coverCfg.directorName)})</div>
                )}
                <div>{fmt(formatIsoToThaiDate(coverCfg.directorIsoDate))}</div>
              </div>
            </div>
          </article>

          {/* ================================================================================= */}
          {/* ส่วนพิมพ์หลอมรวมเล่ม PDF (แสดงเฉพาะตอนสั่งพิมพ์ FULL_BUNDLE)                        */}
          {/* ================================================================================= */}
          {printBundleMode === 'FULL_BUNDLE' && (
            <>
              {/* แผ่นที่ 2: ปพ.5 ส่วนที่ 1 (ตารางคะแนน) */}
              <section
                className="hidden print:block pp5-bundle-page text-black"
                style={{ fontFamily: sarabunFont, fontSize: '11.5pt', lineHeight: 1.15 }}
              >
                <div className="text-center font-bold mb-1.5">
                  <div>แบบบันทึกผลการเรียน ปพ.5 (ส่วนที่ 1 คะแนนวัดผล) • {fmt(headerInfo.school_name)}</div>
                  <div>
                    รายวิชา {fmt(headerInfo.subject_name)} ({fmt(headerInfo.subject_code)}) ชั้น {fmt(`${headerInfo.grade_level}/${headerInfo.room}`)} ภาคเรียนที่ {fmt(coverCfg.termNo)}/{fmt(coverCfg.academicYear)} ครูผู้สอน: {fmt(headerInfo.teacher_name)}
                  </div>
                </div>

                <table className="w-full border-collapse border border-black text-center text-[10.5pt]">
                  <thead>
                    <tr className="font-bold bg-gray-100">
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-8">ที่</th>
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-16">รหัส</th>
                      <th rowSpan={2} className="border border-black px-1.5 py-0.5">ชื่อ - สกุล</th>
                      <th colSpan={(columnsConfig.preMidterm || []).length + 1} className="border border-black py-0.5">ก่อนกลางภาค</th>
                      <th colSpan={(columnsConfig.midterm || []).length + 1} className="border border-black py-0.5">กลางภาค</th>
                      <th colSpan={(columnsConfig.postMidterm || []).length + 1} className="border border-black py-0.5">หลังกลางภาค</th>
                      <th colSpan={(columnsConfig.final || []).length + 1} className="border border-black py-0.5">ปลายภาค</th>
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-10">ระหว่าง<br />({fmt(betweenMax)})</th>
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-10">รวม<br />({fmt(grandMax)})</th>
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-9">เกรด</th>
                    </tr>
                    <tr className="font-bold bg-gray-50">
                      {(columnsConfig.preMidterm || []).map((c: any) => (
                        <th key={c.id} className="border border-black px-0.5 py-0.5">{fmt(c.name)}<br />({fmt(c.maxScore)})</th>
                      ))}
                      <th className="border border-black px-0.5 py-0.5">รวม({fmt(preMax)})</th>

                      {(columnsConfig.midterm || []).map((c: any) => (
                        <th key={c.id} className="border border-black px-0.5 py-0.5">{fmt(c.name)}<br />({fmt(c.maxScore)})</th>
                      ))}
                      <th className="border border-black px-0.5 py-0.5">รวม({fmt(midMax)})</th>

                      {(columnsConfig.postMidterm || []).map((c: any) => (
                        <th key={c.id} className="border border-black px-0.5 py-0.5">{fmt(c.name)}<br />({fmt(c.maxScore)})</th>
                      ))}
                      <th className="border border-black px-0.5 py-0.5">รวม({fmt(postMax)})</th>

                      {(columnsConfig.final || []).map((c: any) => (
                        <th key={c.id} className="border border-black px-0.5 py-0.5">{fmt(c.name)}<br />({fmt(c.maxScore)})</th>
                      ))}
                      <th className="border border-black px-0.5 py-0.5">รวม({fmt(finalMax)})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((st: any, idx: number) => {
                      const sc = st.scores || {};
                      const pre = (columnsConfig.preMidterm || []).reduce((s: number, c: any) => s + (Number(sc[c.id]) || 0), 0);
                      const mid = (columnsConfig.midterm || []).reduce((s: number, c: any) => s + (Number(sc[c.id]) || 0), 0);
                      const post = (columnsConfig.postMidterm || []).reduce((s: number, c: any) => s + (Number(sc[c.id]) || 0), 0);
                      const fin = (columnsConfig.final || []).reduce((s: number, c: any) => s + (Number(sc[c.id]) || 0), 0);
                      const between = pre + mid + post;
                      const grand = between + fin;
                      const g = calculateGradeLabel(grand);

                      return (
                        <tr key={st.id}>
                          <td className="border border-black py-0.5">{fmt(idx + 1)}</td>
                          <td className="border border-black py-0.5">{fmt(st.student_code)}</td>
                          <td className="border border-black px-1.5 py-0.5 text-left whitespace-nowrap">{fmt(st.student_name)}</td>

                          {(columnsConfig.preMidterm || []).map((c: any) => (
                            <td key={c.id} className="border border-black py-0.5">{fmt(sc[c.id] ?? '')}</td>
                          ))}
                          <td className="border border-black py-0.5 font-bold">{fmt(pre)}</td>

                          {(columnsConfig.midterm || []).map((c: any) => (
                            <td key={c.id} className="border border-black py-0.5">{fmt(sc[c.id] ?? '')}</td>
                          ))}
                          <td className="border border-black py-0.5 font-bold">{fmt(mid)}</td>

                          {(columnsConfig.postMidterm || []).map((c: any) => (
                            <td key={c.id} className="border border-black py-0.5">{fmt(sc[c.id] ?? '')}</td>
                          ))}
                          <td className="border border-black py-0.5 font-bold">{fmt(post)}</td>

                          {(columnsConfig.final || []).map((c: any) => (
                            <td key={c.id} className="border border-black py-0.5">{fmt(sc[c.id] ?? '')}</td>
                          ))}
                          <td className="border border-black py-0.5 font-bold">{fmt(fin)}</td>

                          <td className="border border-black py-0.5 font-bold">{fmt(between)}</td>
                          <td className="border border-black py-0.5 font-bold">{fmt(grand)}</td>
                          <td className="border border-black py-0.5 font-bold">{fmt(g)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>

              {/* แผ่นที่ 3: ปพ.5 ส่วนที่ 2 */}
              <section
                className="hidden print:block pp5-bundle-page text-black"
                style={{ fontFamily: sarabunFont, fontSize: '11.5pt', lineHeight: 1.15 }}
              >
                <div className="text-center font-bold mb-1.5">
                  <div>แบบบันทึกผลการประเมิน ปพ.5 (ส่วนที่ 2 สมรรถนะ อ่านคิดวิเคราะห์ และคุณลักษณะอันพึงประสงค์) • {fmt(headerInfo.school_name)}</div>
                  <div>
                    รายวิชา {fmt(headerInfo.subject_name)} ({fmt(headerInfo.subject_code)}) ชั้น {fmt(`${headerInfo.grade_level}/${headerInfo.room}`)} ภาคเรียนที่ {fmt(coverCfg.termNo)}/{fmt(coverCfg.academicYear)} ครูผู้สอน: {fmt(headerInfo.teacher_name)}
                  </div>
                </div>

                <table className="w-full border-collapse border border-black text-center text-[10pt]">
                  <thead>
                    <tr className="font-bold bg-gray-100">
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-8">ที่</th>
                      <th rowSpan={2} className="border border-black px-1 py-0.5 w-16">รหัส</th>
                      <th rowSpan={2} className="border border-black px-1.5 py-0.5">ชื่อ - สกุล</th>
                      <th colSpan={6} className="border border-black py-0.5">สมรรถนะสำคัญ (5 ด้าน)</th>
                      <th colSpan={6} className="border border-black py-0.5">อ่าน คิดวิเคราะห์ และเขียน (5 ด้าน)</th>
                      <th colSpan={9} className="border border-black py-0.5">คุณลักษณะอันพึงประสงค์ (8 ข้อ)</th>
                    </tr>
                    <tr className="font-bold bg-gray-50">
                      {[1, 2, 3, 4, 5].map(n => <th key={`c_${n}`} className="border border-black px-0.5 py-0.5">{fmt(n)}</th>)}
                      <th className="border border-black px-0.5 py-0.5">สรุป</th>

                      {[1, 2, 3, 4, 5].map(n => <th key={`l_${n}`} className="border border-black px-0.5 py-0.5">{fmt(n)}</th>)}
                      <th className="border border-black px-0.5 py-0.5">สรุป</th>

                      {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <th key={`ch_${n}`} className="border border-black px-0.5 py-0.5">{fmt(n)}</th>)}
                      <th className="border border-black px-0.5 py-0.5">สรุป</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((st: any, idx: number) => {
                      const ev = st.evaluations || {};
                      const comp = Array.isArray(ev.competency) ? ev.competency : Array(5).fill(null);
                      const lit = Array.isArray(ev.literacy) ? ev.literacy : Array(5).fill(null);
                      const char = Array.isArray(ev.character) ? ev.character : Array(8).fill(null);

                      return (
                        <tr key={st.id}>
                          <td className="border border-black py-0.5">{fmt(idx + 1)}</td>
                          <td className="border border-black py-0.5">{fmt(st.student_code)}</td>
                          <td className="border border-black px-1.5 py-0.5 text-left whitespace-nowrap">{fmt(st.student_name)}</td>

                          {[0, 1, 2, 3, 4].map(i => <td key={`cv_${i}`} className="border border-black py-0.5">{fmt(comp[i] ?? '')}</td>)}
                          <td className="border border-black py-0.5 font-bold">{fmt(getModeValue(comp) ?? '')}</td>

                          {[0, 1, 2, 3, 4].map(i => <td key={`lv_${i}`} className="border border-black py-0.5">{fmt(lit[i] ?? '')}</td>)}
                          <td className="border border-black py-0.5 font-bold">{fmt(getModeValue(lit) ?? '')}</td>

                          {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <td key={`chv_${i}`} className="border border-black py-0.5">{fmt(char[i] ?? '')}</td>)}
                          <td className="border border-black py-0.5 font-bold">{fmt(getModeValue(char) ?? '')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function GradebookCoverPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060E1E] text-teal-300 flex items-center justify-center font-bold">กำลังโหลดหน้าสร้างปก ปพ.5...</div>}>
      <GradebookCoverBuilderContent />
    </Suspense>
  );
}