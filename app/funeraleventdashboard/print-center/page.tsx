'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import { PrintPageShell, type FooterVariant } from '@/components/print/PrintBrandFooter';
import {
  SCRIPT_A4_STORAGE_KEY,
  DEFAULT_SCRIPT_A4_SETTINGS,
  McScriptEmbeddedSheet,
  McScriptCueSheetEmbeddedSheet,
  DonationsReportEmbeddedSheet,
  CeremonyDocsPrintSheet,
  InvitationCardPrintSheet,
  type PrintAgendaItem,
  type PrintEventSummary,
  type ScriptA4Settings,
} from '@/components/print/sheets/EmbeddedDocumentSheets';
import ScriptA4InspectorPanel from '@/components/print/ScriptA4InspectorPanel';
import {
  PacketCoverSheet,
  CoHostPrintSheet,
  MonksPrintSheet,
  WreathsPrintSheet,
  PangsukulPrintSheet,
  IncenseChairsPrintSheet,
  PerformancePrintSheet,
  resolvePangsukulLayout,
  type PrintAssignment,
  type PrintSession,
  type ThumbSize,
  type WreathLayout,
  type PresidingSourceMode,
} from '@/components/print/sheets/FuneralRolePrintSheets';
import type { PairingConfig } from '@/lib/pangsukulPairing';
import {
  ArrowLeft,
  Printer,
  Layers,
  Users,
  Sparkles,
  Flower2,
  Gift,
  FileText,
  Music,
  Flame,
  BookOpen,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  ExternalLink,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  Loader2,
  Search,
  Calendar,
  Monitor,
  FileStack,
  AlertCircle,
  X,
  RotateCcw,
} from 'lucide-react';

type ExtendedPairingConfig = PairingConfig & {
  hasPresidingSet?: boolean;
  skipPresidingMonk?: boolean;
};

type DocId =
  | 'co_host_group'
  | 'monk_chanting'
  | 'wreath_giver'
  | 'pangsukul_paired'
  | 'incense_chairs'
  | 'performance_group'
  | 'donations_report'
  | 'mc_script'
  | 'mc_script_cuesheet'
  | 'ceremony_docs'
  | 'invitation_card';

type PresidingDisplayMode = 'auto' | 'include' | 'none';

interface DocMeta {
  id: DocId;
  label: string;
  shortLabel: string;
  category: 'รายชื่อพิธี' | 'ดึงจากหน้าอื่น' | 'เอกสารงาน';
  defaultOrientation: 'portrait' | 'landscape';
  icon: any;
  accentColor: string;
  sourcePath?: (eventId: string) => string;
  isSyncedFromPage?: boolean;
}

const BRAND_LOGO_SRC = '/niivaasmartevent_logo.png';

const DOC_REGISTRY: DocMeta[] = [
  {
    id: 'co_host_group',
    label: 'คณะเจ้าภาพสวดพระอภิธรรมรายวัน',
    shortLabel: 'เจ้าภาพสวดอภิธรรม',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'portrait',
    icon: Users,
    accentColor: 'text-emerald-300',
  },
  {
    id: 'monk_chanting',
    label: 'รายชื่อพระสงฆ์ (สวด / บังสุกุล)',
    shortLabel: 'รายชื่อพระสงฆ์',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'portrait',
    icon: Sparkles,
    accentColor: 'text-amber-300',
  },
  {
    id: 'wreath_giver',
    label: 'แขกวางพวงหรีดพร้อมภาพ Thumbnail',
    shortLabel: 'ทะเบียนพวงหรีด',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'portrait',
    icon: Flower2,
    accentColor: 'text-sky-300',
  },
  {
    id: 'pangsukul_paired',
    label: 'แขกคู่ขนานพระสงฆ์ ทอดผ้าบังสุกุล',
    shortLabel: 'ทอดผ้าบังสุกุล (คู่ขนาน)',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'landscape',
    icon: Layers,
    accentColor: 'text-cyan-300',
  },
  {
    id: 'incense_chairs',
    label: 'ประธานจุดธูปเทียนและประธานพิธี',
    shortLabel: 'ประธานจุดธูป / พิธี',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'portrait',
    icon: Flame,
    accentColor: 'text-amber-200',
  },
  {
    id: 'performance_group',
    label: 'ชุดการแสดงก่อนทอดผ้าบังสุกุล',
    shortLabel: 'ชุดการแสดง',
    category: 'รายชื่อพิธี',
    defaultOrientation: 'portrait',
    icon: Music,
    accentColor: 'text-teal-300',
  },
  {
    id: 'mc_script',
    label: 'สคริปต์พิธีกร A4 (รูปแบบการ์ด / หน้า print)',
    shortLabel: 'สคริปต์ A4 (การ์ด)',
    category: 'ดึงจากหน้าอื่น',
    defaultOrientation: 'portrait',
    icon: FileText,
    accentColor: 'text-cyan-300',
    isSyncedFromPage: true,
    sourcePath: (id) => `/officialeventdashboard/script-builder/print?event_id=${encodeURIComponent(id)}`,
  },
  {
    id: 'mc_script_cuesheet',
    label: 'สคริปต์พิธีกร A4 (ต้นฉบับ Sarabun / script-builder)',
    shortLabel: 'สคริปต์ A4 (ต้นฉบับ)',
    category: 'ดึงจากหน้าอื่น',
    defaultOrientation: 'portrait',
    icon: FileText,
    accentColor: 'text-amber-300',
    isSyncedFromPage: true,
    sourcePath: (id) => `/officialeventdashboard/script-builder?event_id=${encodeURIComponent(id)}`,
  },
  {
    id: 'donations_report',
    label: 'สรุปหน่วยงานรับมอบทุนและสิ่งของ',
    shortLabel: 'รายงานมอบทุน/สิ่งของ',
    category: 'ดึงจากหน้าอื่น',
    defaultOrientation: 'portrait',
    icon: Gift,
    accentColor: 'text-teal-300',
    isSyncedFromPage: true,
    sourcePath: (id) => `/funeraleventdashboard/donations-report?event_id=${encodeURIComponent(id)}`,
  },
  {
    id: 'ceremony_docs',
    label: 'ประวัติผู้วายชนม์ / สำนึกฯ / บทอาลัย',
    shortLabel: 'เอกสารอ่านประกอบพิธี',
    category: 'เอกสารงาน',
    defaultOrientation: 'portrait',
    icon: BookOpen,
    accentColor: 'text-slate-200',
  },
  {
    id: 'invitation_card',
    label: 'สำเนาภาพการ์ดเชิญจริง (ปก + ใน)',
    shortLabel: 'ภาพการ์ดเชิญจริง',
    category: 'เอกสารงาน',
    defaultOrientation: 'portrait',
    icon: ImageIcon,
    accentColor: 'text-amber-300',
  },
];

// รองรับพารามิเตอร์ ?doc=... จากหน้า roles
function normalizeDocParam(raw: string | null): DocId {
  if (!raw) return 'co_host_group';
  if (raw === 'pangsukul') return 'pangsukul_paired';
  if (raw === 'donation_recipient') return 'donations_report';
  if (['incense_buddha', 'incense_dhamma', 'incense_deceased', 'cremation_chair'].includes(raw)) {
    return 'incense_chairs';
  }
  const hit = DOC_REGISTRY.find((d) => d.id === raw);
  return hit ? hit.id : 'co_host_group';
}

function getCeremonyLabel(ceremonyType?: string): string | undefined {
  switch (ceremonyType) {
    case 'watering':
      return 'พิธีรดน้ำศพ';
    case 'chanting':
      return 'พิธีบำเพ็ญกุศล';
    case 'cremation':
      return 'พิธีฌาปนกิจ';
    case 'merit_making':
      return 'พิธีทำบุญภาคเช้า';
    default:
      return undefined;
  }
}

interface PrintCenterPrefs {
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  fontSizePx: number;
  thumbSize: ThumbSize;
  wreathLayout: WreathLayout;
  showLogo: boolean;
  showImages: boolean;
  showNotes: boolean;
  showCheckboxes: boolean;
  showSignatures: boolean;
  showCashInDonation: boolean;
  inkSaver: boolean;
  footerVariant: FooterVariant;
  includeCoverPage: boolean;
  onlyRevealed: boolean;
}

const PREFS_KEY = 'niivaa_print_center_prefs_v1';

const DEFAULT_PREFS: PrintCenterPrefs = {
  orientation: 'portrait',
  marginMm: 10,
  fontSizePx: 12,
  thumbSize: 'md',
  wreathLayout: 'table',
  showLogo: true,
  showImages: true,
  showNotes: true,
  showCheckboxes: true,
  showSignatures: true,
  showCashInDonation: true,
  inkSaver: false,
  footerVariant: 'text',
  includeCoverPage: true,
  onlyRevealed: false,
};

function PrintCenterContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id') || '';
  const initialDoc = normalizeDocParam(searchParams.get('doc'));
  const initialSession = searchParams.get('session_id') || 'all';

  const previewRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [eventData, setEventData] = useState<PrintEventSummary | null>(null);
  const [sessions, setSessions] = useState<PrintSession[]>([]);
  const [assignments, setAssignments] = useState<PrintAssignment[]>([]);
  const [cues, setCues] = useState<PrintAgendaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ค่าปรับแต่งเดิมของหน้า script-builder/print (ซิงก์ร่วมกันผ่าน localStorage)
  const [scriptSettings, setScriptSettings] = useState<ScriptA4Settings>(DEFAULT_SCRIPT_A4_SETTINGS);
  const [scriptHydrated, setScriptHydrated] = useState(false);

  // โหมดการทำงาน: 'single' (ดูทีละเอกสาร) | 'packet' (พิมพ์รวมเป็นชุด) | 'portal' (เปิดหน้าอื่นผ่าน iframe)
  const [viewMode, setViewMode] = useState<'single' | 'packet' | 'portal'>('single');
  const [activeDoc, setActiveDoc] = useState<DocId>(initialDoc);
  const [packetOrder, setPacketOrder] = useState<DocId[]>([
    'co_host_group',
    'monk_chanting',
    'wreath_giver',
    'pangsukul_paired',
    'mc_script',
  ]);
  const [sessionFilter, setSessionFilter] = useState<string>(initialSession);
  const [searchDoc, setSearchDoc] = useState('');
  const [customHeading, setCustomHeading] = useState('');
  const [zoomPct, setZoomPct] = useState<number>(85);
  const [showLeftDrawer, setShowLeftDrawer] = useState(false);
  const [showRightDrawer, setShowRightDrawer] = useState(false);

  // ตั้งค่าทับเฉพาะหน้าพิมพ์สำหรับพิธีทอดผ้าบังสุกุล (auto = ซิงก์ตรงจากค่าที่บันทึกไว้ใน MC Live)
  const [presidingMode, setPresidingMode] = useState<PresidingDisplayMode>('auto');
  const [presidingSource, setPresidingSource] = useState<PresidingSourceMode>('auto');
  const [skipPresidingOverride, setSkipPresidingOverride] = useState<boolean | null>(null);
  const [ignoreLeadingOneWithoutChair, setIgnoreLeadingOneWithoutChair] = useState(true);
// ค่าเริ่มต้น: ดึงข้อมูลคู่ขนานจาก "พิธีฌาปนกิจ" เสมอ (แม้เปิดลิงก์มาจากรอบสวดพระอภิธรรมคืนอื่น)
  const [pangsukulSessionMode, setPangsukulSessionMode] = useState<string>('auto_cremation');
  // External Portal URL สำหรับหน้าพรีวิวอื่นในอนาคต
  const [portalUrl, setPortalUrl] = useState<string>('');
  const [portalInputUrl, setPortalInputUrl] = useState<string>('');

  const [prefs, setPrefs] = useState<PrintCenterPrefs>(DEFAULT_PREFS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  // นับความพร้อมของภาพก่อนสั่งพิมพ์
  const [imgStats, setImgStats] = useState<{ total: number; ready: number }>({ total: 0, ready: 0 });

  const loadLocalSettings = useCallback(() => {
    try {
      const savedScript = window.localStorage.getItem(SCRIPT_A4_STORAGE_KEY);
      if (savedScript) {
        const parsed = JSON.parse(savedScript);
        if (parsed && typeof parsed === 'object') {
          setScriptSettings({ ...DEFAULT_SCRIPT_A4_SETTINGS, ...parsed });
        }
      }
      const savedPrefs = window.localStorage.getItem(PREFS_KEY);
      if (savedPrefs) {
        const parsed = JSON.parse(savedPrefs);
        if (parsed && typeof parsed === 'object') {
          setPrefs((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ข้ามกรณี localStorage ไม่พร้อมใช้งาน
    } finally {
      setPrefsLoaded(true);
      setScriptHydrated(true);
    }
  }, []);

  useEffect(() => {
    loadLocalSettings();
  }, [loadLocalSettings]);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ข้ามกรณีเขียน localStorage ไม่ได้
    }
  }, [prefs, prefsLoaded]);

  useEffect(() => {
    if (!scriptHydrated) return;
    try {
      window.localStorage.setItem(SCRIPT_A4_STORAGE_KEY, JSON.stringify(scriptSettings));
    } catch {
      // ข้ามกรณีเขียน localStorage ไม่ได้
    }
  }, [scriptSettings, scriptHydrated]);

  useEffect(() => {
    if (eventId && !portalUrl) {
      const defaultPortal = `/funeral-card/${encodeURIComponent(eventId)}`;
      setPortalUrl(defaultPortal);
      setPortalInputUrl(defaultPortal);
    }
  }, [eventId, portalUrl]);

  const fetchAllData = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [evtRes, sessRes, roleRes, cueRes] = await Promise.all([
        supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
        supabase
          .from('funeral_sessions')
          .select('id, event_id, ceremony_type, day_number, title, session_date, start_time')
          .eq('event_id', eventId)
          .order('session_date', { ascending: true })
          .order('start_time', { ascending: true }),
        supabase
          .from('funeral_role_assignments')
          .select(`*, event_attendees (*, global_profiles (profile_image_url))`)
          .eq('event_id', eventId)
          .order('sequence_order', { ascending: true }),
        supabase
          .from('event_agenda_items')
          .select('*')
          .eq('event_id', eventId)
          .order('sort_order', { ascending: true }),
      ]);

      if (evtRes.error) throw evtRes.error;
      if (sessRes.error) throw sessRes.error;
      if (roleRes.error) throw roleRes.error;
      if (cueRes.error) throw cueRes.error;

      setEventData(evtRes.data as PrintEventSummary | null);
      setSessions((sessRes.data as PrintSession[]) || []);
      setAssignments((roleRes.data as PrintAssignment[]) || []);
      setCues((cueRes.data as PrintAgendaItem[]) || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'ไม่สามารถโหลดข้อมูลงานเพื่อพิมพ์ได้');
    } finally {
      setIsLoading(false);
    }
  }, [eventId, supabase]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // เมื่อเปิดมาที่ ?doc=pangsukul ให้ปรับแนวกระดาษแนวนอนอัตโนมัติ
  useEffect(() => {
    if (initialDoc === 'pangsukul_paired') {
      setPrefs((p) => ({ ...p, orientation: 'landscape' }));
    }
  }, [initialDoc]);

  const resolveImage = useCallback(
    (item: PrintAssignment): string | null => {
      const raw =
        item.extra_details?.image_url ||
        item.event_attendees?.global_profiles?.profile_image_url ||
        item.event_attendees?.gift_image_url ||
        null;
      if (!raw || typeof raw !== 'string') return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
      const cleanPath = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
      return supabase.storage.from('vip-profiles').getPublicUrl(cleanPath).data?.publicUrl || null;
    },
    [supabase]
  );

  const selectedSession = useMemo(
    () => (sessionFilter !== 'all' ? sessions.find((s) => s.id === sessionFilter) || null : null),
    [sessions, sessionFilter]
  );

  // ข้อมูลที่ผ่านตัวกรองรอบพิธีและสถานะเปิดเผย
  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (sessionFilter !== 'all' && a.session_id !== sessionFilter) return false;
      if (prefs.onlyRevealed && !a.is_revealed) return false;
      return true;
    });
  }, [assignments, sessionFilter, prefs.onlyRevealed]);

  // อ่านค่าชุดคู่ขนานครบทุกฟิลด์ที่ mc-live บันทึกไว้ใน events.meta_data.pangsukul_pairing
  const pairingConfig: ExtendedPairingConfig = useMemo(() => {
    const saved = eventData?.meta_data?.pangsukul_pairing;
    if (!saved) {
      return {
        defaultSize: 4,
        setSizes: [1],
        repeatMonks: false,
        hasPresidingSet: undefined,
        skipPresidingMonk: true,
      };
    }
    return {
      defaultSize: Math.max(1, Number(saved.defaultSize) || 4),
      setSizes:
        Array.isArray(saved.setSizes) && saved.setSizes.length > 0
          ? saved.setSizes.map((n: any) => Math.max(1, Number(n) || 1))
          : [1],
      repeatMonks: Boolean(saved.repeatMonks),
      hasPresidingSet:
        typeof saved.hasPresidingSet === 'boolean' ? saved.hasPresidingSet : undefined,
      skipPresidingMonk: saved.skipPresidingMonk !== false,
    };
  }, [eventData]);

  const hasSavedPresidingFlag = typeof pairingConfig.hasPresidingSet === 'boolean';
  const effectiveSkipPresiding = skipPresidingOverride ?? (pairingConfig.skipPresidingMonk !== false);

  // ค้นหารอบพิธีฌาปนกิจประจำงาน (ปกติมีครั้งเดียวช่วงท้ายงาน)
  const cremationSession = useMemo(() => {
    if (sessions.length === 0) return null;
    // 1) รอบที่ ceremony_type === 'cremation' (ถ้ามีมากกว่า 1 ใช้รอบหลังสุด)
    const byType = sessions.filter(
      (s) => String(s.ceremony_type || '').toLowerCase() === 'cremation'
    );
    if (byType.length > 0) return byType[byType.length - 1];
    // 2) สำรองจากชื่อรอบพิธี
    const byTitle = sessions.filter((s) =>
      /(ฌาปนกิจ|พระราชทานเพลิง|ประชุมเพลิง|ทอดผ้าบังสุกุล)/.test(s.title || '')
    );
    if (byTitle.length > 0) return byTitle[byTitle.length - 1];
    // 3) สำรองจากรอบที่มีบทบาท cremation_chair
    const chairSessIds = new Set(
      assignments
        .filter((a) => a.role_type === 'cremation_chair' && a.session_id)
        .map((a) => a.session_id)
    );
    return [...sessions].reverse().find((s) => chairSessIds.has(s.id)) || null;
  }, [sessions, assignments]);

  const effectivePangsukulSession = useMemo(() => {
    if (pangsukulSessionMode === 'auto_cremation') {
      return cremationSession || selectedSession || null;
    }
    if (pangsukulSessionMode === 'follow_global') {
      return selectedSession;
    }
    return (
      sessions.find((s) => s.id === pangsukulSessionMode) ||
      cremationSession ||
      selectedSession ||
      null
    );
  }, [pangsukulSessionMode, cremationSession, selectedSession, sessions]);

  // ข้อมูลเฉพาะใบทอดผ้าบังสุกุล (แยกจาก sessionFilter ของเอกสารคืนสวด)
  const pangsukulAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (effectivePangsukulSession && a.session_id !== effectivePangsukulSession.id) {
        return false;
      }
      if (
        pangsukulSessionMode === 'auto_cremation' &&
        !effectivePangsukulSession &&
        sessionFilter !== 'all' &&
        a.session_id !== sessionFilter
      ) {
        return false;
      }
      if (prefs.onlyRevealed && !a.is_revealed) return false;
      return true;
    });
  }, [assignments, effectivePangsukulSession, pangsukulSessionMode, sessionFilter, prefs.onlyRevealed]);

  const hasCremationChairInView = useMemo(
    () => pangsukulAssignments.some((a) => a.role_type === 'cremation_chair'),
    [pangsukulAssignments]
  );
  const hasCremationSession = Boolean(cremationSession);

  // ลำดับความสำคัญตรงกับ mc-live: Override ใน Print Inspector -> ค่าที่บันทึกใน mc-live -> รอบพิธีคู่ขนาน
  const effectiveHasPresiding = useMemo(() => {
    if (presidingMode === 'include') return true;
    if (presidingMode === 'none') return false;
    if (typeof pairingConfig.hasPresidingSet === 'boolean') {
      return pairingConfig.hasPresidingSet;
    }
    if (hasCremationChairInView) return true;
    if (effectivePangsukulSession) {
      return effectivePangsukulSession.ceremony_type === 'cremation';
    }
    return hasCremationSession;
  }, [
    presidingMode,
    pairingConfig.hasPresidingSet,
    hasCremationChairInView,
    effectivePangsukulSession,
    hasCremationSession,
  ]);

  const hasPangsukulOverride =
    pangsukulSessionMode !== 'auto_cremation' ||
    presidingMode !== 'auto' ||
    presidingSource !== 'auto' ||
    skipPresidingOverride !== null;

  const hiddenChairCount = useMemo(() => {
    if (!prefs.onlyRevealed || !effectiveHasPresiding) return 0;
    return assignments.filter(
      (a) =>
        a.role_type === 'cremation_chair' &&
        (!effectivePangsukulSession || a.session_id === effectivePangsukulSession.id) &&
        !a.is_revealed
    ).length;
  }, [prefs.onlyRevealed, effectiveHasPresiding, assignments, effectivePangsukulSession]);

  const hiddenPangsukulCount = useMemo(() => {
    if (!prefs.onlyRevealed) return 0;
    return assignments.filter(
      (a) =>
        a.role_type === 'pangsukul' &&
        (!effectivePangsukulSession || a.session_id === effectivePangsukulSession.id) &&
        !a.is_revealed
    ).length;
  }, [prefs.onlyRevealed, assignments, effectivePangsukulSession]);

  // คำนวณสรุปคู่ขนานด้วยฟังก์ชันกลางเดียวกับใบพิมพ์ เพื่อให้ตัวเลขแถบซ้าย ใบปะหน้า และตารางตรงกัน
  const pangsukulPreviewLayout = useMemo(
    () =>
      resolvePangsukulLayout({
        assignments: pangsukulAssignments,
        pairingConfig,
        hasPresidingSet: effectiveHasPresiding,
        presidingSource,
        skipPresidingMonk: effectiveSkipPresiding,
        ignoreLeadingOneWithoutChair,
      }),
    [
      pangsukulAssignments,
      pairingConfig,
      effectiveHasPresiding,
      presidingSource,
      effectiveSkipPresiding,
      ignoreLeadingOneWithoutChair,
    ]
  );

  // นับจำนวนรายการต่อเอกสาร
  const getDocCountText = useCallback(
    (docId: DocId): string => {
      switch (docId) {
        case 'co_host_group':
          return `${filteredAssignments.filter((a) => a.role_type === 'co_host_group').length} คน`;
        case 'monk_chanting':
          return `${filteredAssignments.filter((a) => a.role_type === 'monk_chanting').length} รูป`;
        case 'wreath_giver':
          return `${filteredAssignments.filter((a) => a.role_type === 'wreath_giver').length} พวง`;
        case 'pangsukul_paired': {
          const { chairItem, sets, totalPairs } = pangsukulPreviewLayout;
          if (!chairItem) {
            return sets.length > 0 ? `${sets.length} ชุด (${totalPairs} คู่)` : '0 คู่';
          }
          return sets.length > 0
            ? `ชุดประธาน + ${sets.length} ชุด (${totalPairs} คู่)`
            : 'ชุดประธาน 1 คู่';
        }
        case 'incense_chairs':
          return `${
            filteredAssignments.filter((a) =>
              ['incense_buddha', 'incense_dhamma', 'incense_deceased', 'cremation_chair'].includes(
                a.role_type
              )
            ).length
          } รายการ`;
        case 'performance_group':
          return `${filteredAssignments.filter((a) => a.role_type === 'performance_group').length} ชุด`;
        case 'donations_report':
          return `${filteredAssignments.filter((a) => a.role_type === 'donation_recipient').length} แห่ง`;
        case 'mc_script':
        case 'mc_script_cuesheet':
          return `${cues.length} ช่วง`;
        case 'ceremony_docs': {
          const docs = eventData?.meta_data?.documents || {};
          const count = [
            docs.bio || eventData?.meta_data?.short_bio,
            docs.royal_grace,
            docs.eulogy,
          ].filter((s) => s && String(s).trim() !== '').length;
          return `${count} บท`;
        }
        case 'invitation_card': {
          const m = eventData?.meta_data || {};
          return `${(m.card_front_url ? 1 : 0) + (m.card_inside_url ? 1 : 0)} ภาพ`;
        }
      }
    },
    [filteredAssignments, cues.length, eventData, pangsukulPreviewLayout]
  );

  // ตรวจจับสถานะโหลดภาพในแผ่นพรีวิวทั้งหมด (กันพิมพ์รูปหน้าล่างไม่ขึ้น)
  const recomputeImageStats = useCallback(() => {
    const root = previewRef.current;
    if (!root) {
      setImgStats({ total: 0, ready: 0 });
      return;
    }
    const imgs = Array.from(root.querySelectorAll('img'));
    const ready = imgs.filter((im) => im.complete).length;
    setImgStats({ total: imgs.length, ready });
  }, []);

  useEffect(() => {
    const id = window.setTimeout(recomputeImageStats, 120);
    return () => window.clearTimeout(id);
  }, [
    viewMode,
    activeDoc,
    packetOrder,
    filteredAssignments,
    prefs.showLogo,
    prefs.showImages,
    prefs.wreathLayout,
    recomputeImageStats,
  ]);

  // Preset ด่วนตามผู้ใช้
  const applyPreset = (preset: 'host' | 'stage' | 'ink') => {
    if (preset === 'host') {
      setPrefs((p) => ({
        ...p,
        showLogo: true,
        showImages: true,
        showNotes: false,
        showCheckboxes: false,
        showSignatures: true,
        inkSaver: false,
        footerVariant: 'bar',
        wreathLayout: 'grid2',
      }));
    } else if (preset === 'stage') {
      setPrefs((p) => ({
        ...p,
        showLogo: true,
        showImages: true,
        showNotes: true,
        showCheckboxes: true,
        showSignatures: true,
        inkSaver: false,
        footerVariant: 'text',
        wreathLayout: 'table',
      }));
    } else {
      setPrefs((p) => ({
        ...p,
        showLogo: false,
        showImages: false,
        showNotes: true,
        showCheckboxes: true,
        showSignatures: true,
        inkSaver: true,
        footerVariant: 'text',
        wreathLayout: 'table',
      }));
    }
  };

  const toggleInPacket = (docId: DocId) => {
    setPacketOrder((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const movePacketItem = (docId: DocId, dir: -1 | 1) => {
    setPacketOrder((prev) => {
      const idx = prev.indexOf(docId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const renderDocSheet = (docId: DocId, headingOverride?: string) => {
    switch (docId) {
      case 'co_host_group':
        return (
          <CoHostPrintSheet
            eventData={eventData}
            sessions={sessions}
            assignments={filteredAssignments}
            fontSizePx={prefs.fontSizePx}
            showNotes={prefs.showNotes}
            showCheckboxes={prefs.showCheckboxes}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
          />
        );
      case 'monk_chanting':
        return (
          <MonksPrintSheet
            eventData={eventData}
            sessions={sessions}
            assignments={filteredAssignments}
            fontSizePx={prefs.fontSizePx}
            showImages={prefs.showImages}
            showNotes={prefs.showNotes}
            showCheckboxes={prefs.showCheckboxes}
            thumbSize={prefs.thumbSize}
            inkSaver={prefs.inkSaver}
            resolveImage={resolveImage}
            customHeading={headingOverride}
          />
        );
      case 'wreath_giver':
        return (
          <WreathsPrintSheet
            eventData={eventData}
            assignments={filteredAssignments}
            fontSizePx={prefs.fontSizePx}
            layout={prefs.wreathLayout}
            thumbSize={prefs.thumbSize}
            showImages={prefs.showImages}
            showNotes={prefs.showNotes}
            showCheckboxes={prefs.showCheckboxes}
            inkSaver={prefs.inkSaver}
            resolveImage={resolveImage}
            customHeading={headingOverride}
          />
        );
      case 'pangsukul_paired': {
        const pangsukulEventData =
          eventData && effectivePangsukulSession
            ? {
                ...eventData,
                title: `${eventData.title || ''} • ${effectivePangsukulSession.title}${
                  effectivePangsukulSession.start_time
                    ? ` (${effectivePangsukulSession.start_time} น.)`
                    : ''
                }`,
              }
            : eventData;

        return (
          <PangsukulPrintSheet
            eventData={pangsukulEventData}
            assignments={pangsukulAssignments}
            pairingConfig={pairingConfig}
            fontSizePx={prefs.fontSizePx}
            showCheckboxes={prefs.showCheckboxes}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
            hasPresidingSet={effectiveHasPresiding}
            presidingSource={presidingSource}
            skipPresidingMonk={effectiveSkipPresiding}
            ignoreLeadingOneWithoutChair={ignoreLeadingOneWithoutChair}
            ceremonyLabel={getCeremonyLabel(effectivePangsukulSession?.ceremony_type)}
            hiddenChairCount={hiddenChairCount}
            hiddenPangsukulCount={hiddenPangsukulCount}
            onEnablePresiding={() => setPresidingMode('include')}
            onDisablePresiding={() => setPresidingMode('none')}
            onShowAllRevealed={() => setPrefs((p) => ({ ...p, onlyRevealed: false }))}
          />
        );
      }
      case 'incense_chairs':
        return (
          <IncenseChairsPrintSheet
            eventData={eventData}
            sessions={sessions}
            assignments={filteredAssignments}
            fontSizePx={prefs.fontSizePx}
            showNotes={prefs.showNotes}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
          />
        );
      case 'performance_group':
        return (
          <PerformancePrintSheet
            eventData={eventData}
            assignments={filteredAssignments}
            fontSizePx={prefs.fontSizePx}
            showImages={prefs.showImages}
            inkSaver={prefs.inkSaver}
            resolveImage={resolveImage}
            customHeading={headingOverride}
          />
        );
      case 'mc_script':
        return (
          <McScriptEmbeddedSheet
            eventData={eventData}
            cues={cues}
            settings={scriptSettings}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
          />
        );
      case 'mc_script_cuesheet':
        return (
          <McScriptCueSheetEmbeddedSheet
            eventData={eventData}
            cues={cues}
            settings={scriptSettings}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
          />
        );
      case 'donations_report':
        return (
          <DonationsReportEmbeddedSheet
            eventData={eventData}
            rows={filteredAssignments}
            showCash={prefs.showCashInDonation}
            showSignatures={prefs.showSignatures}
            inkSaver={prefs.inkSaver}
            customHeading={headingOverride}
          />
        );
      case 'ceremony_docs':
        return (
          <CeremonyDocsPrintSheet
            eventData={eventData}
            fontSizePx={Math.max(12, prefs.fontSizePx + 1)}
          />
        );
      case 'invitation_card':
        return <InvitationCardPrintSheet eventData={eventData} />;
    }
  };

  const handlePrint = () => {
    if (viewMode === 'portal') {
      try {
        iframeRef.current?.contentWindow?.focus();
        iframeRef.current?.contentWindow?.print();
      } catch {
        alert('ไม่สามารถสั่งพิมพ์ข้ามหน้าได้โดยตรง กรุณากดเปิดแท็บใหม่เพื่อพิมพ์');
      }
      return;
    }
    window.print();
  };

  const visibleCatalog = useMemo(() => {
    const kw = searchDoc.trim().toLowerCase();
    if (!kw) return DOC_REGISTRY;
    return DOC_REGISTRY.filter(
      (d) => d.label.toLowerCase().includes(kw) || d.category.toLowerCase().includes(kw)
    );
  }, [searchDoc]);

  const activeDocMeta = DOC_REGISTRY.find((d) => d.id === activeDoc) || DOC_REGISTRY[0];
  const paperWidthMm = prefs.orientation === 'landscape' ? '297mm' : '210mm';
  const activeLinkSessionId =
    activeDoc === 'pangsukul_paired' && effectivePangsukulSession
      ? effectivePangsukulSession.id
      : sessionFilter !== 'all'
        ? sessionFilter
        : '';
  const mcLiveHref = `/funeraleventdashboard/mc-live?event_id=${encodeURIComponent(eventId)}${
    activeLinkSessionId ? `&session_id=${encodeURIComponent(activeLinkSessionId)}` : ''
  }`;
  
  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-200 flex flex-col items-center justify-center p-6 gap-3 text-center">
        <AlertCircle size={36} className="text-amber-400" />
        <p className="text-base font-bold text-white">ไม่พบรหัสงาน (event_id)</p>
        <Link
          href="/eventhub"
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold"
        >
          กลับหน้า EventHub
        </Link>
      </div>
    );
  }

  // Content inside Left Sidebar (Document Vault)
  const renderLeftSidebar = () => (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3.5 border-b border-cyan-500/20 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black tracking-wider text-cyan-300 uppercase">
            Document Vault ({DOC_REGISTRY.length})
          </span>
          <button
            type="button"
            onClick={() => setShowLeftDrawer(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* โหมดการพิมพ์ */}
        <div className="grid grid-cols-3 gap-1 bg-black/50 p-1 rounded-xl border border-white/10 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => setViewMode('single')}
            className={`py-1.5 rounded-lg transition-all ${
              viewMode === 'single' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            เอกสารเดี่ยว
          </button>
          <button
            type="button"
            onClick={() => setViewMode('packet')}
            className={`py-1.5 rounded-lg transition-all ${
              viewMode === 'packet'
                ? 'bg-amber-500 text-black shadow font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            รวมชุด ({packetOrder.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('portal')}
            className={`py-1.5 rounded-lg transition-all ${
              viewMode === 'portal' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Portal อื่น
          </button>
        </div>

        <div className="relative">
          <Search size={13} className="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchDoc}
            onChange={(e) => setSearchDoc(e.target.value)}
            placeholder="ค้นหาเอกสาร..."
            className="w-full bg-black/50 border border-white/10 focus:border-cyan-400/60 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] text-white outline-none"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 custom-scrollbar">
        {visibleCatalog.map((doc) => {
          const Icon = doc.icon;
          const isSelectedSingle = viewMode === 'single' && activeDoc === doc.id;
          const packetIdx = packetOrder.indexOf(doc.id);
          const inPacket = packetIdx !== -1;

          return (
            <div
              key={doc.id}
              onClick={() => {
                setActiveDoc(doc.id);
                if (viewMode === 'portal') setViewMode('single');
                if (viewMode === 'single' && doc.id === 'pangsukul_paired') {
                  setPrefs((p) => ({ ...p, orientation: 'landscape' }));
                }
                setShowLeftDrawer(false);
              }}
              className={`group rounded-xl p-2.5 border cursor-pointer transition-all ${
                isSelectedSingle
                  ? 'bg-teal-950/60 border-cyan-400/70 shadow-[0_0_18px_rgba(34,211,238,0.16)]'
                  : inPacket && viewMode === 'packet'
                    ? 'bg-amber-950/30 border-amber-400/50'
                    : 'bg-[#071029]/70 border-white/10 hover:border-cyan-500/40 hover:bg-[#0b1738]'
              }`}
            >
              <div className="flex items-start gap-2">
                {viewMode === 'packet' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleInPacket(doc.id);
                    }}
                    className="mt-0.5 text-amber-300 shrink-0"
                    title={inPacket ? 'เอาออกจากชุดพิมพ์' : 'เพิ่มเข้าชุดพิมพ์'}
                  >
                    {inPacket ? (
                      <CheckSquare size={15} />
                    ) : (
                      <Square size={15} className="text-slate-500" />
                    )}
                  </button>
                )}

                <div className={`p-1.5 rounded-lg bg-black/50 shrink-0 ${doc.accentColor}`}>
                  <Icon size={14} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-slate-100 leading-snug">{doc.label}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px]">
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300 font-bold">
                      {getDocCountText(doc.id)}
                    </span>
                    {doc.isSyncedFromPage && (
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold">
                        ซิงก์รูปแบบเดิม
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {viewMode === 'packet' && inPacket && (
                <div
                  className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-mono font-bold text-amber-300">
                    ลำดับ #{String(packetIdx + 1).padStart(2, '0')}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={packetIdx === 0}
                      onClick={() => movePacketItem(doc.id, -1)}
                      className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-25 text-slate-200"
                    >
                      <ArrowUp size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={packetIdx === packetOrder.length - 1}
                      onClick={() => movePacketItem(doc.id, 1)}
                      className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-25 text-slate-200"
                    >
                      <ArrowDown size={11} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Portal Quick Links */}
      {viewMode === 'portal' && (
        <div className="p-3 border-t border-cyan-500/20 space-y-2 bg-black/35 shrink-0 text-[10.5px]">
          <div className="font-bold text-sky-300">ลัดเปิดหน้าพรีวิวต้นฉบับ</div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'การ์ดเชิญจริง', url: `/funeral-card/${encodeURIComponent(eventId)}` },
              {
                label: 'สคริปต์ A4 (หน้า print)',
                url: `/officialeventdashboard/script-builder/print?event_id=${encodeURIComponent(eventId)}`,
              },
              {
                label: 'สคริปต์ A4 (ต้นฉบับ script-builder)',
                url: `/officialeventdashboard/script-builder?event_id=${encodeURIComponent(eventId)}`,
              },
              {
                label: 'รายงานมอบทุน',
                url: `/funeraleventdashboard/donations-report?event_id=${encodeURIComponent(eventId)}`,
              },
            ].map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={() => {
                  setPortalUrl(l.url);
                  setPortalInputUrl(l.url);
                }}
                className="px-2 py-1 rounded bg-sky-950/60 hover:bg-sky-900/70 text-sky-200 border border-sky-400/30 font-bold"
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // Content inside Right Sidebar (Inspector)
  const renderRightSidebar = () => (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3.5 border-b border-cyan-500/20 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-black tracking-wider text-amber-300 uppercase flex items-center gap-1.5">
          <SlidersHorizontal size={13} /> Print Inspector
        </span>
        <button
          type="button"
          onClick={() => setShowRightDrawer(false)}
          className="xl:hidden p-1 text-slate-400 hover:text-white"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-[11px] custom-scrollbar">
        {/* Preset ด่วน */}
        <div className="space-y-1.5">
          <div className="font-bold text-slate-300">Preset รูปแบบด่วน</div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('host')}
              className="py-1.5 px-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 font-bold text-[10px]"
            >
              เจ้าภาพ/ที่ระลึก
            </button>
            <button
              type="button"
              onClick={() => applyPreset('stage')}
              className="py-1.5 px-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/30 text-teal-200 border border-teal-400/30 font-bold text-[10px]"
            >
              ทีมเวที/ปฏิคม
            </button>
            <button
              type="button"
              onClick={() => applyPreset('ink')}
              className="py-1.5 px-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15 font-bold text-[10px]"
            >
              ประหยัดหมึก
            </button>
          </div>
        </div>

        {/* ตัวกรองรอบพิธี */}
        <div className="space-y-1.5">
          <label className="font-bold text-slate-300 flex items-center gap-1">
            <Calendar size={12} className="text-cyan-400" /> ขอบเขตรอบพิธี
          </label>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="w-full bg-black/60 border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-cyan-400"
          >
            <option value="all">ทุกรอบพิธี (แยกหัวข้อตามวัน)</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.start_time} น.)
              </option>
            ))}
          </select>
        </div>

        {/* ตัวเลือกเฉพาะพิธีทอดผ้าบังสุกุล (ซิงก์ค่าที่จัดไว้ใน Modal ของ MC Live) */}
        {(activeDoc === 'pangsukul_paired' ||
          (viewMode === 'packet' && packetOrder.includes('pangsukul_paired'))) && (
          <div className="space-y-2 pt-2 border-t border-cyan-500/25">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-cyan-300">พิธีทอดผ้าบังสุกุล (คู่ขนาน)</span>
              {hasPangsukulOverride && (
                <button
                  type="button"
                  onClick={() => {
                    setPresidingMode('auto');
                    setPresidingSource('auto');
                    setSkipPresidingOverride(null);
                    setPangsukulSessionMode('auto_cremation');
                  }}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/10 text-[9.5px] font-bold flex items-center gap-1"
                  title="คืนค่าตัวเลือกให้ตรงกับที่บันทึกไว้ใน MC Live"
                >
                  <RotateCcw size={9.5} /> ตาม MC Live
                </button>
              )}
            </div>

            {hasSavedPresidingFlag && (
              <div className="text-[9.5px] px-2 py-1 rounded-lg bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 leading-snug">
                ซิงก์จาก MC Live:{' '}
                <strong>
                  {pairingConfig.hasPresidingSet ? 'มีชุดประธาน (คู่ที่ 1)' : 'ไม่มีชุดประธาน'}
                </strong>
                {' • '}ชุดละ <strong>{pairingConfig.defaultSize}</strong> คู่
                {pairingConfig.repeatMonks ? ' • วนพระซ้ำ' : ''}
              </div>
            )}
<div className="space-y-1">
           <label className="text-[10px] text-slate-400 block">รอบพิธีสำหรับคู่ขนาน</label>
           <select
             value={pangsukulSessionMode}
             onChange={(e) => setPangsukulSessionMode(e.target.value)}
             className="w-full bg-black/60 border border-emerald-500/40 rounded-lg px-2 py-1.5 text-[10.5px] text-emerald-200 font-bold outline-none focus:border-emerald-400"
           >
             <option value="auto_cremation">
                {cremationSession
                  ? 'อัตโนมัติ: ' +
                    cremationSession.title +
                    (cremationSession.start_time ? ' (' + cremationSession.start_time + ' น.)' : '')
                  : 'อัตโนมัติ: รอบพิธีฌาปนกิจ (ยังไม่พบในงานนี้)'}
              </option>
              <option value="follow_global">ตามตัวกรองขอบเขตรอบพิธีด้านบน</option>
              {sessions.map((s) => (
                <option key={'ps-' + s.id} value={s.id}>
                  เจาะจง: {s.title} ({s.start_time} น.)
                </option>
              ))}
            </select>
          </div>
            <div className="space-y-1">
              <label className="text-[10px] text-slate-400 block">การแสดงชุดประธาน</label>
              <select
                value={presidingMode}
                onChange={(e) => setPresidingMode(e.target.value as PresidingDisplayMode)}
                className="w-full bg-black/60 border border-white/15 rounded-lg px-2 py-1.5 text-[10.5px] text-white outline-none focus:border-cyan-400"
              >
                <option value="auto">อัตโนมัติ (ตามค่า MC Live / รอบพิธี)</option>
                <option value="include">มีชุดประธาน (วางไว้บนสุดก่อนชุดที่ 1)</option>
                <option value="none">ไม่มีชุดประธาน (เริ่มชุดที่ 1 ทันที)</option>
              </select>
            </div>

            {effectiveHasPresiding ? (
              <>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 block">แหล่งข้อมูลชุดประธาน</label>
                  <select
                    value={presidingSource}
                    onChange={(e) => setPresidingSource(e.target.value as PresidingSourceMode)}
                    className="w-full bg-black/60 border border-white/15 rounded-lg px-2 py-1.5 text-[10.5px] text-white outline-none focus:border-cyan-400"
                  >
                    <option value="auto">อัตโนมัติ (ตรงกับ MC Live: คู่แรกใน pangsukul)</option>
                    <option value="first_pangsukul">คู่แรกในรายชื่อทอดผ้า (pangsukul #1)</option>
                    <option value="chair_role">บทบาทประธานพิธี (cremation_chair)</option>
                  </select>
                </div>

                <label className="flex items-start gap-2 cursor-pointer text-slate-200 leading-snug">
                  <input
                    type="checkbox"
                    checked={effectiveSkipPresiding}
                    onChange={(e) => setSkipPresidingOverride(e.target.checked)}
                    className="mt-0.5 accent-amber-400 shrink-0"
                  />
                  <span>ชุดที่ 1 (ชุดเปิด) เริ่มจากพระรูปที่ 2 (ไม่ซ้ำประธานฝ่ายสงฆ์)</span>
                </label>
              </>
            ) : (
              pairingConfig.hasPresidingSet !== false && (
                <label className="flex items-start gap-2 cursor-pointer text-slate-200 leading-snug">
                  <input
                    type="checkbox"
                    checked={ignoreLeadingOneWithoutChair}
                    onChange={(e) => setIgnoreLeadingOneWithoutChair(e.target.checked)}
                    className="mt-0.5 accent-cyan-400 shrink-0"
                  />
                  <span>ข้ามเลข 1 เดิมของชุดประธาน (ใช้กรณีตั้งค่าเก่า)</span>
                </label>
              )
            )}

  {effectivePangsukulSession?.ceremony_type === 'chanting' &&
              presidingMode === 'auto' &&
              !effectiveHasPresiding && (
                <p className="text-[9.5px] text-teal-200 bg-teal-950/40 border border-teal-500/35 rounded-lg p-1.5 leading-snug">
                  รอบพิธีบำเพ็ญกุศล: ซ่อนชุดประธานอัตโนมัติ เริ่มที่ <strong>ชุดที่ 1 (ชุดเปิด)</strong>
                </p>
              )}

            {effectivePangsukulSession?.ceremony_type === 'chanting' &&
              presidingMode === 'auto' &&
              effectiveHasPresiding && (
                <p className="text-[9.5px] text-amber-200 bg-amber-950/35 border border-amber-500/35 rounded-lg p-1.5 leading-snug">
                  กำลังแสดง <strong>ชุดประธาน</strong> ตามค่าที่บันทึกจาก MC Live — หากรอบบำเพ็ญกุศลนี้ไม่มีประธานทอดผ้า ให้เลือก <strong>&ldquo;ไม่มีชุดประธาน&rdquo;</strong> ด้านบน
                </p>
              )}

            {sessions.length > 1 && pangsukulSessionMode === 'follow_global' && sessionFilter === 'all' && (
              <p className="text-[9.5px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-1.5 leading-snug">
                งานนี้มีหลายรอบพิธี แนะนำเลือกรอบพิธีให้ตรงกับ MC Live เพื่อไม่ให้รายชื่อแขกหรือพระต่างวันปนกัน
              </p>
            )}

            <Link
              href={mcLiveHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-1.5 px-2.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-400/40 text-cyan-200 font-bold text-[10px] flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink size={11} /> เปิดจัดชุดใน MC Live
            </Link>
          </div>
        )}

        {/* หน้ากระดาษ */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="font-bold text-slate-300">ตั้งค่ากระดาษ A4</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['portrait', 'landscape'] as const).map((ori) => (
              <button
                key={ori}
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, orientation: ori }))}
                className={`py-1.5 rounded-lg border font-bold ${
                  prefs.orientation === ori
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {ori === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-slate-400">ขนาดอักษรตาราง</span>
              <span className="font-mono font-bold text-cyan-300">{prefs.fontSizePx}px</span>
            </div>
            <input
              type="range"
              min={10}
              max={16}
              step={1}
              value={prefs.fontSizePx}
              onChange={(e) => setPrefs((p) => ({ ...p, fontSizePx: Number(e.target.value) }))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">ขอบกระดาษ</label>
              <select
                value={prefs.marginMm}
                onChange={(e) => setPrefs((p) => ({ ...p, marginMm: Number(e.target.value) }))}
                className="w-full bg-black/60 border border-white/15 rounded-lg px-2 py-1 text-white outline-none"
              >
                <option value={8}>แคบ (8mm)</option>
                <option value={10}>มาตรฐาน (10mm)</option>
                <option value={12}>มาตรฐานสคริปต์ (12mm)</option>
                <option value={14}>กว้าง (14mm)</option>
                <option value={16}>กว้างมาก (16mm)</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">ขนาด Thumbnail</label>
              <select
                value={prefs.thumbSize}
                onChange={(e) => setPrefs((p) => ({ ...p, thumbSize: e.target.value as ThumbSize }))}
                className="w-full bg-black/60 border border-white/15 rounded-lg px-2 py-1 text-white outline-none"
              >
                <option value="sm">เล็ก (S)</option>
                <option value="md">กลาง (M)</option>
                <option value="lg">ใหญ่ (L)</option>
              </select>
            </div>
          </div>
        </div>

        {/* ตัวเลือกเฉพาะพวงหรีด */}
        {(activeDoc === 'wreath_giver' ||
          (viewMode === 'packet' && packetOrder.includes('wreath_giver'))) && (
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <div className="font-bold text-sky-300">รูปแบบรายการพวงหรีด</div>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'table' as const, label: 'ตาราง' },
                { id: 'grid2' as const, label: 'Grid 2' },
                { id: 'grid3' as const, label: 'Grid 3' },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, wreathLayout: l.id }))}
                  className={`py-1 rounded border text-[10px] font-bold ${
                    prefs.wreathLayout === l.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-black/40 border-white/10 text-slate-400'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ฟุตเตอร์ Dark Navy */}
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="font-bold text-slate-300">ฟุตเตอร์ NiiVaa (ทุกหน้า)</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, footerVariant: 'text' }))}
              className={`py-1.5 rounded-lg border font-bold text-[10px] ${
                prefs.footerVariant === 'text'
                  ? 'bg-white text-[#0a1128] border-cyan-400'
                  : 'bg-black/40 border-white/10 text-slate-400'
              }`}
            >
              อักษร Dark Navy
            </button>
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, footerVariant: 'bar' }))}
              className={`py-1.5 rounded-lg border font-bold text-[10px] ${
                prefs.footerVariant === 'bar'
                  ? 'bg-[#0a1128] text-white border-cyan-400'
                  : 'bg-black/40 border-white/10 text-slate-400'
              }`}
            >
              แถบ Dark Navy
            </button>
          </div>
        </div>

        {/* สวิตช์แสดง/ซ่อน */}
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="font-bold text-slate-300">ตัวเลือกแสดงผล</div>
          {[
            { key: 'showLogo' as const, label: 'แสดงโลโก้ NiiVaa บนหัวกระดาษ' },
            { key: 'showImages' as const, label: 'แสดงภาพ Thumbnail / การ์ด' },
            { key: 'showNotes' as const, label: 'แสดงหมายเหตุพิธีกร' },
            { key: 'showCheckboxes' as const, label: 'แสดงช่องติ๊กเช็กหน้างาน' },
            { key: 'showSignatures' as const, label: 'แสดงช่องลงชื่อท้ายรายงาน' },
            { key: 'showCashInDonation' as const, label: 'แสดงจำนวนเงิน (รายงานบริจาค)' },
            { key: 'onlyRevealed' as const, label: 'เฉพาะรายชื่อที่เปิดเผยแล้ว' },
            { key: 'includeCoverPage' as const, label: 'พิมพ์ใบปะหน้าสารบัญ (โหมดรวมชุด)' },
            { key: 'inkSaver' as const, label: 'โหมดประหยัดหมึก (ขาว-ดำ)' },
          ].map((opt) => (
            <label
              key={opt.key}
              className="flex items-center justify-between gap-2 py-0.5 cursor-pointer text-slate-200"
            >
              <span className="truncate">{opt.label}</span>
              <input
                type="checkbox"
                checked={prefs[opt.key]}
                onChange={(e) => setPrefs((p) => ({ ...p, [opt.key]: e.target.checked }))}
                className="accent-cyan-400 shrink-0"
              />
            </label>
          ))}
        </div>

        {/* แผงตั้งค่าสี / ฟอนต์ / ขนาด เฉพาะสคริปต์พิธีกรทั้ง 2 แบบ */}
        {((viewMode === 'single' &&
          (activeDoc === 'mc_script' || activeDoc === 'mc_script_cuesheet')) ||
          (viewMode === 'packet' &&
            (packetOrder.includes('mc_script') || packetOrder.includes('mc_script_cuesheet')))) && (
          <ScriptA4InspectorPanel
            settings={scriptSettings}
            onChange={setScriptSettings}
            hasDeceasedName={Boolean(eventData?.meta_data?.deceased_name?.trim())}
            isClassicMode={
              (viewMode === 'single' && activeDoc === 'mc_script_cuesheet') ||
              (viewMode === 'packet' && packetOrder.includes('mc_script_cuesheet'))
            }
            onPageMarginSync={(mm) => setPrefs((p) => ({ ...p, marginMm: mm }))}
          />
        )}

        {/* หัวเอกสารกำหนดเอง */}
        <div className="space-y-1 pt-2 border-t border-white/10">
          <label className="text-[10.5px] font-bold text-slate-300">หัวเอกสารกำหนดเอง (ไม่บังคับ)</label>
          <input
            type="text"
            value={customHeading}
            onChange={(e) => setCustomHeading(e.target.value)}
            placeholder="เว้นว่างใช้ชื่อเอกสารมาตรฐาน"
            className="w-full bg-black/60 border border-white/15 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-cyan-400"
          />
        </div>

        {/* ลิงก์เปิดแก้ไขต้นฉบับ */}
        {activeDocMeta.sourcePath && viewMode === 'single' && (
          <div className="pt-2 border-t border-white/10">
            <Link
              href={activeDocMeta.sourcePath(eventId)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-400/40 text-cyan-200 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink size={13} /> เปิดแก้ไขรูปแบบต้นฉบับ
            </Link>
            <p className="text-[9.5px] text-slate-400 mt-1 text-center">
              หลังแก้แล้วกดปุ่มซิงก์ด้านบนเพื่ออัปเดตฟอร์แมตทันที
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#020617] text-slate-100 flex flex-col font-sans print:bg-white print:text-slate-900 print:h-auto print:overflow-visible">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4 ${prefs.orientation};
              margin: ${prefs.marginMm}mm;
            }
            .blueprint-desk {
              background-color: #03091f;
              background-image:
                radial-gradient(circle at 20% 20%, rgba(14, 165, 233, 0.08), transparent 40%),
                radial-gradient(circle at 80% 0%, rgba(20, 184, 166, 0.08), transparent 35%),
                linear-gradient(to right, rgba(34, 211, 238, 0.05) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(34, 211, 238, 0.05) 1px, transparent 1px);
              background-size: auto, auto, 28px 28px, 28px 28px;
            }
            @media print {
              .print-zoom-stage {
                transform: none !important;
                width: 100% !important;
                margin: 0 !important;
              }
              .a4-card-frame {
                box-shadow: none !important;
                border: none !important;
                border-radius: 0 !important;
                padding: 0 !important;
                width: 100% !important;
                max-width: none !important;
                min-height: auto !important;
              }
            }
          `,
        }}
      />

      {/* ================= TOP COMMAND BAR ================= */}
      <header className="print:hidden shrink-0 z-30 bg-[#0b1430]/95 backdrop-blur-xl border-b border-cyan-500/25 px-3 md:px-4 py-2.5 shadow-[0_6px_30px_rgba(0,0,0,0.5)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={`/funeraleventdashboard/roles?event_id=${encodeURIComponent(eventId)}`}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-colors shrink-0"
              title="กลับหน้าจัดการบทบาท"
            >
              <ArrowLeft size={16} />
            </Link>
            <img
              src={BRAND_LOGO_SRC}
              alt="NiiVaa SmartEvent"
              loading="eager"
              decoding="sync"
              className="hidden sm:block h-8 w-auto object-contain shrink-0 drop-shadow-[0_0_8px_rgba(34,211,238,0.35)]"
            />
            <div className="hidden sm:block h-6 w-px bg-white/15 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black text-white tracking-wide truncate">
                  NiiVaa <span className="text-cyan-400">Print Center</span>
                </h1>
                <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-400/35">
                  A4 Command Deck
                </span>
              </div>
              <p className="text-[10.5px] text-slate-400 truncate max-w-[260px] sm:max-w-md">
                {eventData?.title || 'ศูนย์รวมการพิมพ์เอกสารประจำงาน'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* ปุ่มเปิดแถบซ้าย/ขวาบนมือถือ */}
            <button
              type="button"
              onClick={() => setShowLeftDrawer(true)}
              className="lg:hidden px-2.5 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-cyan-300 text-xs font-bold flex items-center gap-1"
            >
              <FileStack size={13} /> เอกสาร
            </button>
            <button
              type="button"
              onClick={() => setShowRightDrawer(true)}
              className="xl:hidden px-2.5 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-amber-300 text-xs font-bold flex items-center gap-1"
            >
              <SlidersHorizontal size={13} /> ตั้งค่า
            </button>

            {/* ตัวนับภาพพร้อมพิมพ์ */}
            {viewMode !== 'portal' && imgStats.total > 0 && (
              <div
                className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold ${
                  imgStats.ready >= imgStats.total
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/50 border-amber-500/40 text-amber-300 animate-pulse'
                }`}
              >
                <ImageIcon size={12} />
                ภาพพร้อมพิมพ์ {imgStats.ready}/{imgStats.total}
              </div>
            )}

            {/* Zoom */}
            {viewMode !== 'portal' && (
              <div className="hidden sm:flex items-center bg-black/60 border border-white/10 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(50, z - 10))}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg"
                >
                  <ZoomOut size={13} />
                </button>
                <span className="px-2 text-[10.5px] font-mono font-bold text-cyan-300">{zoomPct}%</span>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.min(125, z + 10))}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg"
                >
                  <ZoomIn size={13} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                loadLocalSettings();
                fetchAllData();
              }}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300 transition-colors"
              title="ซิงก์ข้อมูลและรูปแบบตั้งค่าล่าสุด"
            >
              <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={isLoading || (viewMode === 'packet' && packetOrder.length === 0)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-400 hover:to-cyan-400 disabled:opacity-40 text-black font-black text-xs flex items-center gap-1.5 shadow-[0_0_20px_rgba(34,211,238,0.3)] transition-all"
            >
              <Printer size={15} />
              {viewMode === 'packet'
                ? `พิมพ์ทั้งชุด (${packetOrder.length})`
                : viewMode === 'portal'
                  ? 'พิมพ์หน้า Portal นี้'
                  : 'พิมพ์เอกสาร A4'}
            </button>
          </div>
        </div>
      </header>

      {/* ================= 3-COLUMN STUDIO BODY ================= */}
      <div className="flex-1 min-h-0 flex overflow-hidden print:block print:overflow-visible">
        {/* LEFT RAIL (Desktop) */}
        <aside className="print:hidden hidden lg:flex w-72 shrink-0 bg-[#080f24]/95 border-r border-cyan-500/20 flex-col min-h-0">
          {renderLeftSidebar()}
        </aside>

        {/* CENTER HOLOGRAPHIC DESK */}
        <main className="flex-1 min-w-0 min-h-0 overflow-auto blueprint-desk p-4 sm:p-6 print:p-0 print:bg-white print:overflow-visible">
          {isLoading ? (
            <div className="h-full min-h-[60vh] flex flex-col items-center justify-center gap-3 text-cyan-300">
              <Loader2 size={32} className="animate-spin" />
              <span className="text-sm font-bold">กำลังโหลดข้อมูลศูนย์การพิมพ์...</span>
            </div>
          ) : errorMsg ? (
            <div className="max-w-md mx-auto my-20 p-6 rounded-2xl bg-[#0b1430] border border-red-500/40 text-center space-y-2">
              <AlertCircle size={32} className="mx-auto text-red-400" />
              <p className="text-sm font-bold text-red-300">โหลดข้อมูลไม่สำเร็จ</p>
              <p className="text-xs text-slate-400">{errorMsg}</p>
            </div>
          ) : viewMode === 'portal' ? (
            <div className="h-full min-h-[75vh] flex flex-col gap-3 print:hidden">
              <div className="bg-[#0b1430]/95 border border-sky-500/35 rounded-2xl p-3 flex flex-wrap items-center gap-2">
                <Monitor size={15} className="text-sky-300 shrink-0" />
                <input
                  type="text"
                  value={portalInputUrl}
                  onChange={(e) => setPortalInputUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setPortalUrl(portalInputUrl.trim());
                  }}
                  placeholder="ระบุ path หน้าพรีวิวในระบบ เช่น /funeral-card/..."
                  className="flex-1 min-w-[200px] bg-black/60 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setPortalUrl(portalInputUrl.trim())}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                >
                  โหลดหน้า
                </button>
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/15 text-xs font-bold flex items-center gap-1"
                >
                  <ExternalLink size={12} /> แท็บใหม่
                </a>
              </div>

              <div className="flex-1 rounded-2xl overflow-hidden border border-cyan-500/30 bg-white shadow-2xl min-h-[65vh]">
                {portalUrl && (
                  <iframe
                    ref={iframeRef}
                    src={portalUrl}
                    title="NiiVaa Print Portal Preview"
                    className="w-full h-full min-h-[65vh] border-0"
                  />
                )}
              </div>
              <p className="text-[11px] text-center text-slate-400">
                หมายเหตุ: เอกสารที่พิมพ์ข้ามหน้าผ่านโหมด Portal เหมาะสำหรับหน้าเดี่ยว หากต้องการพิมพ์รวมเป็นชุด A4 ให้เลือกโหมด <strong className="text-amber-300">รวมชุด</strong>
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center print:block">
              <div
                ref={previewRef}
                onLoadCapture={recomputeImageStats}
                onErrorCapture={recomputeImageStats}
                className="print-zoom-stage transition-transform duration-150 origin-top"
                style={{
                  width: paperWidthMm,
                  transform: `scale(${zoomPct / 100})`,
                }}
              >
                <div className="a4-card-frame bg-white text-slate-900 rounded-xl shadow-[0_20px_70px_rgba(0,0,0,0.65)] border border-cyan-400/20 p-7 sm:p-10 relative">
                  {/* มุมครอปกราฟิกตอน Preview (ซ่อนอัตโนมัติตอนพิมพ์) */}
                  <span className="print:hidden pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-cyan-500/40" />
                  <span className="print:hidden pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-cyan-500/40" />
                  <span className="print:hidden pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-cyan-500/40" />
                  <span className="print:hidden pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-cyan-500/40" />

                  <PrintPageShell
                    variant={prefs.footerVariant}
                    footerNote={eventData?.title ? `เอกสารประจำงาน: ${eventData.title}` : undefined}
                  >
                    {/* แถบโลโก้หัวกระดาษ (วางในแคปซูล Dark Navy เพื่อให้โลโก้อ่านชัดบนกระดาษขาว) */}
                    {prefs.showLogo && (
                      <div
                        className={`mb-3.5 pb-2.5 flex items-center justify-between gap-3 border-b break-after-avoid ${
                          prefs.inkSaver ? 'border-slate-300' : 'border-slate-200'
                        }`}
                      >
                        <div
                          className="inline-flex items-center px-3 py-1.5 rounded-lg border border-[#0a1128]"
                          style={{
                            backgroundColor: '#0a1128',
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                        >
                          <img
                            src={BRAND_LOGO_SRC}
                            alt="NiiVaa SmartEvent"
                            loading="eager"
                            decoding="sync"
                            className="h-7 w-auto object-contain"
                          />
                        </div>
                        <div className="text-right text-[9.5px] leading-tight text-slate-500">
                          <div className="font-black tracking-[0.08em] text-[#0a1128] uppercase">
                            NiiVaa SmartEvent
                          </div>
                          <div>ศูนย์รวมเอกสารพิธีการ • niivaa.com</div>
                        </div>
                      </div>
                    )}

                    {viewMode === 'single' ? (
                      renderDocSheet(activeDoc, customHeading)
                    ) : packetOrder.length === 0 ? (
                      <div className="py-20 text-center text-sm text-slate-500">
                        กรุณาติ๊กเลือกอย่างน้อย 1 เอกสารจากแถบซ้ายเพื่อจัดชุดพิมพ์
                      </div>
                    ) : (
                      <div>
                        {prefs.includeCoverPage && (
                          <div className="break-after-page">
                            <PacketCoverSheet
                              eventData={eventData}
                              customHeading={customHeading}
                              items={packetOrder.map((id, i) => {
                                const meta = DOC_REGISTRY.find((d) => d.id === id)!;
                                return {
                                  index: i + 1,
                                  label: meta.label,
                                  category: meta.category,
                                  countText: getDocCountText(id),
                                };
                              })}
                            />
                          </div>
                        )}
                        {packetOrder.map((docId, idx) => (
                          <div
                            key={docId}
                            className={idx > 0 ? 'break-before-page pt-2 print:pt-0' : ''}
                          >
                            {idx > 0 && (
                              <div className="print:hidden my-8 border-t-4 border-dashed border-cyan-500/40 text-center">
                                <span className="inline-block -translate-y-3 bg-cyan-950 text-cyan-200 border border-cyan-400/50 rounded-full px-3 py-0.5 text-[10px] font-bold">
                                  ตัดขึ้นหน้าใหม่ (A4)
                                </span>
                              </div>
                            )}
                            {renderDocSheet(docId)}
                          </div>
                        ))}
                      </div>
                    )}
                  </PrintPageShell>
                </div>
              </div>
              {viewMode === 'packet' && packetOrder.length > 1 && (
                <p className="print:hidden mt-4 text-[11px] text-slate-400 text-center">
                  💡 ระบบการพิมพ์ของเบราว์เซอร์จะใช้แนวกระดาษเดียวกันทั้งชุด ({prefs.orientation === 'landscape' ? 'แนวนอน' : 'แนวตั้ง'})
                </p>
              )}
            </div>
          )}
        </main>

        {/* RIGHT RAIL (Desktop) */}
        <aside className="print:hidden hidden xl:flex w-72 shrink-0 bg-[#080f24]/95 border-l border-cyan-500/20 flex-col min-h-0">
          {renderRightSidebar()}
        </aside>
      </div>

      {/* MOBILE DRAWERS */}
      {showLeftDrawer && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex lg:hidden">
          <div className="w-80 max-w-[88vw] bg-[#080f24] border-r border-cyan-500/30 h-full">
            {renderLeftSidebar()}
          </div>
          <div className="flex-1" onClick={() => setShowLeftDrawer(false)} />
        </div>
      )}
      {showRightDrawer && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end xl:hidden">
          <div className="flex-1" onClick={() => setShowRightDrawer(false)} />
          <div className="w-80 max-w-[88vw] bg-[#080f24] border-l border-cyan-500/30 h-full">
            {renderRightSidebar()}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FuneralPrintCenterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#020617] text-cyan-400 flex items-center justify-center font-bold">
          กำลังเปิดศูนย์การพิมพ์ NiiVaa Print Center...
        </div>
      }
    >
      <RouteGuard allowedRoles={['admin', 'mc']}>
        <PrintCenterContent />
      </RouteGuard>
    </Suspense>
  );
}