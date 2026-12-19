"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
    Flame, Calendar, MapPin, Clock, Heart, Users, Flower2,
    Camera, Upload, CheckCircle2, Share2, Loader2, Send, ExternalLink,
    Building2, Phone, MessageSquareHeart, Sparkles, ChevronLeft, ChevronRight, X, ZoomIn
} from 'lucide-react';

interface FuneralSession {
    id: string;
    ceremony_type: 'watering' | 'chanting' | 'cremation';
    title: string;
    session_date: string;
    start_time: string;
}

interface CondolenceItem {
    id: string;
    sender_name: string;
    organization?: string;
    message: string;
    created_at: string;
}

export default function FuneralPublicCardPage() {
    const params = useParams();
    const eventId = (params?.eventId as string) || '';
    const supabase = createClient();

    const [eventData, setEventData] = useState<any>(null);
    const [sessions, setSessions] = useState<FuneralSession[]>([]);
    const [condolences, setCondolences] = useState<CondolenceItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // แท็บกิจกรรมสำหรับแขก
    const [activeTab, setActiveTab] = useState<'condolence' | 'co_host_booking' | 'wreath'>('condolence');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitSuccessMsg, setSubmitSuccessMsg] = useState<string | null>(null);

    // ฟอร์มข้อมูลแขก
    const [senderName, setSenderName] = useState('');
    const [organization, setOrganization] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [targetSessionId, setTargetSessionId] = useState('');
    const [message, setMessage] = useState('');
    const [wreathStyle, setWreathStyle] = useState('พวงหรีดดอกไม้สด');
    const [wreathFile, setWreathFile] = useState<File | null>(null);

    const [wreathPreview, setWreathPreview] = useState<string | null>(null);
    const [cardLightboxIdx, setCardLightboxIdx] = useState<number | null>(null);
    const [touchStartX, setTouchStartX] = useState<number | null>(null);

    const cardImages = useMemo(() => {
        const m = eventData?.meta_data || {};
        const list: { url: string; label: string }[] = [];
        if (m.card_front_url) list.push({ url: m.card_front_url, label: 'ด้านหน้าปกการ์ดเชิญ' });
        if (m.card_inside_url) list.push({ url: m.card_inside_url, label: 'ด้านในการ์ดเชิญ (กำหนดการ)' });
        return list;
    }, [eventData]);

    useEffect(() => {
        if (!eventId) return;
        const fetchCardData = async () => {
            setIsLoading(true);
            try {
                const [evtRes, sessRes, condRes] = await Promise.all([
                    supabase.from('events').select('*').eq('id', eventId).single(),
                    supabase
                        .from('funeral_sessions')
                        .select('*')
                        .eq('event_id', eventId)
                        .order('session_date', { ascending: true })
                        .order('start_time', { ascending: true }),
                    supabase
                        .from('funeral_guest_portal')
                        .select('id, sender_name, organization, message, created_at')
                        .eq('event_id', eventId)
                        .eq('submission_type', 'condolence')
                        .eq('status', 'approved')
                        .order('created_at', { ascending: false })
                        .limit(30),
                ]);

                if (evtRes.data) setEventData(evtRes.data);
                if (sessRes.data) {
                    setSessions(sessRes.data);
                    const firstChanting = sessRes.data.find(s => s.ceremony_type === 'chanting');
                    if (firstChanting) setTargetSessionId(firstChanting.id);
                }
                if (condRes.data) setCondolences(condRes.data);
            } finally {
                setIsLoading(false);
            }
        };

        fetchCardData();
    }, [eventId]);

    const chantingSessions = useMemo(
        () => sessions.filter(s => s.ceremony_type === 'chanting'),
        [sessions]
    );
    const autoPublishCondolence = eventData?.meta_data?.condolence_auto_publish !== false;
    const handleShareCard = async () => {
        const shareUrl = window.location.href;
        const shareTitle = eventData?.title || 'การ์ดเชิญร่วมพิธีบำเพ็ญกุศล';
        if (navigator.share) {
            try {
                await navigator.share({ title: shareTitle, url: shareUrl });
            } catch {
                // ผู้ใช้กดยกเลิกการแชร์
            }
        } else {
            await navigator.clipboard.writeText(shareUrl);
            alert('คัดลอกลิงก์การ์ดเชิญเรียบร้อยแล้วครับ');
        }
    };

    const resetForm = () => {
        setSenderName('');
        setOrganization('');
        setContactPhone('');
        setMessage('');
        setWreathFile(null);
        setWreathPreview(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!senderName.trim()) return alert('กรุณาระบุชื่อ-นามสกุล หรือชื่อคณะ/หน่วยงาน');
        if (activeTab === 'condolence' && !message.trim()) return alert('กรุณาพิมพ์ข้อความแสดงความเสียใจ');
        if (activeTab === 'co_host_booking' && !contactPhone.trim()) return alert('กรุณาระบุเบอร์โทรศัพท์ติดต่อกลับ');

        setIsSubmitting(true);
        setSubmitSuccessMsg(null);

        try {
            let uploadedImageUrl: string | null = null;

            // อัปโหลดรูปพวงหรีด (กรณีแท็บ wreath)
            if (activeTab === 'wreath' && wreathFile) {
                const ext = wreathFile.name.split('.').pop() || 'jpg';
                const filePath = `wreaths/${eventId}/wreath_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
                const { error: upErr } = await supabase.storage.from('attendee-gifts').upload(filePath, wreathFile);
                if (upErr) throw upErr;
                uploadedImageUrl = supabase.storage.from('attendee-gifts').getPublicUrl(filePath).data.publicUrl;
            }

            const payload: any = {};
            if (activeTab === 'wreath') {
                payload.wreath_style = wreathStyle;
            }

            const submittedName = senderName.trim();
            const submittedOrg = organization.trim();
            const submittedMessage = message.trim();
            const nextStatus =
                activeTab === 'condolence'
                    ? (autoPublishCondolence ? 'approved' : 'pending')
                    : 'pending';

            const { error } = await supabase.from('funeral_guest_portal').insert([{
                event_id: eventId,
                submission_type: activeTab,
                sender_name: submittedName,
                organization: submittedOrg || null,
                contact_phone: contactPhone.trim() || null,
                target_session_id: activeTab === 'co_host_booking' ? (targetSessionId || null) : null,
                message: submittedMessage || null,
                image_url: uploadedImageUrl,
                payload,
                status: nextStatus // Trigger ใน DB จะยืนยันค่าตามการตั้งค่าล่าสุดของเจ้าภาพให้อีกชั้น
            }]);

            if (error) throw error;

            // ไม่ต่อ .select() หลัง insert เพื่อกันติด RLS กรณีโหมดรออนุมัติ
            if (activeTab === 'condolence' && autoPublishCondolence && submittedMessage) {
                setCondolences((prev) => [
                    {
                        id: `local-${Date.now()}`,
                        sender_name: submittedName,
                        organization: submittedOrg || undefined,
                        message: submittedMessage,
                        created_at: new Date().toISOString(),
                    },
                    ...prev,
                ]);
            }

            const successText =
                activeTab === 'condolence'
                    ? (autoPublishCondolence
                        ? 'ส่งคำไว้อาลัยเรียบร้อยแล้ว ข้อความของคุณแสดงบนการ์ดและหน้าจอในพิธีทันทีครับ'
                        : 'ส่งคำไว้อาลัยเรียบร้อยแล้ว รอเจ้าภาพตรวจสอบก่อนแสดงผลครับ')
                    : activeTab === 'co_host_booking'
                        ? 'ส่งข้อมูลแจ้งความประสงค์เป็นเจ้าภาพสวดพระอภิธรรมเรียบร้อยแล้ว เจ้าภาพจะติดต่อกลับเพื่อยืนยันครับ'
                        : 'ส่งข้อมูลและภาพพวงหรีดเคารพศพเรียบร้อยแล้ว ขอบพระคุณเป็นอย่างสูงครับ';

            setSubmitSuccessMsg(successText);
            resetForm();
        } catch (err: any) {
            console.error('Submit portal error:', err);
            alert(`ไม่สามารถส่งข้อมูลได้: ${err.message || 'กรุณาลองใหม่อีกครั้ง'}`);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#020617] flex flex-col items-center justify-center text-amber-400 gap-3">
                <Loader2 className="animate-spin" size={32} />
                <span className="text-sm font-bold">กำลังเปิดการ์ดเชิญ...</span>
            </div>
        );
    }

    if (!eventData) {
        return (
            <div className="min-h-screen bg-[#020617] flex flex-col items-center justify-center text-slate-400 p-6 text-center">
                <Flame size={40} className="text-slate-600 mb-3" />
                <h1 className="text-lg font-bold text-white">ไม่พบข้อมูลการ์ดเชิญงานนี้</h1>
                <p className="text-xs mt-1">กรุณาตรวจสอบลิงก์อีกครั้ง หรือติดต่อเจ้าภาพงาน</p>
            </div>
        );
    }

    const meta = eventData.meta_data || {};
    const deceasedName = meta.deceased_name || eventData.title;

    return (
        <div className="min-h-screen bg-gradient-to-b from-[#020617] via-[#0b1430] to-[#020617] text-slate-100 font-sans pb-16">
            <div className="max-w-2xl mx-auto px-4 pt-6 space-y-6">

                {/* ================= 1. การ์ดเชิญอิเล็กทรอนิกส์ (E-CARD HEADER) ================= */}
                <div className="relative bg-[#0f172a]/90 border-2 border-amber-500/30 rounded-2xl p-6 md:p-8 text-center shadow-[0_0_50px_rgba(0,0,0,0.7)] overflow-hidden">
                    <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

                    <button
                        onClick={handleShareCard}
                        className="absolute top-4 right-4 px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/15 rounded-xl text-xs font-bold text-amber-300 flex items-center gap-1.5 transition-all"
                    >
                        <Share2 size={14} /> แชร์การ์ด
                    </button>

                    <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-500/10 border border-amber-400/40 text-amber-400 mb-4 mt-2">
                        <Flame size={28} />
                    </div>

                    <p className="text-xs tracking-[0.2em] text-amber-300/80 font-bold uppercase mb-2">
                        กำหนดการพิธีบำเพ็ญกุศลและฌาปนกิจศพ
                    </p>

                    <h1 className="text-2xl md:text-3xl font-black text-white leading-snug mb-2">
                        {deceasedName}
                    </h1>

                    {(meta.birth_date || meta.death_date || meta.age) && (
                        <p className="text-xs text-slate-300 mb-4">
                            {meta.birth_date && `ชาตะ ${meta.birth_date} `}
                            {meta.death_date && `• มรณะ ${meta.death_date} `}
                            {meta.age && `(สิริอายุ ${meta.age} ปี)`}
                        </p>
                    )}

                    {/* สถานที่จัดงาน */}
                    {(meta.temple_name || eventData.location_hotel) && (
                        <div className="inline-flex flex-wrap items-center justify-center gap-2 bg-black/40 border border-white/10 px-4 py-2.5 rounded-xl text-xs text-slate-200 mt-2">
                            <MapPin size={14} className="text-amber-400 shrink-0" />
                            <span>
                                ณ {meta.temple_name || eventData.location_hotel}
                                {meta.pavilion ? ` ${meta.pavilion}` : ''}
                                {eventData.location_province ? ` จ.${eventData.location_province}` : ''}
                            </span>
                        </div>
                    )}
                    {(meta.merit_venue_url || meta.cremation_venue_url) && (
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                            {meta.merit_venue_url && (
                                <a
                                    href={meta.merit_venue_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600/20 hover:bg-teal-600/35 border border-teal-400/40 rounded-xl text-xs font-bold text-teal-200 transition-colors"
                                >
                                    <MapPin size={14} />
                                    <span>{meta.merit_venue_name ? `แผนที่${meta.merit_venue_name}` : 'นำทางสถานที่บำเพ็ญกุศล'}</span>
                                    <ExternalLink size={12} className="opacity-75" />
                                </a>
                            )}
                            {meta.cremation_venue_url && (
                                <a
                                    href={meta.cremation_venue_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 rounded-xl text-xs font-bold text-amber-200 transition-colors"
                                >
                                    <MapPin size={14} />
                                    <span>{meta.cremation_venue_name ? `แผนที่${meta.cremation_venue_name}` : 'นำทางสถานที่พิธีฌาปนกิจ'}</span>
                                    <ExternalLink size={12} className="opacity-75" />
                                </a>
                            )}
                        </div>
                    )}
                    {/* ภาพการ์ดจริงจากเจ้าภาพ (Thumbnail ~3 cm แตะเพื่อขยายและเลื่อนดูได้) */}
                    {cardImages.length > 0 && (
                        <div className="mt-5 pt-4 border-t border-white/10">
                            <p className="text-[11px] text-amber-300/90 font-bold mb-3">
                                แตะที่ภาพการ์ดเพื่อขยายใหญ่และเลื่อนดู
                            </p>
                            <div className="flex items-center justify-center gap-4">
                                {cardImages.map((img, idx) => (
                                    <button
                                        key={img.label}
                                        type="button"
                                        onClick={() => setCardLightboxIdx(idx)}
                                        className="group flex flex-col items-center gap-1.5"
                                    >
                                        <div className="relative w-[115px] h-[145px] rounded-lg overflow-hidden border-2 border-amber-400/40 group-hover:border-amber-400 shadow-lg bg-black transition-transform group-hover:scale-105">
                                            <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                                            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                <ZoomIn size={22} className="text-white drop-shadow" />
                                            </div>
                                        </div>
                                        <span className="text-[11px] font-bold text-slate-300 group-hover:text-amber-300">
                                            {idx === 0 ? 'หน้าปกการ์ด' : 'ด้านในการ์ด'}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {/* กำหนดการรอบพิธีรายวัน */}
                    {sessions.length > 0 && (
                        <div className="mt-6 pt-5 border-t border-white/10 text-left space-y-2.5">
                            <h2 className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                                <Calendar size={14} /> กำหนดการพิธี
                            </h2>
                            {sessions.map((s) => (
                                <div
                                    key={s.id}
                                    className="p-3 rounded-xl bg-black/40 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                                >
                                    <span className="font-bold text-white">{s.title}</span>
                                    <span className="text-slate-300 flex items-center gap-2">
                                        <span>{new Date(s.session_date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                        <span className="text-amber-400 font-bold flex items-center gap-1">
                                            <Clock size={12} /> {s.start_time} น.
                                        </span>
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* ================= 2. กล่องกิจกรรมสำหรับแขกและญาติ ================= */}
                <div className="bg-[#0f172a]/90 border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
                    {/* แท็บสลับ 3 ฟังก์ชัน */}
                    <div className="grid grid-cols-3 bg-black/50 border-b border-white/10 p-1.5 gap-1.5">
                        <button
                            type="button"
                            onClick={() => { setActiveTab('condolence'); setSubmitSuccessMsg(null); }}
                            className={`py-2.5 px-2 rounded-xl text-xs font-black flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all ${activeTab === 'condolence'
                                ? 'bg-amber-500 text-black shadow-md'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                        >
                            <Heart size={15} />
                            <span>แสดงความเสียใจ</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('co_host_booking'); setSubmitSuccessMsg(null); }}
                            className={`py-2.5 px-2 rounded-xl text-xs font-black flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all ${activeTab === 'co_host_booking'
                                ? 'bg-emerald-500 text-black shadow-md'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                        >
                            <Users size={15} />
                            <span>จองเจ้าภาพสวด</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('wreath'); setSubmitSuccessMsg(null); }}
                            className={`py-2.5 px-2 rounded-xl text-xs font-black flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all ${activeTab === 'wreath'
                                ? 'bg-rose-500 text-white shadow-md'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                        >
                            <Flower2 size={15} />
                            <span>ส่งภาพพวงหรีด</span>
                        </button>
                    </div>

                    {/* ฟอร์มรับข้อมูล */}
                    <form onSubmit={handleSubmit} className="p-5 md:p-6 space-y-4">
                        {submitSuccessMsg && (
                            <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-start gap-2.5">
                                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                                <span>{submitSuccessMsg}</span>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                                <label className="text-slate-300 font-bold block mb-1">
                                    {activeTab === 'co_host_booking' ? 'ชื่อคณะเจ้าภาพ / ตัวแทน *' : 'ชื่อ - นามสกุล / ชื่อคณะ *'}
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={senderName}
                                    onChange={e => setSenderName(e.target.value)}
                                    placeholder="ระบุชื่อของท่าน หรือชื่อคณะ"
                                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-amber-400"
                                />
                            </div>

                            <div>
                                <label className="text-slate-300 font-bold block mb-1 flex items-center gap-1">
                                    <Building2 size={12} /> หน่วยงาน / ความเกี่ยวข้อง
                                </label>
                                <input
                                    type="text"
                                    value={organization}
                                    onChange={e => setOrganization(e.target.value)}
                                    placeholder="เช่น เพื่อนร่วมรุ่น, รร. / หน่วยงาน"
                                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-amber-400"
                                />
                            </div>
                        </div>

                        {/* ฟิลด์เฉพาะ: จองเป็นเจ้าภาพสวดพระอภิธรรม */}
                        {activeTab === 'co_host_booking' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div>
                                    <label className="text-emerald-400 font-bold block mb-1">เลือกคืนที่ประสงค์เป็นเจ้าภาพ</label>
                                    <select
                                        value={targetSessionId}
                                        onChange={e => setTargetSessionId(e.target.value)}
                                        className="w-full bg-black/60 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-white outline-none"
                                    >
                                        {chantingSessions.length === 0 ? (
                                            <option value="">ให้เจ้าภาพจัดสรรตามความเหมาะสม</option>
                                        ) : (
                                            chantingSessions.map(s => (
                                                <option key={s.id} value={s.id}>
                                                    {s.title} ({new Date(s.session_date).toLocaleDateString('th-TH')})
                                                </option>
                                            ))
                                        )}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-emerald-400 font-bold block mb-1 flex items-center gap-1">
                                        <Phone size={12} /> เบอร์โทรติดต่อกลับ *
                                    </label>
                                    <input
                                        type="tel"
                                        required
                                        value={contactPhone}
                                        onChange={e => setContactPhone(e.target.value)}
                                        placeholder="08x-xxx-xxxx"
                                        className="w-full bg-black/60 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-white outline-none"
                                    />
                                </div>
                            </div>
                        )}

                        {/* ฟิลด์เฉพาะ: ส่งภาพพวงหรีดเคารพศพ */}
                        {activeTab === 'wreath' && (
                            <div className="space-y-3 text-xs">
                                <div>
                                    <label className="text-rose-400 font-bold block mb-1">ประเภท / ลักษณะพวงหรีด</label>
                                    <input
                                        type="text"
                                        value={wreathStyle}
                                        onChange={e => setWreathStyle(e.target.value)}
                                        placeholder="เช่น พวงหรีดดอกไม้สด, พวงหรีดพัดลม, พวงหรีดผ้าห่ม"
                                        className="w-full bg-black/60 border border-rose-500/40 rounded-xl px-3.5 py-2.5 text-white outline-none"
                                    />
                                </div>

                                <div className="p-4 bg-black/40 border border-dashed border-rose-500/40 rounded-xl flex flex-col sm:flex-row items-center gap-4">
                                    <div className="w-24 h-24 rounded-xl bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                                        {wreathPreview ? (
                                            <img src={wreathPreview} alt="Wreath Preview" className="w-full h-full object-cover" />
                                        ) : (
                                            <Flower2 size={28} className="text-slate-600" />
                                        )}
                                    </div>
                                    <div className="flex-1 text-center sm:text-left space-y-2">
                                        <div className="font-bold text-white">แนบภาพพวงหรีด หรือภาพขณะเจ้าภาพรับมอบ</div>
                                        <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                                            <label className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/40 rounded-lg font-bold cursor-pointer flex items-center gap-1.5">
                                                <Camera size={14} /> ถ่ายภาพ
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    capture="environment"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0];
                                                        if (f) { setWreathFile(f); setWreathPreview(URL.createObjectURL(f)); }
                                                    }}
                                                />
                                            </label>
                                            <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 rounded-lg font-bold cursor-pointer flex items-center gap-1.5">
                                                <Upload size={14} /> เลือกจากเครื่อง
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0];
                                                        if (f) { setWreathFile(f); setWreathPreview(URL.createObjectURL(f)); }
                                                    }}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ช่องข้อความ / หมายเหตุ */}
                        <div className="text-xs">
                            <label className="text-slate-300 font-bold block mb-1">
                                {activeTab === 'condolence' ? 'ข้อความร่วมไว้อาลัย *' : 'ข้อความเพิ่มเติม / หมายเหตุถึงเจ้าภาพ'}
                            </label>
                            <textarea
                                rows={3}
                                required={activeTab === 'condolence'}
                                value={message}
                                onChange={e => setMessage(e.target.value)}
                                placeholder={
                                    activeTab === 'condolence'
                                        ? 'ขอแสดงความเสียใจอย่างสุดซึ้งต่อครอบครัว...'
                                        : 'ระบุรายละเอียดเพิ่มเติม (ถ้ามี)'
                                }
                                className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-amber-400 resize-none"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className={`w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-50 ${activeTab === 'condolence'
                                ? 'bg-amber-500 hover:bg-amber-400 text-black'
                                : activeTab === 'co_host_booking'
                                    ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                                }`}
                        >
                            {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={16} />}
                            {activeTab === 'condolence'
                                ? 'ส่งคำไว้อาลัย'
                                : activeTab === 'co_host_booking'
                                    ? 'ยืนยันแจ้งจองเป็นเจ้าภาพสวด'
                                    : 'ส่งข้อมูลและภาพพวงหรีด'}
                        </button>
                    </form>
                </div>

                {/* ================= 3. บอร์ดคำไว้อาลัยที่อนุมัติแล้ว ================= */}
                {condolences.length > 0 && (
                    <div className="bg-[#0f172a]/80 border border-white/10 rounded-2xl p-5 space-y-3">
                        <h3 className="text-sm font-black text-amber-400 flex items-center gap-2 border-b border-white/10 pb-3">
                            <MessageSquareHeart size={16} /> คำไว้อาลัยจากญาติมิตร ({condolences.length})
                        </h3>
                        <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 custom-scrollbar">
                            {condolences.map((c) => (
                                <div key={c.id} className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-1">
                                    <p className="text-xs text-slate-200 leading-relaxed">"{c.message}"</p>
                                    <div className="text-[11px] text-amber-300/90 font-bold pt-1">
                                        — {c.sender_name} {c.organization && <span className="text-slate-400 font-normal">({c.organization})</span>}
                                    </div>
                                </div>
                            ))}
                        </div>

                    </div>

                )}

                <div className="text-center text-[10px] text-slate-500 font-bold tracking-widest uppercase pt-2">
                    POWERED BY NIIVAA SMARTEVENT
                </div>
            </div>
            {/* ================= POPUP ขยายภาพการ์ดเชิญ (เลื่อนดูได้) ================= */}
            {cardLightboxIdx !== null && cardImages[cardLightboxIdx] && (
                <div
                    className="fixed inset-0 z-[200] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setCardLightboxIdx(null)}
                    onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
                    onTouchEnd={(e) => {
                        if (touchStartX === null || cardImages.length < 2) return;
                        const diff = touchStartX - e.changedTouches[0].clientX;
                        if (Math.abs(diff) > 40) {
                            setCardLightboxIdx((prev) =>
                                prev === null ? 0 : (prev + (diff > 0 ? 1 : -1) + cardImages.length) % cardImages.length
                            );
                        }
                        setTouchStartX(null);
                    }}
                >
                    {/* ปุ่มปิด */}
                    <button
                        onClick={() => setCardLightboxIdx(null)}
                        className="absolute top-4 right-4 z-20 p-2.5 bg-white/10 hover:bg-red-600 text-white rounded-full border border-white/20 transition-colors"
                    >
                        <X size={24} />
                    </button>

                    {/* ปุ่มเลื่อนซ้าย */}
                    {cardImages.length > 1 && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setCardLightboxIdx((prev) => ((prev ?? 0) - 1 + cardImages.length) % cardImages.length);
                            }}
                            className="absolute left-3 sm:left-6 z-20 p-3 bg-black/60 hover:bg-amber-500 hover:text-black text-white rounded-full border border-white/20 transition-all"
                        >
                            <ChevronLeft size={26} />
                        </button>
                    )}

                    {/* ภาพขยายใหญ่ */}
                    <div className="max-w-3xl w-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={cardImages[cardLightboxIdx].url}
                            alt={cardImages[cardLightboxIdx].label}
                            className="max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl border border-white/15"
                        />
                        <div className="px-4 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-amber-300">
                            {cardImages[cardLightboxIdx].label} ({cardLightboxIdx + 1} / {cardImages.length})
                        </div>
                    </div>

                    {/* ปุ่มเลื่อนขวา */}
                    {cardImages.length > 1 && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setCardLightboxIdx((prev) => ((prev ?? 0) + 1) % cardImages.length);
                            }}
                            className="absolute right-3 sm:right-6 z-20 p-3 bg-black/60 hover:bg-amber-500 hover:text-black text-white rounded-full border border-white/20 transition-all"
                        >
                            <ChevronRight size={26} />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}