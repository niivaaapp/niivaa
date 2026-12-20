"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import DonationSummaryCard, {
  type DonatedItemEntry,
  parseDonatedItems,
  formatDonationItemsSummary,
} from '@/components/DonationSummaryCard';
import {
  ArrowLeft, Calendar,ChevronsDownUp,ChevronsUpDown, Mic, FileText, CheckCircle2, Lock,
  MonitorUp, MonitorOff, ChevronLeft, ChevronRight, ChevronDown,
  ZoomIn, ZoomOut, Flame, Sparkles, Users, Gift, Music, Edit3,
  Save, Loader2, BookOpen, ScrollText, Heart, Settings2,
  Flower2, Image as ImageIcon, X, Play, Pause, Volume2, VolumeX,
  Repeat, ArrowUp, ArrowDown, Filter, Layers, MessageSquare,
  AlertTriangle, Send, Clock, Megaphone, Upload, Radio, GripVertical
} from 'lucide-react';

// ==========================================
// Types & Constants
// ==========================================
interface FuneralSession {
  id: string;
  event_id: string;
  ceremony_type: 'watering' | 'chanting' | 'cremation';
  title: string;
  session_date: string;
  start_time: string;
}

interface AgendaItem {
  id: string;
  sort_order: number;
  title: string;
  start_time: string;
  speaker_role: string;
  main_script: string;
  sub_script?: string;
  details?: string;
}

interface RoleAssignment {
  id: string;
  event_id?: string;
  session_id: string;
  attendee_id?: string;
  role_type: string;
  group_name?: string;
  sequence_order: number;
  is_revealed: boolean;
  is_completed: boolean;
  note?: string;

  extra_details?: {
    org_name?: string;
    org_type?: string;
    affiliation?: string;
    district?: string;
    province?: string;
    cash_amount?: string;
    cash_amount_num?: number;
    items?: string;
    donated_items?: { name: string; qty: number; unit?: string }[];
    source_note?: string;
    act_name?: string;
    performers?: string;
    trainers?: string;
    director?: string;
    wreath_style?: string;
    image_url?: string;
  };
  event_attendees?: {
    prefix?: string;
    fullname: string;
    position?: string;
    organization?: string;
    bio_note?: string;
    gift_image_url?: string;
    global_profiles?: {
      profile_image_url?: string;
    } | null;
  };
}

interface LiveMessageRow {
  id: string;
  event_id?: string;
  message_text: string;
  sender_name?: string;
  sender_role?: string;
  target_screen?: string;
  is_approved?: boolean;
  created_at: string;
  pinnedOnMarquee?: boolean;
}

interface PairingConfig {
  defaultSize: number;
  setSizes: number[];
  repeatMonks: boolean;
  hasPresidingSet?: boolean; // undefined = อัตโนมัติตาม ceremony_type ของรอบพิธี (cremation = มี)
  skipPresidingMonk?: boolean; // true = ชุดที่ 1 (ชุดเปิด) เริ่มจับคู่พระตั้งแต่รูปที่ 2
}

interface PairingRow {
  guest: RoleAssignment;
  monk: RoleAssignment | null;
  globalIndex: number; // index 0-based ภายในกลุ่มชุดปกติ (หลังหักชุดประธาน)
  subIndex: number;
}

interface PairingSet {
  setNumber: number; // 1 = ชุดที่ 1 (ชุดเปิด), 2 = ชุดที่ 2, ...
  size: number;
  rows: PairingRow[];
}

interface SetVisualStyle {
  dotClass: string;
  badgeClass: string;
  borderClass: string;
  leftAccentClass: string;
  rowBgClass: string;
  seqTextClass: string;
}

const PRESIDING_SET_VISUAL: SetVisualStyle = {
  dotClass: 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.85)]',
  badgeClass: 'bg-amber-400 text-black',
  borderClass: 'border-amber-400/70',
  leftAccentClass: 'border-l-amber-400',
  rowBgClass: 'bg-amber-950/20',
  seqTextClass: 'text-amber-300',
};

// ชุดสีจุดและขอบเน้นสำหรับชุดที่ 1 (ชุดเปิด), 2, 3, ... (เลี่ยงสีชมพู/ม่วง)
const REGULAR_SET_PALETTE: SetVisualStyle[] = [
  {
    dotClass: 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]',
    badgeClass: 'bg-cyan-400 text-black',
    borderClass: 'border-cyan-400/50',
    leftAccentClass: 'border-l-cyan-400',
    rowBgClass: 'bg-cyan-950/15',
    seqTextClass: 'text-cyan-300',
  },
  {
    dotClass: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]',
    badgeClass: 'bg-emerald-400 text-black',
    borderClass: 'border-emerald-400/45',
    leftAccentClass: 'border-l-emerald-400',
    rowBgClass: 'bg-emerald-950/15',
    seqTextClass: 'text-emerald-300',
  },
  {
    dotClass: 'bg-sky-400 shadow-[0_0_10px_rgba(96,165,250,0.8)]',
    badgeClass: 'bg-sky-400 text-black',
    borderClass: 'border-sky-400/45',
    leftAccentClass: 'border-l-sky-400',
    rowBgClass: 'bg-sky-950/15',
    seqTextClass: 'text-sky-300',
  },
  {
    dotClass: 'bg-orange-400 shadow-[0_0_10px_rgba(251,146,60,0.8)]',
    badgeClass: 'bg-orange-400 text-black',
    borderClass: 'border-orange-400/45',
    leftAccentClass: 'border-l-orange-400',
    rowBgClass: 'bg-orange-950/15',
    seqTextClass: 'text-orange-300',
  },
  {
    dotClass: 'bg-lime-400 shadow-[0_0_10px_rgba(163,230,53,0.8)]',
    badgeClass: 'bg-lime-400 text-black',
    borderClass: 'border-lime-400/45',
    leftAccentClass: 'border-l-lime-400',
    rowBgClass: 'bg-lime-950/15',
    seqTextClass: 'text-lime-300',
  },
  {
    dotClass: 'bg-teal-400 shadow-[0_0_10px_rgba(45,212,191,0.8)]',
    badgeClass: 'bg-teal-400 text-black',
    borderClass: 'border-teal-400/45',
    leftAccentClass: 'border-l-teal-400',
    rowBgClass: 'bg-teal-950/15',
    seqTextClass: 'text-teal-300',
  },
];

function getRegularSetVisual(setNumber: number): SetVisualStyle {
  return REGULAR_SET_PALETTE[Math.max(0, setNumber - 1) % REGULAR_SET_PALETTE.length];
}

function getRegularSetSizes(config: PairingConfig, hasPresiding: boolean): number[] {
  const safeDefault = Math.max(1, Number(config.defaultSize) || 4);
  const raw =
    Array.isArray(config.setSizes) && config.setSizes.length > 0
      ? config.setSizes.map((n) => Math.max(1, Number(n) || 1))
      : [];

  if (hasPresiding) {
    // โหมดมีชุดประธาน: index 0 = 1 (ชุดประธาน), index 1+ = ชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ...
    const rest = raw.slice(1);
    return rest.length > 0 ? rest : [safeDefault];
  }

  // โหมดไม่มีชุดประธาน: ข้ามเลข [1] เก่าเฉพาะกรณีที่ยังไม่เคยบันทึก hasPresidingSet
  if (config.hasPresidingSet === undefined && raw.length === 1 && raw[0] === 1 && safeDefault > 1) {
    return [safeDefault];
  }
  return raw.length > 0 ? raw : [safeDefault];
}

function isSameAttendee(a?: RoleAssignment | null, b?: RoleAssignment | null): boolean {
  if (!a || !b) return false;
  if (a.attendee_id && b.attendee_id && a.attendee_id === b.attendee_id) return true;
  const norm = (s?: string) => (s || '').replace(/\s+/g, '').trim().toLowerCase();
  const fullA = norm(`${a.event_attendees?.prefix || ''}${a.event_attendees?.fullname || ''}`);
  const fullB = norm(`${b.event_attendees?.prefix || ''}${b.event_attendees?.fullname || ''}`);
  if (fullA && fullB && fullA === fullB) return true;
  const rawA = norm(a.event_attendees?.fullname);
  const rawB = norm(b.event_attendees?.fullname);
  return Boolean(rawA && rawB && rawA === rawB);
}

function buildPangsukulSets(
  guests: RoleAssignment[],
  monks: RoleAssignment[],
  config: PairingConfig,
  regularSizesOverride?: number[]
): PairingSet[] {
  if (guests.length === 0) return [];
  const safeDefault = Math.max(1, Number(config.defaultSize) || 4);
  const sizeList =
    regularSizesOverride && regularSizesOverride.length > 0
      ? regularSizesOverride
      : [safeDefault];

  const sets: PairingSet[] = [];
  let cursor = 0;
  let setIdx = 0;

  while (cursor < guests.length) {
    const rawSize = sizeList[setIdx] ?? safeDefault;
    const size = Math.max(1, Number(rawSize) || 1);
    const chunk = guests.slice(cursor, cursor + size);

    const rows: PairingRow[] = chunk.map((guest, localIdx) => {
      const globalIndex = cursor + localIdx;
      const monk =
        monks.length === 0
          ? null
          : config.repeatMonks
            ? monks[globalIndex % monks.length]
            : (monks[globalIndex] || null);

      return {
        guest,
        monk,
        globalIndex,
        subIndex: localIdx + 1,
      };
    });

    sets.push({
      setNumber: setIdx + 1,
      size,
      rows,
    });

    cursor += size;
    setIdx += 1;
  }

  return sets;
}
const ROLE_ORDER = [
  'incense_buddha',
  'incense_dhamma',
  'incense_deceased',
  'monk_chanting',
  'co_host_group',
  'wreath_giver',
  'donation_recipient',
  'performance_group',
  'pangsukul',
  'cremation_chair',
];

const ROLE_META: Record<string, {
  label: string;
  icon: any;
  color: string;
  borderLeft: string;
  headerBg: string;
  badgeBg: string;
  placeholder: string;
}> = {
  monk_chanting: {
    label: 'พระสงฆ์',
    icon: Sparkles,
    color: 'text-amber-400',
    borderLeft: 'border-l-amber-400',
    headerBg: 'bg-amber-950/35 border-amber-500/30',
    badgeBg: 'bg-amber-500/20 text-amber-300',
    placeholder: '{{MONKS}}',
  },
  incense_buddha: {
    label: 'ประธานจุดธูปเทียนบูชาพระรัตนตรัย',
    icon: Flame,
    color: 'text-yellow-400',
    borderLeft: 'border-l-yellow-400',
    headerBg: 'bg-yellow-950/35 border-yellow-500/30',
    badgeBg: 'bg-yellow-500/20 text-yellow-300',
    placeholder: '{{INCENSE_BUDDHA}}',
  },
  incense_dhamma: {
    label: 'ผู้จุดธูปเทียนบูชาพระธรรม',
    icon: Flame,
    color: 'text-orange-400',
    borderLeft: 'border-l-orange-500',
    headerBg: 'bg-orange-950/35 border-orange-500/30',
    badgeBg: 'bg-orange-500/20 text-orange-300',
    placeholder: '{{INCENSE_DHAMMA}}',
  },
  incense_deceased: {
    label: 'ผู้จุดธูปเคารพศพ',
    icon: Flame,
    color: 'text-cyan-400',
    borderLeft: 'border-l-cyan-400',
    headerBg: 'bg-cyan-950/35 border-cyan-500/30',
    badgeBg: 'bg-cyan-500/20 text-cyan-300',
    placeholder: '{{INCENSE_DECEASED}}',
  },
  co_host_group: {
    label: 'คณะเจ้าภาพร่วมสวดพระอภิธรรม',
    icon: Users,
    color: 'text-emerald-400',
    borderLeft: 'border-l-emerald-400',
    headerBg: 'bg-emerald-950/35 border-emerald-500/30',
    badgeBg: 'bg-emerald-500/20 text-emerald-300',
    placeholder: '{{CO_HOST_GROUPS}}',
  },
  wreath_giver: {
    label: 'แขกที่วางหรีดเคารพศพ',
    icon: Flower2,
    color: 'text-slate-200',
    borderLeft: 'border-l-slate-200',
    headerBg: 'bg-slate-800/50 border-slate-300/25',
    badgeBg: 'bg-slate-200/15 text-slate-100',
    placeholder: '{{WREATH_GIVERS}}',
  },
  donation_recipient: {
    label: 'รับมอบเงินบริจาค / สิ่งของ',
    icon: Gift,
    color: 'text-teal-400',
    borderLeft: 'border-l-teal-400',
    headerBg: 'bg-teal-950/35 border-teal-500/30',
    badgeBg: 'bg-teal-500/20 text-teal-300',
    placeholder: '{{DONATION_RECIPIENTS}}',
  },
  performance_group: {
    label: 'ชุดการแสดงก่อนทอดผ้าบังสุกุล',
    icon: Music,
    color: 'text-sky-400',
    borderLeft: 'border-l-sky-400',
    headerBg: 'bg-sky-950/35 border-sky-500/30',
    badgeBg: 'bg-sky-500/20 text-sky-300',
    placeholder: '{{PERFORMANCES}}',
  },
  pangsukul: {
    label: 'ผู้ทอดผ้าบังสุกุล',
    icon: Users,
    color: 'text-blue-400',
    borderLeft: 'border-l-blue-400',
    headerBg: 'bg-blue-950/35 border-blue-500/30',
    badgeBg: 'bg-blue-500/20 text-blue-300',
    placeholder: '{{PANGSUKUL}}',
  },
  cremation_chair: {
    label: 'ประธานพิธีฌาปนกิจ',
    icon: Sparkles,
    color: 'text-amber-300',
    borderLeft: 'border-l-amber-300',
    headerBg: 'bg-amber-900/30 border-amber-400/30',
    badgeBg: 'bg-amber-400/20 text-amber-200',
    placeholder: '{{CREMATION_CHAIR}}',
  },
};

const CONTROLLER_ROLES = ['sm', 'admin', 'controller', 'staff'];
const PANGSUKUL_PRESETS = [1, 2, 4, 6, 8];
const SPLIT_STORAGE_KEY = 'mc_live_split_pct';

const isControllerMsg = (role?: string) =>
  CONTROLLER_ROLES.includes((role || '').toLowerCase());

const isGuestMsg = (role?: string) =>
  (role || '').toLowerCase() === 'guest';

function FuneralMcLiveContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id') || '';
  const initialSessionId = searchParams.get('session_id') || '';

  // Core Data States
  const [eventData, setEventData] = useState<any>(null);
  const [sessions, setSessions] = useState<FuneralSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSessionId);
  const [cues, setCues] = useState<AgendaItem[]>([]);
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Split Pane Slider (leftPanePct = สัดส่วนฝั่งซ้ายสคริปต์ 25%–75%)
  const [leftPanePct, setLeftPanePct] = useState<number>(70);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const hasLoadedSplitRef = useRef<boolean>(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SPLIT_STORAGE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!Number.isNaN(parsed) && parsed >= 25 && parsed <= 75) {
          setLeftPanePct(parsed);
        }
      }
    } catch {
      // ข้ามกรณีเบราว์เซอร์บล็อก localStorage
    } finally {
      hasLoadedSplitRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedSplitRef.current) return;
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(leftPanePct));
    } catch {
      // ข้ามกรณีเบราว์เซอร์บล็อก localStorage
    }
  }, [leftPanePct]);

  useEffect(() => {
    if (!isDraggingSplit) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = workspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.round(Math.min(75, Math.max(25, rawPct)));
      setLeftPanePct(clamped);
    };

    const handlePointerUp = () => setIsDraggingSplit(false);

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDraggingSplit]);

  const isCompactLeft = leftPanePct <= 42;
  const isWideRight = leftPanePct <= 48;
  // ดึงการตั้งค่าจากหน้า roles (ค่าเริ่มต้น: false = ไม่แสดงจำนวนเงินบนจอพิธีกร)
  const showCashOnMc = eventData?.meta_data?.show_donation_cash_on_mc === true;

  // UI & Prompter Controls
  const [mainTab, setMainTab] = useState<'script' | 'documents'>('script');
  const [docTab, setDocTab] = useState<'bio' | 'royal_grace' | 'eulogy'>('bio');
  const [currentCueIdx, setCurrentCueIdx] = useState<number>(0);
  const [fontSize, setFontSize] = useState<number>(22);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [onAirItemId, setOnAirItemId] = useState<string | null>(null);
  const [onAirSetNumber, setOnAirSetNumber] = useState<number | null>(null);

  // Right Board Filter & Accordions
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [savingSeqId, setSavingSeqId] = useState<string | null>(null);

  // Stage Slideshow & Background Music (BGM)
  const [showMediaPanel, setShowMediaPanel] = useState<boolean>(false);
  const [isSlideshowRunning, setIsSlideshowRunning] = useState<boolean>(false);
  const [slideInterval, setSlideInterval] = useState<number>(5);
  const [slideIdx, setSlideIdx] = useState<number>(0);
  const [bgmUrl, setBgmUrl] = useState<string>('');
  const [bgmFileName, setBgmFileName] = useState<string>('');
  const [isBgmPlaying, setIsBgmPlaying] = useState<boolean>(false);
  const [isBgmMuted, setIsBgmMuted] = useState<boolean>(false);
  const [bgmVolume, setBgmVolume] = useState<number>(0.35);
  const [isSavingBgm, setIsSavingBgm] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bgmBlobUrlRef = useRef<string | null>(null);

  // Pangsukul Parallel Pairing Modal
  const [showPairingModal, setShowPairingModal] = useState<boolean>(false);
  const [pairingConfig, setPairingConfig] = useState<PairingConfig>({
    defaultSize: 4,
    setSizes: [1],
    repeatMonks: false,
    hasPresidingSet: undefined,
    skipPresidingMonk: true,
  });
  const [isMovingSet, setIsMovingSet] = useState<boolean>(false);
  const [customDefaultSize, setCustomDefaultSize] = useState<string>('4');
  const [isSavingPairing, setIsSavingPairing] = useState<boolean>(false);

  // Popup Lightbox for Person / Wreath Photo
  const [enlargedPhoto, setEnlargedPhoto] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    bio?: string;
  } | null>(null);

  // Documents Editor State
  const [docs, setDocs] = useState({ bio: '', royal_grace: '', eulogy: '' });
  const [isEditingDoc, setIsEditingDoc] = useState(false);
  const [isSavingDoc, setIsSavingDoc] = useState(false);

  // Live Messages, Marquee & SOS
  const [allMessages, setAllMessages] = useState<LiveMessageRow[]>([]);
  const [marqueeMode, setMarqueeMode] = useState<'guest' | 'controller'>('guest');
  const [isMarqueePaused, setIsMarqueePaused] = useState<boolean>(false);
  const [isInboxOpen, setIsInboxOpen] = useState<boolean>(false);
  const [unreadControllerCount, setUnreadControllerCount] = useState<number>(0);
  const [urgentAlertMsg, setUrgentAlertMsg] = useState<LiveMessageRow | null>(null);

  const [showSosModal, setShowSosModal] = useState<boolean>(false);
  const [sosMessage, setSosMessage] = useState<string>('');
  const [isSendingSos, setIsSendingSos] = useState<boolean>(false);
  const [isListeningSos, setIsListeningSos] = useState<boolean>(false);

  // คืนหน่วยความจำ Blob URL เมื่อ unmount
  useEffect(() => {
    return () => {
      if (bgmBlobUrlRef.current) {
        URL.revokeObjectURL(bgmBlobUrlRef.current);
        bgmBlobUrlRef.current = null;
      }
    };
  }, []);

  // Live Clock
  useEffect(() => {
    const updateClock = () =>
      setCurrentTime(new Date().toLocaleTimeString('th-TH', { hour12: false }));
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Helper: รวม meta_data ล่าสุดก่อนบันทึก เพื่อไม่เขียนทับข้อมูลจากแท็บอื่น (เช่น ภาพการ์ดเชิญ/ลิงก์แผนที่)
  const mergeEventMetaData = useCallback(
    async (patch: Record<string, any>) => {
      if (!eventId) throw new Error('ไม่พบรหัสงาน (event_id)');
      const { data: latestEvt, error: fetchErr } = await supabase
        .from('events')
        .select('meta_data')
        .eq('id', eventId)
        .single();
      if (fetchErr) throw fetchErr;

      const updatedMeta = {
        ...(latestEvt?.meta_data || {}),
        ...patch,
      };
      const { error: updateErr } = await supabase
        .from('events')
        .update({ meta_data: updatedMeta })
        .eq('id', eventId);
      if (updateErr) throw updateErr;

      setEventData((prev: any) => (prev ? { ...prev, meta_data: updatedMeta } : prev));
      return updatedMeta;
    },
    [eventId, supabase]
  );

  // Load Event, Sessions, Agenda Scripts & Messages (แยกออกจาก activeSessionId กันโหลดซ้ำตอนสลับรอบพิธี)
  const fetchBaseData = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [evtRes, sessRes, cueRes, msgRes] = await Promise.all([
        supabase.from('events').select('*').eq('id', eventId).single(),
        supabase
          .from('funeral_sessions')
          .select('*')
          .eq('event_id', eventId)
          .order('session_date', { ascending: true })
          .order('start_time', { ascending: true }),
        supabase
          .from('event_agenda_items')
          .select('*')
          .eq('event_id', eventId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('event_live_messages')
          .select('*')
          .eq('event_id', eventId)
          .order('created_at', { ascending: false })
          .limit(40),
      ]);

      if (evtRes.data) {
        setEventData(evtRes.data);
        const meta = evtRes.data.meta_data || {};
        const savedDocs = meta.documents || {};
        setDocs({
          bio: savedDocs.bio || meta.short_bio || '',
          royal_grace: savedDocs.royal_grace || '',
          eulogy: savedDocs.eulogy || '',
        });
        if (meta.bgm_url && typeof meta.bgm_url === 'string') {
          setBgmUrl(meta.bgm_url);
        }
        if (meta.pangsukul_pairing) {
          const savedPair = meta.pangsukul_pairing;
          setPairingConfig({
            defaultSize: Math.max(1, Number(savedPair.defaultSize) || 4),
            setSizes: Array.isArray(savedPair.setSizes) && savedPair.setSizes.length > 0
              ? savedPair.setSizes.map((n: any) => Math.max(1, Number(n) || 1))
              : [1],
            repeatMonks: !!savedPair.repeatMonks,
            hasPresidingSet:
              typeof savedPair.hasPresidingSet === 'boolean'
                ? savedPair.hasPresidingSet
                : undefined,
            skipPresidingMonk: savedPair.skipPresidingMonk !== false,
          });
          setCustomDefaultSize(String(savedPair.defaultSize || 4));
        }
      }
      if (cueRes.data) setCues(cueRes.data);
      if (sessRes.data) {
        const sessList = sessRes.data as FuneralSession[];
        setSessions(sessList);
        setActiveSessionId((prev) => {
          if (prev && sessList.some((s) => s.id === prev)) return prev;
          return sessList[0]?.id || '';
        });
      }
      if (msgRes.data) {
        setAllMessages(
          (msgRes.data as LiveMessageRow[]).map((m) => ({
            ...m,
            pinnedOnMarquee: true,
          }))
        );
      }
    } catch (err) {
      console.error('Fetch base data error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [eventId, supabase]);

  // Load Role Assignments
  const fetchAssignments = useCallback(async (sessId: string) => {
    if (!sessId) return;
    const { data, error } = await supabase
      .from('funeral_role_assignments')
      .select(`
        *,
        event_attendees (
          prefix, fullname, position, organization, bio_note, gift_image_url,
          global_profiles (profile_image_url)
        )
      `)
      .eq('session_id', sessId)
      .order('sequence_order', { ascending: true });
    if (error) {
      console.error('Fetch assignments error:', error);
      return;
    }
    if (data) setAssignments(data as RoleAssignment[]);
  }, [supabase]);

  useEffect(() => {
    fetchBaseData();
  }, [fetchBaseData]);

  // ป้องกัน index สคริปต์เกินจำนวนคิวเมื่อข้อมูลเปลี่ยน
  useEffect(() => {
    if (cues.length === 0) {
      setCurrentCueIdx(0);
    } else if (currentCueIdx >= cues.length) {
      setCurrentCueIdx(cues.length - 1);
    }
  }, [cues.length, currentCueIdx]);

  // Realtime: Role Assignments
  useEffect(() => {
    if (!activeSessionId) return;
    fetchAssignments(activeSessionId);

    const channel = supabase
      .channel(`mc_live_roles_${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'funeral_role_assignments',
          filter: `session_id=eq.${activeSessionId}`,
        },
        () => {
          fetchAssignments(activeSessionId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeSessionId, fetchAssignments, supabase]);

  // Realtime: Messages from Stage Controller (SM) & Guests
  useEffect(() => {
    if (!eventId) return;

    const channel = supabase
      .channel(`mc_live_messages_${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'event_live_messages',
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string | number })?.id;
            if (deletedId !== undefined) {
              setAllMessages((prev) => prev.filter((m) => String(m.id) !== String(deletedId)));
            }
            return;
          }

          if (payload.eventType === 'UPDATE') {
            const updated = payload.new as LiveMessageRow;
            if (!updated) return;
            setAllMessages((prev) =>
              prev.map((m) =>
                String(m.id) === String(updated.id)
                  ? { ...updated, pinnedOnMarquee: m.pinnedOnMarquee }
                  : m
              )
            );
            return;
          }

          const newMsg = payload.new as LiveMessageRow;
          if (!newMsg || (newMsg.sender_role || '').toLowerCase() === 'mc') return;

          setAllMessages((prev) => [
            { ...newMsg, pinnedOnMarquee: true },
            ...prev.slice(0, 49),
          ]);

          const isForMc =
            !newMsg.target_screen ||
            ['all', 'mc', 'prompter'].includes(newMsg.target_screen);

          if (isControllerMsg(newMsg.sender_role) && isForMc) {
            setUrgentAlertMsg(newMsg);
            setUnreadControllerCount((c) => c + 1);
            setIsInboxOpen(true);
            setMarqueeMode('controller');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, supabase]);

  // Helper: Resolve Image URL
  const getItemImageUrl = useCallback(
    (item: RoleAssignment): string | null => {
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

  // Keyboard shortcuts (Remote Clicker & ESC)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (enlargedPhoto) setEnlargedPhoto(null);
        else if (urgentAlertMsg) setUrgentAlertMsg(null);
        else if (showSosModal) setShowSosModal(false);
        else if (showPairingModal) setShowPairingModal(false);
        return;
      }
      if (
        mainTab !== 'script' ||
        isEditingDoc ||
        showPairingModal ||
        showSosModal ||
        enlargedPhoto ||
        urgentAlertMsg ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (['PageDown', 'ArrowRight', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
        setCurrentCueIdx((prev) => Math.min(prev + 1, Math.max(0, cues.length - 1)));
      } else if (['PageUp', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        setCurrentCueIdx((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mainTab, isEditingDoc, showPairingModal, showSosModal, enlargedPhoto, urgentAlertMsg, cues.length]);

  // Derived Sorted & Grouped Roles (ใส่ Tie-breaker ด้วย id กันลำดับสลับ)
  const groupedRoles = useMemo(() => {
    const groups: Record<string, RoleAssignment[]> = {};
    for (const a of assignments) {
      if (!groups[a.role_type]) groups[a.role_type] = [];
      groups[a.role_type].push(a);
    }
    for (const key of Object.keys(groups)) {
      groups[key].sort(
        (a, b) =>
          (a.sequence_order || 0) - (b.sequence_order || 0) ||
          a.id.localeCompare(b.id)
      );
    }
    const orderedKeys = Object.keys(groups).sort((a, b) => {
      const ia = ROLE_ORDER.indexOf(a);
      const ib = ROLE_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const orderedMap: Record<string, RoleAssignment[]> = {};
    for (const k of orderedKeys) orderedMap[k] = groups[k];
    return orderedMap;
  }, [assignments]);

  const visibleGroupedEntries = useMemo(() => {
    const entries = Object.entries(groupedRoles);
    if (roleFilter === 'all') return entries;
    return entries.filter(([roleType]) => roleType === roleFilter);
  }, [groupedRoles, roleFilter]);

  const filteredCount = useMemo(
    () => visibleGroupedEntries.reduce((sum, [, items]) => sum + items.length, 0),
    [visibleGroupedEntries]
  );

  // Slideshow Pool (ตามตัวกรองกลุ่มและเฉพาะรายชื่อที่เปิดเผยแล้ว)
  const slideshowPool = useMemo(() => {
    const sourceItems = visibleGroupedEntries.flatMap(([, items]) => items);
    const revealed = sourceItems.filter((item) => item.is_revealed);
    const withImg = revealed.filter((item) => !!getItemImageUrl(item));
    return withImg.length > 0 ? withImg : revealed;
  }, [visibleGroupedEntries, getItemImageUrl]);

  const slideshowPoolRef = useRef<RoleAssignment[]>([]);
  useEffect(() => {
    slideshowPoolRef.current = slideshowPool;
  }, [slideshowPool]);

  // Send single assignment to Stage Screen (screen_state)
  const pushItemToStage = useCallback(
    async (item: RoleAssignment, opts?: { isSlide?: boolean; intervalSec?: number }) => {
      if (!eventId || !item.is_revealed) return;
      const att = item.event_attendees;
      const imgUrl = getItemImageUrl(item) || '';

      // คัดลอก extra_details และตัดข้อมูลการเงิน/หมายเหตุส่วนตัวออกก่อนส่งขึ้นจอสาธารณะทุกครั้ง
      const rawExtra = (item.extra_details || {}) as Record<string, any>;
      const publicExtraDetails: Record<string, any> = { ...rawExtra };
      delete publicExtraDetails.cash_amount;
      delete publicExtraDetails.cash_amount_num;
      delete publicExtraDetails.source_note;

      // สำหรับหน่วยงานรับมอบ: แปลงรายการสิ่งของให้เป็นรูปแบบเดียวกันเพื่อให้หน้าจอแสดงจำนวนสิ่งของถูกต้อง
      if (item.role_type === 'donation_recipient') {
        const parsedItems = parseDonatedItems(rawExtra);
        if (parsedItems.length > 0) {
          publicExtraDetails.donated_items = parsedItems;
          publicExtraDetails.items = formatDonationItemsSummary(parsedItems);
        }
      }

      const displayOrg =
        item.role_type === 'donation_recipient'
          ? (rawExtra.org_name?.trim() || att?.organization || '')
          : (att?.organization || '');

      const { error } = await supabase.from('screen_state').upsert({
        id: eventId,
        mode: 'funeral_formal',
        media_url: imgUrl,
        payload: {
          role_label: ROLE_META[item.role_type]?.label || item.role_type,
          role_type: item.role_type,
          group_name: item.group_name || '',
          fullname: `${att?.prefix || ''}${att?.fullname || ''}`.trim(),
          position: att?.position || '',
          organization: displayOrg,
          bio_note: att?.bio_note || '',
          extra_details: publicExtraDetails,
          slide_mode: !!opts?.isSlide,
          slide_interval: opts?.intervalSec || slideInterval,
          transition: 'fade',
        },
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setOnAirItemId(item.id);
      setOnAirSetNumber(null);
    },
    [eventId, getItemImageUrl, slideInterval, supabase]
  );

  const handleStopStage = useCallback(async () => {
    if (!eventId) return;
    setIsSlideshowRunning(false);
    setOnAirItemId(null);
    setOnAirSetNumber(null);
    const { error } = await supabase.from('screen_state').upsert({
      id: eventId,
      mode: 'standby',
      media_url: '',
      payload: {},
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.error('Stop stage error:', error);
    }
  }, [eventId, supabase]);

  // Manual Click on Row Card / ON AIR button
  const handleToggleItemOnAir = async (item: RoleAssignment) => {
    if (!eventId || !item.is_revealed) return;
    if (isSlideshowRunning) {
      setIsSlideshowRunning(false);
    }
    if (onAirItemId === item.id) {
      await handleStopStage();
    } else {
      try {
        await pushItemToStage(item, { isSlide: false });
      } catch (err: any) {
        console.error('ON AIR Error:', err);
        alert(`ส่งภาพขึ้นจอไม่สำเร็จ: ${err.message || ''}`);
      }
    }
  };

  // Send Parallel Pangsukul Set to Stage Screen
  const handleSendSetOnAir = async (setObj: PairingSet) => {
    if (!eventId) return;
    if (onAirSetNumber === setObj.setNumber) {
      await handleStopStage();
      return;
    }

    const revealedPairs = setObj.rows.map((r) => ({
      sub_index: r.subIndex,
      guest: r.guest.is_revealed
        ? {
          fullname: `${r.guest.event_attendees?.prefix || ''}${r.guest.event_attendees?.fullname || ''}`.trim(),
          position: r.guest.event_attendees?.position || '',
          organization: r.guest.event_attendees?.organization || '',
          image_url: getItemImageUrl(r.guest) || '',
        }
        : null,
      monk: r.monk?.is_revealed
        ? {
          fullname: `${r.monk.event_attendees?.prefix || ''}${r.monk.event_attendees?.fullname || ''}`.trim(),
          position: r.monk.event_attendees?.position || '',
          organization: r.monk.event_attendees?.organization || '',
          image_url: getItemImageUrl(r.monk) || '',
        }
        : null,
    }));

    const validGuests = revealedPairs.filter((p) => p.guest);
    if (validGuests.length === 0) {
      alert('ชุดนี้ยังไม่มีรายชื่อที่ฝ่ายอำนวยการเปิดเผยครับ');
      return;
    }

    setIsSlideshowRunning(false);
    const firstImg = validGuests[0].guest?.image_url || '';
    const summaryNames = validGuests.map((p) => p.guest?.fullname).join(' • ');

    const { error } = await supabase.from('screen_state').upsert({
      id: eventId,
      mode: 'funeral_formal',
      media_url: firstImg,
      payload: {
        role_label: `ผู้ทอดผ้าบังสุกุล • ${
          setObj.setNumber === 1 ? 'ชุดที่ 1 (ชุดเปิด)' : `ชุดที่ ${setObj.setNumber}`
        } (${setObj.rows.length} คู่)`,
        fullname: summaryNames,
        position: 'พิธีทอดผ้าบังสุกุล',
        organization: '',
        pair_mode: true,
        set_number: setObj.setNumber,
        pair_items: revealedPairs,
        transition: 'fade',
      },
      updated_at: new Date().toISOString(),
    });
    if (error) {
      alert(`ส่งชุดคู่ขนานขึ้นจอไม่สำเร็จ: ${error.message}`);
      return;
    }
    setOnAirItemId(null);
    setOnAirSetNumber(setObj.setNumber);
  };

  const handleSendChairPairOnAir = async (
    chairGuest: RoleAssignment,
    chairMonk: RoleAssignment | null
  ) => {
    if (!eventId) return;
    if (onAirSetNumber === 0) {
      await handleStopStage();
      return;
    }
    if (!chairGuest.is_revealed) {
      alert('รายชื่อชุดประธานยังไม่ได้เปิดเผยครับ');
      return;
    }

    setIsSlideshowRunning(false);
    const gAtt = chairGuest.event_attendees;
    const mAtt = chairMonk?.event_attendees;
    const gImg = getItemImageUrl(chairGuest) || '';
    const gName = `${gAtt?.prefix || ''}${gAtt?.fullname || ''}`.trim();

    const { error } = await supabase.from('screen_state').upsert({
      id: eventId,
      mode: 'funeral_formal',
      media_url: gImg,
      payload: {
        role_label: 'ชุดประธาน • ประธานพิธีทอดผ้าบังสุกุล',
        fullname: gName,
        position: 'พิธีทอดผ้าบังสุกุล (เชิญท้ายสุด)',
        organization: gAtt?.organization || '',
        pair_mode: true,
        set_number: 0,
        pair_items: [
          {
            sub_index: 1,
            guest: {
              fullname: gName,
              position: gAtt?.position || '',
              organization: gAtt?.organization || '',
              image_url: gImg,
            },
            monk: chairMonk?.is_revealed
              ? {
                fullname: `${mAtt?.prefix || ''}${mAtt?.fullname || ''}`.trim(),
                position: mAtt?.position || '',
                organization: mAtt?.organization || '',
                image_url: getItemImageUrl(chairMonk) || '',
              }
              : null,
          },
        ],
        transition: 'fade',
      },
      updated_at: new Date().toISOString(),
    });
    if (error) {
      alert(`ส่งชุดประธานขึ้นจอไม่สำเร็จ: ${error.message}`);
      return;
    }
    setOnAirItemId(null);
    setOnAirSetNumber(0);
  };

  // Continuous Smooth Slideshow (ไม่รีเซ็ตตัวนับเวลาเมื่อมีการติ๊กเชิญแขกระหว่างฉาย)
  const currentSlideItemId =
    slideshowPool.length > 0 ? slideshowPool[slideIdx % slideshowPool.length]?.id : null;

  useEffect(() => {
    if (isSlideshowRunning && slideshowPool.length === 0) {
      setIsSlideshowRunning(false);
    }
  }, [isSlideshowRunning, slideshowPool.length]);

  useEffect(() => {
    if (!isSlideshowRunning || !currentSlideItemId) return;
    const target = slideshowPoolRef.current.find((item) => item.id === currentSlideItemId);
    if (!target) return;
    pushItemToStage(target, { isSlide: true, intervalSec: slideInterval }).catch((err) =>
      console.error('Slideshow push error:', err)
    );
  }, [isSlideshowRunning, currentSlideItemId, slideInterval, pushItemToStage]);

  useEffect(() => {
    if (!isSlideshowRunning || slideshowPool.length <= 1) return;
    const timer = setInterval(() => {
      const len = slideshowPoolRef.current.length;
      if (len > 0) setSlideIdx((prev) => (prev + 1) % len);
    }, Math.max(2, slideInterval) * 1000);
    return () => clearInterval(timer);
  }, [isSlideshowRunning, slideshowPool.length, slideInterval]);

  // Audio BGM Control
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isBgmMuted ? 0 : bgmVolume;
  }, [bgmVolume, isBgmMuted]);

  const handleToggleBgm = async () => {
    const audio = audioRef.current;
    if (!audio || !bgmUrl) {
      alert('กรุณาเลือกไฟล์เสียงหรือระบุลิงก์เพลงประกอบ (BGM) ก่อนครับ');
      return;
    }
    try {
      if (isBgmPlaying) {
        audio.pause();
      } else {
        await audio.play();
      }
    } catch (err) {
      console.error('BGM playback error:', err);
      alert('ไม่สามารถเล่นเสียงอัตโนมัติได้ กรุณากดเล่นอีกครั้งหรือตรวจสอบไฟล์เสียง');
    }
  };

  const handleBgmFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (bgmBlobUrlRef.current) {
      URL.revokeObjectURL(bgmBlobUrlRef.current);
    }
    const blobUrl = URL.createObjectURL(file);
    bgmBlobUrlRef.current = blobUrl;
    setBgmUrl(blobUrl);
    setBgmFileName(file.name);
    setIsBgmPlaying(false);
    e.target.value = '';
  };

  const handleSaveBgmUrl = async () => {
    if (!eventId || !bgmUrl.startsWith('http')) {
      alert('รองรับเฉพาะการบันทึกลิงก์ URL (http/https) ลงระบบครับ');
      return;
    }
    setIsSavingBgm(true);
    try {
      await mergeEventMetaData({ bgm_url: bgmUrl.trim() });
      alert('✅ บันทึกลิงก์เพลง BGM ประจำงานเรียบร้อยแล้ว');
    } catch (err: any) {
      alert(`บันทึกไม่สำเร็จ: ${err.message}`);
    } finally {
      setIsSavingBgm(false);
    }
  };

  const handleStartSlideshow = () => {
    if (slideshowPool.length === 0) {
      alert('ยังไม่มีรายชื่อที่เปิดเผยแล้วในกลุ่มที่เลือกสำหรับแสดงสไลด์ครับ');
      return;
    }
    if (isSlideshowRunning) {
      setIsSlideshowRunning(false);
      return;
    }
    setIsSlideshowRunning(true);
    if (bgmUrl && !isBgmPlaying && audioRef.current) {
      audioRef.current.play().catch(() => { });
    }
  };

  // Inline Sequence Update (Re-sort immediately)
  const handleUpdateSequence = async (item: RoleAssignment, rawVal: string) => {
    const parsed = parseInt(rawVal, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed === item.sequence_order) return;

    setSavingSeqId(item.id);
    setAssignments((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, sequence_order: parsed } : a))
    );

    const { error } = await supabase
      .from('funeral_role_assignments')
      .update({ sequence_order: parsed, updated_at: new Date().toISOString() })
      .eq('id', item.id);

    setSavingSeqId(null);
    if (error) {
      console.error('Update sequence error:', error);
      alert(`บันทึกลำดับไม่สำเร็จ: ${error.message}`);
      fetchAssignments(activeSessionId);
    }
  };

  // Swap Sequence Order Up/Down inside same role group
  const handleMoveSequence = async (roleType: string, idx: number, direction: -1 | 1) => {
    const group = groupedRoles[roleType] || [];
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= group.length) return;

    const reordered = [...group];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const updates = reordered.map((row, i) => ({
      id: row.id,
      sequence_order: i + 1,
    }));

    setAssignments((prev) =>
      prev.map((a) => {
        const hit = updates.find((u) => u.id === a.id);
        return hit ? { ...a, sequence_order: hit.sequence_order } : a;
      })
    );

    const results = await Promise.all(
      updates.map((u) =>
        supabase
          .from('funeral_role_assignments')
          .update({ sequence_order: u.sequence_order, updated_at: new Date().toISOString() })
          .eq('id', u.id)
      )
    );
    if (results.some((r) => r.error)) {
      alert('จัดลำดับบางรายการไม่สำเร็จ กำลังโหลดข้อมูลล่าสุด');
      fetchAssignments(activeSessionId);
    }
  };
// Jump Sequence Order to exact 1-based rank inside same role group (re-indexes 1..N)
  const handleJumpSequence = async (roleType: string, itemId: string, rawVal: string | number) => {
    const group = groupedRoles[roleType] || [];
    if (group.length === 0) return;
    const parsed = typeof rawVal === 'number' ? rawVal : parseInt(rawVal, 10);
    if (Number.isNaN(parsed)) return;

    const currentIdx = group.findIndex((row) => row.id === itemId);
    if (currentIdx === -1) return;
    const targetIdx = Math.max(0, Math.min(parsed - 1, group.length - 1));
    if (currentIdx === targetIdx) return;

    const reordered = [...group];
    const [moved] = reordered.splice(currentIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    const updates = reordered.map((row, i) => ({
      id: row.id,
      sequence_order: i + 1,
    }));

    setSavingSeqId(itemId);
    setAssignments((prev) =>
      prev.map((a) => {
        const hit = updates.find((u) => u.id === a.id);
        return hit ? { ...a, sequence_order: hit.sequence_order } : a;
      })
    );
    if (roleType === 'pangsukul' && onAirSetNumber !== null) {
      setOnAirSetNumber(null);
    }

    const results = await Promise.all(
      updates.map((u) =>
        supabase
          .from('funeral_role_assignments')
          .update({ sequence_order: u.sequence_order, updated_at: new Date().toISOString() })
          .eq('id', u.id)
      )
    );
    setSavingSeqId(null);
    if (results.some((r) => r.error)) {
      alert('จัดลำดับบางรายการไม่สำเร็จ กำลังโหลดข้อมูลล่าสุด');
      fetchAssignments(activeSessionId);
    }
  };
  // Toggle Completed (tick crossed out)
  const handleToggleCompleted = async (item: RoleAssignment) => {
    const nextVal = !item.is_completed;
    setAssignments((prev) => prev.map((a) => (a.id === item.id ? { ...a, is_completed: nextVal } : a)));
    const { error } = await supabase
      .from('funeral_role_assignments')
      .update({ is_completed: nextVal, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    if (error) {
      alert(`อัปเดตสถานะไม่สำเร็จ: ${error.message}`);
      fetchAssignments(activeSessionId);
    }
  };

  const handleCompleteSet = async (setObj: PairingSet, markDone: boolean) => {
    const ids = setObj.rows.map((r) => r.guest.id);
    if (ids.length === 0) return;
    setAssignments((prev) =>
      prev.map((a) => (ids.includes(a.id) ? { ...a, is_completed: markDone } : a))
    );
    const { error } = await supabase
      .from('funeral_role_assignments')
      .update({ is_completed: markDone, updated_at: new Date().toISOString() })
      .in('id', ids);
    if (error) {
      alert(`อัปเดตสถานะทั้งชุดไม่สำเร็จ: ${error.message}`);
      fetchAssignments(activeSessionId);
    }
  };

  // Pairing Config Controls
  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );
  const pangsukulGuests = useMemo(() => groupedRoles['pangsukul'] || [], [groupedRoles]);
  const pangsukulMonks = useMemo(() => groupedRoles['monk_chanting'] || [], [groupedRoles]);
  const cremationChairItem = useMemo(
    () => (groupedRoles['cremation_chair'] || [])[0] || null,
    [groupedRoles]
  );

  // กำหนดโหมดชุดประธาน: ใช้ค่าที่บันทึกไว้ก่อน ถ้ายังไม่เคยระบุใช้ตามรอบพิธี (cremation = มี, chanting/watering = ไม่มี)
  const effectiveHasPresiding = useMemo(() => {
    if (typeof pairingConfig.hasPresidingSet === 'boolean') {
      return pairingConfig.hasPresidingSet;
    }
    return activeSession?.ceremony_type === 'cremation' || Boolean(cremationChairItem);
  }, [pairingConfig.hasPresidingSet, activeSession?.ceremony_type, cremationChairItem]);

  const presidingGuest = useMemo(
    () => (effectiveHasPresiding ? pangsukulGuests[0] || null : null),
    [effectiveHasPresiding, pangsukulGuests]
  );
  const presidingMonk = useMemo(
    () => (presidingGuest ? pangsukulMonks[0] || null : null),
    [presidingGuest, pangsukulMonks]
  );
  const effectiveSkipPresiding = Boolean(
    presidingGuest && pairingConfig.skipPresidingMonk !== false
  );
  const monkOffset = effectiveSkipPresiding ? 1 : 0;
  const monksForSets = useMemo(
    () => (effectiveSkipPresiding ? pangsukulMonks.slice(1) : pangsukulMonks),
    [effectiveSkipPresiding, pangsukulMonks]
  );
  const regularGuests = useMemo(
    () => (presidingGuest ? pangsukulGuests.slice(1) : pangsukulGuests),
    [presidingGuest, pangsukulGuests]
  );
  const guestOrderOffset = presidingGuest ? 1 : 0;
  const regularSetSizes = useMemo(
    () => getRegularSetSizes(pairingConfig, effectiveHasPresiding),
    [pairingConfig, effectiveHasPresiding]
  );
  const pangsukulSets = useMemo(
    () => buildPangsukulSets(regularGuests, monksForSets, pairingConfig, regularSetSizes),
    [regularGuests, monksForSets, pairingConfig, regularSetSizes]
  );

  const isChairMatchingGuest = useMemo(
    () => Boolean(cremationChairItem && presidingGuest && isSameAttendee(cremationChairItem, presidingGuest)),
    [cremationChairItem, presidingGuest]
  );

  const handleToggleHasPresiding = (nextEnabled: boolean) => {
    setPairingConfig((prev) => {
      const currentRegular = getRegularSetSizes(prev, effectiveHasPresiding);
      return {
        ...prev,
        hasPresidingSet: nextEnabled,
        setSizes: nextEnabled ? [1, ...currentRegular] : currentRegular,
      };
    });
    if (onAirSetNumber !== null) setOnAirSetNumber(null);
  };

  const handleSetSizeOverride = (regularSetIdx: number, nextSize: number) => {
    const clamped = Math.max(1, nextSize);
    setPairingConfig((prev) => {
      const nextRegular = [...getRegularSetSizes(prev, effectiveHasPresiding)];
      while (nextRegular.length <= regularSetIdx) {
        nextRegular.push(prev.defaultSize);
      }
      nextRegular[regularSetIdx] = clamped;
      return {
        ...prev,
        hasPresidingSet: effectiveHasPresiding,
        setSizes: effectiveHasPresiding ? [1, ...nextRegular] : nextRegular,
      };
    });
  };

  const handleApplyDefaultSize = (size: number) => {
    const clamped = Math.max(1, size);
    setCustomDefaultSize(String(clamped));
    setPairingConfig((prev) => ({
      ...prev,
      defaultSize: clamped,
      hasPresidingSet: effectiveHasPresiding,
      setSizes: effectiveHasPresiding ? [1, clamped] : [clamped],
    }));
  };

  // สลับ / เลื่อนตำแหน่งทั้งชุด (ย้ายแขกทั้งก้อนและขนาดชุดไปด้วย ส่วนพระสงฆ์คงลำดับเดิม)
  const handleMoveSet = async (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= pangsukulSets.length ||
      toIdx >= pangsukulSets.length
    ) {
      return;
    }

    const reorderedSets = [...pangsukulSets];
    const [movedSet] = reorderedSets.splice(fromIdx, 1);
    reorderedSets.splice(toIdx, 0, movedSet);

    const newRegularSizes = reorderedSets.map((s) => s.rows.length);
    const reorderedRegularGuests = reorderedSets.flatMap((s) => s.rows.map((r) => r.guest));
    const newAllGuests = presidingGuest
      ? [presidingGuest, ...reorderedRegularGuests]
      : reorderedRegularGuests;

    const updates = newAllGuests.map((row, i) => ({
      id: row.id,
      sequence_order: i + 1,
    }));

    const nextConfig: PairingConfig = {
      ...pairingConfig,
      hasPresidingSet: effectiveHasPresiding,
      skipPresidingMonk: pairingConfig.skipPresidingMonk !== false,
      setSizes: effectiveHasPresiding ? [1, ...newRegularSizes] : newRegularSizes,
    };

    setIsMovingSet(true);
    setAssignments((prev) =>
      prev.map((a) => {
        const hit = updates.find((u) => u.id === a.id);
        return hit ? { ...a, sequence_order: hit.sequence_order } : a;
      })
    );
    setPairingConfig(nextConfig);
    if (onAirSetNumber !== null && onAirSetNumber > 0) {
      setOnAirSetNumber(null);
    }

    try {
      const results = await Promise.all(
        updates.map((u) =>
          supabase
            .from('funeral_role_assignments')
            .update({ sequence_order: u.sequence_order, updated_at: new Date().toISOString() })
            .eq('id', u.id)
        )
      );
      if (results.some((r) => r.error)) {
        throw new Error('อัปเดตลำดับบางรายชื่อไม่สำเร็จ');
      }
      await mergeEventMetaData({ pangsukul_pairing: nextConfig });
    } catch (err: any) {
      alert(`ย้ายสลับชุดไม่สำเร็จ: ${err.message || ''}`);
      fetchAssignments(activeSessionId);
    } finally {
      setIsMovingSet(false);
    }
  };

  const handleSavePairingConfig = async () => {
    if (!eventId) return;
    setIsSavingPairing(true);
    try {
      // จัดเลข sequence_order ของ pangsukul ให้เรียง 1..N ไม่ซ้ำกันก่อนบันทึก
      const normalizedUpdates = pangsukulGuests.map((g, i) => ({
        id: g.id,
        sequence_order: i + 1,
      }));
      const dirtyUpdates = normalizedUpdates.filter((u, idx) => {
        const cur = pangsukulGuests[idx];
        return cur && cur.sequence_order !== u.sequence_order;
      });
      if (dirtyUpdates.length > 0) {
        await Promise.all(
          dirtyUpdates.map((u) =>
            supabase
              .from('funeral_role_assignments')
              .update({ sequence_order: u.sequence_order, updated_at: new Date().toISOString() })
              .eq('id', u.id)
          )
        );
      }

      const normalizedConfig: PairingConfig = {
        ...pairingConfig,
        hasPresidingSet: effectiveHasPresiding,
        skipPresidingMonk: pairingConfig.skipPresidingMonk !== false,
        setSizes: effectiveHasPresiding ? [1, ...regularSetSizes] : regularSetSizes,
      };
      await mergeEventMetaData({ pangsukul_pairing: normalizedConfig });
      setPairingConfig(normalizedConfig);
      alert('✅ บันทึกการจัดชุดและลำดับทอดผ้าบังสุกุลเรียบร้อยแล้ว');
    } catch (err: any) {
      alert(`บันทึกการจัดชุดไม่สำเร็จ: ${err.message}`);
    } finally {
      setIsSavingPairing(false);
    }
  };

  // Documents Save
  const handleSaveDocuments = async () => {
    if (!eventId) return;
    setIsSavingDoc(true);
    try {
      await mergeEventMetaData({ documents: docs });
      setIsEditingDoc(false);
    } catch (err: any) {
      alert(`บันทึกเอกสารไม่สำเร็จ: ${err.message}`);
    } finally {
      setIsSavingDoc(false);
    }
  };

  // SOS Speech-to-Text & Send
  const handleSosSpeech = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('เบราว์เซอร์ของคุณไม่รองรับการพิมพ์ด้วยเสียง (แนะนำ Chrome)');
      return;
    }
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'th-TH';
    recognition.interimResults = false;
    recognition.onstart = () => setIsListeningSos(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setSosMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setIsListeningSos(false);
    recognition.onend = () => setIsListeningSos(false);
    recognition.start();
  };

  const handleSendSos = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!sosMessage.trim() || !eventId) return;
    setIsSendingSos(true);
    try {
      const { error } = await supabase.from('event_live_messages').insert([
        {
          event_id: eventId,
          message_text: `[พิธีกร MC Live]: ${sosMessage.trim()}`,
          sender_name: 'พิธีกร (MC Live)',
          sender_role: 'mc',
          target_screen: 'sm',
          is_approved: false,
        },
      ]);
      if (error) throw error;
      alert('📡 ส่งข้อความแจ้งผู้ควบคุมงาน (SOS) สำเร็จแล้ว');
      setSosMessage('');
      setShowSosModal(false);
    } catch (err: any) {
      alert(`❌ ส่งข้อความไม่สำเร็จ: ${err.message}`);
    } finally {
      setIsSendingSos(false);
    }
  };

  // Derived Message Lists for Marquee & Inbox
  const controllerMessages = useMemo(
    () => allMessages.filter((m) => isControllerMsg(m.sender_role)),
    [allMessages]
  );

  const guestApprovedMessages = useMemo(
    () => allMessages.filter((m) => isGuestMsg(m.sender_role) && m.is_approved !== false),
    [allMessages]
  );

  const activeMarqueeText = useMemo(() => {
    const source =
      marqueeMode === 'controller'
        ? controllerMessages.filter((m) => m.pinnedOnMarquee !== false)
        : guestApprovedMessages;

    if (source.length === 0) {
      return marqueeMode === 'controller'
        ? 'ยังไม่มีข้อความแจ้งเตือนจากผู้ควบคุมการรันงาน'
        : 'ยังไม่มีข้อความคำไว้อาลัยจากผู้มาร่วมงาน';
    }

    return source
      .map((m) => {
        const t = m.created_at
          ? new Date(m.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
          : '';
        return `${t ? `[${t}] ` : ''}${m.message_text}${m.sender_name ? ` — ${m.sender_name}` : ''}`;
      })
      .join('   ✦   ');
  }, [marqueeMode, controllerMessages, guestApprovedMessages]);

  // Script Variable Replacement
  const formatRoleText = (roleType: string): { text: string; isRevealed: boolean } => {
    const items = groupedRoles[roleType] || [];
    const revealed = items.filter((a) => a.is_revealed);

    if (revealed.length === 0) {
      return {
        text: `⏳ [รอยืนยันรายชื่อ: ${ROLE_META[roleType]?.label || roleType}]`,
        isRevealed: false,
      };
    }

    const lines = revealed.map((item, idx) => {
      const att = item.event_attendees;
      const extra = item.extra_details || {};
      const fullName = `${att?.prefix || ''}${att?.fullname || ''}`.trim();
      const posOrg = [att?.position, att?.organization].filter(Boolean).join(' ');
      const rel = att?.bio_note ? ` (${att.bio_note})` : '';

      if (roleType === 'co_host_group') {
        return `${idx + 1}. ${item.group_name ? `คณะ${item.group_name} นำโดย ` : ''}${fullName}${posOrg ? ` ${posOrg}` : ''}`;
      }
      if (roleType === 'wreath_giver') {
        return `${idx + 1}. ${fullName}${posOrg ? ` ${posOrg}` : ''}${extra.wreath_style ? ` (${extra.wreath_style})` : ''}`;
      }
      if (roleType === 'donation_recipient') {
        const orgLabel = extra.org_name || att?.organization || '';
        const locationText = [
          extra.affiliation,
          [extra.district ? `อ.${extra.district}` : '', extra.province ? `จ.${extra.province}` : ''].filter(Boolean).join(' '),
        ].filter(Boolean).join(' ');
        const itemsText = formatDonationItemsSummary(parseDonatedItems(extra)) || extra.items || '';
        const giftParts = [
          showCashOnMc && extra.cash_amount ? `เงินมอบทุน ${extra.cash_amount}` : '',
          itemsText,
        ].filter(Boolean).join(' และ ');
        const repText =
          fullName && fullName !== orgLabel
            ? ` (ผู้รับมอบ: ${fullName}${att?.position ? ` ${att.position}` : ''})`
            : posOrg ? ` (${posOrg})` : '';
        return `${idx + 1}. ${orgLabel || fullName}${locationText ? ` ${locationText}` : ''}${repText}${giftParts ? ` — รับมอบ${giftParts}` : ''}`;
      }
      if (roleType === 'performance_group') {
        return `ชุดการแสดง "${extra.act_name || fullName}" จาก${extra.org_name || att?.organization || '-'} | ผู้ฝึกสอน: ${extra.trainers || '-'} | ผู้อำนวยการฝึกสอน: ${extra.director || '-'}`;
      }
      return `${revealed.length > 1 ? `${idx + 1}. ` : ''}${fullName}${posOrg ? ` ${posOrg}` : ''}${rel}`;
    });

    return { text: lines.join('\n'), isRevealed: true };
  };

  const renderScriptWithVariables = (scriptText: string) => {
    if (!scriptText) return <span className="text-slate-500 italic">ไม่มีบทพูดในบล็อกนี้</span>;

    const deceasedName = eventData?.meta_data?.deceased_name || eventData?.title || '[ชื่อผู้วายชนม์]';
    const parts = scriptText.split(/(\{\{[A-Z_]+\}\})/g);

    return parts.map((part, i) => {
      if (part === '{{DECEASED_NAME}}') {
        return (
          <span key={i} className="text-amber-300 font-black underline decoration-amber-500/40 underline-offset-4">
            {deceasedName}
          </span>
        );
      }

      const matchedRole = Object.entries(ROLE_META).find(([, meta]) => meta.placeholder === part);
      if (matchedRole) {
        const [roleKey] = matchedRole;
        const { text, isRevealed } = formatRoleText(roleKey);
        return (
          <span
            key={i}
            className={`inline-block my-1.5 px-3 py-1.5 rounded-xl whitespace-pre-line border align-middle ${isRevealed
              ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300 font-bold'
              : 'bg-amber-950/50 border-amber-500/50 text-amber-300 text-base font-bold animate-pulse'
              }`}
          >
            {text}
          </span>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  const toggleGroup = (roleType: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [roleType]: !prev[roleType] }));
  };

  const currentCue = cues[currentCueIdx] || null;
  const effectiveScriptFontSize = isCompactLeft ? Math.min(fontSize, 18) : fontSize;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#020617] text-slate-100 flex flex-col font-sans">
      {/* Hidden Audio Element for Background Music */}
      <audio
        ref={audioRef}
        src={bgmUrl || undefined}
        loop
        preload="auto"
        onPlay={() => setIsBgmPlaying(true)}
        onPause={() => setIsBgmPlaying(false)}
        onError={() => setIsBgmPlaying(false)}
      />

      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes mcMarqueeScroll {
              0% { transform: translateX(100%); }
              100% { transform: translateX(-100%); }
            }
            .mc-marquee-track {
              display: inline-block;
              white-space: nowrap;
              animation: mcMarqueeScroll 34s linear infinite;
            }
            .mc-marquee-paused {
              animation-play-state: paused;
            }
            @media (min-width: 1024px) {
              .mc-left-pane {
                flex: 0 0 var(--mc-left-pct, 70%);
                width: var(--mc-left-pct, 70%);
                max-width: var(--mc-left-pct, 70%);
              }
              .mc-right-pane {
                flex: 1 1 0%;
                min-width: 0;
              }
            }
          `,
        }}
      />

      {/* ================= STICKY HEADER ================= */}
      <header className="shrink-0 sticky top-0 z-40 bg-[#0b1430]/95 backdrop-blur-xl border-b border-white/10 shadow-xl px-3 md:px-4 py-2">
        <div className="max-w-[1800px] mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* ซ้าย: ปุ่มกลับ + ชื่อหน้า */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={eventId ? `/funeraleventdashboard/${eventId}` : '/eventhub'}
              className="p-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-colors shrink-0"
              title="กลับแดชบอร์ดงานศพ"
            >
              <ArrowLeft size={17} />
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm font-black text-white flex items-center gap-1.5 truncate">
                <Mic className="text-amber-400 shrink-0" size={16} /> พิธีกรงานศพ (MC Live)
              </h1>
              <p className="text-[10px] text-slate-400 truncate max-w-[170px] sm:max-w-[230px]">
                {eventData?.title || 'ระบบอ่านสคริปต์และคิวพิธีกรแบบ Realtime'}
              </p>
            </div>
          </div>

          {/* กลาง: เลือกรอบพิธี + แถบสไลด์ปรับสัดส่วนซ้าย-ขวา */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar size={14} className="text-cyan-400 hidden sm:block" />
              <select
                value={activeSessionId}
                onChange={(e) => {
                  setActiveSessionId(e.target.value);
                  setIsSlideshowRunning(false);
                  setOnAirItemId(null);
                  setOnAirSetNumber(null);
                }}
                className="bg-black/60 border border-cyan-500/40 text-cyan-300 text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none cursor-pointer max-w-[210px] sm:max-w-none"
              >
                {sessions.length === 0 && <option value="">ยังไม่มีรอบพิธี</option>}
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.start_time} น.)
                  </option>
                ))}
              </select>
            </div>

            {/* แถบสไลด์ปรับสัดส่วนพื้นที่ซ้าย (สคริปต์) / ขวา (รายชื่อ) */}
            <div
              className="flex items-center gap-1.5 bg-black/60 border border-white/10 rounded-xl px-2.5 py-1 text-[10px] font-bold select-none"
              title="เลื่อนสไลด์เพื่อปรับสัดส่วนหน้าจอ หรือคลิกตัวเลขเพื่อลัดไปยัง 70/30, 50/50, 30/70"
            >
              <button
                type="button"
                onClick={() => setLeftPanePct(70)}
                className={`flex items-center gap-1 font-mono transition-colors whitespace-nowrap ${leftPanePct >= 65 ? 'text-amber-400' : 'text-slate-400 hover:text-amber-300'
                  }`}
                title="ลัดไปสคริปต์ 70% / รายชื่อ 30%"
              >
                <FileText size={11} />
                <span className="hidden xl:inline">สคริปต์</span>
                <span>{leftPanePct}%</span>
              </button>

              <input
                type="range"
                min={25}
                max={75}
                step={1}
                value={leftPanePct}
                onChange={(e) => setLeftPanePct(Number(e.target.value))}
                aria-label="ปรับสัดส่วนพื้นที่หน้าจอซ้ายขวา"
                className="w-20 sm:w-24 h-1.5 accent-cyan-400 cursor-pointer"
              />

              <button
                type="button"
                onClick={() => setLeftPanePct(30)}
                className={`flex items-center gap-1 font-mono transition-colors whitespace-nowrap ${leftPanePct <= 35 ? 'text-cyan-400' : 'text-slate-400 hover:text-cyan-300'
                  }`}
                title="ลัดไปสคริปต์ 30% / รายชื่อ 70%"
              >
                <span>{100 - leftPanePct}%</span>
                <span className="hidden xl:inline">รายชื่อ</span>
                <Users size={11} />
              </button>

              <button
                type="button"
                onClick={() => setLeftPanePct(50)}
                className={`ml-0.5 px-1.5 py-0.5 rounded border text-[9px] font-mono transition-all ${leftPanePct === 50
                  ? 'bg-teal-500/25 border-teal-400 text-teal-300'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                title="แบ่งครึ่ง 50 / 50"
              >
                50/50
              </button>
            </div>
          </div>

          {/* ขวา: จัดชุดบังสุกุล, SOS, ฟอนต์, แก้ไขสคริปต์, จัดคิว, นาฬิกา */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPairingModal(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/40 rounded-xl text-[11px] font-bold transition-all"
              title="เปิดมุมมองจัดชุดทอดผ้าบังสุกุลคู่ขนาน แขก-พระสงฆ์"
            >
              <Layers size={13} />
              <span className="hidden sm:inline">จัดชุดบังสุกุล</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSosModal(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-red-950/60 hover:bg-red-700/70 text-red-300 hover:text-white border border-red-500/50 rounded-xl text-[11px] font-black transition-all"
              title="ส่งข้อความ SOS แจ้งผู้ควบคุมงาน"
            >
              <AlertTriangle size={13} className="animate-pulse" /> SOS
            </button>

            <div className="flex items-center bg-black/50 border border-white/10 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(14, s - 2))}
                className="p-1 hover:bg-white/10 rounded-lg text-slate-300"
                title="ลดขนาดอักษร"
              >
                <ZoomOut size={13} />
              </button>
              <span className="px-1.5 text-[10px] font-mono font-bold text-amber-400">{fontSize}px</span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(40, s + 2))}
                className="p-1 hover:bg-white/10 rounded-lg text-slate-300"
                title="เพิ่มขนาดอักษร"
              >
                <ZoomIn size={13} />
              </button>
            </div>

            {eventId && (
              <>
                <Link
                  href={`/officialeventdashboard/script-builder?event_id=${eventId}&source=dashboard`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-[11px] font-bold border border-white/10 transition-colors"
                  title="เปิดหน้าสร้าง/แก้ไขสคริปต์พิธีกร (แท็บใหม่)"
                >
                  <FileText size={13} className="text-cyan-400" />
                  <span className="hidden xl:inline">แก้ไขสคริปต์</span>
                </Link>

                <Link
                  href={`/funeraleventdashboard/roles?event_id=${eventId}`}
                  className="hidden md:flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-[11px] font-bold border border-white/10 transition-colors"
                  title="ไปหน้าจัดการบทบาทและเปิดเผยรายชื่อ"
                >
                  <Settings2 size={13} className="text-emerald-400" />
                  <span className="hidden xl:inline">จัดคิว</span>
                </Link>
              </>
            )}

            <div className="hidden sm:block text-right border-l border-white/10 pl-2">
              <div className="text-sm font-mono font-black text-cyan-400 leading-none">{currentTime || '--:--:--'}</div>
              <div className="text-[8px] text-slate-500 font-bold uppercase mt-0.5">LIVE TIME</div>
            </div>
          </div>
        </div>
      </header>

      {/* ================= MARQUEE BAR (สลับโหมด ผู้ร่วมงาน / ผู้ควบคุมงาน) ================= */}
      <div className="shrink-0 bg-[#060c1d] border-b border-white/10 px-3 md:px-4 py-1.5">
        <div className="max-w-[1800px] mx-auto flex items-center gap-2.5">
          <div className="flex items-center gap-1 shrink-0 bg-black/50 p-0.5 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setMarqueeMode('guest')}
              className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition-all ${marqueeMode === 'guest'
                ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              <Heart size={11} />
              <span className="hidden sm:inline">ผู้ร่วมงาน</span> ({guestApprovedMessages.length})
            </button>
            <button
              type="button"
              onClick={() => setMarqueeMode('controller')}
              className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition-all ${marqueeMode === 'controller'
                ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              <Megaphone size={11} />
              <span className="hidden sm:inline">ผู้ควบคุมงาน</span> ({controllerMessages.length})
            </button>
          </div>

          <div className="flex-1 overflow-hidden relative h-6 flex items-center">
            <div
              className={`mc-marquee-track text-xs font-bold tracking-wide ${marqueeMode === 'controller' ? 'text-amber-300' : 'text-emerald-300'
                } ${isMarqueePaused ? 'mc-marquee-paused' : ''}`}
            >
              {activeMarqueeText}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMarqueePaused((p) => !p)}
            className="p-1 text-slate-400 hover:text-white bg-white/5 rounded shrink-0"
            title={isMarqueePaused ? 'เล่นอักษรวิ่ง' : 'หยุดอักษรวิ่งชั่วคราว'}
          >
            {isMarqueePaused ? <Play size={12} /> : <Pause size={12} />}
          </button>
        </div>
      </div>

      {/* ================= MAIN WORKSPACE (ปรับสัดส่วนอิสระด้วยสไลด์ & ลากเส้นแบ่งกลาง) ================= */}
      {!eventId ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
          <Flame size={40} className="text-slate-600" />
          <p className="text-base font-bold text-white">ไม่พบรหัสงาน (event_id)</p>
          <Link
            href="/eventhub"
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-xl"
          >
            กลับหน้า EventHub
          </Link>
        </div>
      ) : isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="animate-spin text-amber-400" size={32} />
          <span className="text-sm font-bold">กำลังโหลดหน้าจอพิธีกร...</span>
        </div>
      ) : (
        <div
          ref={workspaceRef}
          style={{ '--mc-left-pct': `${leftPanePct}%` } as React.CSSProperties}
          className="flex-1 min-h-0 max-w-[1800px] w-full mx-auto flex flex-col lg:flex-row gap-4 lg:gap-0 p-3 md:p-4 lg:overflow-hidden"
        >
          {/* ================= ฝั่งซ้าย: สคริปต์ & เอกสารอ่าน ================= */}
          <div className="mc-left-pane w-full lg:w-auto flex flex-col gap-3 min-w-0 lg:min-h-0 lg:h-full">
            <div className="shrink-0 flex gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setMainTab('script')}
                className={`flex-1 py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition-all truncate ${mainTab === 'script' ? 'bg-amber-500 text-black shadow-md' : 'text-slate-400 hover:text-white'
                  }`}
              >
                <Mic size={14} className="shrink-0" />
                <span className="truncate">
                  {isCompactLeft ? `สคริปต์ (${cues.length})` : `สคริปต์พิธีการ (${cues.length} คิว)`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMainTab('documents')}
                className={`flex-1 py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition-all truncate ${mainTab === 'documents' ? 'bg-cyan-500 text-black shadow-md' : 'text-slate-400 hover:text-white'
                  }`}
              >
                <BookOpen size={14} className="shrink-0" />
                <span className="truncate">
                  {isCompactLeft ? 'เอกสารอ่าน' : 'เอกสารอ่าน (ประวัติ / สำนึกฯ / บทอาลัย)'}
                </span>
              </button>
            </div>

            {mainTab === 'script' && (
              <div className="flex-1 min-h-0 flex flex-col">
                {currentCue ? (
                  <div
                    className={`bg-[#0f172a] border border-amber-500/30 rounded-2xl shadow-2xl flex flex-col flex-1 min-h-0 ${isCompactLeft ? 'p-4' : 'p-5 md:p-6'
                      }`}
                  >
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 mb-4">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="px-2.5 py-0.5 rounded-lg bg-amber-500 text-black font-mono font-black text-xs">
                          คิวที่ {currentCue.sort_order} / {cues.length}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded-lg border border-cyan-500/30">
                          {currentCue.start_time || '--:--'}
                        </span>
                        <h2 className={`${isCompactLeft ? 'text-sm' : 'text-lg'} font-black text-white truncate`}>
                          {currentCue.title}
                        </h2>
                      </div>
                      {!isCompactLeft && (
                        <span className="text-xs font-bold text-teal-300 bg-teal-950/50 px-2.5 py-1 rounded-lg border border-teal-500/30">
                          ผู้พูด: {currentCue.speaker_role || 'MC'}
                        </span>
                      )}
                    </div>

                    {currentCue.details && (
                      <div className="shrink-0 mb-3 px-3 py-2 bg-cyan-950/30 border-l-4 border-cyan-400 rounded-r-lg text-xs text-cyan-200 italic">
                        <strong className="not-italic text-cyan-400 mr-1.5">[คิวเวที]:</strong>
                        {currentCue.details}
                      </div>
                    )}

                    <div
                      className="flex-1 min-h-[260px] lg:min-h-0 leading-relaxed text-slate-100 whitespace-pre-wrap overflow-y-auto custom-scrollbar pr-1.5"
                      style={{ fontSize: `${effectiveScriptFontSize}px`, lineHeight: 1.75 }}
                    >
                      {renderScriptWithVariables(currentCue.main_script)}
                    </div>

                    {currentCue.sub_script && (
                      <div className="shrink-0 mt-3 p-3 bg-black/40 border border-orange-500/20 rounded-xl text-xs text-orange-200/80">
                        <span className="text-[10px] font-black uppercase text-orange-400 block mb-0.5">ข้อมูลเสริม / คั่นเวลา</span>
                        {currentCue.sub_script}
                      </div>
                    )}

                    <div className="shrink-0 mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentCueIdx((prev) => Math.max(0, prev - 1))}
                        disabled={currentCueIdx === 0}
                        className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white font-bold text-xs rounded-xl flex items-center gap-1 transition-all"
                      >
                        <ChevronLeft size={16} />
                        {isCompactLeft ? 'ก่อนหน้า' : 'คิวก่อนหน้า'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentCueIdx((prev) => Math.min(cues.length - 1, prev + 1))}
                        disabled={currentCueIdx >= cues.length - 1}
                        className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-30 text-black font-black text-xs rounded-xl flex items-center gap-1 transition-all shadow-lg"
                      >
                        {isCompactLeft ? 'ถัดไป' : 'คิวถัดไป'}
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-[280px] bg-slate-900/50 border border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
                    <FileText size={36} className="text-slate-600 mb-3" />
                    <p className="text-sm font-bold text-slate-300">ยังไม่มีสคริปต์ในงานนี้</p>
                    <Link
                      href={`/officialeventdashboard/script-builder?event_id=${eventId}&source=dashboard`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-xl"
                    >
                      ไปหน้าสร้างสคริปต์
                    </Link>
                  </div>
                )}
              </div>
            )}

            {mainTab === 'documents' && (
              <div className="flex-1 min-h-0 bg-[#0f172a] border border-cyan-500/30 rounded-2xl p-4 md:p-5 flex flex-col shadow-2xl">
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 mb-3">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'bio', label: isCompactLeft ? 'ประวัติ' : 'ประวัติผู้วายชนม์', icon: BookOpen },
                      { id: 'royal_grace', label: isCompactLeft ? 'สำนึกฯ' : 'สำนึกในพระมหากรุณาธิคุณ', icon: ScrollText },
                      { id: 'eulogy', label: 'บทอาลัย', icon: Heart },
                    ].map((d) => {
                      const Icon = d.icon;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => { setDocTab(d.id as any); setIsEditingDoc(false); }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-all ${docTab === d.id
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                            : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                            }`}
                        >
                          <Icon size={13} /> {d.label}
                        </button>
                      );
                    })}
                  </div>

                  {isEditingDoc ? (
                    <button
                      type="button"
                      onClick={handleSaveDocuments}
                      disabled={isSavingDoc}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-black flex items-center gap-1"
                    >
                      {isSavingDoc ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                      บันทึก
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingDoc(true)}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 border border-white/10"
                    >
                      <Edit3 size={12} /> แก้ไข
                    </button>
                  )}
                </div>

                {isEditingDoc ? (
                  <textarea
                    value={docs[docTab]}
                    onChange={(e) => setDocs((prev) => ({ ...prev, [docTab]: e.target.value }))}
                    placeholder="วางหรือพิมพ์เนื้อหาเอกสารสำหรับพิธีกรอ่านหน้างาน..."
                    className="flex-1 min-h-[300px] lg:min-h-0 w-full bg-black/60 border border-cyan-500/40 rounded-xl p-4 text-sm text-white outline-none resize-none leading-relaxed custom-scrollbar"
                  />
                ) : (
                  <div
                    className="flex-1 min-h-[300px] lg:min-h-0 overflow-y-auto custom-scrollbar pr-1.5 text-slate-100 whitespace-pre-wrap"
                    style={{ fontSize: `${effectiveScriptFontSize}px`, lineHeight: 1.8 }}
                  >
                    {docs[docTab] || (
                      <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs">
                        <p>ยังไม่มีเนื้อหาในหมวดนี้</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ================= เส้นแบ่งกลางจอ (ลากปรับสัดส่วนบนจอใหญ่) ================= */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-valuemin={25}
            aria-valuemax={75}
            aria-valuenow={leftPanePct}
            onPointerDown={(e) => {
              e.preventDefault();
              setIsDraggingSplit(true);
            }}
            onDoubleClick={() => setLeftPanePct(50)}
            title="ลากซ้าย-ขวาเพื่อปรับขนาด (ดับเบิลคลิกเพื่อแบ่งครึ่ง 50/50)"
            className={`hidden lg:flex w-3 shrink-0 items-center justify-center cursor-col-resize group select-none ${isDraggingSplit ? 'bg-cyan-500/15' : 'hover:bg-white/5'
              }`}
          >
            <div
              className={`w-1 h-16 rounded-full flex items-center justify-center transition-colors ${isDraggingSplit ? 'bg-cyan-400' : 'bg-white/15 group-hover:bg-cyan-400/80'
                }`}
            >
              <GripVertical
                size={12}
                className={`-mx-1 ${isDraggingSplit ? 'text-white' : 'text-slate-400 group-hover:text-cyan-300'}`}
              />
            </div>
          </div>

          {/* ================= ฝั่งขวา: บอร์ดรายชื่อ Accordion + สไลด์/BGM + จัดลำดับทันที ================= */}
          <div className="mc-right-pane w-full bg-[#080f24] border border-white/10 rounded-xl flex flex-col overflow-hidden shadow-2xl min-w-0 max-h-[80vh] lg:max-h-none lg:h-full lg:min-h-0">
            {/* Header บอร์ดรายชื่อ */}
            <div className="shrink-0 px-3.5 py-2.5 bg-black/45 border-b border-white/10 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-black text-slate-100 truncate">
                    บอร์ดรายชื่อ ({filteredCount}/{assignments.length})
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Realtime
                  </span>
                  {isSlideshowRunning && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500 text-black flex items-center gap-1 animate-pulse">
                      <Radio size={11} /> SLIDE {(slideIdx % Math.max(1, slideshowPool.length)) + 1}/{slideshowPool.length}
                    </span>
                  )}
                </div>

                {/* ปุ่มเปิดแผงควบคุม สไลด์โชว์ / BGM */}
                <div className="flex items-center gap-1.5">
                  {(onAirItemId || onAirSetNumber !== null || isSlideshowRunning) && (
                    <button
                      type="button"
                      onClick={handleStopStage}
                      className="px-2 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/40 border border-red-500/40 text-red-300 text-[10px] font-bold flex items-center gap-1"
                      title="หยุดส่งภาพขึ้นจอเวที"
                    >
                      <MonitorOff size={12} /> ปิดจอ
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowMediaPanel((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all ${showMediaPanel || isSlideshowRunning || isBgmPlaying
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:text-white'
                      }`}
                  >
                    <Music size={12} /> สไลด์ & BGM
                  </button>
                </div>
              </div>
             
              {/* ตัวกรองกลุ่มรายชื่อ */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Filter size={12} className="text-slate-400 shrink-0" />
                <select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setSlideIdx(0);
                  }}
                  className="flex-1 min-w-[140px] bg-black/60 border border-white/15 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-200 outline-none focus:border-cyan-400"
                >
                  <option value="all">แสดงรวมทุกกลุ่ม ({assignments.length})</option>
                  {Object.entries(groupedRoles).map(([rk, items]) => (
                    <option key={rk} value={rk}>
                      {ROLE_META[rk]?.label || rk} ({items.length})
                    </option>
                  ))}
                </select>
              </div>
 <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  Object.keys(groupedRoles).forEach((rk) => { next[rk] = true; });
                  setCollapsedGroups(next);
                }}
                className="p-1.5 bg-white/5 hover:bg-white/15 border border-white/15 rounded-lg text-slate-300"
                title="พับทุกหมวด"
              >
                <ChevronsDownUp size={13} />
              </button>
              <button
                type="button"
                onClick={() => setCollapsedGroups({})}
                className="p-1.5 bg-white/5 hover:bg-white/15 border border-white/15 rounded-lg text-cyan-300"
                title="กางทุกหมวด"
              >
                <ChevronsUpDown size={13} />
              </button>

              {/* แผงควบคุมสไลด์โชว์ต่อเนื่อง & Background Music */}
              {showMediaPanel && (
                <div className="p-2.5 bg-[#0b1633] border border-cyan-500/30 rounded-xl space-y-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleStartSlideshow}
                        className={`px-3 py-1.5 rounded-lg font-black flex items-center gap-1.5 transition-all ${isSlideshowRunning
                          ? 'bg-amber-500 text-black'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                      >
                        {isSlideshowRunning ? <Pause size={13} /> : <Play size={13} />}
                        {isSlideshowRunning ? 'หยุดสไลด์' : 'เริ่มฉายสไลด์ต่อเนื่อง'}
                      </button>
                      <span className="text-slate-400 text-[10px]">
                        พร้อมฉาย {slideshowPool.length} ภาพ
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">เลื่อนทุก</span>
                      <input
                        type="number"
                        min={2}
                        max={60}
                        value={slideInterval}
                        onChange={(e) =>
                          setSlideInterval(Math.min(60, Math.max(2, parseInt(e.target.value, 10) || 5)))
                        }
                        className="w-12 bg-black border border-white/15 rounded-md px-1.5 py-1 text-center font-mono text-amber-300 outline-none"
                      />
                      <span className="text-slate-400">วินาที</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={bgmUrl.startsWith('blob:') ? '' : bgmUrl}
                        onChange={(e) => {
                          if (bgmBlobUrlRef.current) {
                            URL.revokeObjectURL(bgmBlobUrlRef.current);
                            bgmBlobUrlRef.current = null;
                          }
                          setBgmUrl(e.target.value);
                          setBgmFileName('');
                        }}
                        placeholder="วางลิงก์เสียง MP3 / Audio URL..."
                        className="flex-1 min-w-[140px] bg-black/60 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white outline-none focus:border-cyan-400"
                      />
                      <label className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-white/15 rounded-lg font-bold cursor-pointer flex items-center gap-1">
                        <Upload size={11} /> ไฟล์เสียง
                        <input type="file" accept="audio/*" className="hidden" onChange={handleBgmFileSelect} />
                      </label>
                      {bgmUrl.startsWith('http') && (
                        <button
                          type="button"
                          onClick={handleSaveBgmUrl}
                          disabled={isSavingBgm}
                          className="px-2 py-1 bg-teal-600/30 hover:bg-teal-600/50 text-teal-300 border border-teal-500/40 rounded-lg font-bold"
                          title="บันทึกลิงก์เพลง BGM ลงงานนี้"
                        >
                          {isSavingBgm ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleBgm}
                        className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 border ${isBgmPlaying
                          ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-300'
                          : 'bg-slate-800 border-white/10 text-slate-300 hover:text-white'
                          }`}
                      >
                        {isBgmPlaying ? <Pause size={12} /> : <Play size={12} />}
                        {isBgmPlaying ? 'หยุดเพลง' : 'เล่น BGM'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsBgmMuted((m) => !m)}
                        className="p-1 text-slate-300 hover:text-white"
                      >
                        {isBgmMuted ? <VolumeX size={14} className="text-red-400" /> : <Volume2 size={14} className="text-cyan-400" />}
                      </button>

                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isBgmMuted ? 0 : bgmVolume}
                        onChange={(e) => {
                          setIsBgmMuted(false);
                          setBgmVolume(parseFloat(e.target.value));
                        }}
                        className="w-24 accent-cyan-400"
                      />

                      <span className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                        <Repeat size={10} /> {bgmFileName || (bgmUrl ? 'พร้อมเล่น (วนลูป)' : 'ยังไม่ได้เลือกเพลง')}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* รายการหมวดหมู่ Accordion */}
            <div className="p-3 space-y-3 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
              {(roleFilter === 'all' || roleFilter === 'donation_recipient') &&
                assignments.some((a) => a.role_type === 'donation_recipient' && a.is_revealed) && (
                  <DonationSummaryCard
                    assignments={assignments.filter((a) => a.is_revealed)}
                    title="สรุปหน่วยงานรับมอบทุนและสิ่งของ"
                    showCashAmount={showCashOnMc}
                    reportHref=""
                    collapsible={true}
                    defaultCollapsed={true}
                  />
                )}
              {visibleGroupedEntries.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  ยังไม่มีการมอบหมายรายชื่อในรอบพิธีนี้
                </div>
              ) : (
                visibleGroupedEntries.map(([roleType, items]) => {
                  const meta = ROLE_META[roleType] || {
                    label: roleType,
                    icon: Users,
                    color: 'text-slate-300',
                    borderLeft: 'border-l-slate-400',
                    headerBg: 'bg-slate-800/50 border-white/10',
                    badgeBg: 'bg-white/10 text-slate-300',
                    placeholder: '',
                  };
                  const Icon = meta.icon;
                  const isCollapsed = !!collapsedGroups[roleType];

                  return (
                    <div
                      key={roleType}
                      className={`bg-slate-900/65 border-y border-r border-white/10 border-l-[4px] ${meta.borderLeft} rounded-xl overflow-hidden shadow-md`}
                    >
                      {/* หัวหมวด Accordion */}
                      <div className={`w-full px-3 py-2 flex items-center justify-between gap-2 ${meta.headerBg}`}>
                        <button
                          type="button"
                          onClick={() => toggleGroup(roleType)}
                          className="flex-1 flex items-center gap-2 min-w-0 text-left hover:brightness-110"
                        >
                          <div className={`p-1.5 rounded-lg bg-black/40 ${meta.color} shrink-0`}>
                            <Icon size={14} />
                          </div>
                          <span className={`text-xs font-black truncate ${meta.color}`}>
                            {meta.label} ({items.length})
                          </span>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {roleType === 'pangsukul' && (
                            <button
                              type="button"
                              onClick={() => setShowPairingModal(true)}
                              className="px-2 py-1 bg-blue-500/20 hover:bg-blue-500/40 text-blue-200 border border-blue-400/40 rounded-md text-[10px] font-black flex items-center gap-1"
                            >
                              <Layers size={11} /> จัดชุดคู่ขนาน
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleGroup(roleType)}
                            className="p-0.5 text-slate-400 hover:text-white"
                          >
                            {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </div>
                      </div>

                      {/* เนื้อหาแถวรายชื่อ (ขยายเป็น 2 คอลัมน์อัตโนมัติเมื่อฝั่งขวาขยายกว้าง) */}
                      {!isCollapsed && (
                        <div
                          className={`p-2.5 border-t border-white/10 grid gap-2 ${isWideRight
                            ? 'grid-cols-1 xl:grid-cols-2'
                            : 'grid-cols-1'
                            }`}
                        >
                          {items.map((item, idx) => {
                            const att = item.event_attendees;
                            const extra = item.extra_details || {};
                            const isLiveOnAir = onAirItemId === item.id;
                            const thumbUrl = getItemImageUrl(item);

                            if (!item.is_revealed) {
                              return (
                                <div
                                  key={item.id}
                                  className={`p-2.5 rounded-lg bg-black/45 border-y border-r border-white/10 border-l-[4px] ${meta.borderLeft} flex items-center justify-between gap-2 text-amber-300/80 text-xs`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="number"
                                      min={1}
                                      key={`seq-lock-${item.id}-${item.sequence_order}`}
                                      defaultValue={item.sequence_order || idx + 1}
                                      onClick={(e) => e.stopPropagation()}
                                      onBlur={(e) => handleUpdateSequence(item, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                                      }}
                                      className="w-10 bg-black/70 border border-white/15 rounded px-1 py-0.5 text-center text-[11px] font-mono text-cyan-300 outline-none focus:border-cyan-400 shrink-0"
                                      title="พิมพ์เลขลำดับใหม่แล้วกด Enter"
                                    />
                                    <Lock size={13} className="shrink-0" />
                                    <span className="font-bold truncate">คิวที่ {idx + 1}: รอยืนยันรายชื่อหน้างาน</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveSequence(roleType, idx, -1)}
                                      className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                      title="เลื่อนขึ้น"
                                    >
                                      <ArrowUp size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === items.length - 1}
                                      onClick={() => handleMoveSequence(roleType, idx, 1)}
                                      className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                      title="เลื่อนลง"
                                    >
                                      <ArrowDown size={11} />
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={item.id}
                                onClick={() => handleToggleItemOnAir(item)}
                                className={`p-2.5 rounded-lg border-y border-r border-l-[4px] transition-all cursor-pointer ${meta.borderLeft} ${isLiveOnAir
                                  ? 'bg-[#123836] border-y-emerald-400/70 border-r-emerald-400/70 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                                  : item.is_completed
                                    ? 'bg-black/25 border-y-white/5 border-r-white/5 opacity-50'
                                    : 'bg-black/45 border-y-white/10 border-r-white/10 hover:bg-[#111e3d] hover:border-y-cyan-500/30'
                                  }`}
                                title="แตะแถบนี้เพื่อส่งภาพและรายชื่อขึ้นจอเวที (ON AIR)"
                              >
                                <div className="flex items-start gap-2">
                                  {/* แก้เลขลำดับได้ทันที + ปุ่มเลื่อนขึ้นลง */}
                                  <div
                                    className="flex flex-col items-center gap-1 shrink-0"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="number"
                                      min={1}
                                      key={`seq-${item.id}-${item.sequence_order}`}
                                      defaultValue={item.sequence_order || idx + 1}
                                      onBlur={(e) => handleUpdateSequence(item, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                                      }}
                                      className={`w-10 rounded px-1 py-0.5 text-center text-xs font-mono font-black outline-none border ${savingSeqId === item.id
                                        ? 'border-amber-400 bg-amber-950/50 text-amber-300'
                                        : 'border-white/15 bg-black/70 text-cyan-400 focus:border-cyan-400'
                                        }`}
                                      title="พิมพ์เลขลำดับเพื่อเรียงใหม่ทันที"
                                    />
                                    <div className="flex gap-0.5">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleMoveSequence(roleType, idx, -1)}
                                        className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                        title="เลื่อนขึ้น"
                                      >
                                        <ArrowUp size={10} />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === items.length - 1}
                                        onClick={() => handleMoveSequence(roleType, idx, 1)}
                                        className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                        title="เลื่อนลง"
                                      >
                                        <ArrowDown size={10} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Thumbnail (แตะเพื่อขยายใหญ่ลอยตัว) */}
                                  <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                    {thumbUrl ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEnlargedPhoto({
                                            url: thumbUrl,
                                            title: `${att?.prefix || ''}${att?.fullname || ''}`.trim(),
                                            subtitle: [att?.position, att?.organization].filter(Boolean).join(' • '),
                                            bio: att?.bio_note,
                                          })
                                        }
                                        className="w-12 h-14 rounded-lg overflow-hidden border border-white/20 hover:border-amber-400 transition-all hover:scale-105 bg-black block shadow"
                                        title="แตะเพื่อขยายภาพใหญ่"
                                      >
                                        <img src={thumbUrl} alt={att?.fullname} className="w-full h-full object-cover" />
                                      </button>
                                    ) : (
                                      <div className="w-12 h-14 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-slate-600">
                                        <ImageIcon size={16} />
                                      </div>
                                    )}
                                  </div>

                                  {/* ข้อมูลบุคคล */}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1">
                                      <div className="min-w-0">
                                        {item.group_name && (
                                          <span className={`inline-block text-[10px] font-black px-1.5 py-0.5 rounded mb-0.5 ${meta.badgeBg}`}>
                                            คณะ: {item.group_name}
                                          </span>
                                        )}
                                        <div
                                          className={`text-sm font-black leading-snug ${item.is_completed
                                            ? 'line-through text-slate-400'
                                            : isLiveOnAir
                                              ? 'text-amber-300'
                                              : 'text-white'
                                            }`}
                                        >
                                          {att?.prefix}{att?.fullname}
                                        </div>
                                      </div>
                                      {isLiveOnAir && (
                                        <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)] animate-pulse mt-1" />
                                      )}
                                    </div>

                                    {(att?.position || att?.organization) && (
                                      <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                                        {att?.position}{' '}
                                        {att?.organization && <span className="text-cyan-400">• {att.organization}</span>}
                                      </div>
                                    )}
                                    {att?.bio_note && (
                                      <div className="text-[11px] text-amber-200/85 mt-1 bg-black/30 px-2 py-0.5 rounded border border-white/5">
                                        {att.bio_note}
                                      </div>
                                    )}
                                    {roleType === 'wreath_giver' && extra.wreath_style && (
                                      <div className="mt-1 text-[11px] text-slate-200">พวงหรีด: {extra.wreath_style}</div>
                                    )}
                                    {roleType === 'donation_recipient' && (
                                      <div className="mt-1 text-[11px] text-teal-300 space-y-0.5">
                                        {(extra.org_type || extra.affiliation || extra.district || extra.province) && (
                                          <div className="text-cyan-300">
                                            {[
                                              extra.org_type,
                                              extra.affiliation,
                                              [extra.district ? `อ.${extra.district}` : '', extra.province ? `จ.${extra.province}` : ''].filter(Boolean).join(' '),
                                            ].filter(Boolean).join(' • ')}
                                          </div>
                                        )}
                                        <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                                          {showCashOnMc && extra.cash_amount && (
                                            <span className="text-amber-300 font-bold">{extra.cash_amount}</span>
                                          )}
                                          {(formatDonationItemsSummary(parseDonatedItems(extra)) || extra.items) && (
                                            <span className="text-emerald-300">
                                              {formatDonationItemsSummary(parseDonatedItems(extra)) || extra.items}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                    {roleType === 'performance_group' && (
                                      <div className="mt-1 text-[11px] text-sky-300 space-y-0.5">
                                        {extra.performers && <div>ผู้แสดง: {extra.performers}</div>}
                                        {extra.trainers && <div>ผู้ฝึกสอน: {extra.trainers}</div>}
                                        {extra.director && <div>ผอ.ฝึกสอน: {extra.director}</div>}
                                      </div>
                                    )}
                                    {item.note && (
                                      <div className="text-[11px] text-amber-300/80 italic mt-0.5">หมายเหตุ: {item.note}</div>
                                    )}
                                  </div>
                                </div>

                                {/* ปุ่มควบคุมท้ายแถว */}
                                <div
                                  className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCompleted(item)}
                                    className={`flex-1 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${item.is_completed
                                      ? 'bg-slate-800 text-slate-400'
                                      : 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40'
                                      }`}
                                  >
                                    <CheckCircle2 size={13} /> {item.is_completed ? 'เชิญแล้ว' : 'ติ๊กเชิญแล้ว'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleItemOnAir(item)}
                                    className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition-all ${isLiveOnAir
                                      ? 'bg-[#00E676] text-black shadow-[0_0_10px_rgba(0,230,118,0.5)]'
                                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
                                      }`}
                                  >
                                    {isLiveOnAir ? <MonitorUp size={13} /> : <MonitorOff size={13} />}
                                    {isLiveOnAir ? 'ON AIR' : 'ขึ้นจอ'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: จัดชุดคู่ขนาน ทอดผ้าบังสุกุล (ชุดประธาน -> ชุดที่ 1 (ชุดเปิด) -> ชุดที่ 2...)
          ======================================================== */}
      {showPairingModal && (
        <div
          className="fixed inset-0 z-[160] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
          onClick={() => setShowPairingModal(false)}
        >
          <div
            className="bg-[#060d20] border border-cyan-500/40 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header & Controls */}
            <div className="px-4 sm:px-5 py-4 bg-[#0b1430] border-b border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base md:text-lg font-black text-white flex items-center gap-2">
                    <Layers className="text-cyan-400" size={20} />
                    จัดชุดคู่ขนาน ทอดผ้าบังสุกุล (แขก ↔ พระสงฆ์)
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {effectiveHasPresiding
                      ? 'คู่ที่ 1 = ชุดประธาน (เชิญลำดับท้ายสุด) • คู่ที่ 2 เป็นต้นไป = ชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ...'
                      : 'ไม่มีชุดประธาน (เหมาะกับพิธีบำเพ็ญกุศล) • คู่ที่ 1 เริ่มเป็น ชุดที่ 1 (ชุดเปิด) ทันที'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isMovingSet && (
                    <span className="text-[11px] text-cyan-300 font-bold flex items-center gap-1">
                      <Loader2 size={13} className="animate-spin" /> กำลังย้ายชุด...
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleSavePairingConfig}
                    disabled={isSavingPairing || isMovingSet}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                  >
                    {isSavingPairing ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    บันทึกการจัดชุด
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPairingModal(false)}
                    className="p-2 bg-white/5 hover:bg-red-600 text-slate-300 hover:text-white rounded-xl transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* แถบสรุปจำนวนรวม */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="px-3 py-2 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex justify-between items-center">
                  <span className="text-cyan-200/80">แขกทอดผ้า</span>
                  <span className="font-mono font-black text-cyan-300 text-base">{pangsukulGuests.length} ท่าน</span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-amber-950/40 border border-amber-500/30 flex justify-between items-center">
                  <span className="text-amber-200/80">พระสงฆ์ชักผ้า</span>
                  <span className="font-mono font-black text-amber-300 text-base">{pangsukulMonks.length} รูป</span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex justify-between items-center">
                  <span className="text-emerald-200/80">จำนวนชุด</span>
                  <span className="font-mono font-black text-emerald-300 text-sm sm:text-base">
                    {presidingGuest
                      ? pangsukulSets.length > 0
                        ? `ประธาน + ${pangsukulSets.length} ชุด`
                        : 'ชุดประธาน 1 ชุด'
                      : `${pangsukulSets.length} ชุด`}
                  </span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 flex justify-between items-center">
                  <span className="text-slate-400">เชิญแล้ว</span>
                  <span className="font-mono font-black text-white text-base">
                    {pangsukulGuests.filter((g) => g.is_completed).length}/{pangsukulGuests.length}
                  </span>
                </div>
              </div>

              {/* แถบตั้งค่า: โหมดชุดประธาน + ขนาดชุด + พระสงฆ์ */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-amber-200 bg-amber-950/40 border border-amber-400/45 px-2.5 py-1.5 rounded-lg font-bold">
                  <input
                    type="checkbox"
                    checked={effectiveHasPresiding}
                    onChange={(e) => handleToggleHasPresiding(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                  <span>มีชุดประธาน (คู่แรก • เชิญท้ายสุด)</span>
                </label>

                {effectiveHasPresiding && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-cyan-200 bg-cyan-950/35 border border-cyan-500/35 px-2.5 py-1.5 rounded-lg font-bold">
                    <input
                      type="checkbox"
                      checked={pairingConfig.skipPresidingMonk !== false}
                      onChange={(e) =>
                        setPairingConfig((prev) => ({ ...prev, skipPresidingMonk: e.target.checked }))
                      }
                      className="accent-cyan-400"
                    />
                    ชุดที่ 1 เริ่มจากพระรูปที่ 2
                  </label>
                )}

                <span className="text-slate-600 hidden sm:inline">|</span>

                <span className="text-slate-300 font-bold">
                  ชุดที่ 1 (ชุดเปิด) เป็นต้นไป ชุดละ:
                </span>
                <div className="flex items-center gap-1">
                  {PANGSUKUL_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => handleApplyDefaultSize(n)}
                      className={`px-2.5 py-1 rounded-lg font-mono font-black border transition-all ${pairingConfig.defaultSize === n
                        ? 'bg-cyan-500 text-black border-cyan-400'
                        : 'bg-black/50 text-slate-300 border-white/15 hover:border-cyan-400'
                        }`}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={customDefaultSize}
                    onChange={(e) => setCustomDefaultSize(e.target.value)}
                    className="w-12 ml-1 bg-black border border-white/15 rounded-lg px-1.5 py-1 text-center font-mono text-white outline-none focus:border-cyan-400"
                    title="ระบุจำนวนต่อชุดเอง"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyDefaultSize(parseInt(customDefaultSize, 10) || 1)}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg font-bold border border-white/10"
                  >
                    ใช้ค่านี้
                  </button>
                </div>

                <label className="ml-auto flex items-center gap-1.5 cursor-pointer text-amber-200 bg-amber-950/30 border border-amber-500/30 px-2.5 py-1.5 rounded-lg font-bold">
                  <input
                    type="checkbox"
                    checked={pairingConfig.repeatMonks}
                    onChange={(e) => setPairingConfig((prev) => ({ ...prev, repeatMonks: e.target.checked }))}
                    className="accent-amber-400"
                  />
                  วนรายชื่อพระสงฆ์ซ้ำ
                </label>
              </div>

              {/* แถบสีจุดสัญลักษณ์ชุด */}
              {pangsukulGuests.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-slate-300 pt-0.5">
                  <span className="text-slate-500 font-bold">สัญลักษณ์สีชุด:</span>
                  {presidingGuest && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-950/50 border border-amber-400/40 text-amber-200 font-bold">
                      <span className={`w-2.5 h-2.5 rounded-full ${PRESIDING_SET_VISUAL.dotClass}`} />
                      ชุดประธาน (เชิญท้ายสุด)
                    </span>
                  )}
                  {pangsukulSets.map((s) => {
                    const v = getRegularSetVisual(s.setNumber);
                    return (
                      <span
                        key={`legend-${s.setNumber}`}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/45 border border-white/10 text-slate-200 font-bold"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${v.dotClass}`} />
                        {s.setNumber === 1 ? 'ชุดที่ 1 (ชุดเปิด)' : `ชุดที่ ${s.setNumber}`}
                      </span>
                    );
                  })}
                  <span className="ml-auto text-[10px] text-slate-400">
                    * ย้ายสลับชุดจะย้ายรายชื่อแขกพร้อมขนาดชุดไปด้วย ส่วนฝั่งพระสงฆ์คงลำดับเดิม
                  </span>
                </div>
              )}

              {/* แจ้งเตือนเบาๆ กรณี cremation_chair ไม่ตรงกับคู่ที่ 1 */}
              {cremationChairItem && presidingGuest && !isChairMatchingGuest && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 text-[11px]">
                  หมายเหตุ: บทบาทประธานพิธีฌาปนกิจ ({cremationChairItem.event_attendees?.prefix}{cremationChairItem.event_attendees?.fullname}) ไม่ตรงกับลำดับที่ 1 ของผู้ทอดผ้าบังสุกุล — Modal นี้ใช้คู่ที่ 1 ของผู้ทอดผ้าฯ เป็น &ldquo;ชุดประธาน&rdquo;
                </div>
              )}
            </div>

            {/* รายการชุดคู่ขนาน */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {pangsukulGuests.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-sm">
                  ยังไม่มีรายชื่อผู้ทอดผ้าบังสุกุลในรอบพิธีนี้
                </div>
              ) : (
                <>
                  {/* ================= การ์ดชุดประธาน (บนสุด • เชิญลำดับท้ายสุด) ================= */}
                  {presidingGuest && (() => {
                    const g = presidingGuest;
                    const m = presidingMonk;
                    const gAtt = g.event_attendees;
                    const mAtt = m?.event_attendees;
                    const gImg = getItemImageUrl(g);
                    const mImg = m ? getItemImageUrl(m) : null;
                    const isChairLive = onAirSetNumber === 0;

                    return (
                      <div
                        className={`rounded-2xl border-2 overflow-hidden ${isChairLive
                          ? 'border-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.28)]'
                          : `${PRESIDING_SET_VISUAL.borderClass} bg-[#0b1329]`
                          }`}
                      >
                        <div className="px-4 py-2.5 bg-[#0a1128] border-b border-amber-400/40 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${PRESIDING_SET_VISUAL.dotClass}`} />
                            <span className={`px-3 py-1 rounded-lg font-black text-xs flex items-center gap-1 ${PRESIDING_SET_VISUAL.badgeClass}`}>
                              <Sparkles size={12} /> ชุดประธาน
                            </span>
                            <span className="text-xs font-bold text-amber-200">
                              คู่ที่ 1 ในรายชื่อ • เชิญทอดผ้าลำดับท้ายสุด
                            </span>
                            {isChairMatchingGuest && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                                ตรงกับประธานพิธีฌาปนกิจ
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleCompleted(g)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${g.is_completed
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40'
                                }`}
                            >
                              <CheckCircle2 size={13} /> {g.is_completed ? 'เชิญแล้ว' : 'ติ๊กเชิญแล้ว'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSendChairPairOnAir(g, m)}
                              className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 ${isChairLive
                                ? 'bg-[#00E676] text-black'
                                : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                                }`}
                            >
                              {isChairLive ? <MonitorUp size={13} /> : <MonitorOff size={13} />}
                              {isChairLive ? 'ON AIR ชุดประธาน' : 'ส่งชุดประธานขึ้นจอ'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 border-b border-white/10 text-[11px] font-black">
                          <div className="px-4 py-1.5 bg-amber-950/35 text-amber-200 border-b md:border-b-0 md:border-r border-white/10">
                            ฝั่งซ้าย • ประธานพิธีทอดผ้าบังสุกุล (แก้ลำดับได้)
                          </div>
                          <div className="px-4 py-1.5 bg-amber-950/45 text-amber-300">
                            ฝั่งขวา • ประธานฝ่ายสงฆ์ (พระรูปที่ 1)
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2">
                          {/* แขกชุดประธาน */}
                          <div className={`p-3 flex items-center gap-2.5 md:border-r border-white/10 border-l-[5px] ${PRESIDING_SET_VISUAL.leftAccentClass} ${g.is_completed ? 'opacity-45 bg-black/25' : PRESIDING_SET_VISUAL.rowBgClass}`}>
                            <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                              <input
                                type="number"
                                min={1}
                                max={pangsukulGuests.length}
                                key={`chair-seq-${g.id}-${g.sequence_order}`}
                                defaultValue={1}
                                onBlur={(e) => handleJumpSequence('pangsukul', g.id, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                                }}
                                className="w-11 bg-black/70 border border-amber-400/50 rounded px-1 py-0.5 text-center text-[11px] font-mono font-black text-amber-300 outline-none focus:border-amber-300"
                                title="พิมพ์เลขลำดับใหม่แล้วกด Enter เพื่อสลับคนในชุดประธาน"
                              />
                              <button
                                type="button"
                                disabled={pangsukulGuests.length <= 1}
                                onClick={() => handleMoveSequence('pangsukul', 0, 1)}
                                className="w-11 py-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300 flex items-center justify-center"
                                title="เลื่อนลงไปสลับกับคู่ถัดไป"
                              >
                                <ArrowDown size={11} />
                              </button>
                            </div>

                            {g.is_revealed ? (
                              <>
                                {gImg ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEnlargedPhoto({
                                        url: gImg,
                                        title: `${gAtt?.prefix || ''}${gAtt?.fullname || ''}`.trim(),
                                        subtitle: [gAtt?.position, gAtt?.organization].filter(Boolean).join(' • '),
                                        bio: gAtt?.bio_note,
                                      })
                                    }
                                    className="w-11 h-12 rounded-lg overflow-hidden border border-amber-400/50 shrink-0 bg-black"
                                  >
                                    <img src={gImg} alt={gAtt?.fullname} className="w-full h-full object-cover" />
                                  </button>
                                ) : (
                                  <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-slate-600 shrink-0">
                                    <ImageIcon size={15} />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className={`text-sm font-black text-amber-100 ${g.is_completed ? 'line-through' : ''}`}>
                                    {gAtt?.prefix}{gAtt?.fullname}
                                  </div>
                                  {(gAtt?.position || gAtt?.organization) && (
                                    <div className="text-[11px] text-amber-200/80 truncate">
                                      {gAtt?.position} {gAtt?.organization && `• ${gAtt.organization}`}
                                    </div>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div className="flex items-center gap-2 text-amber-300/70 text-xs font-bold">
                                <Lock size={13} /> รอยืนยันรายชื่อชุดประธานหน้างาน
                              </div>
                            )}
                          </div>

                          {/* ประธานฝ่ายสงฆ์ */}
                          <div className={`p-3 flex items-center gap-2.5 border-l-[4px] border-l-amber-400/70 ${m?.is_completed ? 'opacity-45 bg-black/25' : 'bg-amber-950/15'}`}>
                            <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                              <span className="text-[10px] font-mono font-black text-amber-300">พระ #1</span>
                              {m && pangsukulMonks.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleMoveSequence('monk_chanting', 0, 1)}
                                  className="w-10 py-0.5 bg-white/5 hover:bg-white/15 rounded text-slate-300 flex items-center justify-center"
                                  title="เลื่อนพระรูปนี้ลง"
                                >
                                  <ArrowDown size={11} />
                                </button>
                              )}
                            </div>

                            {!m ? (
                              <div className="text-xs text-slate-500 italic">
                                (ยังไม่มีรายชื่อประธานฝ่ายสงฆ์ในรอบพิธีนี้)
                              </div>
                            ) : m.is_revealed ? (
                              <>
                                {mImg ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEnlargedPhoto({
                                        url: mImg,
                                        title: `${mAtt?.prefix || ''}${mAtt?.fullname || ''}`.trim(),
                                        subtitle: [mAtt?.position, mAtt?.organization].filter(Boolean).join(' • '),
                                        bio: mAtt?.bio_note,
                                      })
                                    }
                                    className="w-11 h-12 rounded-lg overflow-hidden border border-amber-400/50 shrink-0 bg-black"
                                  >
                                    <img src={mImg} alt={mAtt?.fullname} className="w-full h-full object-cover" />
                                  </button>
                                ) : (
                                  <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-amber-500/40 shrink-0">
                                    <Sparkles size={15} />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className={`text-sm font-black text-amber-200 ${m.is_completed ? 'line-through' : ''}`}>
                                    {mAtt?.prefix}{mAtt?.fullname}
                                  </div>
                                  {(mAtt?.position || mAtt?.organization) && (
                                    <div className="text-[11px] text-amber-300/80 truncate">
                                      {mAtt?.position} {mAtt?.organization && `• ${mAtt.organization}`}
                                    </div>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div className="flex items-center gap-2 text-amber-300/60 text-xs font-bold">
                                <Lock size={13} /> รอยืนยันรายชื่อประธานฝ่ายสงฆ์หน้างาน
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* เส้นคั่นลำดับการเชิญขึ้นทอดผ้าจริง */}
                  {presidingGuest && pangsukulSets.length > 0 && (
                    <div className="flex items-center gap-3 text-[11px] font-black text-cyan-300 px-1">
                      <span className="h-px flex-1 bg-cyan-500/30" />
                      <span>
                        {pangsukulSets.length > 1
                          ? `ลำดับการเชิญจริง: ชุดที่ 1 (ชุดเปิด) → ชุดที่ ${pangsukulSets.length} (ก่อนเชิญชุดประธานท้ายสุด)`
                          : 'ลำดับการเชิญจริง: ชุดที่ 1 (ชุดเปิด) (ก่อนเชิญชุดประธานท้ายสุด)'}
                      </span>
                      <span className="h-px flex-1 bg-cyan-500/30" />
                    </div>
                  )}

                  {/* ================= การ์ดชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ... ================= */}
                  {pangsukulSets.map((setObj, sIdx) => {
                    const isSetDone = setObj.rows.every((r) => r.guest.is_completed);
                    const isSetLive = onAirSetNumber === setObj.setNumber;
                    const isOpeningSet = setObj.setNumber === 1;
                    const visual = getRegularSetVisual(setObj.setNumber);
                    const setTitle = isOpeningSet ? 'ชุดที่ 1 (ชุดเปิด)' : `ชุดที่ ${setObj.setNumber}`;

                    return (
                      <div
                        key={`set-${setObj.setNumber}`}
                        className={`rounded-2xl border overflow-hidden ${isSetLive
                          ? 'border-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
                          : `${visual.borderClass} bg-[#0b1329]`
                          }`}
                      >
                        <div className="px-4 py-2.5 bg-black/50 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`w-3 h-3 rounded-full shrink-0 ${visual.dotClass}`} />
                            <span className={`px-3 py-1 rounded-lg font-black text-xs ${visual.badgeClass}`}>
                              {setTitle}
                            </span>

                            {/* ย้ายสลับตำแหน่งทั้งชุด */}
                            {pangsukulSets.length > 1 && (
                              <div className="flex items-center gap-1 bg-black/60 border border-white/15 rounded-lg px-1.5 py-0.5">
                                <span className="text-[10px] text-slate-400 font-bold">ย้ายเป็น:</span>
                                <select
                                  value={setObj.setNumber}
                                  disabled={isMovingSet}
                                  onChange={(e) =>
                                    handleMoveSet(sIdx, parseInt(e.target.value, 10) - 1)
                                  }
                                  className="bg-transparent text-[11px] font-black text-cyan-300 outline-none cursor-pointer"
                                  title="เลือกเลขชุดปลายทางเพื่อเลื่อนสลับทั้งชุด"
                                >
                                  {pangsukulSets.map((opt) => (
                                    <option key={opt.setNumber} value={opt.setNumber} className="bg-[#0b1430] text-white">
                                      {opt.setNumber === 1 ? 'ชุดที่ 1 (ชุดเปิด)' : `ชุดที่ ${opt.setNumber}`}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={sIdx === 0 || isMovingSet}
                                  onClick={() => handleMoveSet(sIdx, sIdx - 1)}
                                  className="p-0.5 text-slate-300 hover:text-white disabled:opacity-25"
                                  title="เลื่อนชุดนี้ขึ้น"
                                >
                                  <ArrowUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  disabled={sIdx === pangsukulSets.length - 1 || isMovingSet}
                                  onClick={() => handleMoveSet(sIdx, sIdx + 1)}
                                  className="p-0.5 text-slate-300 hover:text-white disabled:opacity-25"
                                  title="เลื่อนชุดนี้ลง"
                                >
                                  <ArrowDown size={12} />
                                </button>
                              </div>
                            )}

                            <span className="text-xs font-bold text-slate-300">
                              {setObj.rows.length} คู่
                            </span>

                            <select
                              value={setObj.size}
                              onChange={(e) => handleSetSizeOverride(sIdx, parseInt(e.target.value, 10))}
                              className="bg-black border border-white/15 rounded-md px-2 py-0.5 text-[11px] font-bold text-amber-300 outline-none"
                              title="ปรับจำนวนแขกเฉพาะชุดนี้"
                            >
                              {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((sz) => (
                                <option key={sz} value={sz}>
                                  กำหนด {sz} คู่
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCompleteSet(setObj, !isSetDone)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${isSetDone
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40'
                                }`}
                            >
                              <CheckCircle2 size={13} /> {isSetDone ? 'ยกเลิกเชิญชุดนี้' : 'เชิญแล้วทั้งชุด'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSendSetOnAir(setObj)}
                              className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 ${isSetLive
                                ? 'bg-[#00E676] text-black'
                                : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                                }`}
                            >
                              {isSetLive ? <MonitorUp size={13} /> : <MonitorOff size={13} />}
                              {isSetLive ? 'ON AIR ทั้งชุด' : 'ส่งทั้งชุดขึ้นจอ'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 border-b border-white/10 text-[11px] font-black">
                          <div className="px-4 py-1.5 bg-cyan-950/35 text-cyan-300 border-b md:border-b-0 md:border-r border-white/10">
                            ฝั่งซ้าย • แขกผู้ขึ้นทอดผ้าบังสุกุล
                          </div>
                          <div className="px-4 py-1.5 bg-amber-950/35 text-amber-300">
                            ฝั่งขวา • พระสงฆ์พิจารณาชักผ้าบังสุกุล
                          </div>
                        </div>

                        <div className="divide-y divide-white/5">
                          {setObj.rows.map((row) => {
                            const g = row.guest;
                            const m = row.monk;
                            const gAtt = g.event_attendees;
                            const mAtt = m?.event_attendees;
                            const gImg = getItemImageUrl(g);
                            const mImg = m ? getItemImageUrl(m) : null;

                            const realGuestIdx = guestOrderOffset + row.globalIndex;
                            const realGuestOrder = realGuestIdx + 1;
                            const realMonkIdx =
                              monksForSets.length > 0 && pairingConfig.repeatMonks
                                ? (row.globalIndex % monksForSets.length) + monkOffset
                                : row.globalIndex + monkOffset;

                            return (
                              <div key={g.id} className="grid grid-cols-1 md:grid-cols-2">
                                {/* ฝั่งซ้าย: แขก + ตัวแก้ไขลำดับ + ปุ่มตั้งเป็นชุดประธาน */}
                                <div className={`p-3 flex items-center gap-2.5 md:border-r border-white/10 border-l-[4px] ${visual.leftAccentClass} ${g.is_completed ? 'opacity-45 bg-black/25' : visual.rowBgClass}`}>
                                  <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                                    <div className="flex items-center gap-1">
                                      <span className={`w-2 h-2 rounded-full ${visual.dotClass}`} />
                                      <span className={`text-[10.5px] font-mono font-black ${visual.seqTextClass}`}>
                                        {setObj.setNumber}.{row.subIndex}
                                      </span>
                                    </div>
                                    <input
                                      type="number"
                                      min={1}
                                      max={pangsukulGuests.length}
                                      key={`p-seq-${g.id}-${realGuestOrder}`}
                                      defaultValue={realGuestOrder}
                                      onBlur={(e) => handleJumpSequence('pangsukul', g.id, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                                      }}
                                      className={`w-11 rounded px-1 py-0.5 text-center text-[10.5px] font-mono font-black outline-none border ${savingSeqId === g.id
                                        ? 'border-amber-400 bg-amber-950/60 text-amber-300'
                                        : 'border-white/15 bg-black/70 text-white focus:border-cyan-400'
                                        }`}
                                      title="พิมพ์ลำดับรวม (#) ใหม่แล้วกด Enter"
                                    />
                                    <div className="flex gap-0.5">
                                      <button
                                        type="button"
                                        disabled={realGuestIdx === 0}
                                        onClick={() => handleMoveSequence('pangsukul', realGuestIdx, -1)}
                                        className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                        title="เลื่อนขึ้น 1 ลำดับ"
                                      >
                                        <ArrowUp size={10} />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={realGuestIdx >= pangsukulGuests.length - 1}
                                        onClick={() => handleMoveSequence('pangsukul', realGuestIdx, 1)}
                                        className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                        title="เลื่อนลง 1 ลำดับ"
                                      >
                                        <ArrowDown size={10} />
                                      </button>
                                    </div>
                                  </div>

                                  {g.is_revealed ? (
                                    <>
                                      {gImg ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEnlargedPhoto({
                                              url: gImg,
                                              title: `${gAtt?.prefix || ''}${gAtt?.fullname || ''}`.trim(),
                                              subtitle: [gAtt?.position, gAtt?.organization].filter(Boolean).join(' • '),
                                              bio: gAtt?.bio_note,
                                            })
                                          }
                                          className="w-11 h-12 rounded-lg overflow-hidden border border-cyan-400/40 shrink-0 bg-black"
                                        >
                                          <img src={gImg} alt={gAtt?.fullname} className="w-full h-full object-cover" />
                                        </button>
                                      ) : (
                                        <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-slate-600 shrink-0">
                                          <ImageIcon size={15} />
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className={`text-sm font-black text-slate-100 ${g.is_completed ? 'line-through' : ''}`}>
                                          {gAtt?.prefix}{gAtt?.fullname}
                                        </div>
                                        {(gAtt?.position || gAtt?.organization) && (
                                          <div className="text-[11px] text-cyan-200/80 truncate">
                                            {gAtt?.position} {gAtt?.organization && `• ${gAtt.organization}`}
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex-1 flex items-center gap-2 text-cyan-300/60 text-xs font-bold">
                                      <Lock size={13} /> รอยืนยันรายชื่อแขกหน้างาน
                                    </div>
                                  )}

                                  {effectiveHasPresiding && (
                                    <button
                                      type="button"
                                      onClick={() => handleJumpSequence('pangsukul', g.id, 1)}
                                      className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-400 hover:text-black text-amber-300 border border-amber-400/35 shrink-0 transition-colors"
                                      title="ตั้งท่านนี้เป็นชุดประธาน (ย้ายขึ้นลำดับที่ 1)"
                                    >
                                      <Sparkles size={13} />
                                    </button>
                                  )}
                                </div>

                                {/* ฝั่งขวา: พระสงฆ์ + ปุ่มสลับลำดับพระ */}
                                <div className={`p-3 flex items-center gap-2.5 border-l-[4px] border-l-amber-400/60 ${m?.is_completed ? 'opacity-45 bg-black/25' : 'bg-amber-950/15'}`}>
                                  <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                                    <span className="text-[10.5px] font-mono font-black text-amber-300">
                                      พระ {setObj.setNumber}.{row.subIndex}
                                    </span>
                                    <span className="text-[9px] text-amber-200/60">
                                      #{realMonkIdx + 1}
                                    </span>
                                    {m && pangsukulMonks.length > 1 && (
                                      <div className="flex gap-0.5">
                                        <button
                                          type="button"
                                          disabled={realMonkIdx <= 0}
                                          onClick={() => handleMoveSequence('monk_chanting', realMonkIdx, -1)}
                                          className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                          title="เลื่อนพระรูปนี้ขึ้น"
                                        >
                                          <ArrowUp size={10} />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={realMonkIdx >= pangsukulMonks.length - 1}
                                          onClick={() => handleMoveSequence('monk_chanting', realMonkIdx, 1)}
                                          className="p-0.5 bg-white/5 hover:bg-white/15 rounded disabled:opacity-25 text-slate-300"
                                          title="เลื่อนพระรูปนี้ลง"
                                        >
                                          <ArrowDown size={10} />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {!m ? (
                                    <div className="text-xs text-slate-500 italic">
                                      (ยังไม่มีรายชื่อพระสงฆ์จับคู่ในลำดับนี้)
                                    </div>
                                  ) : m.is_revealed ? (
                                    <>
                                      {mImg ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEnlargedPhoto({
                                              url: mImg,
                                              title: `${mAtt?.prefix || ''}${mAtt?.fullname || ''}`.trim(),
                                              subtitle: [mAtt?.position, mAtt?.organization].filter(Boolean).join(' • '),
                                              bio: mAtt?.bio_note,
                                            })
                                          }
                                          className="w-11 h-12 rounded-lg overflow-hidden border border-amber-400/40 shrink-0 bg-black"
                                        >
                                          <img src={mImg} alt={mAtt?.fullname} className="w-full h-full object-cover" />
                                        </button>
                                      ) : (
                                        <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-amber-500/40 shrink-0">
                                          <Sparkles size={15} />
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className={`text-sm font-black text-amber-200 ${m.is_completed ? 'line-through' : ''}`}>
                                          {mAtt?.prefix}{mAtt?.fullname}
                                        </div>
                                        {(mAtt?.position || mAtt?.organization) && (
                                          <div className="text-[11px] text-amber-300/80 truncate">
                                            {mAtt?.position} {mAtt?.organization && `• ${mAtt.organization}`}
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex items-center gap-2 text-amber-300/60 text-xs font-bold">
                                      <Lock size={13} /> รอยืนยันรายชื่อพระสงฆ์หน้างาน
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FuneralMcLivePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#020617] flex items-center justify-center text-amber-400 font-bold">กำลังโหลดหน้าจอพิธีกรงานศพ...</div>}>
      <RouteGuard allowedRoles={['admin', 'mc']}>
        <FuneralMcLiveContent />
      </RouteGuard>
    </Suspense>
  );
}