"use client";

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
  ArrowLeft, ArrowRight, Activity, BookOpen, Calendar, CheckCircle2,
  Copy, Edit3, ExternalLink, FileEdit, FileText, Flame, Gift, Heart,
  Key, LayoutDashboard, LayoutGrid, LayoutTemplate, Library, ListChecks,
  Loader2, LogOut, MapPin, MessageSquareShare, Mic2, MonitorPlay,
  MonitorSpeaker, Music, Palette, Printer, QrCode, Radio, Save,
  Search, Settings, Tv, User, Users, X, Flower2
} from 'lucide-react';

interface MenuCardProps {
  href: string;
  icon: any;
  title: string;
  desc: string;
  stripClass: string;
  iconTextClass: string;
  badge?: string;
  external?: boolean;
}

function MenuCard({
  href,
  icon: Icon,
  title,
  desc,
  stripClass,
  iconTextClass,
  badge,
  external = false,
}: MenuCardProps) {
  return (
    <Link
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      className="group relative bg-[#1e293b] border border-slate-700/50 rounded-2xl p-5 hover:border-amber-400/50 transition-all duration-300 hover:shadow-[0_0_20px_rgba(245,158,11,0.12)] hover:-translate-y-1 overflow-hidden block"
    >
      <div className={`absolute top-0 left-0 w-1 h-full ${stripClass}`} />

      {badge && (
        <span className="absolute top-3 right-3 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/5 border border-white/15 text-amber-300 flex items-center gap-1">
          {badge}
          {external && <ExternalLink size={10} />}
        </span>
      )}

      <div className="flex items-start gap-4">
        <div className="p-3 rounded-xl bg-slate-800 group-hover:bg-slate-700 transition-colors shrink-0">
          <Icon className={`w-6 h-6 ${iconTextClass}`} />
        </div>
        <div className={badge ? 'pr-14' : ''}>
          <h3 className="text-slate-100 font-bold text-base mb-1 group-hover:text-amber-300 transition-colors flex items-center gap-1.5">
            <span>{title}</span>
            {external && !badge && <ExternalLink size={13} className="opacity-50" />}
          </h3>
          <p className="text-slate-400 text-xs leading-relaxed">{desc}</p>
        </div>
      </div>
    </Link>
  );
}

export default function FuneralEventDashboardHub() {
  const params = useParams();
  const router = useRouter();
  const eventId = params?.eventId as string;
  const supabase = useMemo(() => createClient(), []);

  const [eventInfo, setEventInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Inline Edit ชื่องาน
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // สรุปสถานะสดสำหรับงานศพ
  const [stats, setStats] = useState({
    sessionsCount: 0,
    rolesTotal: 0,
    rolesRevealed: 0,
    attendeesCount: 0,
    portalPendingCount: 0,
  });

  // QR Modal สำหรับแชร์ลิงก์ E-Card และหน้างาน
  const [qrModal, setQrModal] = useState<{ title: string; subtitle: string; url: string } | null>(null);

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setUserEmail(user.email || null);
    };
    fetchUser();
  }, [supabase]);

  useEffect(() => {
    if (!eventId) {
      setIsLoading(false);
      router.push('/eventhub');
      return;
    }

    const fetchDashboardData = async () => {
      try {
        const { data, error } = await supabase
          .from('events')
          .select('*')
          .eq('id', eventId)
          .single();

        if (error) throw error;
        setEventInfo(data);
        setTempTitle(data.title || '');

        // ดึงตัวเลขสรุปแบบขนาน (ถ้าตารางใดยังติด RLS จะข้ามไปโดยไม่ทำให้หน้าพัง)
        const [sessRes, rolesRes, attRes, portalRes] = await Promise.allSettled([
          supabase.from('funeral_sessions').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
          supabase.from('funeral_role_assignments').select('is_revealed').eq('event_id', eventId),
          supabase.from('event_attendees').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
          supabase.from('funeral_guest_portal').select('id', { count: 'exact', head: true }).eq('event_id', eventId).eq('status', 'pending'),
        ]);

        const sessionsCount = sessRes.status === 'fulfilled' ? (sessRes.value.count || 0) : 0;
        const roleRows = rolesRes.status === 'fulfilled' ? (rolesRes.value.data || []) : [];
        const rolesTotal = roleRows.length;
        const rolesRevealed = roleRows.filter((r: any) => r.is_revealed).length;
        const attendeesCount = attRes.status === 'fulfilled' ? (attRes.value.count || 0) : 0;
        const portalPendingCount = portalRes.status === 'fulfilled' ? (portalRes.value.count || 0) : 0;

        setStats({ sessionsCount, rolesTotal, rolesRevealed, attendeesCount, portalPendingCount });
      } catch (error) {
        console.error('Error fetching funeral event:', error);
        alert('ไม่พบข้อมูลงาน หรือเกิดข้อผิดพลาด');
        router.push('/eventhub');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [eventId, router, supabase]);

  const handleLogout = async () => {
    if (window.confirm('คุณต้องการออกจากระบบใช่หรือไม่?')) {
      await supabase.auth.signOut();
      router.push('/');
      router.refresh();
    }
  };

  const handleSaveTitle = async () => {
    if (!tempTitle.trim()) {
      alert('ชื่องานไม่สามารถเว้นว่างได้');
      return;
    }
    setIsSaving(true);
    try {
      const cleaned = tempTitle.trim();
      const { error } = await supabase
        .from('events')
        .update({ title: cleaned })
        .eq('id', eventId);

      if (error) throw error;
      setEventInfo((prev: any) => ({ ...prev, title: cleaned }));
      setIsEditingTitle(false);
    } catch (error: any) {
      console.error('Error updating title:', error.message);
      alert('ไม่สามารถอัปเดตชื่องานได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSaving(false);
    }
  };

  const getFullUrl = (path: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://niivaa.com';
    return `${origin}${path}`;
  };

  const handleCopyLink = async (path: string, label: string) => {
    const url = getFullUrl(path);
    await navigator.clipboard.writeText(url);
    alert(`คัดลอกลิงก์${label}เรียบร้อยแล้ว:\n${url}`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center text-amber-400 font-bold">
        <Loader2 className="w-8 h-8 animate-spin mr-2" /> กำลังโหลดศูนย์กลางงานศพ...
      </div>
    );
  }

  const meta = eventInfo?.meta_data || {};

  return (
    <div className="min-h-screen bg-[#0f172a] py-8 px-4 sm:px-6 lg:px-8 font-sans selection:bg-amber-500/30 text-slate-100">
      <div className="max-w-6xl mx-auto">

        {/* ================= HEADER SECTION ================= */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-6 bg-[#1e293b]/60 p-6 rounded-3xl border border-slate-700/50 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 via-slate-400 to-teal-500" />

          <div className="flex items-start gap-4 w-full md:w-auto flex-1">
            <Link
              href="/eventhub"
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition-colors border border-slate-700 mt-1 shrink-0"
              title="กลับไป EventHub"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>

            <div className="flex-1 w-full max-w-2xl">
              <div className="flex items-center gap-2.5 mb-2 flex-wrap">
                <span className="bg-amber-500/15 text-amber-300 text-[10px] font-black px-2.5 py-1 rounded-md uppercase tracking-wider border border-amber-500/30 flex items-center gap-1">
                  <Flame size={11} /> Funeral Ceremony
                </span>
                <span className="flex items-center gap-1.5 bg-blue-900/40 text-blue-300 text-xs px-2.5 py-1 rounded-md border border-blue-800">
                  <User size={12} /> {userEmail || 'ผู้ใช้งาน'}
                </span>
                <Link
                  href="/eventdashboard/pricing"
                  className="group flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-xs px-2.5 py-1 rounded-md border border-slate-700 transition-colors"
                >
                  <span className="text-slate-300 group-hover:text-white">Free Plan</span>
                  <span className="text-amber-400 text-[10px] underline decoration-amber-400/30">(ดูแพ็กเกจทั้งหมด)</span>
                </Link>
                <span className="text-slate-400 text-xs flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Active
                </span>
              </div>

              {/* Inline Edit ชื่องาน */}
              {isEditingTitle ? (
                <div className="flex items-center gap-2 mb-1 w-full mt-2">
                  <input
                    type="text"
                    autoFocus
                    value={tempTitle}
                    onChange={(e) => setTempTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveTitle();
                      if (e.key === 'Escape') {
                        setIsEditingTitle(false);
                        setTempTitle(eventInfo?.title || '');
                      }
                    }}
                    className="w-full bg-slate-900 border border-amber-500 text-white text-xl sm:text-2xl font-black rounded-lg px-4 py-2 focus:outline-none"
                  />
                  <button
                    onClick={handleSaveTitle}
                    disabled={isSaving}
                    className="bg-amber-500 hover:bg-amber-400 text-black p-2.5 rounded-lg font-bold disabled:opacity-50 shrink-0"
                    title="บันทึก"
                  >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                  </button>
                  <button
                    onClick={() => {
                      setIsEditingTitle(false);
                      setTempTitle(eventInfo?.title || '');
                    }}
                    className="bg-slate-700 hover:bg-slate-600 text-white p-2.5 rounded-lg shrink-0"
                    title="ยกเลิก"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <h1 className="text-2xl sm:text-3xl font-black text-white flex items-center gap-3 group">
                  <span>{eventInfo?.title || 'ไม่ได้ระบุชื่องาน'}</span>
                  <button
                    onClick={() => setIsEditingTitle(true)}
                    className="text-slate-500 hover:text-amber-400 opacity-70 group-hover:opacity-100 transition-opacity p-1"
                    title="แก้ไขชื่องาน"
                  >
                    <Edit3 className="w-5 h-5" />
                  </button>
                </h1>
              )}

              <div className="text-slate-400 text-sm mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <Calendar size={14} className="text-amber-400/80" />
                  {eventInfo?.event_date
                    ? new Date(eventInfo.event_date).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })
                    : 'ยังไม่ระบุวันที่'}
                </span>
                {(meta.temple_name || eventInfo?.location_hotel) && (
                  <span className="flex items-center gap-1.5">
                    <MapPin size={14} className="text-teal-400/80" />
                    ณ {meta.temple_name || eventInfo.location_hotel}
                    {meta.pavilion ? ` ${meta.pavilion}` : ''}
                    {eventInfo?.location_province ? ` จ.${eventInfo.location_province}` : ''}
                  </span>
                )}
                {meta.deceased_name && (
                  <span className="text-amber-300/90 font-semibold">ผู้วายชนม์: {meta.deceased_name}</span>
                )}
              </div>
            </div>
          </div>

          {/* ปุ่ม Action ขวาบน */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-start md:justify-end border-t border-slate-700/50 md:border-none pt-4 md:pt-0">
            <Link
              href={`/events/event-dashboard/edit?event_id=${eventId}&source=dashboard`}
              className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 rounded-xl transition-all font-bold text-xs sm:text-sm"
              title="แก้ไขข้อมูลพื้นฐาน"
            >
              <FileEdit className="w-4 h-4" />
              <span className="hidden xl:inline">แก้ไขข้อมูลงาน</span>
            </Link>

            <Link
              href={`/events/event-dashboard/staff?event_id=${eventId}`}
              className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-xl transition-all font-bold text-xs sm:text-sm"
              title="จัดการสิทธิ์ PIN Code"
            >
              <Key className="w-4 h-4" />
              <span className="hidden xl:inline">จัดการสิทธิ์ทีมงาน</span>
            </Link>

            <Link
              href={`/events/event-dashboard/${eventId}`}
              className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl transition-all font-bold text-xs sm:text-sm"
              title="สลับไปแดชบอร์ดรวมทุกฟีเจอร์"
            >
              <LayoutGrid className="w-4 h-4" />
              <span className="hidden lg:inline">แดชบอร์ดกลาง</span>
            </Link>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl transition-all font-bold text-xs sm:text-sm"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden lg:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* ================= แถบสรุปสถานะสด + ลิงก์แชร์ด่วน ================= */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div className="bg-[#1e293b]/70 border border-slate-700/50 rounded-2xl p-4">
            <span className="text-[11px] text-slate-400 font-bold block">รอบพิธีทั้งหมด</span>
            <span className="text-2xl font-black text-amber-300 mt-1 block">{stats.sessionsCount}</span>
          </div>
          <div className="bg-[#1e293b]/70 border border-slate-700/50 rounded-2xl p-4">
            <span className="text-[11px] text-slate-400 font-bold block">บทบาทที่เปิดเผยแล้ว</span>
            <span className="text-2xl font-black text-emerald-400 mt-1 block">
              {stats.rolesRevealed} <span className="text-sm text-slate-500 font-bold">/ {stats.rolesTotal}</span>
            </span>
          </div>
          <div className="bg-[#1e293b]/70 border border-slate-700/50 rounded-2xl p-4">
            <span className="text-[11px] text-slate-400 font-bold block">รายชื่อในคลังงาน</span>
            <span className="text-2xl font-black text-cyan-400 mt-1 block">{stats.attendeesCount}</span>
          </div>
          <div className="bg-[#1e293b]/70 border border-slate-700/50 rounded-2xl p-4">
            <span className="text-[11px] text-slate-400 font-bold block">E-Card รอตรวจสอบ</span>
            <span className={`text-2xl font-black mt-1 block ${stats.portalPendingCount > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
              {stats.portalPendingCount}
            </span>
          </div>
        </div>

        {/* ปุ่มแชร์ E-Card / QR หน้างานแบบกดคลิกเดียว */}
        <div className="flex flex-wrap items-center gap-2 mb-10 bg-black/25 border border-slate-800 rounded-2xl p-3">
          <span className="text-xs font-bold text-slate-400 px-2">ลิงก์แชร์ด่วน:</span>
          <button
            onClick={() => handleCopyLink(`/funeral-card/${eventId}`, 'การ์ดเชิญ E-Card')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all"
          >
            <Copy size={13} /> คัดลอกลิงก์ E-Card
          </button>
          <button
            onClick={() =>
              setQrModal({
                title: 'QR Code การ์ดเชิญอิเล็กทรอนิกส์',
                subtitle: 'สแกนเพื่อดูการ์ดเชิญ กำหนดการ จองเจ้าภาพสวด และส่งภาพพวงหรีด',
                url: getFullUrl(`/funeral-card/${eventId}`),
              })
            }
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-all"
          >
            <QrCode size={13} /> QR การ์ดเชิญ
          </button>
          <div className="w-px h-5 bg-slate-700 mx-1 hidden sm:block" />
          <button
            onClick={() => handleCopyLink(`/attendee-view?event_id=${eventId}`, 'จอผู้ร่วมงานหน้างาน')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30 rounded-xl text-xs font-bold transition-all"
          >
            <Copy size={13} /> คัดลอกลิงก์หน้างาน
          </button>
          <button
            onClick={() =>
              setQrModal({
                title: 'QR Code หน้างานในศาลา (Attendee View)',
                subtitle: 'แขกสแกนเพื่อดูคิว ภาพผู้ร่วมงาน และส่งคำไว้อาลัยขึ้นจอสด',
                url: getFullUrl(`/attendee-view?event_id=${eventId}`),
              })
            }
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-all"
          >
            <QrCode size={13} /> QR หน้างาน
          </button>
        </div>

        {/* ================= MENU GRID SECTIONS ================= */}
        <div className="space-y-10">

          {/* 1. เตรียมความพร้อม & จัดการรายชื่อรายวัน */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <Settings className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-bold text-slate-200">1. เตรียมพิธี บทบาท และรายชื่อรายวัน (Preparation)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/funeraleventdashboard/roles?event_id=${eventId}`}
                icon={Flame}
                title="จัดการบทบาท & คิวรายวัน"
                stripClass="bg-amber-400"
                iconTextClass="text-amber-400"
                badge="หลัก"
                desc="สลับวัน/รอบพิธี ตั้งค่าพระสงฆ์ จุดธูป 3 จุด เจ้าภาพร่วม วางหรีด รับมอบบริจาค ชุดการแสดง ทอดผ้าบังสุกุล และปุ่มซ่อน/เปิดเผยชื่อ"
              />
              <MenuCard
                href={`/eventdashboard/attendees?event_id=${eventId}&source=dashboard`}
                icon={Users}
                title="คลังรายชื่อ & ลงทะเบียนแขก"
                stripClass="bg-amber-400"
                iconTextClass="text-amber-400"
                desc="จัดการรายชื่อทั้งหมด นำเข้า Excel ดึงข้อมูลจากสมุดพกส่วนตัว (global_profiles) และถ่ายภาพประจำตัวแขก"
              />
              <MenuCard
                href={`/officialeventdashboard/script-builder?event_id=${eventId}&source=dashboard`}
                icon={FileText}
                title="เตรียมสคริปต์พิธีกร"
                stripClass="bg-amber-400"
                iconTextClass="text-amber-400"
                desc="สร้างสคริปต์รดน้ำศพ สวดพระอภิธรรม และฌาปนกิจ พร้อมแทรกตัวแปรชื่ออัตโนมัติ (เช่น {{INCENSE_BUDDHA}})"
              />
              <MenuCard
                href={`/eventdashboard/media?event_id=${eventId}&source=smartevent`}
                icon={MonitorPlay}
                title="อัปโหลดคลังสื่อ & ภาพพิธี"
                stripClass="bg-amber-400"
                iconTextClass="text-amber-400"
                desc="อัปโหลดภาพผู้วายชนม์ ภาพพื้นหลัง วิดีโอชีวประวัติ หรือสไลด์โชว์สำหรับเปิดในศาลา"
              />
              <MenuCard
                href={`/eventdashboard/attendees/gift-report?event_id=${eventId}`}
                icon={Printer}
                title="ทะเบียนของที่ระลึก / ของชำร่วย"
                stripClass="bg-amber-400"
                iconTextClass="text-amber-400"
                desc="ตรวจสอบและพิมพ์บัญชีรายชื่อของที่ระลึกหรือของชำร่วยภายในงาน"
              />
            </div>
          </section>

          {/* 2. หน้าจอพิธีกรงานศพ */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <Mic2 className="w-5 h-5 text-teal-400" />
              <h2 className="text-lg font-bold text-slate-200">2. หน้าจอพิธีกรงานศพ (MC Prompters)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/funeraleventdashboard/mc-live?event_id=${eventId}`}
                icon={Mic2}
                title="พิธีกรงานศพ (MC Live)"
                stripClass="bg-teal-400"
                iconTextClass="text-teal-400"
                badge="หลัก"
                external
                desc="หน้าจอหลักซิงค์ชื่อแบบ Realtime พร้อมแท็บอ่านประวัติผู้วายชนม์ คำกล่าวสำนึกในพระมหากรุณาธิคุณ และบทอาลัย"
              />
              <MenuCard
                href={`/officialeventdashboard/mc-script?event_id=${eventId}`}
                icon={ListChecks}
                title="สคริปต์พิธีการ (Official)"
                stripClass="bg-teal-400"
                iconTextClass="text-teal-400"
                desc="หน้าจอสำหรับอ่านสคริปต์ทางการตามลำดับขั้นตอน (รองรับงานพระราชทานเพลิง)"
              />
              <MenuCard
                href={`/eventdashboard/showtime/vip?event_id=${eventId}`}
                icon={MonitorSpeaker}
                title="แนะนำแขกผู้ใหญ่ (VIP Live)"
                stripClass="bg-teal-400"
                iconTextClass="text-teal-400"
                desc="หน้าจออ่านรายชื่อและแนะนำแขกผู้ใหญ่/ประธาน พร้อมส่งภาพออกจอ Live"
              />
              <MenuCard
                href={`/eventdashboard/showtime/mc_prompter?event_id=${eventId}`}
                icon={Radio}
                title="อ่านรายชื่อแบบรวดเร็ว (ETA Mode)"
                stripClass="bg-teal-400"
                iconTextClass="text-teal-400"
                desc="เหมาะสำหรับอ่านรายชื่อผู้ทอดผ้าบังสุกุลหรือเจ้าภาพร่วมจำนวนมาก"
              />
              <MenuCard
                href={`/eventdashboard/showtime/script?event_id=${eventId}`}
                icon={FileText}
                title="สคริปต์พิธีการ (EDIT)"
                stripClass="bg-teal-400"
                iconTextClass="text-teal-400"
                desc="โหมดอ่านสคริปต์ที่สามารถปรับแก้ข้อความเฉพาะหน้าได้ทันที"
              />
            </div>
          </section>

          {/* 3. การ์ดเชิญอิเล็กทรอนิกส์ & จอแสดงผลสาธารณะ */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <Heart className="w-5 h-5 text-rose-400" />
              <h2 className="text-lg font-bold text-slate-200">3. การ์ดเชิญ E-Card & จอแสดงผลสาธารณะ (Public Displays)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/funeral-card/${eventId}`}
                icon={Flower2}
                title="การ์ดเชิญอิเล็กทรอนิกส์ (E-Card)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                badge="สาธารณะ"
                external
                desc="หน้าแชร์ให้ญาติมิตรดูการ์ดจริง 2 ด้าน กำหนดการ แสดงความเสียใจ จองเจ้าภาพสวด และส่งภาพพวงหรีด"
              />
              <MenuCard
                href={`/attendee-view?event_id=${eventId}`}
                icon={MessageSquareShare}
                title="จอผู้ร่วมงานหน้างาน (Attendee View)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                badge="หน้างาน"
                external
                desc="สแกนดูลำดับคิวที่เปิดเผยแล้ว ภาพแขกที่มาร่วมงานฉายวน การ์ดเชิญ และส่งคำไว้อาลัยสด"
              />
              <MenuCard
                href={`/eventdashboard/main-screen/${eventId}`}
                icon={MonitorPlay}
                title="จอแสดงผลหลักในศาลา (Main Screen)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                external
                desc="หน้าจอโปรเจกเตอร์/ทีวีกลางสำหรับรับสัญญาณจากศูนย์ควบคุม"
              />
              <MenuCard
                href={`/eventdashboard/live/${eventId}`}
                icon={MonitorSpeaker}
                title="จอ Slideshow ภาพผู้ร่วมงาน/VIP"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                external
                desc="หน้าจอเฉพาะสำหรับเปิดวนภาพนิ่งและรายชื่อแขกผู้มีเกียรติ"
              />
              <MenuCard
                href={`/eventdashboard/showtime/marquee?event_id=${eventId}`}
                icon={MessageSquareShare}
                title="จอข้อความไว้อาลัยวิ่ง (Marquee)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                external
                desc="หน้าจอแสดงข้อความวิ่งคำไว้อาลัยหรือประกาศกำหนดการ (ปรับฟอนต์และสีสุภาพได้)"
              />
              <MenuCard
                href={`/live/photo?event_id=${eventId}`}
                icon={MonitorPlay}
                title="จอรับภาพพวงหรีด/บรรยากาศ (Live Photo)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                external
                desc="หน้าจอรับภาพจากแขกเพื่อฉายสไลด์พร้อมเสียงดนตรีบรรเลงเบาๆ"
              />
              <MenuCard
                href={`/eventdashboard/showtime/mc?event_id=${eventId}`}
                icon={MonitorSpeaker}
                title="จอพิธีกรบรรยายภาพ"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                desc="หน้าจอให้ MC คัดกรองและเลือกภาพเพื่อสั่งขึ้นจอใหญ่พร้อมคำบรรยาย"
              />
              <MenuCard
                href={`/eventdashboard/showtime/display?event_id=${eventId}`}
                icon={Tv}
                title="จอฉายสื่อ/วิดีโอ (Showtime Display)"
                stripClass="bg-rose-400"
                iconTextClass="text-rose-400"
                external
                desc="จอรับสัญญาณภาพ/VTR ที่ควบคุมโดย Showtime Controller"
              />
            </div>
          </section>

          {/* 4. ศูนย์ควบคุม (SM Control Room) */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <LayoutDashboard className="w-5 h-5 text-cyan-400" />
              <h2 className="text-lg font-bold text-slate-200">4. ศูนย์ควบคุมหน้างาน (SM Control Room)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/officialeventdashboard?event_id=${eventId}`}
                icon={Activity}
                title="Live Operation Monitor"
                stripClass="bg-cyan-400"
                iconTextClass="text-cyan-400"
                desc="หน้าจอหลักสำหรับติดตามภาพรวม สัญญาณ SOS และสั่งการทีมงานในศาลา"
              />
              <MenuCard
                href={`/officialeventdashboard/master-control?event_id=${eventId}`}
                icon={Tv}
                title="สับสวิตช์จอ (Master Control)"
                stripClass="bg-cyan-400"
                iconTextClass="text-cyan-400"
                desc="เลือกสลับสัญญาณภาพที่จะส่งขึ้นจอหลัก (Main Screen)"
              />
              <MenuCard
                href={`/eventdashboard/showtime/controller?event_id=${eventId}`}
                icon={MonitorPlay}
                title="ควบคุมสื่อและวิดีโอ"
                stripClass="bg-cyan-400"
                iconTextClass="text-cyan-400"
                desc="ควบคุมการปล่อยภาพนิ่ง VTR ชีวประวัติ และสไลด์โชว์"
              />
              <MenuCard
                href={`/sm-control?event_id=${eventId}`}
                icon={MessageSquareShare}
                title="กลั่นกรองข้อความ (SMS)"
                stripClass="bg-cyan-400"
                iconTextClass="text-cyan-400"
                desc="คัดกรองข้อความและคำไว้อาลัยก่อนปล่อยขึ้นจอ Marquee"
              />
              <MenuCard
                href={`/dj/${eventId}`}
                icon={Radio}
                title="ควบคุมเสียงเพลง/บทสวด"
                stripClass="bg-cyan-400"
                iconTextClass="text-cyan-400"
                desc="จัดการคิวเสียงบรรเลงไว้อาลัยหรือเปิดคลิปเสียงจาก YouTube"
              />
            </div>
          </section>

          {/* 5. จัดการศาลา ที่นั่ง และรับรองแขก */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <LayoutGrid className="w-5 h-5 text-orange-400" />
              <h2 className="text-lg font-bold text-slate-200">5. จัดการศาลา ที่นั่ง และอาหารว่างรับรอง (Venue & Hospitality)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/eventdashboard/venue/builder?event_id=${eventId}`}
                icon={LayoutGrid}
                title="ออกแบบผังศาลา/สถานที่"
                stripClass="bg-orange-400"
                iconTextClass="text-orange-400"
                desc="วาดผังที่นั่ง จุดวางพวงหรีด โต๊ะรับรอง และจุดลงทะเบียน"
              />
              <MenuCard
                href={`/eventdashboard/venue/meal-planner?event_id=${eventId}`}
                icon={Users}
                title="จัดโต๊ะรับรอง/อาหารว่าง"
                stripClass="bg-orange-400"
                iconTextClass="text-orange-400"
                desc="บริหารการจัดโต๊ะอาหารและชุดรับรองแขกผู้มาร่วมงาน"
              />
              <MenuCard
                href={`/eventdashboard/venue/builder?event_id=${eventId}&guest=true`}
                icon={Search}
                title="ค้นหาที่นั่ง (Guest View)"
                stripClass="bg-orange-400"
                iconTextClass="text-orange-400"
                desc="หน้าให้แขกค้นหาโซนที่นั่งหรือจุดรับรองของตนเอง"
              />
              <MenuCard
                href={`/eventdashboard/showtime/seating?event_id=${eventId}`}
                icon={ListChecks}
                title="ตรวจสอบพิกัดที่นั่ง"
                stripClass="bg-orange-400"
                iconTextClass="text-orange-400"
                desc="ตรวจสอบโซนที่นั่งแขกผู้ใหญ่ คณะเจ้าภาพร่วม และญาติ"
              />
            </div>
          </section>

          {/* 6. ประธานในพิธี / พระราชทานเพลิง & หนังสืออนุสรณ์ */}
          <section>
            <div className="flex items-center gap-3 mb-5 border-b border-slate-700/50 pb-2">
              <BookOpen className="w-5 h-5 text-purple-400" />
              <h2 className="text-lg font-bold text-slate-200">6. ประธานในพิธี & จัดทำหนังสืออนุสรณ์ (Executive & Memorial Book)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <MenuCard
                href={`/eventdashboard/report-speech-scripts?event_id=${eventId}`}
                icon={FileText}
                title="ร่างคำกล่าวประวัติ/รายงาน"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="เตรียมบทอ่านประวัติผู้วายชนม์ หรือคำกล่าวสำนึกในพระมหากรุณาธิคุณ"
              />
              <MenuCard
                href={`/officialeventdashboard/report-teleprompter?eventId=${eventId}`}
                icon={Tv}
                title="จออ่านคำกล่าวรายงาน/ประวัติ"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                external
                desc="Teleprompter ตัวใหญ่สำหรับตัวแทนเจ้าภาพอ่านหน้าเมรุ"
              />
              <MenuCard
                href={`/eventdashboard/gp-speech-scripts?event_id=${eventId}`}
                icon={FileText}
                title="ร่างคำกล่าวประธานในพิธี"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="เตรียมคำกล่าวไว้อาลัยหรือคำกล่าวเปิด/ปิดพิธีสำหรับประธาน"
              />
              <MenuCard
                href={`/officialeventdashboard/grand-pressider-teleprompter?event_id=${eventId}`}
                icon={Tv}
                title="จอประธานในพิธี (Teleprompter)"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                external
                desc="Teleprompter สำหรับประธานในพิธีฌาปนกิจ/พระราชทานเพลิง"
              />
              <MenuCard
                href={`/events/event-dashboard/annual-report/manager?event_id=${eventId}`}
                icon={Library}
                title="จัดการเล่มหนังสืออนุสรณ์/รายงาน"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="รวบรวมประวัติ คำอาลัย และภาพประกอบสำหรับจัดทำเล่มสรุปงาน"
              />
              <MenuCard
                href={`/events/event-dashboard/annual-report/article?event_id=${eventId}`}
                icon={FileEdit}
                title="สร้างบทความ/คำอาลัย A4"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="จัดหน้าบทความชีวประวัติและคำอาลัยพร้อมพิมพ์ขนาด A4"
              />
              <MenuCard
                href={`/events/event-dashboard/annual-report/cover-builder?event_id=${eventId}`}
                icon={LayoutTemplate}
                title="ออกแบบปกหนังสือ 1"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="สร้างหน้าปกหนังสืออนุสรณ์หรือรายงานสรุป (รูปแบบที่ 1)"
              />
              <MenuCard
                href={`/events/event-dashboard/annual-report/cover-builder2?event_id=${eventId}`}
                icon={Palette}
                title="ออกแบบปกหนังสือ 2"
                stripClass="bg-purple-400"
                iconTextClass="text-purple-400"
                desc="สร้างหน้าปกหนังสืออนุสรณ์หรือรายงานสรุป (รูปแบบที่ 2)"
              />
            </div>
          </section>

          {/* Ecosystem */}
          <section className="mt-12 relative">
            <div className="absolute inset-0 bg-gradient-to-r from-blue-900/20 to-cyan-900/20 rounded-3xl -m-6 p-6 border border-blue-500/20 pointer-events-none" />
            <div className="relative">
              <div className="flex items-center gap-3 mb-5 border-b border-blue-700/50 pb-2">
                <div className="bg-blue-500/20 p-2 rounded-lg">
                  <Music className="w-5 h-5 text-blue-400" />
                </div>
                <h2 className="text-lg font-bold text-white">NiiVaa Workspace Ecosystem</h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Link
                  href="/welcome"
                  className="group relative bg-gradient-to-br from-slate-800 to-slate-900 border border-blue-500/30 rounded-2xl p-6 hover:border-blue-400 transition-all duration-300 hover:shadow-[0_0_30px_rgba(59,130,246,0.2)] hover:-translate-y-1 overflow-hidden flex items-center justify-between"
                >
                  <div className="flex items-start gap-4 relative z-10">
                    <div className="p-4 rounded-2xl bg-blue-950 border border-blue-800 group-hover:scale-105 transition-transform shadow-inner">
                      <Mic2 className="w-8 h-8 text-blue-400" />
                    </div>
                    <div>
                      <h3 className="text-white font-black text-lg mb-1 group-hover:text-blue-300 transition-colors">
                        กลับหน้าศูนย์รวม NiiVaa Workspace
                      </h3>
                      <p className="text-slate-400 text-sm leading-relaxed max-w-sm">
                        เข้าสู่คลังสื่อ ระบบเสียงบรรเลง และโมดูลอื่นในแพลตฟอร์ม niivaa.com
                      </p>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-blue-500/20 text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-colors shrink-0">
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* ================= QR MODAL ================= */}
      {qrModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModal(null)}
        >
          <div
            className="bg-white rounded-3xl p-7 w-full max-w-sm shadow-2xl flex flex-col items-center text-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setQrModal(null)}
              className="absolute top-4 right-4 p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-full"
            >
              <X size={18} />
            </button>
            <h3 className="font-black text-xl text-slate-900 mb-1 pr-6">{qrModal.title}</h3>
            <p className="text-xs text-slate-500 font-medium mb-5">{qrModal.subtitle}</p>
            <div className="p-3.5 border-4 border-dashed border-slate-200 rounded-2xl mb-4 bg-white">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrModal.url)}`}
                alt={qrModal.title}
                className="w-48 h-48"
              />
            </div>
            <p className="text-[11px] font-mono text-slate-600 bg-slate-100 px-3 py-2 rounded-lg w-full truncate border border-slate-200 mb-3">
              {qrModal.url}
            </p>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(qrModal.url);
                alert('คัดลอกลิงก์แล้วครับ');
              }}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Copy size={14} /> คัดลอกลิงก์
            </button>
          </div>
        </div>
      )}
    </div>
  );
}