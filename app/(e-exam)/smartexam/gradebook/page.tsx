"use client";

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet, Search, Save, Loader2, BookOpen,CalendarCheck,
  Building, PlusCircle, HelpCircle, X, CheckCircle2,
  ClipboardPaste, CloudDownload, Calculator, AlertCircle,
  ChevronUp, ChevronDown, Lock, Unlock, Plus, FolderOpen, Key, Dices,
  Home, Printer, FileText, Layers, GraduationCap, ShieldCheck,
  UserCheck, Eye, EyeOff, RotateCcw, Minus
} from 'lucide-react';
import {
  fetchSmartSchoolStudentsForGradebook,
  getSmartSchoolContextForGradebook,
  type SmartSchoolGradebookContext,
  type SmartSchoolStudentItem
} from './actions';

// --- Types ---
type SectionKey = 'preMidterm' | 'midterm' | 'postMidterm' | 'final';
interface ScoreColumn { id: string; name: string; maxScore: number; }

interface Evaluations {
  competency?: (number | null)[];
  literacy?: (number | null)[];
  character?: (number | null)[];
}

interface StudentGrade {
  id: string;
  studentId: string;
  name: string;
  scores: Record<string, number>;
  examToken?: string;
  evals?: Evaluations;
}

const SECTION_META: { key: SectionKey; label: string; shortLabel: string }[] = [
  { key: 'preMidterm', label: 'ก่อนกลางภาค', shortLabel: 'ก่อนฯ' },
  { key: 'midterm', label: 'กลางภาค', shortLabel: 'กลางภาค' },
  { key: 'postMidterm', label: 'หลังกลางภาค', shortLabel: 'หลังฯ' },
  { key: 'final', label: 'ปลายภาค', shortLabel: 'ปลายภาค' }
];

// --- Helper จดจำการปลดล็อกรหัสผ่านข้ามหน้า ปพ.5 ส่วน 1 <-> ส่วน 2 ---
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

function GradebookContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedGbId = searchParams?.get('gbId') || null;

  const [view, setView] = useState<'lobby' | 'editor'>('lobby');

  // บริบทผู้ใช้และสถานศึกษา (สมาชิกโรงเรียน vs ผู้ใช้อิสระ)
  const [schoolCtx, setSchoolCtx] = useState<SmartSchoolGradebookContext | null>(null);
  const [isCtxLoaded, setIsCtxLoaded] = useState(false);

  // States สำหรับ Lobby
  const [lobbyGradebooks, setLobbyGradebooks] = useState<any[]>([]);
  const [isLobbyLoading, setIsLobbyLoading] = useState(true);
  const [authModal, setAuthModal] = useState({ isOpen: false, gradebook: null as any, pin: '', error: '' });
  const [newModal, setNewModal] = useState({ isOpen: false, pin: '', confirmPin: '', error: '' });

  // States สำหรับ Editor
  const [activeGbId, setActiveGbId] = useState<string | null>(null);
  const [activePin, setActivePin] = useState<string>('');
  const [isEditorLoading, setIsEditorLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isHeaderExpanded, setIsHeaderExpanded] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isManualOpen, setIsManualOpen] = useState(false);
  const [activeAccordion, setActiveAccordion] = useState<string | null>('identity');

  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);

  // States สำหรับนำเข้ารายชื่อนักเรียนจาก SmartSchool
  const [isSmartSchoolModalOpen, setIsSmartSchoolModalOpen] = useState(false);
  const [isLoadingSmartSchool, setIsLoadingSmartSchool] = useState(false);
  const [smartSchoolError, setSmartSchoolError] = useState('');
  const [verifiedSchoolInfo, setVerifiedSchoolInfo] = useState<{ schoolId: string; schoolName: string } | null>(null);
  const [ssStudentsAll, setSsStudentsAll] = useState<SmartSchoolStudentItem[]>([]);
  const [ssYearFilter, setSsYearFilter] = useState<string>('ALL');
  const [ssGradeFilter, setSsGradeFilter] = useState<string>('');
  const [ssRoomFilter, setSsRoomFilter] = useState<string>('1');
  const [ssSearchFilter, setSsSearchFilter] = useState<string>('');
  const [ssSelectedIds, setSsSelectedIds] = useState<string[]>([]);
  const [ssImportMode, setSsImportMode] = useState<'REPLACE' | 'APPEND'>('REPLACE');

  // State สำหรับจัดหน้าพิมพ์ PDF
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'portrait' | 'landscape' | null>(null);

  const [importModal, setImportModal] = useState<{
    isOpen: boolean; section: SectionKey | null; colId: string | null; colName: string; maxScore: number;
  }>({ isOpen: false, section: null, colId: null, colName: '', maxScore: 0 });

  const [importExams, setImportExams] = useState<any[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);

  const [headerInfo, setHeaderInfo] = useState({
    school_id: '', teacher_id: '', school_name: '', department: 'วิทยาศาสตร์และเทคโนโลยี',
    subject_code: '', subject_name: '', credits: '', teacher_name: '', grade_level: 'ม.4', room: '', term: ''
  });

  const [columns, setColumns] = useState<Record<SectionKey, ScoreColumn[]>>({
    preMidterm: [{ id: 'pre_1', name: '1', maxScore: 10 }],
    midterm: [{ id: 'mid_1', name: '1', maxScore: 20 }],
    postMidterm: [{ id: 'post_1', name: '1', maxScore: 10 }],
    final: [{ id: 'fin_1', name: '1', maxScore: 20 }]
  });

  // 1) State พับซ่อนกลุ่มคะแนน
  const [collapsedSections, setCollapsedSections] = useState<Record<SectionKey, boolean>>({
    preMidterm: false,
    midterm: false,
    postMidterm: false,
    final: false
  });

  // 2) State ปรับความกว้างคอลัมน์ 3 กลุ่ม
  // กลุ่มที่ 1: คอลัมน์คะแนนย่อยรายจุดประสงค์ (มีผลร่วมกันทุกช่องย่อย)
  const [subColWidth, setSubColWidth] = useState<number>(54);
  // กลุ่มที่ 2: คอลัมน์คะแนนรวมแต่ละช่วง + ระหว่างภาค (มีผลร่วมกันทุกช่องรวมย่อย)
  const [subtotalColWidth, setSubtotalColWidth] = useState<number>(46);
  // กลุ่มที่ 3: คอลัมน์อิสระ (เลขที่, เลขประจำตัว, ชื่อ-สกุล, คะแนน 100, เกรด)
  const [noColWidth, setNoColWidth] = useState<number>(44);
  const [codeColWidth, setCodeColWidth] = useState<number>(82);
  const [nameColWidth, setNameColWidth] = useState<number>(185);
  const [total100ColWidth, setTotal100ColWidth] = useState<number>(52);
  const [gradeColWidth, setGradeColWidth] = useState<number>(48);

  const [students, setStudents] = useState<StudentGrade[]>([]);

  const filteredStudents = students.filter(s =>
    s.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
    s.studentId.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const anySectionCollapsed = Object.values(collapsedSections).some(Boolean);

  const resetAllColumnWidths = () => {
    setSubColWidth(54);
    setSubtotalColWidth(46);
    setNoColWidth(44);
    setCodeColWidth(82);
    setNameColWidth(185);
    setTotal100ColWidth(52);
    setGradeColWidth(48);
  };

  // ตัวเลือกกรองนักเรียน SmartSchool ใน Modal
  const ssAvailableYears = useMemo(() => {
    const set = new Set<string>(ssStudentsAll.map(s => s.academic_year).filter(Boolean));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [ssStudentsAll]);

  const ssAvailableGrades = useMemo(() => {
    const filteredByYear = ssYearFilter === 'ALL'
      ? ssStudentsAll
      : ssStudentsAll.filter(s => s.academic_year === ssYearFilter);
    return Array.from(new Set<string>(filteredByYear.map(s => s.grade_level).filter(Boolean)));
  }, [ssStudentsAll, ssYearFilter]);

  const ssAvailableRooms = useMemo(() => {
    const filtered = ssStudentsAll.filter(s => {
      if (ssYearFilter !== 'ALL' && s.academic_year !== ssYearFilter) return false;
      if (ssGradeFilter && ssGradeFilter !== 'ALL' && s.grade_level !== ssGradeFilter) return false;
      return true;
    });
    return Array.from(new Set<number>(filtered.map(s => s.room_no))).sort((a, b) => a - b);
  }, [ssStudentsAll, ssYearFilter, ssGradeFilter]);

  const ssFilteredStudents = useMemo(() => {
    const q = ssSearchFilter.trim().toLowerCase();
    return ssStudentsAll
      .filter(s => {
        if (ssYearFilter !== 'ALL' && s.academic_year !== ssYearFilter) return false;
        if (ssGradeFilter && ssGradeFilter !== 'ALL' && s.grade_level !== ssGradeFilter) return false;
        if (ssRoomFilter && ssRoomFilter !== 'ALL' && String(s.room_no) !== ssRoomFilter) return false;
        if (!q) return true;
        return `${s.full_name} ${s.student_code} ${s.grade_level}/${s.room_no}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.grade_level !== b.grade_level) return a.grade_level.localeCompare(b.grade_level);
        if (a.room_no !== b.room_no) return a.room_no - b.room_no;
        return a.seat_no - b.seat_no;
      });
  }, [ssStudentsAll, ssYearFilter, ssGradeFilter, ssRoomFilter, ssSearchFilter]);

  // --- Effects ---
  useEffect(() => {
    const initSchoolContext = async () => {
      const res = await getSmartSchoolContextForGradebook();
      if (res.success && res.data) {
        setSchoolCtx(res.data);
      }
      setIsCtxLoaded(true);
    };
    initSchoolContext();
  }, []);

  // เปิดเล่มอัตโนมัติเมื่อสลับมาจาก ปพ.5 ส่วนที่ 2 (?gbId=...)
  useEffect(() => {
    if (!isCtxLoaded || !requestedGbId) return;
    const autoOpenFromQuery = async () => {
      const { data: gb } = await supabase
        .from('gradebooks')
        .select('*')
        .eq('id', requestedGbId)
        .maybeSingle();

      if (!gb) return;
      if (isGradebookSessionUnlocked(gb)) {
        markGradebookSessionUnlocked(gb);
        setActiveGbId(gb.id);
        setActivePin(gb.pin_code || '');
        setView('editor');
      } else {
        setAuthModal({ isOpen: true, gradebook: gb, pin: '', error: '' });
      }
    };
    autoOpenFromQuery();
  }, [isCtxLoaded, requestedGbId]);

  useEffect(() => {
    if (view === 'lobby') {
      const fetchLobby = async () => {
        setIsLobbyLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data } = await supabase
            .from('gradebooks')
            .select('*')
            .eq('teacher_id', user.id)
            .order('updated_at', { ascending: false });
          if (data) {
            const currentSchId = schoolCtx?.hasSchool ? schoolCtx.schoolId : null;
            const scoped = currentSchId
              ? data.filter(gb => !gb.school_id || gb.school_id === 'SCH-001' || gb.school_id === currentSchId)
              : data;
            setLobbyGradebooks(scoped);
          }
        }
        setIsLobbyLoading(false);
      };
      fetchLobby();
    }
  }, [view, schoolCtx]);

  useEffect(() => {
    if (view === 'editor' && activeGbId) {
      const loadGb = async () => {
        setIsEditorLoading(true);
        const { data: gb } = await supabase.from('gradebooks').select('*').eq('id', activeGbId).single();
        if (gb) {
          markGradebookSessionUnlocked(gb);
          const resolvedSchoolId = schoolCtx?.hasSchool
            ? schoolCtx.schoolId
            : (gb.school_id && gb.school_id !== 'SCH-001' ? gb.school_id : '');
          const resolvedSchoolName =
            gb.school_name || (schoolCtx?.hasSchool ? schoolCtx.schoolName : '');

          setHeaderInfo({
            school_id: resolvedSchoolId,
            teacher_id: gb.teacher_id,
            school_name: resolvedSchoolName,
            department: gb.department || 'วิทยาศาสตร์และเทคโนโลยี',
            subject_code: gb.subject_code || '',
            subject_name: gb.subject_name || '',
            credits: gb.credits || '',
            teacher_name: gb.teacher_name || schoolCtx?.teacherName || '',
            grade_level: gb.grade_level || '',
            room: gb.room || '',
            term: gb.term || ''
          });
          setActivePin(gb.pin_code || '');
          if (gb.columns_config) setColumns(gb.columns_config);

          const { data: std } = await supabase
            .from('student_grades')
            .select('*')
            .eq('gradebook_id', activeGbId)
            .order('order_number', { ascending: true });
          if (std) {
            setStudents(std.map(s => ({
              id: s.id,
              studentId: s.student_code,
              name: s.student_name,
              scores: s.scores || {},
              examToken: s.exam_token || '',
              evals: s.evaluations || {}
            })));
          }
        }
        setIsEditorLoading(false);
      };
      loadGb();
    }
  }, [view, activeGbId, schoolCtx]);

  useEffect(() => {
    if (importModal.isOpen) {
      const fetchExams = async () => {
        const { data } = await supabase
          .from('exams')
          .select('id, title, total_score')
          .eq('status', 'published')
          .eq('education_level', headerInfo.grade_level)
          .order('created_at', { ascending: false });
        if (data) setImportExams(data);
      };
      fetchExams();
      setPreviewData([]);
    }
  }, [importModal.isOpen, headerInfo.grade_level]);

  useEffect(() => {
    if (printMode) {
      setTimeout(() => {
        window.print();
        setPrintMode(null);
      }, 300);
    }
  }, [printMode]);

  // --- Logic Functions ---
  const handleSelectLobbyBook = (gb: any) => {
    if (isGradebookSessionUnlocked(gb)) {
      markGradebookSessionUnlocked(gb);
      setActiveGbId(gb.id);
      setActivePin(gb.pin_code || '');
      setView('editor');
    } else {
      setAuthModal({ isOpen: true, gradebook: gb, pin: '', error: '' });
    }
  };

  const handleAuthSubmit = () => {
    if (authModal.pin === authModal.gradebook.pin_code) {
      markGradebookSessionUnlocked(authModal.gradebook);
      const targetId = authModal.gradebook.id;
      const pinVal = authModal.gradebook.pin_code;
      setAuthModal({ isOpen: false, gradebook: null, pin: '', error: '' });
      setActiveGbId(targetId);
      setActivePin(pinVal);
      setView('editor');
    } else {
      setAuthModal({ ...authModal, error: 'รหัสผ่านไม่ถูกต้อง' });
    }
  };

  const handleCreateNewSubmit = () => {
    if (newModal.pin.length < 4) return setNewModal({ ...newModal, error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัว' });
    if (newModal.pin !== newModal.confirmPin) return setNewModal({ ...newModal, error: 'รหัสผ่านยืนยันไม่ตรงกัน' });

    setNewModal({ ...newModal, isOpen: false, error: '' });
    setActiveGbId(null);
    setActivePin(newModal.pin);
    setHeaderInfo({
      ...headerInfo,
      school_id: schoolCtx?.hasSchool ? schoolCtx.schoolId : '',
      school_name: schoolCtx?.hasSchool ? schoolCtx.schoolName : '',
      teacher_name: schoolCtx?.teacherName || '',
      term: schoolCtx?.term || '',
      subject_code: '',
      subject_name: '',
      room: ''
    });
    setStudents([]);
    setColumns({
      preMidterm: [{ id: 'pre_1', name: '1', maxScore: 10 }],
      midterm: [{ id: 'mid_1', name: '1', maxScore: 20 }],
      postMidterm: [{ id: 'post_1', name: '1', maxScore: 10 }],
      final: [{ id: 'fin_1', name: '1', maxScore: 20 }]
    });
    setView('editor');
  };

  // สลับไป ปพ.5 ส่วนที่ 2 โดยส่ง gbId ไปเปิดทันทีไม่ต้องใส่รหัสซ้ำ
  const handleSwitchToPart2 = () => {
    if (activeGbId) {
      markGradebookSessionUnlocked({ id: activeGbId, ...headerInfo, pin_code: activePin });
      router.push(`/smartexam/gradebook2?gbId=${activeGbId}`);
    } else {
      alert('กรุณากด "บันทึก" สมุด ปพ.5 เล่มนี้ก่อนสลับไปยังส่วนที่ 2');
    }
  };

  // เปิด Modal นำเข้ารายชื่อนักเรียนจาก SmartSchool
  const handleOpenSmartSchoolImport = async () => {
    setIsSmartSchoolModalOpen(true);
    setIsLoadingSmartSchool(true);
    setSmartSchoolError('');
    setSsSearchFilter('');

    try {
      const res = await fetchSmartSchoolStudentsForGradebook(headerInfo.school_id || schoolCtx?.schoolId || null);
      if (!res.success || !res.data) {
        setSmartSchoolError(res.error || 'ไม่สามารถเชื่อมต่อฐานข้อมูล SmartSchool ได้');
        setSsStudentsAll([]);
        setVerifiedSchoolInfo(null);
        return;
      }

      const { schoolId, schoolName, defaultAcademicYear, students: fetchedList } = res.data;
      setVerifiedSchoolInfo({ schoolId, schoolName });
      setSsStudentsAll(fetchedList);

      setHeaderInfo(prev => ({
        ...prev,
        school_id: schoolId,
        school_name: prev.school_name || schoolName
      }));

      const years = Array.from(new Set(fetchedList.map(s => s.academic_year).filter(Boolean)));
      const targetYear = years.includes(defaultAcademicYear) ? defaultAcademicYear : (years[0] || 'ALL');
      setSsYearFilter(targetYear);

      const yearScoped = targetYear === 'ALL' ? fetchedList : fetchedList.filter(s => s.academic_year === targetYear);
      const grades = Array.from(new Set(yearScoped.map(s => s.grade_level).filter(Boolean)));
      const targetGrade = grades.includes(headerInfo.grade_level) ? headerInfo.grade_level : (grades[0] || 'ALL');
      setSsGradeFilter(targetGrade);

      const gradeScoped = targetGrade === 'ALL' ? yearScoped : yearScoped.filter(s => s.grade_level === targetGrade);
      const rooms = Array.from(new Set(gradeScoped.map(s => String(s.room_no)))).sort((a, b) => Number(a) - Number(b));
      const cleanHeaderRoom = String(headerInfo.room || '').replace(/\D/g, '');
      const targetRoom = cleanHeaderRoom && rooms.includes(cleanHeaderRoom) ? cleanHeaderRoom : (rooms[0] || 'ALL');
      setSsRoomFilter(targetRoom);

      const initialPicked = gradeScoped
        .filter(s => targetRoom === 'ALL' || String(s.room_no) === targetRoom)
        .map(s => s.id);
      setSsSelectedIds(initialPicked);
    } catch (err: any) {
      setSmartSchoolError(err.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      setIsLoadingSmartSchool(false);
    }
  };

  const handleConfirmSmartSchoolImport = () => {
    if (!verifiedSchoolInfo?.schoolId) return;

    const pickedSet = new Set(ssSelectedIds);
    const chosenStudents = ssFilteredStudents.filter(s =>
      pickedSet.has(s.id) && s.school_id === verifiedSchoolInfo.schoolId
    );

    if (chosenStudents.length === 0) {
      return alert('กรุณาเลือกนักเรียนอย่างน้อย 1 คนก่อนกดยืนยันนำเข้า');
    }

    if (ssImportMode === 'REPLACE' && students.length > 0) {
      const ok = window.confirm(
        `ต้องการแทนที่รายชื่อเดิม (${students.length} คน) ด้วยรายชื่อจาก SmartSchool (${chosenStudents.length} คน) หรือไม่?`
      );
      if (!ok) return;
    }

    const mappedStudents: StudentGrade[] = chosenStudents.map((st, idx) => ({
      id: `ss-${st.id}-${idx}`,
      studentId: st.student_code,
      name: st.full_name,
      scores: {},
      examToken: '',
      evals: {}
    }));

    let addedCount = mappedStudents.length;

    if (ssImportMode === 'REPLACE') {
      setStudents(mappedStudents);
    } else {
      const existingCodes = new Set(students.map(s => s.studentId.trim()));
      const newOnes = mappedStudents.filter(s => !existingCodes.has(s.studentId.trim()));
      addedCount = newOnes.length;
      if (addedCount === 0) {
        alert('นักเรียนที่เลือกทั้งหมดมีรายชื่ออยู่ในตาราง ปพ.5 แล้ว');
        setIsSmartSchoolModalOpen(false);
        return;
      }
      setStudents(prev => [...prev, ...newOnes]);
    }

    setHeaderInfo(prev => ({
      ...prev,
      school_id: verifiedSchoolInfo.schoolId,
      school_name: prev.school_name || verifiedSchoolInfo.schoolName,
      grade_level: ssGradeFilter && ssGradeFilter !== 'ALL' ? ssGradeFilter : prev.grade_level,
      room: ssRoomFilter && ssRoomFilter !== 'ALL' ? ssRoomFilter : prev.room
    }));

    setIsSmartSchoolModalOpen(false);
    alert(
      ssImportMode === 'REPLACE'
        ? `นำเข้ารายชื่อนักเรียนจาก ${verifiedSchoolInfo.schoolName} สำเร็จ ${addedCount} คน!`
        : `เพิ่มรายชื่อนักเรียนใหม่จาก ${verifiedSchoolInfo.schoolName} สำเร็จ ${addedCount} คน!`
    );
  };

  const handleAddColumn = (section: SectionKey) => {
    const newId = section + '_' + Date.now();
    setColumns(prev => ({
      ...prev,
      [section]: [...prev[section], { id: newId, name: (prev[section].length + 1).toString(), maxScore: 10 }]
    }));
  };

  const handleUpdateColumn = (section: SectionKey, colId: string, field: 'name' | 'maxScore', value: string) => {
    setColumns(prev => {
      const updated = prev[section].map(col => {
        if (col.id === colId) {
          return field === 'maxScore'
            ? { ...col, maxScore: value === '' ? 0 : parseInt(value, 10) || 0 }
            : { ...col, name: value };
        }
        return col;
      });
      return { ...prev, [section]: updated };
    });
  };

  const handleScoreChange = (studentId: string, colId: string, value: string) => {
    let numValue = parseInt(value, 10);
    if (isNaN(numValue)) numValue = 0;
    setStudents(prev =>
      prev.map(std => (std.id === studentId ? { ...std, scores: { ...std.scores, [colId]: numValue } } : std))
    );
  };

  const handleProcessPaste = () => {
    if (!pasteText.trim()) return alert('กรุณาวางข้อมูลก่อนกดตกลงครับ');
    try {
      const rows = pasteText.trim().split('\n');
      const newStudents = rows
        .map((row, index) => {
          const cols = row.split('\t');
          return {
            id: `std-${Date.now()}-${index}`,
            studentId: cols[1] ? cols[1].trim() : `STD-${index + 1}`,
            name: cols[2] ? cols[2].trim() : (cols[1] || 'ไม่ระบุชื่อ'),
            scores: {},
            examToken: '',
            evals: {}
          };
        })
        .filter(s => s.name !== 'ไม่ระบุชื่อ');

      if (newStudents.length > 0) {
        setStudents(newStudents);
        setIsPasteModalOpen(false);
        setPasteText('');
        alert(`นำเข้ารายชื่อสำเร็จ ${newStudents.length} คน!`);
      }
    } catch {
      alert('เกิดข้อผิดพลาดในการประมวลผลข้อมูล');
    }
  };

  const handleSaveToDatabase = async () => {
    if (students.length === 0) return alert('กรุณานำเข้านักเรียนก่อนบันทึกครับ');
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Unauthorized');

      const effectiveSchoolId = schoolCtx?.hasSchool
        ? schoolCtx.schoolId
        : null;

      const gbPayload = {
        teacher_id: user.id,
        school_id: effectiveSchoolId,
        school_name: headerInfo.school_name || (schoolCtx?.hasSchool ? schoolCtx.schoolName : ''),
        department: headerInfo.department,
        subject_code: headerInfo.subject_code,
        subject_name: headerInfo.subject_name,
        credits: headerInfo.credits,
        teacher_name: headerInfo.teacher_name,
        grade_level: headerInfo.grade_level,
        room: headerInfo.room,
        term: headerInfo.term,
        columns_config: columns,
        pin_code: activePin
      };

      let currentGbId = activeGbId;
      if (currentGbId) {
        const { error: updErr } = await supabase
          .from('gradebooks')
          .update(gbPayload)
          .eq('id', currentGbId)
          .eq('teacher_id', user.id);
        if (updErr) throw updErr;
      } else {
        const { data, error: insErr } = await supabase
          .from('gradebooks')
          .insert(gbPayload)
          .select('id')
          .single();
        if (insErr) throw insErr;
        if (data) {
          currentGbId = data.id;
          setActiveGbId(data.id);
        }
      }

      if (currentGbId) {
        markGradebookSessionUnlocked({ id: currentGbId, ...gbPayload });

        const { data: existingRows } = await supabase
          .from('student_grades')
          .select('student_code')
          .eq('gradebook_id', currentGbId);

        const activeCodeSet = new Set(students.map(s => String(s.studentId).trim()));
        const codesToRemove = (existingRows || [])
          .map(r => String(r.student_code).trim())
          .filter(code => code && !activeCodeSet.has(code));

        if (codesToRemove.length > 0) {
          await supabase
            .from('student_grades')
            .delete()
            .eq('gradebook_id', currentGbId)
            .in('student_code', codesToRemove);
        }

        const stdPayload = students.map((std, idx) => ({
          gradebook_id: currentGbId,
          student_code: std.studentId,
          student_name: std.name,
          order_number: idx + 1,
          scores: std.scores,
          exam_token: std.examToken
        }));
        const { error: stdErr } = await supabase
          .from('student_grades')
          .upsert(stdPayload, { onConflict: 'gradebook_id,student_code' });
        if (stdErr) throw stdErr;
      }
      alert('บันทึกข้อมูล ปพ.5 ลงฐานข้อมูลสำเร็จแล้ว!');
    } catch (e: any) {
      alert('Error: ' + e.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleGeneratePreview = async () => {
    if (!selectedExamId) return alert('กรุณาเลือกชุดข้อสอบ');
    setIsCalculating(true);
    try {
      const selectedExam = importExams.find(e => e.id === selectedExamId);
      const { data: submissions } = await supabase
        .from('exam_submissions')
        .select('student_id, score')
        .eq('exam_id', selectedExamId);

      const mappedData = students.map(student => {
        const submission = submissions?.find(sub => sub.student_id === student.studentId);
        const rawScore = submission ? submission.score : 0;
        const isAbsent = !submission;
        const calcScore = !isAbsent && selectedExam.total_score > 0
          ? (rawScore / selectedExam.total_score) * importModal.maxScore
          : 0;
        return {
          ...student,
          rawScore,
          rawMaxScore: selectedExam.total_score,
          finalScore: isAbsent ? 0 : Math.round(calcScore * 100) / 100,
          isAbsent
        };
      });
      setPreviewData(mappedData);
    } finally {
      setIsCalculating(false);
    }
  };

  const handleConfirmImport = () => {
    setStudents(prev =>
      prev.map(std => {
        const previewMatch = previewData.find(p => p.studentId === std.studentId);
        if (previewMatch && !previewMatch.isAbsent) {
          return { ...std, scores: { ...std.scores, [importModal.colId as string]: previewMatch.finalScore } };
        }
        return std;
      })
    );
    setImportModal({ ...importModal, isOpen: false });
    alert("โอนคะแนนลงตารางสำเร็จ! (อย่าลืมกด 'บันทึก' เพื่ออัปเดตลงฐานข้อมูล)");
  };

  const calculateGrade = (totalScore: number) => {
    if (totalScore >= 80) return '4.0';
    if (totalScore >= 75) return '3.5';
    if (totalScore >= 70) return '3.0';
    if (totalScore >= 65) return '2.5';
    if (totalScore >= 60) return '2.0';
    if (totalScore >= 55) return '1.5';
    if (totalScore >= 50) return '1.0';
    return '0';
  };

  const generateRandomTokens = () => {
    if (students.length === 0) return alert('กรุณานำเข้านักเรียนก่อนสร้างรหัสครับ');
    const confirmGenerate = window.confirm('การสุ่มใหม่จะเขียนทับรหัสผ่านเดิมทั้งหมดที่ยังไม่ได้บันทึก คุณต้องการดำเนินการต่อหรือไม่?');
    if (!confirmGenerate) return;

    setStudents(prev =>
      prev.map(std => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let token = '';
        for (let i = 0; i < 4; i++) token += chars.charAt(Math.floor(Math.random() * chars.length));
        return { ...std, examToken: token };
      })
    );
  };

  const getMode = (arr?: (number | null)[]) => {
    if (!arr || arr.length === 0) return '';
    const counts: Record<number, number> = {};
    let maxCount = 0;
    let mode: number | null = null;
    for (const num of arr) {
      if (num === null || isNaN(num)) continue;
      counts[num] = (counts[num] || 0) + 1;
      if (counts[num] > maxCount) {
        maxCount = counts[num];
        mode = num;
      } else if (counts[num] === maxCount && mode !== null) {
        if (num > mode) mode = num;
      }
    }
    return mode === null ? '' : mode;
  };

  const handleExportSGS = () => {
    if (students.length === 0) return alert('ยังไม่มีข้อมูลนักเรียนสำหรับดาวน์โหลดครับ');
    try {
      const exportData = students.map((std, index) => {
        const pre = Object.keys(std.scores).filter(k => k.startsWith('pre')).reduce((s, k) => s + std.scores[k], 0);
        const mid = Object.keys(std.scores).filter(k => k.startsWith('mid')).reduce((s, k) => s + std.scores[k], 0);
        const post = Object.keys(std.scores).filter(k => k.startsWith('post')).reduce((s, k) => s + std.scores[k], 0);
        const fin = Object.keys(std.scores).filter(k => k.startsWith('fin')).reduce((s, k) => s + std.scores[k], 0);
        const total = pre + mid + post + fin;
        const grade = calculateGrade(total);

        const litMode = getMode(std.evals?.literacy);
        const charMode = getMode(std.evals?.character);

        return {
          'ลำดับ': index + 1,
          'รหัสนักเรียน': std.studentId,
          'ชื่อ - นามสกุล': std.name,
          'ก่อนกลางภาค': pre,
          'กลางภาค': mid,
          'หลังกลางภาค': post,
          'ปลายภาค': fin,
          'รวม': total,
          'ระดับผลการเรียน': grade,
          'คุณลักษณะฯ': charMode,
          'อ่าน คิด เขียน': litMode
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      worksheet['!cols'] = [
        { wch: 8 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 },
        { wch: 15 }, { wch: 15 }, { wch: 10 }, { wch: 18 }, { wch: 15 }, { wch: 15 }
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'SGS_Format');

      const fileName = `SGS_คะแนน_${headerInfo.subject_code}_${headerInfo.grade_level}_ห้อง${headerInfo.room}.xlsx`;
      XLSX.writeFile(workbook, fileName);
    } catch {
      alert('เกิดข้อผิดพลาดในการสร้างไฟล์ Excel');
    }
  };

  // --- แถบแสดงตัวตนและโลโก้ตามสถานะ (SmartSchool Member vs Independent User) ---
  const isSchoolMember = Boolean(schoolCtx?.hasSchool);
  const renderIdentityBanner = () => (
    <div
      className={`rounded-2xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3 transition-all no-print ${isSchoolMember
        ? 'bg-gradient-to-r from-[#002B49] via-[#0B1F38] to-[#06373A] border-teal-400/50 shadow-[0_0_20px_rgba(20,184,166,0.16)]'
        : 'bg-gradient-to-r from-[#0f172a] via-[#131f38] to-[#1e293b] border-sky-400/40 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
        }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`px-2.5 py-1.5 rounded-xl border shrink-0 flex items-center justify-center ${isSchoolMember
            ? 'bg-[#071324]/90 border-teal-400/40'
            : 'bg-slate-950/90 border-sky-400/30'
            }`}
        >
          <img
            src={isSchoolMember ? '/niivaa_SmartSchool.png' : '/niivaa_smartexam_logo.png'}
            alt={isSchoolMember ? 'NiiVaa SmartSchool' : 'NiiVaa SmartExam'}
            className="h-8 w-auto object-contain"
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${isSchoolMember
                ? 'bg-emerald-500/15 border-emerald-400/50 text-[#98FB98]'
                : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                }`}
            >
              {isSchoolMember ? (
                <>
                  <ShieldCheck size={12} /> สมาชิกสถานศึกษา SmartSchool
                </>
              ) : (
                <>
                  <UserCheck size={12} /> สมาชิกผู้ใช้อิสระ (Individual)
                </>
              )}
            </span>

            <span className="text-xs sm:text-sm font-bold text-white truncate">
              ผู้ใช้งาน: <span className={isSchoolMember ? 'text-[#98FB98]' : 'text-amber-300'}>{schoolCtx?.userDisplayName || schoolCtx?.userEmail || 'กำลังตรวจสอบ...'}</span>
            </span>
          </div>

          <div className="text-xs mt-0.5 truncate">
            {isSchoolMember ? (
              <span className="text-teal-200">
                สังกัดโรงเรียน: <strong className="text-white">{schoolCtx?.schoolName}</strong>
              </span>
            ) : (
              <span className="text-slate-300">
                สถานะสังกัด: <strong className="text-amber-300">ไม่ระบุโรงเรียน (ใช้งานอิสระ)</strong>
                <span className="text-slate-400 ml-1.5 hidden sm:inline">• สามารถกรอกชื่อโรงเรียนบนหน้าปก ปพ.5 เพื่อสั่งพิมพ์ได้ตามปกติ</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {isSchoolMember && schoolCtx?.schoolId && (
        <div className="text-[11px] font-mono text-teal-300/90 bg-[#071324]/80 border border-teal-500/30 px-3 py-1 rounded-lg shrink-0">
          School ID: {schoolCtx.schoolId.slice(0, 8)}...
        </div>
      )}
    </div>
  );

  // ปุ่มปรับขนาดความกว้างคอลัมน์ขนาดกะทัดรัด (- / +)
  const renderWidthStepper = (
    onDecrease: () => void,
    onIncrease: () => void,
    colorClass: string,
    titlePrefix: string
  ) => (
    <div className="inline-flex items-center gap-px mt-0.5 no-print" onClick={e => e.stopPropagation()}>
      <button
        type="button"
        onClick={onDecrease}
        title={`ลดความกว้าง${titlePrefix}`}
        className={`w-3 h-3.5 rounded-sm border text-[9px] font-black flex items-center justify-center leading-none transition hover:brightness-95 ${colorClass}`}
      >
        <Minus size={8} />
      </button>
      <button
        type="button"
        onClick={onIncrease}
        title={`เพิ่มความกว้าง${titlePrefix}`}
        className={`w-3 h-3.5 rounded-sm border text-[9px] font-black flex items-center justify-center leading-none transition hover:brightness-95 ${colorClass}`}
      >
        <Plus size={8} />
      </button>
    </div>
  );

  // --- 🟢 RENDER LOBBY ---
  if (view === 'lobby') {
    return (
      <div
        className={`min-h-screen text-white flex flex-col items-center justify-center p-6 relative overflow-hidden ${isSchoolMember
          ? 'bg-gradient-to-br from-[#060E1E] via-[#0B1E36] to-[#061822]'
          : 'bg-gradient-to-br from-[#020617] via-[#0f172a] to-[#020617]'
          }`}
      >
        <div className="w-full max-w-5xl z-10 space-y-6">
          {renderIdentityBanner()}

          <div className="text-center pt-2">
            <h1
              className={`text-3xl md:text-4xl font-black text-transparent bg-clip-text mb-2 ${isSchoolMember
                ? 'bg-gradient-to-r from-[#98FB98] via-teal-300 to-amber-300'
                : 'bg-gradient-to-r from-amber-400 to-sky-300'
                }`}
            >
              สมุดบันทึกผลการเรียน ปพ.5 (ส่วนที่ 1)
            </h1>
            <p className="text-gray-400 text-sm">เลือกเล่มบันทึกผลการเรียนเพื่อจัดการคะแนน หรือสร้างรายวิชาใหม่</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div
              onClick={() => setNewModal({ isOpen: true, pin: '', confirmPin: '', error: '' })}
              className={`rounded-3xl p-8 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all group min-h-[210px] border-2 border-dashed ${isSchoolMember
                ? 'bg-[#0B192E]/70 hover:bg-[#0F2442] border-teal-500/40 hover:border-[#98FB98]'
                : 'bg-slate-900/50 hover:bg-slate-800/80 border-sky-500/30 hover:border-sky-400'
                }`}
            >
              <div
                className={`p-4 rounded-full transition-all group-hover:scale-110 ${isSchoolMember
                  ? 'bg-teal-500/15 text-[#98FB98] group-hover:bg-teal-600 group-hover:text-white'
                  : 'bg-sky-500/15 text-sky-400 group-hover:bg-sky-600 group-hover:text-white'
                  }`}
              >
                <Plus size={32} />
              </div>
              <h3 className={`font-bold ${isSchoolMember ? 'text-[#98FB98]' : 'text-sky-300'}`}>
                สร้างสมุด ปพ.5 เล่มใหม่
              </h3>
            </div>

            {isLobbyLoading ? (
              <div className="col-span-1 md:col-span-2 flex items-center justify-center text-gray-400">
                <Loader2 className="animate-spin mr-2" /> กำลังโหลดข้อมูล...
              </div>
            ) : (
              lobbyGradebooks.map(gb => {
                const unlocked = isGradebookSessionUnlocked(gb);
                return (
                  <div
                    key={gb.id}
                    onClick={() => handleSelectLobbyBook(gb)}
                    className={`rounded-3xl p-6 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-2xl group relative overflow-hidden border ${isSchoolMember
                      ? 'bg-[#0B192E] border-teal-500/30 hover:border-[#98FB98]/70'
                      : 'bg-slate-900 border-white/10 hover:border-sky-400/50'
                      }`}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="bg-white/5 text-amber-300 px-3 py-1 rounded-lg text-xs font-mono font-bold tracking-widest">
                        {gb.subject_code || 'N/A'}
                      </div>
                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-bold">
                          <Unlock size={14} /> ปลดล็อกแล้ว
                        </span>
                      ) : (
                        <Lock size={16} className="text-gray-400 group-hover:text-amber-400 transition-colors" />
                      )}
                    </div>
                    <h3 className="text-xl font-bold text-white mb-1 truncate">
                      {gb.subject_name || 'วิชาที่ยังไม่ตั้งชื่อ'}
                    </h3>
                    <div className="text-sm text-gray-300 flex items-center gap-2 mb-4">
                      <FolderOpen size={14} className="text-teal-400" /> {gb.grade_level} {gb.room ? `ห้อง ${gb.room}` : ''}
                    </div>
                    <div className="pt-3 border-t border-white/10 text-xs text-gray-400 flex justify-between">
                      <span>ภาคเรียน {gb.term || '-'}</span>
                      <span>อัปเดต: {new Date(gb.updated_at).toLocaleDateString('th-TH')}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-4 flex flex-wrap justify-center gap-4">
            <button
              onClick={() => router.push('/smart-exam-dashboard')}
              className="px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-bold flex items-center gap-2 transition-colors border border-white/10"
            >
              <Home size={18} /> กลับหน้า Dashboard
            </button>
            <button
              onClick={() => router.push('/smartexam/gradebook2')}
              className="px-6 py-3 bg-teal-600/20 text-[#98FB98] hover:bg-teal-600/30 border border-teal-500/40 rounded-xl font-bold flex items-center gap-2 transition-colors"
            >
              <BookOpen size={18} /> ไปยัง ปพ.5 (ส่วนที่ 2)
            </button>
          </div>
        </div>

        {/* Modals */}
        {authModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setAuthModal({ ...authModal, isOpen: false })}></div>
            <div className="relative bg-slate-900 border border-white/15 rounded-3xl p-8 max-w-sm w-full shadow-2xl text-center">
              <div className="mx-auto w-16 h-16 bg-amber-500/10 text-amber-400 rounded-full flex items-center justify-center mb-4">
                <Lock size={28} />
              </div>
              <h2 className="text-xl font-bold text-white mb-2">ป้อนรหัสความปลอดภัย</h2>
              <p className="text-sm text-gray-400 mb-6">
                รหัสผ่านเพื่อเปิดสมุดวิชา <b className="text-amber-300">{authModal.gradebook?.subject_name}</b>
              </p>
              <input
                type="password"
                placeholder="••••••"
                maxLength={6}
                value={authModal.pin}
                onChange={e => setAuthModal({ ...authModal, pin: e.target.value, error: '' })}
                onKeyDown={e => e.key === 'Enter' && handleAuthSubmit()}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-4 py-4 text-center text-2xl tracking-[0.5em] text-white focus:border-amber-400 mb-2 font-mono"
              />
              {authModal.error && <p className="text-xs text-red-400 mb-4">{authModal.error}</p>}
              <div className="flex gap-3 mt-6">
                <button onClick={() => setAuthModal({ ...authModal, isOpen: false })} className="flex-1 py-3 bg-white/5 hover:bg-white/10 rounded-xl font-bold">
                  ยกเลิก
                </button>
                <button onClick={handleAuthSubmit} className="flex-1 py-3 bg-amber-500 text-black font-bold rounded-xl flex justify-center items-center gap-2">
                  <Unlock size={18} /> เปิดสมุด
                </button>
              </div>
            </div>
          </div>
        )}

        {newModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setNewModal({ ...newModal, isOpen: false })}></div>
            <div className="relative bg-slate-900 border border-white/15 rounded-3xl p-8 max-w-sm w-full shadow-2xl text-center">
              <div className="mx-auto w-16 h-16 bg-teal-500/15 text-[#98FB98] rounded-full flex items-center justify-center mb-4">
                <BookOpen size={28} />
              </div>
              <h2 className="text-xl font-bold text-white mb-2">ตั้งรหัสความปลอดภัย</h2>
              <p className="text-sm text-gray-400 mb-6">ตั้งรหัสผ่านสำหรับเปิดสมุดเล่มนี้ (4-6 หลัก)</p>
              <input
                type="password"
                placeholder="ตั้งรหัสผ่านใหม่"
                value={newModal.pin}
                onChange={e => setNewModal({ ...newModal, pin: e.target.value, error: '' })}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-4 py-3 text-center text-lg focus:border-teal-400 mb-3"
              />
              <input
                type="password"
                placeholder="ยืนยันรหัสผ่าน"
                value={newModal.confirmPin}
                onChange={e => setNewModal({ ...newModal, confirmPin: e.target.value, error: '' })}
                onKeyDown={e => e.key === 'Enter' && handleCreateNewSubmit()}
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-4 py-3 text-center text-lg focus:border-teal-400 mb-2"
              />
              {newModal.error && <p className="text-xs text-red-400 mb-4">{newModal.error}</p>}
              <div className="flex gap-3 mt-6">
                <button onClick={() => setNewModal({ ...newModal, isOpen: false })} className="flex-1 py-3 bg-white/5 hover:bg-white/10 rounded-xl font-bold">
                  ยกเลิก
                </button>
                <button onClick={handleCreateNewSubmit} className="flex-1 py-3 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl">
                  สร้างสมุด ปพ.5
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- 🟢 RENDER EDITOR ---
  if (isEditorLoading) {
    return (
      <div className="min-h-screen bg-[#0B1325] flex flex-col items-center justify-center text-teal-300">
        <Loader2 className="w-12 h-12 animate-spin mb-4" /> กำลังดึงข้อมูลสมุดบันทึกผลการเรียน...
      </div>
    );
  }

  const preMax = columns.preMidterm.reduce((s, c) => s + c.maxScore, 0);
  const midMax = columns.midterm.reduce((s, c) => s + c.maxScore, 0);
  const postMax = columns.postMidterm.reduce((s, c) => s + c.maxScore, 0);
  const finalMax = columns.final.reduce((s, c) => s + c.maxScore, 0);
  const totalMidtermMax = preMax + midMax + postMax;
  const totalMax = totalMidtermMax + finalMax;

  // คำนวณ colSpan แบบไดนามิกเมื่อพับ/กางกลุ่มคะแนน
  const midtermSuperColSpan =
    (collapsedSections.preMidterm ? 1 : columns.preMidterm.length + 1) +
    (collapsedSections.midterm ? 1 : columns.midterm.length + 1) +
    (collapsedSections.postMidterm ? 1 : columns.postMidterm.length + 1);
  const finalSuperColSpan = collapsedSections.final ? 1 : columns.final.length + 1;

  // กลุ่มที่ 1: คอลัมน์คะแนนย่อยรายจุดประสงค์ (ปุ่ม -/+ สีฟ้าเดียวกัน มีผลร่วมกันทุกช่อง)
  const renderEditableHeader = (col: ScoreColumn, section: SectionKey) => (
    <th
      key={col.id}
      style={{ width: `${subColWidth}px`, minWidth: `${subColWidth}px` }}
      className="border border-gray-300 px-0.5 py-1 bg-white relative group align-top"
    >
      <div className="flex flex-col items-center justify-center gap-0.5 pt-0.5">
        <button
          type="button"
          onClick={() => setImportModal({ isOpen: true, section, colId: col.id, colName: col.name, maxScore: col.maxScore })}
          className="absolute top-0.5 right-0.5 opacity-0 group-hover:opacity-100 text-cyan-600 hover:text-cyan-800 hover:bg-cyan-100 p-0.5 rounded transition-all z-20 no-print"
          title="ดึงคะแนนจากระบบสอบออนไลน์"
        >
          <CloudDownload size={12} />
        </button>
        <input
          type="text"
          value={col.name}
          onChange={e => handleUpdateColumn(section, col.id, 'name', e.target.value)}
          className="w-full text-center text-[11px] font-bold text-blue-700 bg-blue-50/60 hover:bg-blue-100 focus:bg-white border-b border-dashed border-blue-300 outline-none print:border-none print:bg-transparent"
          title="แก้ไขชื่อ/ตัวชี้วัด"
        />
        <div className="flex items-center text-[10px] font-bold text-blue-700">
          (
          <input
            type="number"
            value={col.maxScore === 0 ? '' : col.maxScore}
            onChange={e => handleUpdateColumn(section, col.id, 'maxScore', e.target.value)}
            className="w-5 text-center text-blue-700 bg-blue-50/60 hover:bg-blue-100 focus:bg-white border-b border-dashed border-blue-300 outline-none hide-arrows print:border-none print:bg-transparent"
            title="คะแนนเต็ม"
          />
          )
        </div>
        {renderWidthStepper(
          () => setSubColWidth(w => Math.max(25, w - 4)),
          () => setSubColWidth(w => Math.min(120, w + 4)),
          'bg-sky-100 border-sky-400 text-sky-800',
          'คอลัมน์คะแนนย่อยทั้งหมด'
        )}
      </div>
    </th>
  );

  // ส่วนหัวกลุ่มคะแนน (รองรับการพับซ่อนและกางออก)
  const renderSectionGroupHeader = (sec: SectionKey, title: string) => {
    const isCollapsed = collapsedSections[sec];
    const secMax =
      sec === 'preMidterm' ? preMax : sec === 'midterm' ? midMax : sec === 'postMidterm' ? postMax : finalMax;

    if (isCollapsed) {
      return (
        <th
          key={sec}
          rowSpan={3}
          style={{ width: `${subtotalColWidth + 10}px`, minWidth: `${subtotalColWidth + 10}px` }}
          className="border border-gray-300 print-border p-1 bg-slate-100 text-slate-800 align-middle"
        >
          <div className="flex flex-col items-center justify-center gap-1">
            <span className="text-[11px] font-bold leading-tight">{title}</span>
            <span className="inline-block bg-slate-700 text-white text-[10px] px-1.5 py-0.5 rounded print:text-black print:bg-transparent">
              ({secMax})
            </span>
            <button
              type="button"
              onClick={() => setCollapsedSections(p => ({ ...p, [sec]: false }))}
              className="px-1.5 py-0.5 rounded bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-bold inline-flex items-center gap-0.5 no-print"
              title={`กางคอลัมน์${title}`}
            >
              <Eye size={10} /> กาง
            </button>
          </div>
        </th>
      );
    }

    return (
      <th
        key={sec}
        colSpan={columns[sec].length + 1}
        className="border border-gray-300 print-border p-1.5 bg-gray-100"
      >
        <div className="flex items-center justify-between gap-1 px-1">
          <button
            type="button"
            onClick={() => setCollapsedSections(p => ({ ...p, [sec]: true }))}
            className="text-gray-500 hover:text-amber-700 hover:bg-amber-100 p-0.5 rounded transition no-print"
            title={`พับซ่อนช่องย่อยของ${title}`}
          >
            <EyeOff size={13} />
          </button>
          <span className="font-bold text-gray-800">{title}</span>
          <button
            type="button"
            onClick={() => handleAddColumn(sec)}
            className="text-blue-600 hover:text-blue-800 hover:bg-blue-100 p-0.5 rounded transition no-print"
            title={`เพิ่มช่องคะแนนใน${title}`}
          >
            <PlusCircle size={14} />
          </button>
        </div>
      </th>
    );
  };

  return (
    <div
      className={`min-h-screen text-white pb-32 font-sans overflow-x-hidden ${isSchoolMember
        ? 'bg-gradient-to-b from-[#060E1E] via-[#0B1B32] to-[#060E1E]'
        : 'bg-gradient-to-b from-[#020617] via-[#0f172a] to-[#020617]'
        }`}
    >
      {/* พิมพ์ PDF CSS */}
      <style>{`
        .hide-arrows::-webkit-inner-spin-button, .hide-arrows::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .hide-arrows { -moz-appearance: textfield; }

        @media print {
          @page {
            size: ${printMode === 'landscape' ? 'A4 landscape' : 'A4 portrait'};
            margin: 0.5cm;
          }
          body { background: white !important; color: black !important; }
          .no-print { display: none !important; }
          .print-border { border-color: #000 !important; border-width: 1px !important; }
          .bg-white { background-color: transparent !important; }
          input { color: black !important; border: none !important; background: transparent !important; }
          .print-header { display: block !important; margin-bottom: 14px; text-align: center; font-weight: bold; color: black; }

          .print-scale-table {
             width: 100% !important;
             max-width: 100% !important;
             font-size: ${printMode === 'landscape' ? '11px' : '9px'} !important;
             zoom: ${printMode === 'landscape' ? '0.9' : '0.75'};
          }
          th, td { padding: 2px !important; border-color: #000 !important; }
        }
      `}</style>

      {/* NAVBAR (แยกโทนสีตามสถานะ SmartSchool vs ผู้ใช้อิสระ) */}
      <nav
        className={`w-full border-b backdrop-blur-md sticky top-0 z-40 no-print ${isSchoolMember
          ? 'border-teal-500/30 bg-[#061224]/90'
          : 'border-white/10 bg-slate-950/90'
          }`}
      >
        <div className="max-w-[1480px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setView('lobby')}
              className="px-3 py-1.5 hover:bg-white/10 rounded-xl text-gray-300 text-xs font-bold inline-flex items-center gap-1.5 border border-white/10"
              title="กลับหน้ารวมสมุด ปพ.5"
            >
              <FolderOpen size={15} className="text-amber-400" />
              <span className="hidden sm:inline">เล่มทั้งหมด</span>
            </button>
            <h1 className="text-base md:text-lg font-black flex items-center gap-2 truncate">
              <BookOpen className={isSchoolMember ? 'text-[#98FB98]' : 'text-amber-400'} />
              <span className="truncate">สมุดบันทึก ปพ.5 (ส่วนที่ 1)</span>
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (!activeGbId) return alert('กรุณากด "บันทึก" สมุด ปพ.5 เล่มนี้ก่อน');
                markGradebookSessionUnlocked({ id: activeGbId, ...headerInfo });
                router.push(`/smartexam/gradebook-attendance?gbId=${activeGbId}`);
              }}
              className="px-3.5 py-2 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 border border-cyan-400/40 rounded-xl flex items-center gap-1.5 text-xs font-bold transition"
            >
              <CalendarCheck size={15} /> <span>บันทึกเวลาเรียน</span>
            </button>
            <button
              onClick={() => setIsPrintModalOpen(true)}
              className="px-3 py-2 bg-white/5 hover:bg-white/10 text-gray-200 rounded-xl flex items-center gap-1.5 text-xs font-bold border border-white/10 transition"
            >
              <Printer size={15} /> <span className="hidden lg:inline">พิมพ์ PDF</span>
            </button>

            <button
              onClick={handleSwitchToPart2}
              className="px-3.5 py-2 bg-teal-600/25 text-[#98FB98] hover:bg-teal-600/40 border border-teal-400/50 rounded-xl flex items-center gap-1.5 text-xs font-bold transition shadow"
            >
              <Layers size={15} /> <span>ประเมิน ปพ.5 (ส่วนที่ 2)</span>
            </button>

            <button
              onClick={handleExportSGS}
              className="px-3.5 py-2 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-xl flex items-center gap-1.5 text-xs font-bold transition"
            >
              <FileSpreadsheet size={15} /> <span className="hidden lg:inline">Export SGS</span>
            </button>

            <button
              onClick={handleSaveToDatabase}
              disabled={isSaving}
              className="px-4 py-2 bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-xl flex items-center gap-1.5 text-xs font-black shadow-lg transition"
            >
              {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} บันทึก
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-[1480px] mx-auto px-4 mt-4 space-y-4">
        {/* Print Header (แสดงเฉพาะตอน Print) */}
        <div className="hidden print-header text-black">
          <h2 className="text-xl">สมุดบันทึกผลการเรียน ปพ.5 (ส่วนที่ 1)</h2>
          <p className="font-normal mt-1">
            โรงเรียน {headerInfo.school_name || '-'} ภาคเรียนที่ {headerInfo.term} รหัสวิชา {headerInfo.subject_code} วิชา {headerInfo.subject_name}
          </p>
          <p className="font-normal">
            ระดับชั้น {headerInfo.grade_level} ห้อง {headerInfo.room} ครูผู้สอน: {headerInfo.teacher_name}
          </p>
        </div>

        {/* แถบแสดงตัวตนผู้ใช้และโลโก้สถานะ (SmartSchool vs ผู้ใช้อิสระ) */}
        {renderIdentityBanner()}

        {/* Toggle Head ตั้งค่าหน้าปก ปพ.5 */}
        <div
          className={`flex justify-between items-center rounded-2xl px-5 py-3 cursor-pointer transition-colors shadow-lg no-print border ${isSchoolMember
            ? 'bg-[#0B192E] border-teal-500/35 hover:bg-[#0F2340]'
            : 'bg-slate-900 border-white/10 hover:bg-slate-800'
            }`}
          onClick={() => setIsHeaderExpanded(!isHeaderExpanded)}
        >
          <div className="flex items-center gap-2.5 font-bold text-sm">
            <Building size={18} className="text-amber-400" />
            <span className={isSchoolMember ? 'text-[#98FB98]' : 'text-amber-300'}>
              ตั้งค่าหน้าปก ปพ.5 และจัดการรายชื่อนักเรียน
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setIsManualOpen(true);
              }}
              className="px-3 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-500/25"
            >
              <HelpCircle size={14} /> คู่มือการใช้งาน
            </button>
            <span className="text-gray-400">{isHeaderExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</span>
          </div>
        </div>

        {/* Collapsed Section */}
        <div className={`space-y-4 transition-all duration-300 no-print ${isHeaderExpanded ? 'block' : 'hidden'}`}>
          <div
            className={`rounded-3xl p-5 shadow-lg border ${isSchoolMember
              ? 'bg-[#0B192E] border-teal-500/30'
              : 'bg-slate-900 border-white/10'
              }`}
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs text-gray-300 flex items-center justify-between">
                  <span>ชื่อสถานศึกษา (แสดงบนปก ปพ.5)</span>
                  {!isSchoolMember && <span className="text-[10px] text-amber-300">พิมพ์ระบุเองได้</span>}
                </label>
                <input
                  type="text"
                  value={headerInfo.school_name}
                  placeholder="ระบุชื่อโรงเรียนสำหรับพิมพ์หน้าปก..."
                  onChange={e => setHeaderInfo({ ...headerInfo, school_name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-300">กลุ่มสาระฯ / หมวดวิชา</label>
                <select
                  value={headerInfo.department}
                  onChange={e => setHeaderInfo({ ...headerInfo, department: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                >
                  <optgroup label="แกนกลางฯ">
                    <option>คณิตศาสตร์</option>
                    <option>วิทยาศาสตร์และเทคโนโลยี</option>
                    <option>ภาษาไทย</option>
                    <option>ภาษาต่างประเทศ</option>
                    <option>สังคมศึกษาฯ</option>
                    <option>สุขศึกษาและพลศึกษา</option>
                    <option>ศิลปศึกษา</option>
                    <option>การงานอาชีพ</option>
                  </optgroup>
                  <optgroup label="อาชีวศึกษา">
                    <option>สมรรถนะแกนกลาง</option>
                    <option>สมรรถนะวิชาชีพ</option>
                  </optgroup>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-300">รหัสวิชา</label>
                <input
                  type="text"
                  value={headerInfo.subject_code}
                  onChange={e => setHeaderInfo({ ...headerInfo, subject_code: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-300">ชื่อรายวิชา</label>
                <input
                  type="text"
                  value={headerInfo.subject_name}
                  onChange={e => setHeaderInfo({ ...headerInfo, subject_name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-300">ครูผู้สอน</label>
                <input
                  type="text"
                  value={headerInfo.teacher_name}
                  onChange={e => setHeaderInfo({ ...headerInfo, teacher_name: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-300">ระดับชั้น</label>
                <select
                  value={headerInfo.grade_level}
                  onChange={e => setHeaderInfo({ ...headerInfo, grade_level: e.target.value })}
                  className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm focus:border-teal-400 outline-none"
                >
                  <option>ป.1</option><option>ป.2</option><option>ป.3</option><option>ป.4</option><option>ป.5</option><option>ป.6</option>
                  <option>ม.1</option><option>ม.2</option><option>ม.3</option><option>ม.4</option><option>ม.5</option><option>ม.6</option>
                  <option>ปวช.1</option><option>ปวช.2</option><option>ปวช.3</option><option>ปวส.1</option><option>ปวส.2</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-gray-300">ห้อง (ทับ)</label>
                  <input
                    type="text"
                    value={headerInfo.room}
                    onChange={e => setHeaderInfo({ ...headerInfo, room: e.target.value })}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-center focus:border-teal-400 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-gray-300">ภาคเรียน/ปี</label>
                  <input
                    type="text"
                    value={headerInfo.term}
                    placeholder="เช่น 1/2569"
                    onChange={e => setHeaderInfo({ ...headerInfo, term: e.target.value })}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-center focus:border-teal-400 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center gap-3">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="ค้นหานักเรียน..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full bg-slate-900 border border-white/15 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-teal-400"
              />
            </div>

            <div className="flex flex-wrap w-full md:w-auto gap-2.5">
              <button
                onClick={() => setIsTokenModalOpen(true)}
                className="flex-1 md:flex-none px-4 py-2 bg-amber-500/15 text-amber-300 border border-amber-400/40 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-amber-500/25 transition"
              >
                <Key size={15} /> จัดการรหัสเข้าสอบ
              </button>
              {isSchoolMember && (
                <button
                  onClick={handleOpenSmartSchoolImport}
                  className="flex-1 md:flex-none px-4 py-2 bg-teal-600 text-white border border-teal-300/50 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-teal-500 transition shadow"
                >
                  <GraduationCap size={16} /> นำเข้ารายชื่อนักเรียนจาก SmartSchool
                </button>
              )}
              <button
                onClick={() => setIsPasteModalOpen(true)}
                className="flex-1 md:flex-none px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-blue-500 transition shadow"
              >
                <ClipboardPaste size={15} /> คัดลอกรายชื่อจาก Excel มาวาง
              </button>
            </div>
          </div>
        </div>

        {/* แถบควบคุมการพับ/แสดงกลุ่มคะแนน และรีเซ็ตความกว้างคอลัมน์ */}
        <div
          className={`rounded-2xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3 text-xs no-print ${isSchoolMember
            ? 'bg-[#0B192E]/90 border-teal-500/35'
            : 'bg-slate-900/90 border-white/10'
            }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-gray-300 font-bold">พับ/แสดงกลุ่มคะแนน:</span>
            {SECTION_META.map(sec => {
              const isCollapsed = collapsedSections[sec.key];
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setCollapsedSections(p => ({ ...p, [sec.key]: !p[sec.key] }))}
                  className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 transition ${isCollapsed
                    ? 'bg-slate-800 border-gray-600 text-gray-400 hover:text-white'
                    : 'bg-teal-950/80 border-teal-400/50 text-[#98FB98]'
                    }`}
                >
                  {isCollapsed ? <EyeOff size={12} /> : <Eye size={12} />}
                  <span>{sec.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                setCollapsedSections({
                  preMidterm: false,
                  midterm: false,
                  postMidterm: false,
                  final: false
                })
              }
              disabled={!anySectionCollapsed}
              className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black inline-flex items-center gap-1 transition"
            >
              <Eye size={12} /> แสดงทั้งหมด
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-300">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span>
              <span>= ยังไม่มีรหัสเข้าสอบ</span>
            </span>
            <button
              type="button"
              onClick={resetAllColumnWidths}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-gray-200 font-bold inline-flex items-center gap-1"
              title="คืนค่าความกว้างทุกคอลัมน์เป็นค่าเริ่มต้น"
            >
              <RotateCcw size={12} /> รีเซ็ตความกว้างคอลัมน์
            </button>
          </div>
        </div>

        {/* 🟢 ตารางคะแนน ปพ.5 ส่วนที่ 1 */}
        <div className="bg-white rounded-xl overflow-hidden shadow-2xl border border-gray-300 print-border">
          <div className="overflow-x-auto pb-4">
            <table className="print-scale-table text-black border-collapse w-full print-border" style={{ fontSize: '13px' }}>
              <thead className="bg-gray-100 text-center font-bold">
                <tr>
                  <th colSpan={3} className="border border-gray-300 print-border p-2 bg-gray-200">
                    อัตราส่วนคะแนนระหว่างภาค : ปลายภาค = 80 : 20
                  </th>
                  <th colSpan={midtermSuperColSpan} className="border border-gray-300 print-border p-2 bg-gray-200">
                    การวัดผลระหว่างภาค
                  </th>
                  <th colSpan={finalSuperColSpan} className="border border-gray-300 print-border p-2 bg-gray-200">
                    การวัดผลปลายภาค
                  </th>
                  <th colSpan={3} className="border border-gray-300 print-border p-2 bg-gray-200">
                    รวม / สรุป
                  </th>
                </tr>

                <tr>
                  {/* กลุ่มที่ 3 (อิสระ): เลขที่ */}
                  <th
                    rowSpan={3}
                    style={{ width: `${noColWidth}px`, minWidth: `${noColWidth}px` }}
                    className="border border-gray-300 print-border sticky left-0 bg-gray-200 z-10 p-1"
                  >
                    <div className="flex flex-col items-center">
                      <span>เลขที่</span>
                      {renderWidthStepper(
                        () => setNoColWidth(w => Math.max(34, w - 6)),
                        () => setNoColWidth(w => Math.min(90, w + 6)),
                        'bg-gray-100 border-gray-400 text-gray-700',
                        'คอลัมน์เลขที่'
                      )}
                    </div>
                  </th>

                  {/* กลุ่มที่ 3 (อิสระ): เลขประจำตัว (ลดขั้นต่ำเหลือ 28px) */}
                  <th
                    rowSpan={3}
                    style={{
                      width: `${codeColWidth}px`,
                      minWidth: `${codeColWidth}px`,
                      maxWidth: `${codeColWidth}px`,
                      left: `${noColWidth}px`
                    }}
                    className="border border-gray-300 print-border sticky bg-gray-200 z-10 px-0.5 py-1"
                  >
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] leading-tight">เลข<br />ประจำตัว</span>
                      {renderWidthStepper(
                        () => setCodeColWidth(w => Math.max(28, w - 4)),
                        () => setCodeColWidth(w => Math.min(150, w + 4)),
                        'bg-gray-100 border-gray-400 text-gray-700',
                        'คอลัมน์เลขประจำตัว'
                      )}
                    </div>
                  </th>

                  {/* กลุ่มที่ 3 (อิสระ): ชื่อ - สกุล (ลดขั้นต่ำเหลือ 65px) */}
                  <th
                    rowSpan={3}
                    style={{
                      width: `${nameColWidth}px`,
                      minWidth: `${nameColWidth}px`,
                      maxWidth: `${nameColWidth}px`,
                      left: `${noColWidth + codeColWidth}px`
                    }}
                    className="border border-gray-300 print-border sticky bg-gray-200 z-10 px-0.5 py-1"
                  >
                    <div className="flex flex-col items-center">
                      <span>ชื่อ - สกุล</span>
                      <span className="text-[10px] font-normal no-print">
                        {headerInfo.grade_level}/{headerInfo.room}
                      </span>
                      {renderWidthStepper(
                        () => setNameColWidth(w => Math.max(65, w - 8)),
                        () => setNameColWidth(w => Math.min(360, w + 8)),
                        'bg-gray-100 border-gray-400 text-gray-700',
                        'คอลัมน์ชื่อ-สกุล'
                      )}
                    </div>
                  </th>

                  {/* หัวกลุ่มคะแนน 4 ช่วง (พับซ่อนได้) */}
                  {renderSectionGroupHeader('preMidterm', 'ก่อนกลางภาค')}
                  {renderSectionGroupHeader('midterm', 'กลางภาค')}
                  {renderSectionGroupHeader('postMidterm', 'หลังกลางภาค')}
                  {renderSectionGroupHeader('final', 'ปลายภาค')}

                  {/* กลุ่มที่ 2 (สีอำพัน): ระหว่างภาค (รวมกับช่องรวมย่อย) */}
                  <th
                    rowSpan={2}
                    style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-amber-50"
                  >
                    <div className="flex flex-col items-center">
                      <span>ระหว่าง<br />ภาค</span>
                      {renderWidthStepper(
                        () => setSubtotalColWidth(w => Math.max(34, w - 6)),
                        () => setSubtotalColWidth(w => Math.min(110, w + 6)),
                        'bg-amber-100 border-amber-400 text-amber-800',
                        'คอลัมน์คะแนนรวมทั้งหมด'
                      )}
                    </div>
                  </th>

                  {/* กลุ่มที่ 3 (อิสระ): ทั้งหมด (100) */}
                  <th
                    rowSpan={2}
                    style={{ width: `${total100ColWidth}px`, minWidth: `${total100ColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-green-50"
                  >
                    <div className="flex flex-col items-center">
                      <span>ทั้งหมด</span>
                      {renderWidthStepper(
                        () => setTotal100ColWidth(w => Math.max(38, w - 6)),
                        () => setTotal100ColWidth(w => Math.min(110, w + 6)),
                        'bg-emerald-100 border-emerald-400 text-emerald-800',
                        'คอลัมน์คะแนนรวม 100'
                      )}
                    </div>
                  </th>

                  {/* กลุ่มที่ 3 (อิสระ): ระดับ (เกรด) */}
                  <th
                    rowSpan={2}
                    style={{ width: `${gradeColWidth}px`, minWidth: `${gradeColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-purple-50"
                  >
                    <div className="flex flex-col items-center">
                      <span>ระดับ</span>
                      {renderWidthStepper(
                        () => setGradeColWidth(w => Math.max(36, w - 6)),
                        () => setGradeColWidth(w => Math.min(100, w + 6)),
                        'bg-slate-200 border-slate-400 text-slate-800',
                        'คอลัมน์เกรด'
                      )}
                    </div>
                  </th>
                </tr>

                {/* แถวหัวตารางที่ 3: ตัวชี้วัด/คะแนน & ช่องรวมของแต่ละกลุ่มที่เปิดอยู่ */}
                <tr className="text-[11px]">
                  {!collapsedSections.preMidterm && (
                    <>
                      <th colSpan={columns.preMidterm.length} className="border border-gray-300 print-border p-1">
                        ตัวชี้วัด/คะแนน
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                        className="border border-gray-300 print-border p-1 bg-amber-50"
                      >
                        <div className="flex flex-col items-center">
                          <span>รวม</span>
                          <span className="inline-block mt-0.5 bg-[#4A72B2] text-white px-1.5 py-0.5 rounded print:text-black print:bg-transparent">
                            {preMax}
                          </span>
                          {renderWidthStepper(
                            () => setSubtotalColWidth(w => Math.max(34, w - 6)),
                            () => setSubtotalColWidth(w => Math.min(110, w + 6)),
                            'bg-amber-100 border-amber-400 text-amber-800',
                            'คอลัมน์คะแนนรวมทั้งหมด'
                          )}
                        </div>
                      </th>
                    </>
                  )}

                  {!collapsedSections.midterm && (
                    <>
                      <th colSpan={columns.midterm.length} className="border border-gray-300 print-border p-1">
                        ตัวชี้วัด/คะแนน
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                        className="border border-gray-300 print-border p-1 bg-amber-50"
                      >
                        <div className="flex flex-col items-center">
                          <span>รวม</span>
                          <span className="inline-block mt-0.5 bg-[#4A72B2] text-white px-1.5 py-0.5 rounded print:text-black print:bg-transparent">
                            {midMax}
                          </span>
                          {renderWidthStepper(
                            () => setSubtotalColWidth(w => Math.max(34, w - 6)),
                            () => setSubtotalColWidth(w => Math.min(110, w + 6)),
                            'bg-amber-100 border-amber-400 text-amber-800',
                            'คอลัมน์คะแนนรวมทั้งหมด'
                          )}
                        </div>
                      </th>
                    </>
                  )}

                  {!collapsedSections.postMidterm && (
                    <>
                      <th colSpan={columns.postMidterm.length} className="border border-gray-300 print-border p-1">
                        ตัวชี้วัด/คะแนน
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                        className="border border-gray-300 print-border p-1 bg-amber-50"
                      >
                        <div className="flex flex-col items-center">
                          <span>รวม</span>
                          <span className="inline-block mt-0.5 bg-[#4A72B2] text-white px-1.5 py-0.5 rounded print:text-black print:bg-transparent">
                            {postMax}
                          </span>
                          {renderWidthStepper(
                            () => setSubtotalColWidth(w => Math.max(34, w - 6)),
                            () => setSubtotalColWidth(w => Math.min(110, w + 6)),
                            'bg-amber-100 border-amber-400 text-amber-800',
                            'คอลัมน์คะแนนรวมทั้งหมด'
                          )}
                        </div>
                      </th>
                    </>
                  )}

                  {!collapsedSections.final && (
                    <>
                      <th colSpan={columns.final.length} className="border border-gray-300 print-border p-1">
                        ตัวชี้วัด/คะแนน
                      </th>
                      <th
                        rowSpan={2}
                        style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                        className="border border-gray-300 print-border p-1 bg-blue-50"
                      >
                        <div className="flex flex-col items-center">
                          <span>รวม</span>
                          <span className="inline-block mt-0.5 bg-[#4A72B2] text-white px-1.5 py-0.5 rounded print:text-black print:bg-transparent">
                            {finalMax}
                          </span>
                          {renderWidthStepper(
                            () => setSubtotalColWidth(w => Math.max(34, w - 6)),
                            () => setSubtotalColWidth(w => Math.min(110, w + 6)),
                            'bg-amber-100 border-amber-400 text-amber-800',
                            'คอลัมน์คะแนนรวมทั้งหมด'
                          )}
                        </div>
                      </th>
                    </>
                  )}
                </tr>

                {/* แถวหัวตารางที่ 4: ช่องคะแนนย่อยแต่ละจุดประสงค์ + (80) (100) เกรด */}
                <tr className="bg-white text-[11px]">
                  {!collapsedSections.preMidterm && columns.preMidterm.map(col => renderEditableHeader(col, 'preMidterm'))}
                  {!collapsedSections.midterm && columns.midterm.map(col => renderEditableHeader(col, 'midterm'))}
                  {!collapsedSections.postMidterm && columns.postMidterm.map(col => renderEditableHeader(col, 'postMidterm'))}
                  {!collapsedSections.final && columns.final.map(col => renderEditableHeader(col, 'final'))}

                  <th
                    style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-amber-100 font-bold text-amber-800"
                  >
                    ({totalMidtermMax})
                  </th>
                  <th
                    style={{ width: `${total100ColWidth}px`, minWidth: `${total100ColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-green-100 font-black text-green-800"
                  >
                    ({totalMax})
                  </th>
                  <th
                    style={{ width: `${gradeColWidth}px`, minWidth: `${gradeColWidth}px` }}
                    className="border border-gray-300 print-border p-1 bg-slate-100"
                  >
                    เกรด
                  </th>
                </tr>
              </thead>

              <tbody className="bg-white">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={100} className="text-center py-12 text-gray-500 bg-gray-50">
                      ยังไม่มีข้อมูลนักเรียน กดปุ่ม{' '}
                      {isSchoolMember && (
                        <>
                          <b>&quot;นำเข้าจาก SmartSchool&quot;</b> หรือ{' '}
                        </>
                      )}
                      <b>&quot;วางรายชื่อจาก Excel&quot;</b>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student, index) => {
                    const pre = Object.keys(student.scores).filter(k => k.startsWith('pre')).reduce((s, k) => s + student.scores[k], 0);
                    const mid = Object.keys(student.scores).filter(k => k.startsWith('mid')).reduce((s, k) => s + student.scores[k], 0);
                    const post = Object.keys(student.scores).filter(k => k.startsWith('post')).reduce((s, k) => s + student.scores[k], 0);
                    const fin = Object.keys(student.scores).filter(k => k.startsWith('fin')).reduce((s, k) => s + student.scores[k], 0);
                    const tm = pre + mid + post;
                    const ts = tm + fin;
                    const g = calculateGrade(ts);

                    return (
                      <tr key={student.id} className="hover:bg-blue-50 text-center">
                        <td
                          style={{ width: `${noColWidth}px`, minWidth: `${noColWidth}px` }}
                          className="border border-gray-300 print-border sticky left-0 bg-white z-10"
                        >
                          {index + 1}
                        </td>
                        <td
                          style={{
                            width: `${codeColWidth}px`,
                            minWidth: `${codeColWidth}px`,
                            left: `${noColWidth}px`
                          }}
                          className="border border-gray-300 print-border sticky bg-white z-10 font-mono text-xs"
                        >
                          {student.studentId}
                        </td>
                        <td
                          style={{
                            width: `${nameColWidth}px`,
                            minWidth: `${nameColWidth}px`,
                            left: `${noColWidth + codeColWidth}px`
                          }}
                          className="border border-gray-300 print-border px-2 py-1.5 text-left sticky bg-white z-10 whitespace-nowrap"
                        >
                          {student.name}
                          {!student.examToken && (
                            <span
                              className="ml-2 inline-block w-2 h-2 bg-red-500 rounded-full no-print"
                              title="ยังไม่มีรหัสเข้าสอบ (กดปุ่ม 'จัดการรหัสเข้าสอบ' เพื่อสร้างรหัส)"
                            />
                          )}
                        </td>

                        {/* ก่อนกลางภาค */}
                        {collapsedSections.preMidterm ? (
                          <td className="border border-gray-300 print-border p-1 font-bold bg-slate-50 text-slate-800">
                            {pre}
                          </td>
                        ) : (
                          <>
                            {columns.preMidterm.map(col => (
                              <td
                                key={col.id}
                                style={{ width: `${subColWidth}px`, minWidth: `${subColWidth}px` }}
                                className="border border-gray-300 print-border p-0"
                              >
                                <input
                                  type="number"
                                  value={student.scores[col.id] ?? ''}
                                  onChange={e => handleScoreChange(student.id, col.id, e.target.value)}
                                  className="w-full h-full text-center py-2 focus:bg-blue-100 outline-none hide-arrows font-medium"
                                />
                              </td>
                            ))}
                            <td
                              style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                              className="border border-gray-300 print-border p-1 font-bold bg-amber-50"
                            >
                              {pre}
                            </td>
                          </>
                        )}

                        {/* กลางภาค */}
                        {collapsedSections.midterm ? (
                          <td className="border border-gray-300 print-border p-1 font-bold bg-slate-50 text-slate-800">
                            {mid}
                          </td>
                        ) : (
                          <>
                            {columns.midterm.map(col => (
                              <td
                                key={col.id}
                                style={{ width: `${subColWidth}px`, minWidth: `${subColWidth}px` }}
                                className="border border-gray-300 print-border p-0"
                              >
                                <input
                                  type="number"
                                  value={student.scores[col.id] ?? ''}
                                  onChange={e => handleScoreChange(student.id, col.id, e.target.value)}
                                  className="w-full h-full text-center py-2 focus:bg-blue-100 outline-none hide-arrows font-medium"
                                />
                              </td>
                            ))}
                            <td
                              style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                              className="border border-gray-300 print-border p-1 font-bold bg-amber-50"
                            >
                              {mid}
                            </td>
                          </>
                        )}

                        {/* หลังกลางภาค */}
                        {collapsedSections.postMidterm ? (
                          <td className="border border-gray-300 print-border p-1 font-bold bg-slate-50 text-slate-800">
                            {post}
                          </td>
                        ) : (
                          <>
                            {columns.postMidterm.map(col => (
                              <td
                                key={col.id}
                                style={{ width: `${subColWidth}px`, minWidth: `${subColWidth}px` }}
                                className="border border-gray-300 print-border p-0"
                              >
                                <input
                                  type="number"
                                  value={student.scores[col.id] ?? ''}
                                  onChange={e => handleScoreChange(student.id, col.id, e.target.value)}
                                  className="w-full h-full text-center py-2 focus:bg-blue-100 outline-none hide-arrows font-medium"
                                />
                              </td>
                            ))}
                            <td
                              style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                              className="border border-gray-300 print-border p-1 font-bold bg-amber-50"
                            >
                              {post}
                            </td>
                          </>
                        )}

                        {/* ปลายภาค */}
                        {collapsedSections.final ? (
                          <td className="border border-gray-300 print-border p-1 font-bold bg-slate-50 text-slate-800">
                            {fin}
                          </td>
                        ) : (
                          <>
                            {columns.final.map(col => (
                              <td
                                key={col.id}
                                style={{ width: `${subColWidth}px`, minWidth: `${subColWidth}px` }}
                                className="border border-gray-300 print-border p-0"
                              >
                                <input
                                  type="number"
                                  value={student.scores[col.id] ?? ''}
                                  onChange={e => handleScoreChange(student.id, col.id, e.target.value)}
                                  className="w-full h-full text-center py-2 focus:bg-blue-100 outline-none hide-arrows font-medium"
                                />
                              </td>
                            ))}
                            <td
                              style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                              className="border border-gray-300 print-border p-1 font-bold bg-blue-50"
                            >
                              {fin}
                            </td>
                          </>
                        )}

                        {/* สรุปท้ายตาราง */}
                        <td
                          style={{ width: `${subtotalColWidth}px`, minWidth: `${subtotalColWidth}px` }}
                          className="border border-gray-300 print-border font-bold text-amber-700 bg-amber-50"
                        >
                          {tm}
                        </td>
                        <td
                          style={{ width: `${total100ColWidth}px`, minWidth: `${total100ColWidth}px` }}
                          className="border border-gray-300 print-border font-black text-green-700 bg-green-50"
                        >
                          {ts}
                        </td>
                        <td
                          style={{ width: `${gradeColWidth}px`, minWidth: `${gradeColWidth}px` }}
                          className={
                            'border border-gray-300 print-border font-black bg-slate-100 ' +
                            (g === '0' || g === '1.0' ? 'text-red-600 print:text-black' : 'text-blue-700 print:text-black')
                          }
                        >
                          {g}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Modal นำเข้ารายชื่อนักเรียนจาก SmartSchool */}
      {isSmartSchoolModalOpen && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsSmartSchoolModalOpen(false)}></div>
          <div className="relative bg-slate-900 border border-teal-500/40 rounded-3xl w-full max-w-4xl flex flex-col max-h-[90vh] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-slate-950">
              <div>
                <h2 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                  <GraduationCap size={24} /> นำเข้ารายชื่อนักเรียนจาก SmartSchool
                </h2>
                {verifiedSchoolInfo && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 font-bold">
                      <ShieldCheck size={13} /> {verifiedSchoolInfo.schoolName}
                    </span>
                    <span className="text-gray-400 font-mono">School ID: {verifiedSchoolInfo.schoolId}</span>
                  </div>
                )}
              </div>
              <button onClick={() => setIsSmartSchoolModalOpen(false)} className="text-gray-400 hover:text-white p-1.5 rounded-lg bg-white/5">
                <X size={20} />
              </button>
            </div>

            {isLoadingSmartSchool ? (
              <div className="p-16 text-center text-teal-300 flex flex-col items-center gap-3">
                <Loader2 className="w-10 h-10 animate-spin" />
                <span className="text-sm font-bold">กำลังตรวจสอบสิทธิ์สถานศึกษาและโหลดรายชื่อนักเรียน...</span>
              </div>
            ) : smartSchoolError ? (
              <div className="p-8 text-center space-y-4">
                <AlertCircle size={32} className="mx-auto text-red-400" />
                <p className="text-sm text-red-300 font-bold">{smartSchoolError}</p>
                <button onClick={() => setIsSmartSchoolModalOpen(false)} className="px-6 py-2.5 rounded-xl bg-white/10 text-sm font-bold">
                  ปิดหน้าต่าง
                </button>
              </div>
            ) : (
              <>
                <div className="p-5 bg-slate-900/80 border-b border-white/10 space-y-3 text-xs shrink-0">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-gray-400 block mb-1">ปีการศึกษา</label>
                      <select
                        value={ssYearFilter}
                        onChange={e => setSsYearFilter(e.target.value)}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-bold"
                      >
                        <option value="ALL">ทุกปีการศึกษา</option>
                        {ssAvailableYears.map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-gray-400 block mb-1">ระดับชั้น</label>
                      <select
                        value={ssGradeFilter}
                        onChange={e => {
                          const g = e.target.value;
                          setSsGradeFilter(g);
                          setSsRoomFilter(g === 'ALL' ? 'ALL' : '1');
                        }}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-bold"
                      >
                        <option value="ALL">ทุกระดับชั้น</option>
                        {ssAvailableGrades.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-gray-400 block mb-1">ห้องเรียน</label>
                      <select
                        value={ssRoomFilter}
                        onChange={e => setSsRoomFilter(e.target.value)}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white font-bold"
                      >
                        <option value="ALL">ทุกห้อง</option>
                        {ssAvailableRooms.map(r => <option key={r} value={String(r)}>ห้อง {r}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-gray-400 block mb-1">ค้นหาชื่อ / รหัสนักเรียน</label>
                      <input
                        type="text"
                        value={ssSearchFilter}
                        onChange={e => setSsSearchFilter(e.target.value)}
                        placeholder="พิมพ์คำค้นหา..."
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSsSelectedIds(ssFilteredStudents.map(s => s.id))}
                        className="text-teal-300 hover:underline font-bold"
                      >
                        เลือกทั้งหมด ({ssFilteredStudents.length} คน)
                      </button>
                      <span className="text-gray-600">|</span>
                      <button
                        type="button"
                        onClick={() => setSsSelectedIds([])}
                        className="text-gray-400 hover:underline"
                      >
                        ล้างที่เลือก
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400">รูปแบบการนำเข้า:</span>
                      <select
                        value={ssImportMode}
                        onChange={e => setSsImportMode(e.target.value as 'REPLACE' | 'APPEND')}
                        className="bg-slate-950 border border-amber-500/40 rounded-lg px-2.5 py-1 text-amber-200 font-bold"
                      >
                        <option value="REPLACE">แทนที่รายชื่อทั้งหมดในตาราง</option>
                        <option value="APPEND">เพิ่มเฉพาะคนที่ยังไม่มีในตาราง</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-[#020617] p-5">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-900 text-teal-300 border-b border-white/10 sticky top-0">
                      <tr>
                        <th className="p-2.5 w-10 text-center">เลือก</th>
                        <th className="p-2.5 w-20 text-center">ชั้น/ห้อง</th>
                        <th className="p-2.5 w-16 text-center">เลขที่</th>
                        <th className="p-2.5 w-32">เลขประจำตัว</th>
                        <th className="p-2.5">ชื่อ - นามสกุล</th>
                        <th className="p-2.5 w-24 text-center">ปีการศึกษา</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {ssFilteredStudents.map(st => {
                        const checked = ssSelectedIds.includes(st.id);
                        return (
                          <tr
                            key={st.id}
                            onClick={() =>
                              setSsSelectedIds(prev =>
                                prev.includes(st.id) ? prev.filter(id => id !== st.id) : [...prev, st.id]
                              )
                            }
                            className={`cursor-pointer transition-colors ${checked ? 'bg-teal-950/40' : 'hover:bg-white/5'}`}
                          >
                            <td className="p-2.5 text-center" onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={e => {
                                  if (e.target.checked) setSsSelectedIds(prev => [...prev, st.id]);
                                  else setSsSelectedIds(prev => prev.filter(id => id !== st.id));
                                }}
                                className="accent-teal-400 w-4 h-4"
                              />
                            </td>
                            <td className="p-2.5 text-center font-bold text-cyan-300">{st.grade_level}/{st.room_no}</td>
                            <td className="p-2.5 text-center text-gray-300">{st.seat_no}</td>
                            <td className="p-2.5 font-mono text-amber-200">{st.student_code}</td>
                            <td className="p-2.5 font-medium text-white">{st.full_name}</td>
                            <td className="p-2.5 text-center text-gray-400">{st.academic_year}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 border-t border-white/10 bg-slate-950 flex justify-between items-center shrink-0">
                  <span className="text-xs text-gray-300">
                    เลือกแล้ว <strong className="text-[#98FB98]">{ssFilteredStudents.filter(s => ssSelectedIds.includes(s.id)).length}</strong> คน
                  </span>
                  <div className="flex gap-3">
                    <button onClick={() => setIsSmartSchoolModalOpen(false)} className="px-5 py-2 rounded-xl bg-white/5 text-sm font-bold text-gray-300">
                      ยกเลิก
                    </button>
                    <button onClick={handleConfirmSmartSchoolImport} className="px-6 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold flex items-center gap-2">
                      <CheckCircle2 size={18} /> ยืนยันนำเข้ารายชื่อ
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal จัดการพิมพ์ PDF */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsPrintModalOpen(false)}></div>
          <div className="relative bg-slate-900 border border-white/15 rounded-3xl p-8 max-w-sm w-full shadow-2xl text-center">
            <Printer size={40} className="mx-auto text-amber-400 mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">ตั้งค่าการพิมพ์ ปพ.5</h2>
            <p className="text-sm text-gray-400 mb-6">เลือกรูปแบบหน้ากระดาษเพื่อบันทึกเป็น PDF</p>
            <div className="space-y-3">
              <button onClick={() => { setIsPrintModalOpen(false); setPrintMode('portrait'); }} className="w-full py-3.5 bg-white/5 hover:bg-white/10 border border-white/15 text-white font-bold rounded-xl flex items-center justify-center gap-2">
                <FileText size={18} /> A4 แนวตั้ง (ย่อพอดีหน้า)
              </button>
              <button onClick={() => { setIsPrintModalOpen(false); setPrintMode('landscape'); }} className="w-full py-3.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 font-bold rounded-xl flex items-center justify-center gap-2">
                <FileText size={18} className="rotate-90" /> A4 แนวนอน (ตารางกว้าง)
              </button>
            </div>
            <button onClick={() => setIsPrintModalOpen(false)} className="mt-5 w-full py-2 text-gray-400 hover:text-white text-sm font-bold">
              ยกเลิก
            </button>
          </div>
        </div>
      )}

      {/* Slide-over Drawer: คู่มือการใช้งานแบบละเอียด */}
      {isManualOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end no-print">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsManualOpen(false)}></div>
          <div className="relative w-full max-w-lg bg-[#0B1528] h-full border-l border-teal-500/40 shadow-2xl flex flex-col">
            <div className="p-5 border-b border-white/10 flex justify-between items-center bg-[#002B49]">
              <h2 className="text-lg font-bold text-[#98FB98] flex items-center gap-2">
                <BookOpen size={20} /> คู่มือการใช้งาน ปพ.5 (ส่วนที่ 1)
              </h2>
              <button onClick={() => setIsManualOpen(false)} className="text-gray-300 hover:text-white bg-white/10 p-2 rounded-full">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 text-xs text-gray-200 space-y-2.5">
              {/* 1. สถานะผู้ใช้งาน */}
              <div className="border border-teal-500/30 rounded-xl overflow-hidden">
                <button onClick={() => setActiveAccordion(activeAccordion === 'identity' ? null : 'identity')} className="w-full p-3.5 text-left bg-teal-950/50 hover:bg-teal-900/50 flex justify-between items-center font-bold text-[#98FB98]">
                  <span>1. สถานะผู้ใช้งาน (สมาชิกโรงเรียน vs ผู้ใช้อิสระ)</span>
                  <ChevronDown size={16} className={`transition-transform ${activeAccordion === 'identity' ? 'rotate-180' : ''}`} />
                </button>
                {activeAccordion === 'identity' && (
                  <div className="p-3.5 bg-slate-950/70 text-gray-300 leading-relaxed space-y-1.5 border-t border-white/5">
                    <p>• <strong>สมาชิกสถานศึกษา SmartSchool:</strong> แสดงโลโก้ SmartSchool พร้อมชื่อครูและชื่อโรงเรียนที่สังกัด สามารถดึงรายชื่อนักเรียนจากฐานข้อมูลโรงเรียนได้ทันที</p>
                    <p>• <strong>สมาชิกผู้ใช้อิสระ:</strong> แสดงโลโก้ SmartExam พร้อมชื่อ/อีเมล และระบุว่า &quot;ไม่ระบุโรงเรียน (ใช้งานอิสระ)&quot; แต่ครูยังสามารถพิมพ์ชื่อโรงเรียนลงในช่องหน้าปก ปพ.5 เพื่อสั่งพิมพ์เอกสารได้ครบถ้วน</p>
                  </div>
                )}
              </div>

              {/* 2. การปรับความกว้างคอลัมน์ 3 กลุ่ม */}
              <div className="border border-white/15 rounded-xl overflow-hidden">
                <button onClick={() => setActiveAccordion(activeAccordion === 'colwidth' ? null : 'colwidth')} className="w-full p-3.5 text-left bg-slate-900/80 hover:bg-slate-800 flex justify-between items-center font-bold text-white">
                  <span>2. การปรับขนาดความกว้างคอลัมน์ 3 กลุ่ม (ปุ่ม - / +)</span>
                  <ChevronDown size={16} className={`transition-transform ${activeAccordion === 'colwidth' ? 'rotate-180' : ''}`} />
                </button>
                {activeAccordion === 'colwidth' && (
                  <div className="p-3.5 bg-slate-950/70 text-gray-300 leading-relaxed space-y-1.5 border-t border-white/5">
                    <p>• <strong className="text-sky-300">กลุ่มสีฟ้า (คะแนนย่อยรายจุดประสงค์):</strong> กดปุ่ม - / + ที่ช่องใดก็ได้ จะปรับความกว้างของช่องคะแนนย่อยทุกช่องพร้อมกัน</p>
                    <p>• <strong className="text-amber-300">กลุ่มสีอำพัน (คะแนนรวมแต่ละช่วงและระหว่างภาค):</strong> กดปุ่ม - / + ที่ช่องรวมใดก็ได้ จะปรับความกว้างของช่องรวมย่อยทุกช่องพร้อมกัน</p>
                    <p>• <strong className="text-gray-200">กลุ่มปรับอิสระ:</strong> คอลัมน์ เลขที่, เลขประจำตัว, ชื่อ-สกุล, คะแนนทั้งหมด (100) และ เกรด สามารถกด - / + ปรับขนาดแยกอิสระแต่ละคอลัมน์ได้</p>
                  </div>
                )}
              </div>

              {/* 3. การพับซ่อนกลุ่มคะแนน */}
              <div className="border border-white/15 rounded-xl overflow-hidden">
                <button onClick={() => setActiveAccordion(activeAccordion === 'collapse' ? null : 'collapse')} className="w-full p-3.5 text-left bg-slate-900/80 hover:bg-slate-800 flex justify-between items-center font-bold text-white">
                  <span>3. การพับซ่อนกลุ่มคะแนน และการแสดงทั้งหมด</span>
                  <ChevronDown size={16} className={`transition-transform ${activeAccordion === 'collapse' ? 'rotate-180' : ''}`} />
                </button>
                {activeAccordion === 'collapse' && (
                  <div className="p-3.5 bg-slate-950/70 text-gray-300 leading-relaxed space-y-1.5 border-t border-white/5">
                    <p>• กดปุ่มรูปตาปิดบนหัวกลุ่มคะแนน (ก่อนกลางภาค, กลางภาค, หลังกลางภาค, ปลายภาค) หรือแถบควบคุมเหนือตาราง เพื่อยุบช่องย่อยให้เหลือเฉพาะยอดรวมของกลุ่มนั้น</p>
                    <p>• กดปุ่มสีเหลือง <strong>&quot;แสดงทั้งหมด&quot;</strong> เพื่อกางทุกกลุ่มคะแนนกลับมาพร้อมกัน</p>
                  </div>
                )}
              </div>

              {/* 4. จุดกลมสีส้ม/แดง และรหัสเข้าสอบ */}
              <div className="border border-white/15 rounded-xl overflow-hidden">
                <button onClick={() => setActiveAccordion(activeAccordion === 'token' ? null : 'token')} className="w-full p-3.5 text-left bg-slate-900/80 hover:bg-slate-800 flex justify-between items-center font-bold text-white">
                  <span>4. จุดกลมสีส้ม/แดงท้ายชื่อนักเรียน & รหัสเข้าสอบ</span>
                  <ChevronDown size={16} className={`transition-transform ${activeAccordion === 'token' ? 'rotate-180' : ''}`} />
                </button>
                {activeAccordion === 'token' && (
                  <div className="p-3.5 bg-slate-950/70 text-gray-300 leading-relaxed space-y-1.5 border-t border-white/5">
                    <p>• <strong className="text-red-400">จุดกลมสีส้ม/แดงท้ายชื่อ:</strong> แจ้งเตือนว่านักเรียนคนนั้นยังไม่มีรหัสเข้าสอบรายบุคคล (Token)</p>
                    <p>• กดปุ่ม <strong>&quot;จัดการรหัสเข้าสอบ&quot;</strong> แล้วกดสุ่มรหัส 4 หลักให้นักเรียนทุกคน จุดสีแดงจะหายไป และสามารถพิมพ์ใบแจกรหัสให้นักเรียนเข้าห้องสอบได้ทันที</p>
                  </div>
                )}
              </div>

              {/* 5. การสลับไป ปพ.5 ส่วนที่ 2 */}
              <div className="border border-white/15 rounded-xl overflow-hidden">
                <button onClick={() => setActiveAccordion(activeAccordion === 'part2' ? null : 'part2')} className="w-full p-3.5 text-left bg-slate-900/80 hover:bg-slate-800 flex justify-between items-center font-bold text-white">
                  <span>5. การสลับไป ปพ.5 ส่วนที่ 2 & การส่งออก SGS</span>
                  <ChevronDown size={16} className={`transition-transform ${activeAccordion === 'part2' ? 'rotate-180' : ''}`} />
                </button>
                {activeAccordion === 'part2' && (
                  <div className="p-3.5 bg-slate-950/70 text-gray-300 leading-relaxed space-y-1.5 border-t border-white/5">
                    <p>• เมื่อเปิดเล่ม ปพ.5 ด้วยรหัสผ่านแล้ว สามารถกดปุ่ม <strong>&quot;ประเมิน ปพ.5 (ส่วนที่ 2)&quot;</strong> ด้านบนเพื่อสลับไปประเมินสมรรถนะ อ่านคิดเขียน และคุณลักษณะฯ ของวิชานั้นได้ทันทีโดยไม่ต้องกรอกรหัสซ้ำ</p>
                    <p>• กด <strong>&quot;Export SGS&quot;</strong> เพื่อดาวน์โหลดไฟล์ Excel สรุปคะแนน เกรด และผลการประเมินทั้ง 2 ส่วนพร้อมนำเข้าระบบ SGS</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal จัดการรหัสเข้าสอบ (Tokens) */}
      {isTokenModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsTokenModalOpen(false)}></div>
          <div className="relative bg-slate-900 border border-white/15 rounded-3xl w-full max-w-3xl flex flex-col max-h-[90vh] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-slate-950">
              <h2 className="text-xl font-bold text-amber-300 flex items-center gap-2">
                <Key size={22} /> ระบบสร้างรหัสผ่านเข้าสอบรายบุคคล (Tokens)
              </h2>
              <button onClick={() => setIsTokenModalOpen(false)} className="text-gray-400 hover:text-white">
                <X size={24} />
              </button>
            </div>
            <div className="p-5 shrink-0 bg-slate-900/50 border-b border-white/10 flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="text-sm text-gray-200">ใช้คู่กับ <b>&quot;เลขประจำตัว&quot;</b> เพื่อให้นักเรียนล็อกอินเข้าทำข้อสอบออนไลน์</p>
                <p className="text-xs text-amber-300 mt-0.5">* เมื่อสร้างรหัสแล้ว จุดสีส้ม/แดงท้ายชื่อนักเรียนจะหายไปโดยอัตโนมัติ</p>
              </div>
              <button onClick={generateRandomTokens} className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl flex items-center gap-2 shadow-lg">
                <Dices size={18} /> สุ่มรหัสให้ทุกคน (4 หลัก)
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#020617] p-6">
              {students.length === 0 ? (
                <div className="text-center text-gray-500 py-10">ยังไม่มีรายชื่อนักเรียนในสมุด ปพ.5</div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-gray-400 bg-slate-900 border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4 w-16 text-center">เลขที่</th>
                      <th className="py-3 px-4 w-32">รหัสประจำตัว</th>
                      <th className="py-3 px-4">ชื่อ - นามสกุล</th>
                      <th className="py-3 px-4 w-48 text-center bg-amber-500/10 text-amber-300">รหัสเข้าสอบ (Token)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((std, idx) => (
                      <tr key={std.id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="py-3 px-4 text-center text-gray-500">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono text-gray-300">{std.studentId}</td>
                        <td className="py-3 px-4">{std.name}</td>
                        <td className="py-2 px-4 text-center">
                          <input
                            type="text"
                            maxLength={4}
                            value={std.examToken || ''}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setStudents(prev => prev.map(s => (s.id === std.id ? { ...s, examToken: val } : s)));
                            }}
                            placeholder="----"
                            className="w-24 bg-slate-950 border border-amber-500/40 rounded-lg py-1.5 text-center text-amber-300 font-black tracking-[0.2em] focus:outline-none uppercase"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="p-4 border-t border-white/10 bg-slate-950 flex justify-end gap-3 shrink-0">
              <button onClick={() => window.print()} className="px-5 py-2.5 rounded-xl text-gray-300 hover:bg-white/5 font-bold border border-white/10">
                พิมพ์ใบแจกรหัส
              </button>
              <button onClick={() => { setIsTokenModalOpen(false); handleSaveToDatabase(); }} className="px-7 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold flex items-center gap-2">
                <Save size={18} /> บันทึกรหัสทั้งหมด
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal วางข้อมูลจาก Excel */}
      {isPasteModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-black/80" onClick={() => setIsPasteModalOpen(false)}></div>
          <div className="relative w-full max-w-2xl bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-sky-400 mb-4 flex items-center gap-2">
              <ClipboardPaste /> วางรายชื่อนักเรียนจาก Excel
            </h2>
            <textarea
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              placeholder="ลากคลุม 3 คอลัมน์ (เลขที่, รหัส, ชื่อ) จาก Excel แล้วกด Ctrl+V ที่นี่..."
              className="w-full h-64 bg-slate-950 p-4 text-white font-mono text-sm resize-none mb-4 rounded-xl border border-white/10"
            />
            <div className="flex gap-3">
              <button onClick={() => setIsPasteModalOpen(false)} className="flex-1 py-3 bg-white/5 rounded-xl font-bold">
                ยกเลิก
              </button>
              <button onClick={handleProcessPaste} className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 font-bold rounded-xl">
                ตกลง นำเข้าข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal ดึงคะแนนสอบออนไลน์ */}
      {importModal.isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 no-print">
          <div className="absolute inset-0 bg-black/80" onClick={() => setImportModal({ ...importModal, isOpen: false })}></div>
          <div className="relative bg-slate-900 border border-white/15 rounded-3xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-slate-950">
              <h2 className="text-xl font-bold text-cyan-400">
                <CloudDownload className="inline mr-2" /> ดึงคะแนนสอบเข้า ปพ.5
              </h2>
              <button onClick={() => setImportModal({ ...importModal, isOpen: false })} className="text-gray-400 hover:text-white">
                <X />
              </button>
            </div>
            <div className="p-6 shrink-0 bg-slate-900/50">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="col-span-2">
                  <label className="text-xs text-gray-400">เลือกชุดข้อสอบ (มี {importExams.length} ชุด)</label>
                  <select
                    value={selectedExamId}
                    onChange={e => setSelectedExamId(e.target.value)}
                    className="w-full bg-slate-950 rounded-xl px-4 py-2 mt-1 text-sm outline-none border border-white/10"
                  >
                    <option value="">-- เลือก --</option>
                    {importExams.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} (เต็ม {ex.total_score})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-400">ช่องปลายทาง</label>
                  <div className="bg-slate-950 rounded-xl px-4 py-2 mt-1 text-sm text-gray-300 truncate">
                    จุดประสงค์ {importModal.colName}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-gray-400">คะแนนเต็ม</label>
                  <div className="bg-cyan-500/10 rounded-xl px-4 py-2 mt-1 text-sm text-cyan-300 font-bold text-center">
                    ({importModal.maxScore})
                  </div>
                </div>
              </div>
              <button
                onClick={handleGeneratePreview}
                disabled={isCalculating || !selectedExamId}
                className="w-full mt-4 bg-blue-600 hover:bg-blue-500 font-bold py-2.5 rounded-xl disabled:opacity-50"
              >
                {isCalculating ? <Loader2 className="inline animate-spin mr-2" size={18} /> : <Calculator className="inline mr-2" size={18} />}
                จำลองการแปลงคะแนน
              </button>
            </div>
            <div className="flex-1 overflow-auto p-6 bg-[#020617]">
              {previewData.length > 0 ? (
                <table className="w-full text-sm text-center">
                  <thead className="text-xs text-gray-400 bg-slate-900 border-b border-white/10">
                    <tr>
                      <th className="py-2">รหัส</th>
                      <th className="py-2">ชื่อ</th>
                      <th className="py-2">ดิบ (สอบ)</th>
                      <th className="py-2 text-cyan-300 bg-cyan-500/10">สุทธิ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((s, i) => (
                      <tr key={i} className="border-b border-white/5">
                        <td className="py-2 text-gray-400">{s.studentId}</td>
                        <td className="py-2">{s.name}</td>
                        <td className="py-2">{s.isAbsent ? '-' : s.rawScore}</td>
                        <td className="py-2 text-cyan-300 font-bold bg-cyan-500/5">{s.isAbsent ? '-' : s.finalScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center text-gray-500 mt-10">กรุณากดปุ่ม &quot;จำลองการแปลงคะแนน&quot;</div>
              )}
            </div>
            <div className="p-4 bg-slate-950 flex justify-end gap-3 shrink-0">
              <button onClick={() => setImportModal({ ...importModal, isOpen: false })} className="px-6 py-2.5 rounded-xl text-gray-400 hover:bg-white/5">
                ยกเลิก
              </button>
              <button onClick={handleConfirmImport} disabled={previewData.length === 0} className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold disabled:opacity-50">
                โอนคะแนนลงตาราง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GradebookApp() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">กำลังโหลดระบบสมุดบันทึก ปพ.5...</div>}>
      <GradebookContent />
    </Suspense>
  );
}