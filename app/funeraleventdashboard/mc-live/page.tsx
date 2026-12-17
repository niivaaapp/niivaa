"use client";

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import {
  ArrowLeft, Calendar, Mic, FileText, CheckCircle2, Lock,
  MonitorUp, MonitorOff, ChevronLeft, ChevronRight, ChevronDown,
  ZoomIn, ZoomOut, Flame, Sparkles, Users, Gift, Music, Edit3,
  Save, Loader2, BookOpen, ScrollText, Heart, Settings2,
  Flower2, Image as ImageIcon, X
} from 'lucide-react';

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
  session_id: string;
  role_type: string;
  group_name?: string;
  sequence_order: number;
  is_revealed: boolean;
  is_completed: boolean;
  note?: string;
  extra_details?: {
    org_name?: string;
    cash_amount?: string;
    items?: string;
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

// กำหนดสีขอบซ้าย + สีหัวข้อแยกแต่ละบทบาทให้สังเกตง่าย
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
    placeholder: '{{MONKS}}'
  },
  incense_buddha: {
    label: 'ประธานจุดธูปเทียนบูชาพระรัตนตรัย',
    icon: Flame,
    color: 'text-yellow-400',
    borderLeft: 'border-l-yellow-400',
    headerBg: 'bg-yellow-950/35 border-yellow-500/30',
    badgeBg: 'bg-yellow-500/20 text-yellow-300',
    placeholder: '{{INCENSE_BUDDHA}}'
  },
  incense_dhamma: {
    label: 'ผู้จุดธูปเทียนบูชาพระธรรม',
    icon: Flame,
    color: 'text-orange-400',
    borderLeft: 'border-l-orange-500',
    headerBg: 'bg-orange-950/35 border-orange-500/30',
    badgeBg: 'bg-orange-500/20 text-orange-300',
    placeholder: '{{INCENSE_DHAMMA}}'
  },
  incense_deceased: {
    label: 'ผู้จุดธูปเคารพศพ',
    icon: Flame,
    color: 'text-cyan-400',
    borderLeft: 'border-l-cyan-400',
    headerBg: 'bg-cyan-950/35 border-cyan-500/30',
    badgeBg: 'bg-cyan-500/20 text-cyan-300',
    placeholder: '{{INCENSE_DECEASED}}'
  },
  co_host_group: {
    label: 'คณะเจ้าภาพร่วมสวดพระอภิธรรม',
    icon: Users,
    color: 'text-emerald-400',
    borderLeft: 'border-l-emerald-400',
    headerBg: 'bg-emerald-950/35 border-emerald-500/30',
    badgeBg: 'bg-emerald-500/20 text-emerald-300',
    placeholder: '{{CO_HOST_GROUPS}}'
  },
  wreath_giver: {
    label: 'แขกที่วางหรีดเคารพศพ',
    icon: Flower2,
    color: 'text-rose-400',
    borderLeft: 'border-l-rose-400',
    headerBg: 'bg-rose-950/35 border-rose-500/30',
    badgeBg: 'bg-rose-500/20 text-rose-300',
    placeholder: '{{WREATH_GIVERS}}'
  },
  donation_recipient: {
    label: 'รับมอบเงินบริจาค / สิ่งของ',
    icon: Gift,
    color: 'text-teal-400',
    borderLeft: 'border-l-teal-400',
    headerBg: 'bg-teal-950/35 border-teal-500/30',
    badgeBg: 'bg-teal-500/20 text-teal-300',
    placeholder: '{{DONATION_RECIPIENTS}}'
  },
  performance_group: {
    label: 'ชุดการแสดงก่อนทอดผ้าบังสุกุล',
    icon: Music,
    color: 'text-purple-400',
    borderLeft: 'border-l-purple-400',
    headerBg: 'bg-purple-950/35 border-purple-500/30',
    badgeBg: 'bg-purple-500/20 text-purple-300',
    placeholder: '{{PERFORMANCES}}'
  },
  pangsukul: {
    label: 'ผู้ทอดผ้าบังสุกุล',
    icon: Users,
    color: 'text-blue-400',
    borderLeft: 'border-l-blue-400',
    headerBg: 'bg-blue-950/35 border-blue-500/30',
    badgeBg: 'bg-blue-500/20 text-blue-300',
    placeholder: '{{PANGSUKUL}}'
  },
  cremation_chair: {
    label: 'ประธานพิธีฌาปนกิจ',
    icon: Sparkles,
    color: 'text-amber-300',
    borderLeft: 'border-l-amber-300',
    headerBg: 'bg-amber-900/30 border-amber-400/30',
    badgeBg: 'bg-amber-400/20 text-amber-200',
    placeholder: '{{CREMATION_CHAIR}}'
  },
};

function FuneralMcLiveContent() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id') || '';
  const initialSessionId = searchParams.get('session_id') || '';

  const [eventData, setEventData] = useState<any>(null);
  const [sessions, setSessions] = useState<FuneralSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSessionId);
  const [cues, setCues] = useState<AgendaItem[]>([]);
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // UI & Prompter Controls
  const [mainTab, setMainTab] = useState<'script' | 'documents'>('script');
  const [docTab, setDocTab] = useState<'bio' | 'royal_grace' | 'eulogy'>('bio');
  const [currentCueIdx, setCurrentCueIdx] = useState<number>(0);
  const [fontSize, setFontSize] = useState<number>(22);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [onAirItemId, setOnAirItemId] = useState<string | null>(null);

  // Accordion พับ/กางกลุ่มรายชื่อ (ค่าเริ่มต้น true = กางไว้, ยกเว้นพับเอง)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Popup ขยายรูปภาพใหญ่แบบลอยตัว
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

  useEffect(() => {
    const updateClock = () =>
      setCurrentTime(new Date().toLocaleTimeString('th-TH', { hour12: false }));
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchBaseData = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [evtRes, sessRes, cueRes] = await Promise.all([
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
      ]);

      if (evtRes.data) {
        setEventData(evtRes.data);
        const savedDocs = evtRes.data.meta_data?.documents || {};
        setDocs({
          bio: savedDocs.bio || evtRes.data.meta_data?.short_bio || '',
          royal_grace: savedDocs.royal_grace || '',
          eulogy: savedDocs.eulogy || '',
        });
      }
      if (cueRes.data) setCues(cueRes.data);
      if (sessRes.data) {
        setSessions(sessRes.data);
        if (!activeSessionId && sessRes.data.length > 0) {
          setActiveSessionId(sessRes.data[0].id);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [eventId, activeSessionId]);

  // ดึงบทบาทพร้อมรูปภาพจาก global_profiles และ bio_note
  const fetchAssignments = useCallback(async (sessId: string) => {
    if (!sessId) return;
    const { data } = await supabase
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
    if (data) setAssignments(data as any[]);
  }, []);

  useEffect(() => {
    fetchBaseData();
  }, [fetchBaseData]);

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
  }, [activeSessionId, fetchAssignments]);

  // ปุ่มคีย์บอร์ด / Clicker + ปิด Popup รูปด้วย ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && enlargedPhoto) {
        setEnlargedPhoto(null);
        return;
      }
      if (
        mainTab !== 'script' ||
        isEditingDoc ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (['PageDown', 'ArrowRight', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
        setCurrentCueIdx(prev => Math.min(prev + 1, Math.max(0, cues.length - 1)));
      } else if (['PageUp', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        setCurrentCueIdx(prev => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mainTab, isEditingDoc, cues.length, enlargedPhoto]);

  // ดึง URL รูปภาพ (ลำดับ: รูปเฉพาะบทบาท > รูปจากสมุดพก global_profiles > รูปของที่ระลึก)
  const getItemImageUrl = (item: RoleAssignment): string | null => {
    return (
      item.extra_details?.image_url ||
      item.event_attendees?.global_profiles?.profile_image_url ||
      item.event_attendees?.gift_image_url ||
      null
    );
  };

  const toggleGroup = (roleType: string) => {
    setCollapsedGroups(prev => ({ ...prev, [roleType]: !prev[roleType] }));
  };

  const formatRoleText = (roleType: string): { text: string; isRevealed: boolean } => {
    const items = assignments.filter(a => a.role_type === roleType);
    const revealed = items.filter(a => a.is_revealed);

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
        const giftParts = [extra.cash_amount && `เงินบริจาค ${extra.cash_amount}`, extra.items].filter(Boolean).join(' และ ');
        return `${idx + 1}. ${fullName}${posOrg ? ` (${posOrg})` : ''}${giftParts ? ` — รับมอบ${giftParts}` : ''}`;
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
    const tokenRegex = /(\{\{[A-Z_]+\}\})/g;
    const parts = scriptText.split(tokenRegex);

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
            className={`inline-block my-1.5 px-3 py-1.5 rounded-xl whitespace-pre-line border align-middle ${
              isRevealed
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

  const handleToggleCompleted = async (item: RoleAssignment) => {
    const nextVal = !item.is_completed;
    setAssignments(prev => prev.map(a => (a.id === item.id ? { ...a, is_completed: nextVal } : a)));
    await supabase.from('funeral_role_assignments').update({ is_completed: nextVal }).eq('id', item.id);
  };

  const handleSendOnAir = async (item: RoleAssignment) => {
    if (!eventId || !item.is_revealed) return;
    const att = item.event_attendees;
    const isStopping = onAirItemId === item.id;

    try {
      if (isStopping) {
        await supabase.from('screen_state').upsert({
          id: eventId,
          mode: 'standby',
          payload: {},
          updated_at: new Date().toISOString(),
        });
        setOnAirItemId(null);
      } else {
        await supabase.from('screen_state').upsert({
          id: eventId,
          mode: 'funeral_formal',
          media_url: getItemImageUrl(item) || '',
          payload: {
            role_label: ROLE_META[item.role_type]?.label || item.role_type,
            group_name: item.group_name || '',
            fullname: `${att?.prefix || ''}${att?.fullname || ''}`.trim(),
            position: att?.position || '',
            organization: att?.organization || '',
            bio_note: att?.bio_note || '',
            extra_details: item.extra_details || {},
          },
          updated_at: new Date().toISOString(),
        });
        setOnAirItemId(item.id);
      }
    } catch (err) {
      console.error('ON AIR Error:', err);
    }
  };

  const handleSaveDocuments = async () => {
    if (!eventId) return;
    setIsSavingDoc(true);
    try {
      const currentMeta = eventData?.meta_data || {};
      const updatedMeta = { ...currentMeta, documents: docs };
      const { error } = await supabase.from('events').update({ meta_data: updatedMeta }).eq('id', eventId);
      if (error) throw error;
      setEventData((prev: any) => ({ ...prev, meta_data: updatedMeta }));
      setIsEditingDoc(false);
    } catch (err: any) {
      alert(`บันทึกเอกสารไม่สำเร็จ: ${err.message}`);
    } finally {
      setIsSavingDoc(false);
    }
  };

  const currentCue = cues[currentCueIdx] || null;
  const groupedRoles = useMemo(() => {
    const groups: Record<string, RoleAssignment[]> = {};
    for (const a of assignments) {
      if (!groups[a.role_type]) groups[a.role_type] = [];
      groups[a.role_type].push(a);
    }
    return groups;
  }, [assignments]);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col font-sans select-none">
      {/* ================= STICKY HEADER ================= */}
      <header className="sticky top-0 z-40 bg-[#0b1430]/95 backdrop-blur-xl border-b border-white/10 shadow-xl px-4 md:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/funeraleventdashboard/roles?event_id=${eventId}`}
              className="p-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-colors"
              title="กลับหน้าจัดการบทบาท"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <h1 className="text-base md:text-lg font-black text-white flex items-center gap-2">
                <Mic className="text-amber-400" size={18} /> พิธีกรงานศพ (MC Live)
              </h1>
              <p className="text-[11px] text-slate-400 truncate max-w-xs md:max-w-md">
                {eventData?.title || 'ระบบอ่านสคริปต์และคิวพิธีกรแบบ Realtime'}
              </p>
            </div>
          </div>

          {/* เลือกรอบพิธี */}
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-cyan-400 hidden sm:block" />
            <select
              value={activeSessionId}
              onChange={(e) => setActiveSessionId(e.target.value)}
              className="bg-black/60 border border-cyan-500/40 text-cyan-300 text-xs font-bold rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              {sessions.length === 0 && <option value="">ยังไม่มีรอบพิธี</option>}
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.start_time} น.)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-black/50 border border-white/10 rounded-xl p-1">
              <button onClick={() => setFontSize(s => Math.max(16, s - 2))} className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300">
                <ZoomOut size={14} />
              </button>
              <span className="px-2 text-[11px] font-mono font-bold text-amber-400">{fontSize}px</span>
              <button onClick={() => setFontSize(s => Math.min(40, s + 2))} className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300">
                <ZoomIn size={14} />
              </button>
            </div>

            <Link
              href={`/funeraleventdashboard/roles?event_id=${eventId}`}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-white/10"
            >
              <Settings2 size={14} className="text-emerald-400" /> จัดคิว/เปิดเผยชื่อ
            </Link>

            <div className="hidden sm:block text-right border-l border-white/10 pl-3">
              <div className="text-lg font-mono font-black text-cyan-400 leading-none">{currentTime || '--:--:--'}</div>
              <div className="text-[9px] text-slate-500 font-bold uppercase mt-0.5">LIVE TIME</div>
            </div>
          </div>
        </div>
      </header>

      {/* ================= MAIN WORKSPACE ================= */}
      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="animate-spin text-amber-400" size={32} />
          <span className="text-sm font-bold">กำลังโหลดหน้าจอพิธีกร...</span>
        </div>
      ) : (
        <div className="flex-1 max-w-[1600px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 md:p-5 overflow-hidden">
          {/* ================= ฝั่งซ้าย (7-8 คอลัมน์): สคริปต์ & เอกสาร ================= */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
            <div className="flex gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-white/10">
              <button
                onClick={() => setMainTab('script')}
                className={`flex-1 py-2.5 rounded-xl text-xs md:text-sm font-black flex items-center justify-center gap-2 transition-all ${
                  mainTab === 'script' ? 'bg-amber-500 text-black shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Mic size={16} /> สคริปต์พิธีการ ({cues.length} คิว)
              </button>
              <button
                onClick={() => setMainTab('documents')}
                className={`flex-1 py-2.5 rounded-xl text-xs md:text-sm font-black flex items-center justify-center gap-2 transition-all ${
                  mainTab === 'documents' ? 'bg-cyan-500 text-black shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                <BookOpen size={16} /> เอกสารอ่าน (ประวัติ / สำนึกฯ / บทอาลัย)
              </button>
            </div>

            {mainTab === 'script' && (
              <div className="flex-1 flex flex-col gap-4">
                {currentCue ? (
                  <div className="bg-[#0f172a] border border-amber-500/30 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 mb-5">
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 rounded-xl bg-amber-500 text-black font-mono font-black text-sm">
                          คิวที่ {currentCue.sort_order} / {cues.length}
                        </span>
                        <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-950/60 px-2.5 py-1 rounded-lg border border-cyan-500/30">
                          {currentCue.start_time || '--:--'}
                        </span>
                        <h2 className="text-lg md:text-xl font-black text-white">{currentCue.title}</h2>
                      </div>
                      <span className="text-xs font-bold text-purple-300 bg-purple-950/50 px-3 py-1 rounded-lg border border-purple-500/30">
                        ผู้พูด: {currentCue.speaker_role || 'MC'}
                      </span>
                    </div>

                    {currentCue.details && (
                      <div className="mb-5 px-4 py-2.5 bg-cyan-950/30 border-l-4 border-cyan-400 rounded-r-xl text-xs md:text-sm text-cyan-200 italic">
                        <strong className="not-italic text-cyan-400 mr-2">[คิวเวที]:</strong>
                        {currentCue.details}
                      </div>
                    )}

                    <div
                      className="flex-1 leading-relaxed text-slate-100 whitespace-pre-wrap overflow-y-auto custom-scrollbar pr-2"
                      style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
                    >
                      {renderScriptWithVariables(currentCue.main_script)}
                    </div>

                    {currentCue.sub_script && (
                      <div className="mt-5 p-4 bg-black/40 border border-orange-500/20 rounded-2xl text-sm text-orange-200/80">
                        <span className="text-[10px] font-black uppercase text-orange-400 block mb-1">ข้อมูลเสริม / คั่นเวลา</span>
                        {currentCue.sub_script}
                      </div>
                    )}

                    <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                      <button
                        onClick={() => setCurrentCueIdx(prev => Math.max(0, prev - 1))}
                        disabled={currentCueIdx === 0}
                        className="px-5 py-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white font-bold text-sm rounded-2xl flex items-center gap-2 transition-all"
                      >
                        <ChevronLeft size={18} /> คิวก่อนหน้า
                      </button>
                      <button
                        onClick={() => setCurrentCueIdx(prev => Math.min(cues.length - 1, prev + 1))}
                        disabled={currentCueIdx >= cues.length - 1}
                        className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-30 text-black font-black text-sm rounded-2xl flex items-center gap-2 transition-all shadow-lg"
                      >
                        คิวถัดไป <ChevronRight size={18} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 bg-slate-900/50 border border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center p-10 text-center">
                    <FileText size={40} className="text-slate-600 mb-3" />
                    <p className="text-base font-bold text-slate-300">ยังไม่มีสคริปต์ในงานนี้</p>
                    <Link
                      href={`/officialeventdashboard/script-builder?event_id=${eventId}`}
                      className="mt-4 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-xl"
                    >
                      ไปหน้าสร้างสคริปต์
                    </Link>
                  </div>
                )}
              </div>
            )}

            {mainTab === 'documents' && (
              <div className="flex-1 bg-[#0f172a] border border-cyan-500/30 rounded-3xl p-6 flex flex-col shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 mb-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'bio', label: 'ประวัติผู้วายชนม์', icon: BookOpen },
                      { id: 'royal_grace', label: 'สำนึกในพระมหากรุณาธิคุณ', icon: ScrollText },
                      { id: 'eulogy', label: 'บทอาลัย', icon: Heart },
                    ].map((d) => {
                      const Icon = d.icon;
                      return (
                        <button
                          key={d.id}
                          onClick={() => { setDocTab(d.id as any); setIsEditingDoc(false); }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                            docTab === d.id
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                              : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <Icon size={14} /> {d.label}
                        </button>
                      );
                    })}
                  </div>

                  {isEditingDoc ? (
                    <button
                      onClick={handleSaveDocuments}
                      disabled={isSavingDoc}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                    >
                      {isSavingDoc ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      บันทึกเอกสาร
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsEditingDoc(true)}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-white/10"
                    >
                      <Edit3 size={14} /> แก้ไขข้อความ
                    </button>
                  )}
                </div>

                {isEditingDoc ? (
                  <textarea
                    value={docs[docTab]}
                    onChange={(e) => setDocs(prev => ({ ...prev, [docTab]: e.target.value }))}
                    placeholder="วางหรือพิมพ์เนื้อหาเอกสารสำหรับพิธีกรอ่านหน้างาน..."
                    className="flex-1 min-h-[400px] w-full bg-black/60 border border-cyan-500/40 rounded-2xl p-5 text-base text-white outline-none resize-none leading-relaxed custom-scrollbar"
                  />
                ) : (
                  <div
                    className="flex-1 min-h-[400px] overflow-y-auto custom-scrollbar pr-2 text-slate-100 whitespace-pre-wrap"
                    style={{ fontSize: `${fontSize}px`, lineHeight: 1.8 }}
                  >
                    {docs[docTab] || (
                      <div className="h-full flex flex-col items-center justify-center text-slate-500 text-sm">
                        <p>ยังไม่มีเนื้อหาในหมวดนี้</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ================= ฝั่งขวา (4-5 คอลัมน์): บอร์ดรายชื่อ Accordion + ขอบสี + Thumbnail ================= */}
          {/* ================= ฝั่งขวา (4-5 คอลัมน์): บอร์ดรายชื่อ Accordion ขอบเกือบตรง + Thumbnail ================= */}
          <div className="lg:col-span-5 xl:col-span-4 bg-[#080f24] border border-white/10 rounded-xl flex flex-col overflow-hidden shadow-2xl max-h-[calc(100vh-110px)]">
            <div className="px-4 py-3 bg-black/40 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-black text-slate-200 uppercase tracking-wider">
                บอร์ดรายชื่อประจำรอบ ({assignments.length})
              </span>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Realtime
              </span>
            </div>

            <div className="p-3 space-y-3 overflow-y-auto flex-1 custom-scrollbar">
              {Object.keys(groupedRoles).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  ยังไม่มีการมอบหมายรายชื่อในรอบพิธีนี้
                </div>
              ) : (
                Object.entries(groupedRoles).map(([roleType, items]) => {
                  const meta = ROLE_META[roleType] || {
                    label: roleType,
                    icon: Users,
                    color: 'text-slate-300',
                    borderLeft: 'border-l-slate-400',
                    headerBg: 'bg-slate-800/50 border-white/10',
                    badgeBg: 'bg-white/10 text-slate-300',
                  };
                  const Icon = meta.icon;
                  const isCollapsed = !!collapsedGroups[roleType];

                  return (
                    /* กล่องคลุมหมวดหมู่ ขอบซ้ายสีหนา + มุมโค้งเกือบตรง */
                    <div
                      key={roleType}
                      className={`bg-slate-900/65 border-y border-r border-white/10 border-l-[4px] ${meta.borderLeft} rounded-xl overflow-hidden shadow-md`}
                    >
                      {/* หัวหมวด Accordion พับ/กาง พร้อมจำนวนในวงเล็บ */}
                      <button
                        type="button"
                        onClick={() => toggleGroup(roleType)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between transition-all hover:brightness-110 ${meta.headerBg}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`p-1.5 rounded-lg bg-black/40 ${meta.color} shrink-0`}>
                            <Icon size={15} />
                          </div>
                          <span className={`text-xs font-black truncate ${meta.color}`}>
                            {meta.label} ({items.length})
                          </span>
                        </div>
                        {isCollapsed ? (
                          <ChevronRight size={16} className="text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown size={16} className="text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* รายการแถวภายในหมวด (ขนาดแถวกะทัดรัดเท่าเดิม) */}
                      {!isCollapsed && (
                        <div className="p-2.5 space-y-2 border-t border-white/10">
                          {items.map((item, idx) => {
                            const att = item.event_attendees;
                            const extra = item.extra_details || {};
                            const isLiveOnAir = onAirItemId === item.id;
                            const thumbUrl = getItemImageUrl(item);

                            if (!item.is_revealed) {
                              return (
                                <div
                                  key={item.id}
                                  className={`p-2.5 rounded-lg bg-black/45 border-y border-r border-white/10 border-l-[4px] ${meta.borderLeft} flex items-center gap-2 text-amber-300/75 text-xs`}
                                >
                                  <Lock size={13} className="shrink-0" />
                                  <span className="font-bold">คิวที่ {idx + 1}: รอยืนยันรายชื่อหน้างาน</span>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={item.id}
                                className={`p-2.5 rounded-lg border-y border-r border-l-[4px] transition-all ${meta.borderLeft} ${
                                  isLiveOnAir
                                    ? 'bg-[#123836] border-y-emerald-500/60 border-r-emerald-500/60 shadow-md'
                                    : item.is_completed
                                      ? 'bg-black/25 border-y-white/5 border-r-white/5 opacity-45'
                                      : 'bg-black/45 border-y-white/10 border-r-white/10 hover:bg-[#111e3d]'
                                }`}
                              >
                                <div className="flex items-start gap-2.5">
                                  {/* กล่องเลขลำดับ */}
                                  <span className="w-6 h-6 rounded-md bg-white/5 text-cyan-400 font-mono text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>

                                  {/* รูป Thumbnail (แตะเพื่อขยายใหญ่ลอยตัว) */}
                                  <div className="shrink-0">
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
                                        className="w-11 h-12 rounded-lg overflow-hidden border border-white/20 hover:border-amber-400 transition-all hover:scale-105 bg-black block"
                                        title="แตะเพื่อขยายภาพใหญ่"
                                      >
                                        <img src={thumbUrl} alt={att?.fullname} className="w-full h-full object-cover" />
                                      </button>
                                    ) : (
                                      <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center text-slate-600">
                                        <ImageIcon size={16} />
                                      </div>
                                    )}
                                  </div>

                                  {/* ข้อมูลบุคคล */}
                                  <div className="min-w-0 flex-1">
                                    {item.group_name && (
                                      <span className={`inline-block text-[10px] font-black px-1.5 py-0.5 rounded mb-0.5 ${meta.badgeBg}`}>
                                        คณะ: {item.group_name}
                                      </span>
                                    )}
                                    <div className={`text-sm font-black leading-snug ${item.is_completed ? 'line-through text-slate-400' : isLiveOnAir ? 'text-amber-300' : 'text-white'}`}>
                                      {att?.prefix}{att?.fullname}
                                    </div>
                                    {(att?.position || att?.organization) && (
                                      <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                                        {att?.position} {att?.organization && <span className="text-cyan-400">• {att.organization}</span>}
                                      </div>
                                    )}
                                    {att?.bio_note && (
                                      <div className="text-[11px] text-amber-200/85 mt-1 bg-black/30 px-2 py-0.5 rounded border border-white/5">
                                        {att.bio_note}
                                      </div>
                                    )}

                                    {roleType === 'wreath_giver' && extra.wreath_style && (
                                      <div className="mt-1 text-[11px] text-rose-300">💐 {extra.wreath_style}</div>
                                    )}
                                    {roleType === 'donation_recipient' && (extra.cash_amount || extra.items) && (
                                      <div className="mt-1 text-[11px] text-teal-300">
                                        {extra.cash_amount && <span>💰 {extra.cash_amount} </span>}
                                        {extra.items && <span>📦 {extra.items}</span>}
                                      </div>
                                    )}
                                    {roleType === 'performance_group' && (
                                      <div className="mt-1 text-[11px] text-purple-300 space-y-0.5">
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

                                {/* ปุ่มจัดการคิว */}
                                <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2">
                                  <button
                                    onClick={() => handleToggleCompleted(item)}
                                    className={`flex-1 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                                      item.is_completed
                                        ? 'bg-slate-800 text-slate-400'
                                        : 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40'
                                    }`}
                                  >
                                    <CheckCircle2 size={13} /> {item.is_completed ? 'เชิญแล้ว' : 'ติ๊กเชิญแล้ว'}
                                  </button>

                                  <button
                                    onClick={() => handleSendOnAir(item)}
                                    className={`px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition-all ${
                                      isLiveOnAir
                                        ? 'bg-[#00E676] text-black shadow-[0_0_10px_rgba(0,230,118,0.5)]'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10'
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

      {/* ================= POPUP ขยายรูปภาพใหญ่แบบลอยตัว ================= */}
      {enlargedPhoto && (
        <div
          className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-[#0b1430] border-2 border-amber-400/50 rounded-3xl overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setEnlargedPhoto(null)}
              className="absolute top-4 right-4 z-10 p-2.5 bg-black/70 hover:bg-red-600 text-white rounded-full border border-white/20 transition-colors"
            >
              <X size={22} />
            </button>

            <div className="bg-black flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={enlargedPhoto.url}
                alt={enlargedPhoto.title}
                className="w-full max-h-[65vh] object-contain"
              />
            </div>

            <div className="p-5 bg-gradient-to-t from-[#060d20] to-[#0b1430] border-t border-white/10 text-center space-y-1">
              <h3 className="text-xl md:text-2xl font-black text-amber-400">{enlargedPhoto.title}</h3>
              {enlargedPhoto.subtitle && (
                <p className="text-sm font-bold text-cyan-300">{enlargedPhoto.subtitle}</p>
              )}
              {enlargedPhoto.bio && (
                <p className="text-xs text-slate-300 pt-2 max-w-xl mx-auto leading-relaxed">
                  {enlargedPhoto.bio}
                </p>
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