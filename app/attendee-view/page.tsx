"use client";

import React, { useEffect, useState, useMemo, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
  Clock, Megaphone, Calendar, Send, Sparkles, X, Map as MapIcon,
  Sun, Moon, Tv, MonitorPlay, MessageSquare, Heart, Flame,
  Image as ImageIcon, ChevronLeft, ChevronRight, Play, Pause,
  Users, ExternalLink, Lock, Flower2, Gift, Music, FileText
} from 'lucide-react';

interface SlideItem {
  id: string;
  fullname: string;
  position?: string;
  organization?: string;
  roleLabel?: string;
  groupName?: string;
  bioNote?: string;
  extraLine?: string;
  imageUrl: string | null;
  source: 'live' | 'role' | 'attendee';
  roleType?: string;
}

interface FuneralSession {
  id: string;
  ceremony_type: 'watering' | 'chanting' | 'cremation';
  title: string;
  session_date: string;
  start_time: string;
  status?: string;
}

interface FuneralRoleRow {
  id: string;
  session_id: string;
  attendee_id: string;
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
    wreath_style?: string;
    image_url?: string;
  };
  event_attendees?: {
    id?: string;
    prefix?: string;
    fullname: string;
    position?: string;
    organization?: string;
    bio_note?: string;
    gift_image_url?: string;
    global_profiles?: {
      profile_image_url?: string;
    } | null;
  } | null;
}

const ROLE_ORDER = [
  'monk_chanting',
  'incense_buddha',
  'incense_dhamma',
  'incense_deceased',
  'co_host_group',
  'wreath_giver',
  'donation_recipient',
  'performance_group',
  'pangsukul',
  'cremation_chair',
];

const ROLE_META: Record<string, { label: string; icon: any; color: string; borderLeft: string; badgeBg: string }> = {
  monk_chanting: { label: 'พระสงฆ์', icon: Sparkles, color: 'text-amber-400', borderLeft: 'border-l-amber-400', badgeBg: 'bg-amber-500/20 text-amber-300' },
  incense_buddha: { label: 'ประธานจุดธูปเทียนบูชาพระรัตนตรัย', icon: Flame, color: 'text-yellow-400', borderLeft: 'border-l-yellow-400', badgeBg: 'bg-yellow-500/20 text-yellow-300' },
  incense_dhamma: { label: 'ผู้จุดธูปเทียนบูชาพระธรรม', icon: Flame, color: 'text-orange-400', borderLeft: 'border-l-orange-500', badgeBg: 'bg-orange-500/20 text-orange-300' },
  incense_deceased: { label: 'ผู้จุดธูปเคารพศพ', icon: Flame, color: 'text-cyan-400', borderLeft: 'border-l-cyan-400', badgeBg: 'bg-cyan-500/20 text-cyan-300' },
  co_host_group: { label: 'คณะเจ้าภาพร่วมสวดพระอภิธรรม', icon: Users, color: 'text-emerald-400', borderLeft: 'border-l-emerald-400', badgeBg: 'bg-emerald-500/20 text-emerald-300' },
  wreath_giver: { label: 'แขกที่วางหรีดเคารพศพ', icon: Flower2, color: 'text-rose-400', borderLeft: 'border-l-rose-400', badgeBg: 'bg-rose-500/20 text-rose-300' },
  donation_recipient: { label: 'รับมอบเงินบริจาค / สิ่งของ', icon: Gift, color: 'text-teal-400', borderLeft: 'border-l-teal-400', badgeBg: 'bg-teal-500/20 text-teal-300' },
  performance_group: { label: 'ชุดการแสดงก่อนทอดผ้าบังสุกุล', icon: Music, color: 'text-purple-400', borderLeft: 'border-l-purple-400', badgeBg: 'bg-purple-500/20 text-purple-300' },
  pangsukul: { label: 'ผู้ทอดผ้าบังสุกุล', icon: Users, color: 'text-blue-400', borderLeft: 'border-l-blue-400', badgeBg: 'bg-blue-500/20 text-blue-300' },
  cremation_chair: { label: 'ประธานพิธีฌาปนกิจ', icon: Sparkles, color: 'text-amber-300', borderLeft: 'border-l-amber-300', badgeBg: 'bg-amber-400/20 text-amber-200' },
};

const normalizeName = (name: string) =>
  (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

const buildRoleExtraLine = (roleType?: string, extra?: any): string | undefined => {
  if (!extra) return undefined;
  if (roleType === 'wreath_giver' && extra.wreath_style) {
    return `พวงหรีด: ${extra.wreath_style}`;
  }
  if (roleType === 'donation_recipient') {
    if (Array.isArray(extra.donated_items) && extra.donated_items.length > 0) {
      return extra.donated_items
        .filter((it: any) => it?.name && Number(it?.qty) > 0)
        .map((it: any) => `${it.name} ${Number(it.qty).toLocaleString('th-TH')} ${it.unit || 'ชิ้น'}`)
        .join(' • ');
    }
    return extra.items || undefined;
  }
  if (roleType === 'performance_group' && extra.act_name) {
    return `ชุดการแสดง: ${extra.act_name}`;
  }
  return undefined;
};

function AttendeeViewContent() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id');
  const supabase = useMemo(() => createClient(), []);

  const [currentTime, setCurrentTime] = useState<string>('');
  const [eventData, setEventData] = useState<any>(null);
  const [isEventLoaded, setIsEventLoaded] = useState(false);

  const [attendees, setAttendees] = useState<any[]>([]);
  const [funeralSessions, setFuneralSessions] = useState<FuneralSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [revealedRoles, setRevealedRoles] = useState<FuneralRoleRow[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  const [smsInput, setSmsInput] = useState<string>('');
  const [senderName, setSenderName] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);

  const [theme, setTheme] = useState<'dark' | 'classic'>('dark');
  const [liveAttendee, setLiveAttendee] = useState<SlideItem | null>(null);
  const [viewMode, setViewMode] = useState<'vip' | 'marquee'>('marquee');

  // Slideshow controls
  const [slideIndex, setSlideIndex] = useState(0);
  const [isSlideshowPaused, setIsSlideshowPaused] = useState(false);

  // Unified Lightbox (รองรับทั้งภาพการ์ดเชิญ, กำหนดการ, แผนผัง และภาพแขก)
  const [lightbox, setLightbox] = useState<{
    items: { url: string; label: string; subtitle?: string }[];
    index: number;
  } | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const isFuneral = eventData?.category === 'funeral';

  const resolveImageUrl = useCallback(
    (rawUrl?: string | null): string | null => {
      if (!rawUrl || typeof rawUrl !== 'string') return null;
      const trimmed = rawUrl.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
      const cleanPath = trimmed.startsWith('/') ? trimmed.substring(1) : trimmed;
      return supabase.storage.from('vip-profiles').getPublicUrl(cleanPath).data?.publicUrl || null;
    },
    [supabase]
  );

  // นาฬิกาเรียลไทม์
  useEffect(() => {
    const tick = () => setCurrentTime(new Date().toLocaleTimeString('th-TH'));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // ตัวช่วยดึงข้อมูลรายชื่อ, ข้อความ และบทบาทงานศพ
  const fetchAttendees = useCallback(async () => {
    if (!eventId) return;
    const { data } = await supabase
      .from('event_attendees')
      .select(`*, global_profiles ( profile_image_url )`)
      .eq('event_id', eventId)
      .order('priority_level', { ascending: true, nullsFirst: false });
    if (data) setAttendees(data);
  }, [eventId, supabase]);

  const fetchMessages = useCallback(async () => {
    if (!eventId) return;
    const { data } = await supabase
      .from('event_live_messages')
      .select('*')
      .eq('event_id', eventId)
      .eq('is_approved', true)
      .in('target_screen', ['all', 'marquee'])
      .order('created_at', { ascending: false })
      .limit(15);
    if (data) setMessages(data);
  }, [eventId, supabase]);

  const fetchRevealedRoles = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    const { data } = await supabase
      .from('funeral_role_assignments')
      .select(`
        *,
        event_attendees (
          id, prefix, fullname, position, organization, bio_note, gift_image_url,
          global_profiles ( profile_image_url )
        )
      `)
      .eq('session_id', sessionId)
      .eq('is_revealed', true)
      .order('sequence_order', { ascending: true });

    if (data) setRevealedRoles(data as FuneralRoleRow[]);
  }, [supabase]);

  // 1. โหลดข้อมูลตั้งต้นของงาน + Subscribe attendees & messages
  useEffect(() => {
    if (!eventId) {
      setIsEventLoaded(true);
      return;
    }

    const fetchInitialData = async () => {
      try {
        const { data: evt } = await supabase
          .from('events')
          .select('*')
          .eq('id', eventId)
          .single();

        if (evt) {
          setEventData(evt);

          if (evt.category === 'funeral') {
            const { data: sessData } = await supabase
              .from('funeral_sessions')
              .select('*')
              .eq('event_id', eventId)
              .order('session_date', { ascending: true })
              .order('start_time', { ascending: true });

            if (sessData && sessData.length > 0) {
              setFuneralSessions(sessData);
              const todayStr = new Date().toLocaleDateString('sv-SE');
              const preferred =
                sessData.find((s) => s.status === 'live') ||
                sessData.find((s) => s.session_date === todayStr) ||
                sessData[0];
              setActiveSessionId(preferred.id);
            }
          }
        }

        await Promise.all([fetchAttendees(), fetchMessages()]);
      } finally {
        setIsEventLoaded(true);
      }
    };

    fetchInitialData();

    const attendeesChannel = supabase
      .channel(`attendee_view_att_${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_attendees', filter: `event_id=eq.${eventId}` },
        () => fetchAttendees()
      )
      .subscribe();

    const messagesChannel = supabase
      .channel(`attendee_view_msg_${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_live_messages', filter: `event_id=eq.${eventId}` },
        () => fetchMessages()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(attendeesChannel);
      supabase.removeChannel(messagesChannel);
    };
  }, [eventId, supabase, fetchAttendees, fetchMessages]);

  // 2. โหลดและดักฟังบทบาทงานศพที่เปิดเผยแล้ว (เฉพาะรอบพิธีที่เลือก)
  useEffect(() => {
    if (!isFuneral || !activeSessionId) return;
    fetchRevealedRoles(activeSessionId);

    const rolesChannel = supabase
      .channel(`attendee_view_roles_${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'funeral_role_assignments',
          filter: `session_id=eq.${activeSessionId}`,
        },
        () => fetchRevealedRoles(activeSessionId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(rolesChannel);
    };
  }, [isFuneral, activeSessionId, supabase, fetchRevealedRoles]);

  // 3. โหลดและดักฟัง screen_state แบบ Multi-tenant (รอจนรู้ประเภทงานก่อน กันข้ามงาน)
  useEffect(() => {
    if (!isEventLoaded || !eventId) return;

    const targetScreenId = isFuneral ? eventId : 'current';

    const mapScreenStateToSlide = (row: any): SlideItem | null => {
      if (!row) return null;
      const isValidMode = row.mode === 'mc_vip' || row.mode === 'funeral_formal';
      if (!isValidMode || !row.payload) return null;

      const p = row.payload;
      return {
        id: `live-${row.updated_at || targetScreenId}`,
        fullname: p.fullname || '',
        position: p.position || '',
        organization: p.organization || '',
        roleLabel: p.role_label || p.role || '',
        groupName: p.group_name || '',
        bioNote: p.bio_note || '',
        extraLine: buildRoleExtraLine(undefined, p.extra_details),
        imageUrl: resolveImageUrl(row.media_url),
        source: 'live',
      };
    };

    supabase
      .from('screen_state')
      .select('*')
      .eq('id', targetScreenId)
      .maybeSingle()
      .then(({ data }) => {
        setLiveAttendee(mapScreenStateToSlide(data));
      });

    const screenChannel = supabase
      .channel(`attendee_view_screen_${targetScreenId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'screen_state', filter: `id=eq.${targetScreenId}` },
        (payload) => {
          setLiveAttendee(mapScreenStateToSlide(payload.new));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(screenChannel);
    };
  }, [isEventLoaded, eventId, isFuneral, supabase, resolveImageUrl]);

  // จัดกลุ่มบทบาทงานศพตามลำดับพิธี
  const orderedRevealedRoles = useMemo(() => {
    return [...revealedRoles].sort((a, b) => {
      const ia = ROLE_ORDER.indexOf(a.role_type);
      const ib = ROLE_ORDER.indexOf(b.role_type);
      const oa = ia === -1 ? 99 : ia;
      const ob = ib === -1 ? 99 : ib;
      if (oa !== ob) return oa - ob;
      return (a.sequence_order || 0) - (b.sequence_order || 0);
    });
  }, [revealedRoles]);

  // สร้างชุดภาพสไลด์โชว์ (ฉายวนภาพแขกที่มาร่วมงาน)
  const slideshowPool = useMemo<SlideItem[]>(() => {
    if (isFuneral) {
      const items: SlideItem[] = [];
      const seenKeys = new Set<string>();

      // (1) ดึงจากบทบาทที่ฝ่ายอำนวยการกดเปิดเผยแล้ว (is_revealed = true)
      for (const row of orderedRevealedRoles) {
        const att = row.event_attendees;
        if (!att) continue;
        const fullName = `${att.prefix || ''}${att.fullname || ''}`.trim();
        const key = normalizeName(att.fullname || '');
        if (!fullName || seenKeys.has(key)) continue;

        const img =
          resolveImageUrl(row.extra_details?.image_url) ||
          resolveImageUrl(att.global_profiles?.profile_image_url) ||
          resolveImageUrl(att.gift_image_url);

        seenKeys.add(key);
        items.push({
          id: `role-${row.id}`,
          fullname: fullName,
          position: att.position,
          organization: att.organization,
          roleLabel: ROLE_META[row.role_type]?.label || row.role_type,
          groupName: row.group_name,
          bioNote: att.bio_note,
          extraLine: buildRoleExtraLine(row.role_type, row.extra_details),
          imageUrl: img,
          source: 'role',
          roleType: row.role_type,
        });
      }

      // (2) รวมภาพแขกที่มาร่วมงาน (เช็กอิน arrived หรือประกาศชื่อ is_present) ที่มีรูปภาพ
      for (const att of attendees) {
        const attended =
          att.status === 'arrived' ||
          att.status === 'seated' ||
          att.is_present === true ||
          String(att.is_present).toUpperCase() === 'TRUE' ||
          String(att.is_present).toUpperCase() === 'Y';
        if (!attended) continue;

        const img =
          resolveImageUrl(att.global_profiles?.profile_image_url) ||
          resolveImageUrl(att.gift_image_url);
        if (!img) continue;

        const key = normalizeName(att.fullname || '');
        if (!key || seenKeys.has(key)) continue;

        seenKeys.add(key);
        items.push({
          id: `att-${att.id}`,
          fullname: `${att.prefix || ''}${att.fullname || ''}`.trim(),
          position: att.position,
          organization: att.organization,
          roleLabel: att.role_in_event || 'แขกผู้ร่วมงาน',
          bioNote: att.bio_note,
          imageUrl: img,
          source: 'attendee',
        });
      }

      // ถ้ามีรายการที่มีรูปภาพ ให้ฉายวนเฉพาะที่มีภาพก่อนเพื่อให้หน้าจอสวยงาม
      const withImages = items.filter((item) => !!item.imageUrl);
      return withImages.length > 0 ? withImages : items;
    }

    // งานทั่วไป: คงพฤติกรรมเดิม (นำทั้งหมดมาฉายวน โดยเรียงคนมีรูปไว้ได้ตามลำดับเดิม)
    return attendees.map((att) => ({
      id: `att-${att.id}`,
      fullname: `${att.prefix || ''}${att.fullname || ''}`.trim(),
      position: att.position,
      organization: att.organization,
      roleLabel: att.role_in_event || '',
      bioNote: att.bio_note,
      imageUrl:
        resolveImageUrl(att.global_profiles?.profile_image_url) ||
        resolveImageUrl(att.gift_image_url),
      source: 'attendee',
    }));
  }, [isFuneral, orderedRevealedRoles, attendees, resolveImageUrl]);

  // รันสไลด์โชว์อัตโนมัติทุก 5 วินาที (หยุดได้เมื่อกด Pause หรือมี LIVE)
  useEffect(() => {
    if (liveAttendee || isSlideshowPaused || slideshowPool.length <= 1) return;
    const interval = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slideshowPool.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [liveAttendee, isSlideshowPaused, slideshowPool.length]);

  const safeSlideIndex = slideshowPool.length > 0 ? slideIndex % slideshowPool.length : 0;
  const displaySlide: SlideItem | null =
    liveAttendee || (slideshowPool.length > 0 ? slideshowPool[safeSlideIndex] : null);

  // ปุ่มคีย์บอร์ดสำหรับ Lightbox
  useEffect(() => {
    if (!lightbox) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      if (lightbox.items.length < 2) return;
      if (e.key === 'ArrowRight') {
        setLightbox((prev) => prev && { ...prev, index: (prev.index + 1) % prev.items.length });
      }
      if (e.key === 'ArrowLeft') {
        setLightbox((prev) => prev && { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightbox]);

  // รวมภาพข้อมูลการจัดงาน + ภาพการ์ดเชิญจริง (ด้านหน้าปก / ด้านใน)
  const infoGallery = useMemo(() => {
    const list: { key: string; url: string; label: string; icon: any; iconColor: string }[] = [];
    const meta = eventData?.meta_data || {};

    if (meta.card_front_url) {
      list.push({ key: 'card_front', url: meta.card_front_url, label: 'หน้าปกการ์ดเชิญ', icon: FileText, iconColor: 'text-amber-400' });
    }
    if (meta.card_inside_url) {
      list.push({ key: 'card_inside', url: meta.card_inside_url, label: 'ด้านในการ์ดเชิญ', icon: FileText, iconColor: 'text-amber-300' });
    }
    if (eventData?.schedule_image_url) {
      list.push({ key: 'schedule', url: eventData.schedule_image_url, label: 'กำหนดการ', icon: Calendar, iconColor: isFuneral ? 'text-slate-300' : 'text-blue-500' });
    }
    if (eventData?.venue_map_image_url) {
      list.push({ key: 'map', url: eventData.venue_map_image_url, label: 'แผนผังงาน', icon: MapIcon, iconColor: isFuneral ? 'text-teal-400' : 'text-emerald-500' });
    }
    return list;
  }, [eventData, isFuneral]);

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsInput.trim() || !eventId) return;

    setIsSending(true);
    const { error } = await supabase.from('event_live_messages').insert([
      {
        event_id: eventId,
        sender_name: senderName.trim() || (isFuneral ? 'ผู้ร่วมไว้อาลัย' : 'ผู้ร่วมงาน'),
        sender_role: 'guest',
        message_text: smsInput.trim(),
        is_approved: true,
        target_screen: 'all',
      },
    ]);
    setIsSending(false);

    if (!error) {
      setSmsInput('');
      alert(
        isFuneral
          ? 'ส่งคำไว้อาลัยเรียบร้อยแล้ว ขอบพระคุณครับ'
          : 'ส่งข้อความสำเร็จ ขอบคุณที่ร่วมแสดงความยินดีครับ'
      );
    } else {
      alert('เกิดข้อผิดพลาดในการส่งข้อความ');
      console.error(error);
    }
  };

  const marqueeText =
    messages.length > 0
      ? messages.map((m) => `${isFuneral ? '•' : '💬'} ${m.message_text} (จาก: ${m.sender_name})`).join('   |   ')
      : isFuneral
        ? 'ขอขอบคุณแขกผู้มีเกียรติทุกท่านที่มาร่วมไว้อาลัยและให้เกียรติร่วมพิธี'
        : 'ยินดีต้อนรับสู่พิธีอันทรงเกียรติ กรุณาตรวจสอบลำดับคิวของท่านล่วงหน้า';

  const isDark = theme === 'dark';

  // แยกชุดสี: งานศพใช้โทนสุภาพ (Dark Navy / Slate / Gold / ขาว-เทา) ส่วนงานทั่วไปคงธีมเดิมไว้
  const themeClasses = isFuneral
    ? {
        bgMain: isDark
          ? 'bg-[#020617] text-slate-100'
          : 'bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200 text-slate-900',
        header: isDark
          ? 'bg-[#0b1430]/95 border-white/10'
          : 'bg-white/90 border-slate-300 shadow-sm',
        cardBg: isDark
          ? 'bg-[#0f172a]/90 border-white/10'
          : 'bg-white/95 border-slate-300 shadow-lg',
        textMuted: isDark ? 'text-slate-400' : 'text-slate-600',
        textHighlight: isDark ? 'text-amber-300' : 'text-slate-800',
      }
    : {
        bgMain: isDark
          ? 'bg-zinc-950 text-white'
          : 'bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-100 text-slate-900',
        header: isDark
          ? 'bg-zinc-900/90 border-white/10'
          : 'bg-white/80 border-amber-200 shadow-sm',
        cardBg: isDark
          ? 'bg-zinc-900 border-white/10'
          : 'bg-white/90 border-amber-200 shadow-xl',
        textMuted: isDark ? 'text-zinc-400' : 'text-slate-500',
        textHighlight: isDark ? 'text-amber-400' : 'text-amber-600',
      };

  const openPhotoZoom = (url: string, label: string, subtitle?: string) => {
    setLightbox({ items: [{ url, label, subtitle }], index: 0 });
  };

  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-300 flex flex-col items-center justify-center p-6 text-center">
        <Tv size={40} className="text-slate-600 mb-3" />
        <p className="font-bold text-white">ไม่พบรหัสงาน (event_id)</p>
        <p className="text-xs text-slate-500 mt-1">กรุณาสแกน QR Code ประจำงานอีกครั้ง</p>
      </div>
    );
  }

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes marquee { 0% { transform: translateX(100%); } 100% { transform: translateX(-100%); } }
            .animate-marquee-normal { display: inline-block; white-space: nowrap; animation: marquee 25s linear infinite; }
            .animate-marquee-calm { display: inline-block; white-space: nowrap; animation: marquee 35s linear infinite; }
          `,
        }}
      />

      <div className={`min-h-screen font-sans pb-10 flex flex-col items-center transition-colors duration-500 ${themeClasses.bgMain}`}>
        {/* Top Header */}
        <header className={`w-full max-w-md px-4 py-3 flex justify-between items-center sticky top-0 z-40 backdrop-blur-md border-b ${themeClasses.header}`}>
          <div className="flex items-center gap-2 min-w-0">
            <img src="/niivaasmartevent_logo.png" alt="NiiVaa" className="h-7 w-auto object-contain shrink-0" />
            <span className={`text-xs font-bold tracking-wider truncate ${themeClasses.textHighlight}`}>
              {isFuneral ? 'พิธีบำเพ็ญกุศล' : 'Live Status'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setTheme(isDark ? 'classic' : 'dark')}
              className="p-1.5 rounded-full bg-black/10 hover:bg-black/20 transition"
              title="สลับโทนสี"
            >
              {isDark ? <Sun size={16} className="text-amber-300" /> : <Moon size={16} className="text-slate-700" />}
            </button>
            <div
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-mono font-bold ${
                isFuneral
                  ? isDark
                    ? 'bg-black/40 border-white/10 text-amber-300'
                    : 'bg-slate-200 border-slate-300 text-slate-800'
                  : isDark
                    ? 'bg-black/50 border-white/10 text-amber-400'
                    : 'bg-amber-100 border-amber-300 text-amber-800'
              }`}
            >
              <Clock size={14} />
              <span>{currentTime || '00:00:00'}</span>
            </div>
          </div>
        </header>

        {/* Marquee Ticker (งานศพเอา animate-bounce ออกเพื่อความสำรวม) */}
        <div
          className={`w-full max-w-md border-y overflow-hidden py-2.5 px-4 flex items-center gap-2 sticky top-[53px] z-30 backdrop-blur-md shadow-lg ${
            isFuneral
              ? 'bg-[#0b1430]/95 border-slate-700/70'
              : 'bg-[#374259]/95 border-white/20'
          }`}
        >
          {isFuneral ? (
            <Flame size={15} className="text-amber-300 shrink-0" />
          ) : (
            <Megaphone size={16} className="text-amber-400 shrink-0 animate-bounce" />
          )}
          <div className="overflow-hidden whitespace-nowrap w-full flex items-center">
            <div className={`${isFuneral ? 'animate-marquee-calm' : 'animate-marquee-normal'} text-xs font-bold text-white pr-10 tracking-wide`}>
              {isFuneral ? marqueeText : `📢 ประกาศ: ${marqueeText}`}
            </div>
          </div>
        </div>

        <main className="w-full max-w-md p-4 space-y-5">
          {/* ชื่องาน/ผู้วายชนม์ */}
          {eventData && (
            <div className="text-center px-2">
              <h1 className={`text-base font-black leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {isFuneral ? (eventData.meta_data?.deceased_name || eventData.title) : eventData.title}
              </h1>
              {isFuneral && (eventData.meta_data?.temple_name || eventData.location_hotel) && (
                <p className={`text-[11px] mt-0.5 ${themeClasses.textMuted}`}>
                  ณ {eventData.meta_data?.temple_name || eventData.location_hotel}
                  {eventData.meta_data?.pavilion ? ` ${eventData.meta_data.pavilion}` : ''}
                </p>
              )}
            </div>
          )}

          {/* ปุ่มสลับโหมดจำลองหน้าจอ */}
          <div
            className={`p-1 flex rounded-xl border ${
              isFuneral
                ? isDark
                  ? 'bg-black/40 border-white/10'
                  : 'bg-white/80 border-slate-300'
                : isDark
                  ? 'bg-black/40 border-white/10'
                  : 'bg-white/60 border-amber-200'
            }`}
          >
            <button
              onClick={() => setViewMode('marquee')}
              className={`flex-1 py-2 flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'marquee'
                  ? isFuneral
                    ? 'bg-slate-700 text-white shadow-md'
                    : 'bg-cyan-600 text-white shadow-md'
                  : themeClasses.textMuted
              }`}
            >
              <MessageSquare size={14} /> {isFuneral ? 'จอคำไว้อาลัย' : 'จำลองหน้าจอข้อความ'}
            </button>
            <button
              onClick={() => setViewMode('vip')}
              className={`flex-1 py-2 flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'vip'
                  ? isFuneral
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'bg-amber-600 text-white shadow-md'
                  : themeClasses.textMuted
              }`}
            >
              <MonitorPlay size={14} /> {isFuneral ? 'ภาพผู้ร่วมงาน / พิธี' : 'จำลองหน้าจอ VIP'}
            </button>
          </div>

          {/* จอเล็ก (Mini Screen) — แสดง Marquee หรือ สไลด์ภาพแขกฉายวน */}
          <section
            className={`border rounded-xl overflow-hidden relative shadow-2xl flex flex-col items-center justify-center min-h-[360px] w-full transition-all duration-500 ${
              isFuneral
                ? isDark
                  ? 'border-white/15 bg-[#050b18]'
                  : 'border-slate-400 bg-[#0b1430]'
                : isDark
                  ? 'border-white/20 bg-[#000d1a]'
                  : 'border-amber-400/50 bg-[#000d1a]'
            }`}
          >
            {/* โหมด 1: จอข้อความวิ่ง (Marquee) */}
            {viewMode === 'marquee' && (
              <div className="w-full h-full flex flex-col items-center justify-center absolute inset-0 bg-[#020817]">
                <div className={`absolute top-3 left-3 z-20 flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border ${isFuneral ? 'border-slate-500/50' : 'border-cyan-500/50'}`}>
                  <span className={`w-2 h-2 rounded-full ${isFuneral ? 'bg-amber-300' : 'bg-cyan-400'}`} />
                  <span className={`text-[10px] font-black uppercase tracking-widest ${isFuneral ? 'text-slate-200' : 'text-cyan-300'}`}>
                    {isFuneral ? 'Condolence Board' : 'Marquee Screen'}
                  </span>
                </div>

                {!isFuneral && (
                  <div className="absolute inset-0 opacity-20 bg-[url('https://images.unsplash.com/photo-1513002749550-c59d786b8e6c?auto=format&fit=crop&w=800&q=80')] bg-cover bg-center" />
                )}

                <div className={`relative z-10 w-full border-y bg-black/60 py-10 overflow-hidden flex items-center ${isFuneral ? 'border-amber-400/20' : 'border-cyan-500/30 shadow-[0_0_30px_rgba(34,211,238,0.15)]'}`}>
                  <div className={`${isFuneral ? 'animate-marquee-calm' : 'animate-marquee-normal'} whitespace-nowrap flex gap-10`}>
                    {messages.length === 0 ? (
                      <span className={`font-bold text-lg px-10 tracking-wider ${isFuneral ? 'text-amber-200/80' : 'text-cyan-400'}`}>
                        {isFuneral ? 'รอรับคำไว้อาลัยจากญาติมิตร...' : 'รอรับข้อความอวยพร...'}
                      </span>
                    ) : (
                      [...messages, ...messages].map((msg, i) => (
                        <div key={`${msg.id}-${i}`} className="inline-flex flex-col items-center justify-center px-6">
                          <span className="text-2xl font-black text-white">{msg.message_text}</span>
                          <span className={`text-xs mt-2 tracking-widest ${isFuneral ? 'text-amber-300' : 'text-cyan-400'}`}>
                            — {msg.sender_name}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* โหมด 2: ภาพแขกที่มาร่วมงานฉายวน / LIVE ON AIR */}
            {viewMode === 'vip' && (
              <div className="w-full h-full flex flex-col items-center justify-center relative min-h-[360px]">
                {/* ป้ายสถานะ LIVE / SLIDESHOW */}
                <div
                  className={`absolute top-3 left-3 z-20 flex items-center gap-1.5 bg-black/70 backdrop-blur-md px-3 py-1 rounded-full border ${
                    liveAttendee
                      ? isFuneral
                        ? 'border-emerald-400/60'
                        : 'border-red-500/60'
                      : 'border-white/20'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveAttendee
                        ? isFuneral
                          ? 'bg-emerald-400'
                          : 'bg-red-500 animate-pulse'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span className="text-[10px] font-black text-white uppercase tracking-widest">
                    {liveAttendee ? 'LIVE NOW' : isFuneral ? 'ภาพผู้ร่วมงาน' : 'SLIDESHOW'}
                  </span>
                </div>

                {/* ตัวนับสไลด์ & ปุ่มควบคุมการฉายวน */}
                {!liveAttendee && slideshowPool.length > 0 && (
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-black/70 backdrop-blur-md px-2 py-1 rounded-full border border-white/15">
                    <span className="text-[10px] font-mono font-bold text-amber-300 px-1">
                      {safeSlideIndex + 1}/{slideshowPool.length}
                    </span>
                    {slideshowPool.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSlideIndex((prev) => (prev - 1 + slideshowPool.length) % slideshowPool.length)}
                          className="p-0.5 text-slate-300 hover:text-white"
                          title="ภาพก่อนหน้า"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsSlideshowPaused((p) => !p)}
                          className="p-0.5 text-amber-300 hover:text-white"
                          title={isSlideshowPaused ? 'เล่นฉายวนต่อ' : 'หยุดชั่วคราว'}
                        >
                          {isSlideshowPaused ? <Play size={12} /> : <Pause size={12} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSlideIndex((prev) => (prev + 1) % slideshowPool.length)}
                          className="p-0.5 text-slate-300 hover:text-white"
                          title="ภาพถัดไป"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </>
                    )}
                  </div>
                )}

                {displaySlide ? (
                  <>
                    {/* พื้นหลังเบลอจากภาพปัจจุบัน */}
                    {displaySlide.imageUrl && (
                      <div
                        className="absolute inset-0 z-0 bg-cover bg-center opacity-25 blur-2xl scale-110 transition-all duration-700"
                        style={{ backgroundImage: `url(${displaySlide.imageUrl})` }}
                      />
                    )}
                    <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#020617] via-[#0b1430]/75 to-[#020617]/50" />

                    <div className="relative z-10 flex flex-col items-center justify-center p-6 pt-12 w-full" key={displaySlide.id}>
                      {/* กรอบรูปภาพ (แตะขยายเต็มจอได้) */}
                      <button
                        type="button"
                        disabled={!displaySlide.imageUrl}
                        onClick={() =>
                          displaySlide.imageUrl &&
                          openPhotoZoom(
                            displaySlide.imageUrl,
                            displaySlide.fullname,
                            [displaySlide.position, displaySlide.organization].filter(Boolean).join(' • ')
                          )
                        }
                        className={`relative w-36 h-48 mb-4 rounded-xl overflow-hidden border-2 bg-slate-900 shadow-2xl transition-transform ${
                          displaySlide.imageUrl ? 'cursor-zoom-in hover:scale-[1.03]' : 'cursor-default'
                        } ${isFuneral ? 'border-amber-300/60' : 'border-amber-400'}`}
                      >
                        {displaySlide.imageUrl ? (
                          <img src={displaySlide.imageUrl} alt={displaySlide.fullname} className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex flex-col items-center justify-center w-full h-full text-slate-500 gap-1">
                            <ImageIcon size={32} />
                            <span className="text-[10px]">ไม่มีรูปภาพ</span>
                          </div>
                        )}
                      </button>

                      <div className="text-center w-full space-y-1">
                        {displaySlide.groupName && (
                          <span className="inline-block text-[10px] font-bold text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 rounded-full mb-1">
                            คณะ: {displaySlide.groupName}
                          </span>
                        )}
                        <h3 className="text-xl font-black text-white leading-snug px-2">
                          {displaySlide.fullname}
                        </h3>
                        {(displaySlide.position || displaySlide.organization) && (
                          <p className={`text-xs font-medium leading-snug px-3 ${isFuneral ? 'text-slate-300' : 'text-cyan-300'}`}>
                            {displaySlide.position}
                            {displaySlide.position && displaySlide.organization ? ' • ' : ''}
                            {displaySlide.organization}
                          </p>
                        )}
                        {displaySlide.extraLine && (
                          <p className="text-[11px] text-amber-200/90 px-3 pt-0.5">{displaySlide.extraLine}</p>
                        )}
                        {displaySlide.roleLabel && (
                          <div
                            className={`mt-2.5 inline-block px-3.5 py-1 rounded-full text-[10px] font-bold border ${
                              isFuneral
                                ? 'bg-white/5 text-amber-200 border-amber-400/30'
                                : 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                            }`}
                          >
                            {displaySlide.roleLabel}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="relative z-10 text-center py-12 flex flex-col items-center text-slate-400">
                    <Tv size={50} className="mb-3 opacity-30" />
                    <p className="text-xs font-bold tracking-wider">
                      {isFuneral ? 'รอภาพและรายชื่อที่ยืนยันแล้ว' : 'ยังไม่มีข้อมูลรายชื่อ'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* ข้อมูลการจัดงาน + ภาพการ์ดเชิญจริง (กดขยายและเลื่อนดูได้) */}
          {infoGallery.length > 0 && (
            <section className={`border rounded-xl p-4 ${themeClasses.cardBg}`}>
              <h2 className={`text-xs font-black uppercase tracking-wider mb-3 flex items-center gap-1.5 ${themeClasses.textMuted}`}>
                <Calendar size={14} className={isFuneral ? 'text-amber-300' : 'text-blue-400'} />
                {isFuneral ? 'การ์ดเชิญและกำหนดการ' : 'ข้อมูลการจัดงาน'}
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {infoGallery.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setLightbox({ items: infoGallery, index: idx })}
                      className={`flex flex-col items-center p-2.5 border rounded-xl transition-colors ${
                        isFuneral
                          ? isDark
                            ? 'bg-black/40 border-white/10 hover:border-amber-400/40'
                            : 'bg-slate-50 border-slate-300 hover:bg-slate-100'
                          : isDark
                            ? 'bg-black/40 border-white/10 hover:bg-white/5'
                            : 'bg-white/50 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {(item.key === 'card_front' || item.key === 'card_inside') ? (
                        <div className="w-14 h-16 rounded-md overflow-hidden border border-amber-400/30 mb-1.5 bg-black">
                          <img src={item.url} alt={item.label} className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <Icon size={22} className={`${item.iconColor} mb-1.5`} />
                      )}
                      <span className="text-[11px] font-bold">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ตารางคิว: แยกแสดงผลระหว่าง "งานศพ" กับ "งานทั่วไป" */}
          {isFuneral ? (
            <section className={`border rounded-xl p-4 flex flex-col max-h-[430px] ${themeClasses.cardBg}`}>
              <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-white/10 mb-3">
                <h2 className={`text-xs font-black ${themeClasses.textMuted}`}>
                  รายชื่อผู้ปฏิบัติหน้าที่และผู้ร่วมพิธี
                </h2>
                {funeralSessions.length > 0 && (
                  <select
                    value={activeSessionId}
                    onChange={(e) => {
                      setActiveSessionId(e.target.value);
                      setSlideIndex(0);
                    }}
                    className={`text-[11px] font-bold rounded-lg px-2 py-1 border outline-none ${
                      isDark
                        ? 'bg-black/50 border-white/15 text-amber-300'
                        : 'bg-slate-100 border-slate-300 text-slate-800'
                    }`}
                  >
                    {funeralSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="overflow-y-auto flex-1 space-y-2 pr-1 custom-scrollbar">
                {orderedRevealedRoles.length === 0 ? (
                  <div className={`py-10 text-center text-xs flex flex-col items-center gap-2 ${themeClasses.textMuted}`}>
                    <Lock size={22} className="opacity-50" />
                    <span>รอฝ่ายอำนวยการยืนยันและเปิดเผยรายชื่อประจำรอบพิธี</span>
                  </div>
                ) : (
                  orderedRevealedRoles.map((row, idx) => {
                    const meta = ROLE_META[row.role_type] || {
                      label: row.role_type,
                      icon: Users,
                      color: 'text-slate-300',
                      borderLeft: 'border-l-slate-400',
                      badgeBg: 'bg-white/10 text-slate-300',
                    };
                    const att = row.event_attendees;
                    const thumbUrl =
                      resolveImageUrl(row.extra_details?.image_url) ||
                      resolveImageUrl(att?.global_profiles?.profile_image_url) ||
                      resolveImageUrl(att?.gift_image_url);
                    const fullName = `${att?.prefix || ''}${att?.fullname || ''}`.trim();
                    const extraLine = buildRoleExtraLine(row.role_type, row.extra_details);

                    return (
                      <div
                        key={row.id}
                        className={`p-2.5 rounded-lg border-y border-r border-l-[4px] ${meta.borderLeft} transition-all ${
                          row.is_completed
                            ? isDark
                              ? 'bg-black/25 border-y-white/5 border-r-white/5 opacity-55'
                              : 'bg-slate-100 border-y-slate-200 border-r-slate-200 opacity-60'
                            : isDark
                              ? 'bg-black/40 border-y-white/10 border-r-white/10'
                              : 'bg-slate-50 border-y-slate-200 border-r-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="text-[11px] font-mono font-bold text-slate-400 w-5 text-center pt-1 shrink-0">
                            {idx + 1}
                          </span>
                          {thumbUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                openPhotoZoom(
                                  thumbUrl,
                                  fullName,
                                  [att?.position, att?.organization].filter(Boolean).join(' • ')
                                )
                              }
                              className="w-10 h-11 rounded-md overflow-hidden border border-white/15 shrink-0 bg-black"
                            >
                              <img src={thumbUrl} alt={fullName} className="w-full h-full object-cover" />
                            </button>
                          ) : (
                            <div className="w-10 h-11 rounded-md bg-black/30 border border-white/5 flex items-center justify-center text-slate-600 shrink-0">
                              <ImageIcon size={14} />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <span className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded mb-0.5 ${meta.badgeBg}`}>
                              {meta.label}
                            </span>
                            <p className={`text-xs font-bold leading-snug ${row.is_completed ? 'line-through' : ''}`}>
                              {row.group_name ? `คณะ${row.group_name} — ` : ''}
                              {fullName}
                            </p>
                            {(att?.position || att?.organization) && (
                              <p className={`text-[10px] truncate ${themeClasses.textMuted}`}>
                                {att?.position}
                                {att?.position && att?.organization ? ' • ' : ''}
                                {att?.organization}
                              </p>
                            )}
                            {extraLine && (
                              <p className="text-[10px] text-amber-300/90 mt-0.5">{extraLine}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          ) : (
            /* ตารางคิวงานทั่วไป (คง ETA และดีไซน์เดิมไว้ทั้งหมด) */
            <section className={`border rounded-2xl p-4 flex flex-col h-[400px] ${themeClasses.cardBg}`}>
              <div className="flex justify-between items-center pb-3 border-b border-white/10 mb-3">
                <h2 className={`text-xs font-black uppercase ${themeClasses.textMuted}`}>ลำดับและเวลาถึงคิวโดยประมาณ</h2>
                <span className={`text-[9px] font-mono px-2 py-0.5 rounded font-bold border flex items-center gap-1 ${isDark ? 'bg-emerald-950 text-emerald-400 border-emerald-500/30' : 'bg-emerald-100 text-emerald-700 border-emerald-300'}`}>
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" /> ONLINE
                </span>
              </div>

              <div className="overflow-y-auto flex-1 space-y-2 pr-1 custom-scrollbar">
                {(() => {
                  const activeIndex = attendees.findIndex((a) => a.status === 'reading' || a.is_reading === true);
                  const baseIndex = activeIndex !== -1 ? activeIndex : attendees.findIndex((a) => !a.is_read);
                  const currentQueue = baseIndex !== -1 ? baseIndex : attendees.length;

                  return attendees.map((att, idx) => {
                    const isPassed = idx < currentQueue || att.is_read;
                    const isReadingNow = idx === currentQueue && !att.is_read;

                    let etaText = '';
                    if (isPassed) etaText = 'ผ่านแล้ว';
                    else if (isReadingNow) etaText = 'NOW';
                    else {
                      const distance = idx - currentQueue;
                      const targetTime = new Date(Date.now() + distance * 0.5 * 60000);
                      etaText = targetTime.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
                    }

                    const boxStyle = isReadingNow
                      ? 'bg-amber-600/90 border-amber-400 shadow-lg scale-[1.02] z-10'
                      : isPassed
                        ? 'bg-zinc-800/50 opacity-50 border-transparent grayscale'
                        : 'bg-[#121358] border-blue-400/30 hover:bg-[#1a1b7a]';

                    const textStylePrimary = isPassed ? 'text-zinc-400 line-through' : 'text-[#E4D329]';
                    const textStyleSecondary = isPassed ? 'text-zinc-500' : 'text-[#E4D329]/80';

                    return (
                      <div key={att.id} className={`p-3 rounded-xl flex justify-between items-center transition-all border ${boxStyle}`}>
                        <div className="flex items-center gap-3 w-full min-w-0 pr-2">
                          <span className={`text-xs font-mono font-black w-6 text-center ${isReadingNow ? 'text-white' : 'text-[#E4D329]/70'}`}>
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isReadingNow && <span className="w-2 h-2 rounded-full bg-white animate-ping shrink-0" />}
                              <p className={`text-xs font-bold truncate ${textStylePrimary}`}>
                                {att.prefix}{att.fullname}
                              </p>
                            </div>
                            <p className={`text-[10px] truncate ${textStyleSecondary}`}>{att.position}</p>
                          </div>
                          <div className="text-right shrink-0 flex flex-col items-end justify-center">
                            {!isPassed && !isReadingNow && (
                              <span className="text-[8px] text-[#FFFC8C]/70 block tracking-wider uppercase">คาดถึงคิว</span>
                            )}
                            <span className={`text-xs font-mono font-bold ${isReadingNow ? 'text-white animate-pulse' : isPassed ? 'text-zinc-500' : 'text-[#FFFC8C]'}`}>
                              {etaText}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
                {attendees.length === 0 && (
                  <p className={`text-center text-xs py-10 ${themeClasses.textMuted}`}>ยังไม่มีข้อมูลคิวในขณะนี้</p>
                )}
              </div>
            </section>
          )}

          {/* กล่องส่งข้อความ / คำไว้อาลัยสดขึ้นจอ */}
          <section className={`border rounded-xl p-4 ${themeClasses.cardBg}`}>
            <h2 className={`text-xs font-black uppercase tracking-wider mb-3 flex items-center gap-1.5 ${themeClasses.textMuted}`}>
              {isFuneral ? (
                <Heart size={14} className="text-amber-300" />
              ) : (
                <Sparkles size={14} className={themeClasses.textHighlight} />
              )}
              {isFuneral ? 'ร่วมส่งคำไว้อาลัยขึ้นจอสด' : 'ส่งข้อความอวยพร'}
            </h2>
            <form onSubmit={handleSendSms} className="space-y-3">
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder={isFuneral ? 'ชื่อผู้ส่ง / คณะ (ระบุหรือไม่ก็ได้)' : 'ชื่อผู้ส่ง (ระบุหรือไม่ก็ได้)'}
                className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 ${
                  isFuneral
                    ? isDark
                      ? 'bg-black/50 border-white/10 text-white focus:ring-amber-400/50'
                      : 'bg-slate-50 border-slate-300 text-slate-800 focus:ring-slate-500'
                    : isDark
                      ? 'bg-black/50 border-white/10 text-white focus:ring-cyan-500'
                      : 'bg-white border-amber-200 text-slate-800 focus:ring-cyan-500'
                }`}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={smsInput}
                  onChange={(e) => setSmsInput(e.target.value)}
                  required
                  placeholder={isFuneral ? 'พิมพ์คำไว้อาลัยที่นี่...' : 'พิมพ์ข้อความที่นี่...'}
                  className={`flex-1 border rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 ${
                    isFuneral
                      ? isDark
                        ? 'bg-black/50 border-white/10 text-white focus:ring-amber-400/50'
                        : 'bg-slate-50 border-slate-300 text-slate-800 focus:ring-slate-500'
                      : isDark
                        ? 'bg-black/50 border-white/10 text-white focus:ring-cyan-500'
                        : 'bg-white border-amber-200 text-slate-800 focus:ring-cyan-500'
                  }`}
                />
                <button
                  type="submit"
                  disabled={isSending}
                  className={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 flex items-center gap-1.5 disabled:opacity-50 ${
                    isFuneral
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                  }`}
                >
                  ส่ง <Send size={12} />
                </button>
              </div>
            </form>

            {/* ลิงก์เชื่อมไปหน้า E-Card (จองเจ้าภาพสวด / ส่งภาพพวงหรีด) */}
            {isFuneral && (
              <Link
                href={`/funeral-card/${eventId}`}
                className={`mt-4 pt-3 border-t flex items-center justify-between text-xs font-bold transition-colors ${
                  isDark
                    ? 'border-white/10 text-amber-300 hover:text-amber-200'
                    : 'border-slate-200 text-slate-800 hover:text-amber-700'
                }`}
              >
                <span>จองเจ้าภาพสวด / ส่งภาพพวงหรีด / ดูการ์ดเต็ม</span>
                <ExternalLink size={14} className="shrink-0" />
              </Link>
            )}
          </section>
        </main>
      </div>

      {/* Lightbox ขยายภาพเต็มจอ (รองรับเลื่อนซ้าย-ขวาและปัดนิ้ว) */}
      {lightbox && lightbox.items[lightbox.index] && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
          onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchStartX === null || lightbox.items.length < 2) return;
            const diff = touchStartX - e.changedTouches[0].clientX;
            if (Math.abs(diff) > 40) {
              setLightbox((prev) =>
                prev
                  ? { ...prev, index: (prev.index + (diff > 0 ? 1 : -1) + prev.items.length) % prev.items.length }
                  : null
              );
            }
            setTouchStartX(null);
          }}
        >
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-5 right-5 p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full z-50 transition-colors"
          >
            <X size={24} />
          </button>

          {lightbox.items.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) =>
                  prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null
                );
              }}
              className="absolute left-3 sm:left-6 z-50 p-2.5 bg-black/60 hover:bg-amber-500 hover:text-black text-white rounded-full border border-white/20"
            >
              <ChevronLeft size={24} />
            </button>
          )}

          <div className="max-w-3xl w-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightbox.items[lightbox.index].url}
              alt={lightbox.items[lightbox.index].label}
              className="max-w-full max-h-[76vh] object-contain rounded-xl shadow-2xl border border-white/15"
            />
            <div className="text-center px-4 py-2 rounded-xl bg-white/10 border border-white/10">
              <p className="text-xs font-bold text-amber-300">
                {lightbox.items[lightbox.index].label}
                {lightbox.items.length > 1 ? ` (${lightbox.index + 1}/${lightbox.items.length})` : ''}
              </p>
              {lightbox.items[lightbox.index].subtitle && (
                <p className="text-[11px] text-slate-300 mt-0.5">{lightbox.items[lightbox.index].subtitle}</p>
              )}
            </div>
          </div>

          {lightbox.items.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) =>
                  prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null
                );
              }}
              className="absolute right-3 sm:right-6 z-50 p-2.5 bg-black/60 hover:bg-amber-500 hover:text-black text-white rounded-full border border-white/20"
            >
              <ChevronRight size={24} />
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function AttendeeLiveViewPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#020617] text-slate-200 flex items-center justify-center">กำลังโหลด...</div>}>
      <AttendeeViewContent />
    </Suspense>
  );
}