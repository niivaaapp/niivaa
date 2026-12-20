"use client";

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import ImportAttendeesModal from '@/components/ImportAttendeesModal';
import DonationSummaryCard, {
    type DonatedItemEntry,
    parseCashAmount,
    parseDonatedItems,
    formatDonationItemsSummary,
} from '@/components/DonationSummaryCard';
import CondolenceApprovalCard from '@/components/CondolenceApprovalCard';
import {
    ArrowLeft, Calendar, Plus, Eye, EyeOff, Trash2, Users, Edit3, Search,
    Flame, Sparkles, Gift, Music, Copy, CheckCircle2, Lock, Printer,
    Unlock, MonitorPlay, FileText, Share2, Loader2, X, UserPlus,
    Flower2, Camera, Image as ImageIcon, Upload, ExternalLink, MapPin, LayoutGrid,
    ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown
} from 'lucide-react';

interface FuneralSession {
    id: string;
    profile_id?: string | null; // 🌟 เพิ่มบรรทัดนี้
    event_id: string;
    ceremony_type: 'watering' | 'chanting' | 'cremation';
    day_number: number;
    title: string;
    session_date: string;
    start_time: string;
    status: string;
}

interface Attendee {
    id: string;
    profile_id?: string | null; // ✅ เพิ่มบรรทัดนี้
    prefix?: string;
    fullname: string;
    position?: string;
    organization?: string;
    bio_note?: string;
    attendee_type: string;
    gift_image_url?: string;
    global_profiles?: {
        profile_image_url?: string;
    } | null;
}

interface RoleAssignment {
    id: string;
    event_id: string;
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
        org_type?: string;
        affiliation?: string;
        district?: string;
        province?: string;
        cash_amount?: string;
        cash_amount_num?: number;
        items?: string;
        donated_items?: DonatedItemEntry[];
        source_note?: string;
        act_name?: string;
        performers?: string;
        trainers?: string;
        director?: string;
        wreath_style?: string;
        image_url?: string;
    };
    event_attendees?: Attendee;
}

const ROLE_DEFINITIONS = [
    {
        id: 'monk_chanting',
        label: 'พระสงฆ์ (สวดพระอภิธรรม / พิจารณาผ้าบังสุกุล)',
        icon: Sparkles,
        color: 'text-amber-400',
        borderLeft: 'border-l-amber-400',
        headerBg: 'bg-amber-950/35 border-b border-amber-500/20',
        ceremonies: ['watering', 'chanting', 'cremation']
    },
    {
        id: 'incense_buddha',
        label: 'ประธานจุดธูปเทียนบูชาพระรัตนตรัย',
        icon: Flame,
        color: 'text-yellow-400',
        borderLeft: 'border-l-yellow-400',
        headerBg: 'bg-yellow-950/35 border-b border-yellow-500/20',
        ceremonies: ['chanting', 'cremation']
    },
    {
        id: 'incense_dhamma',
        label: 'ผู้จุดธูปเทียนบูชาพระธรรม (ตู้พระธรรม)',
        icon: Flame,
        color: 'text-orange-400',
        borderLeft: 'border-l-orange-500',
        headerBg: 'bg-orange-950/35 border-b border-orange-500/20',
        ceremonies: ['chanting']
    },
    {
        id: 'incense_deceased',
        label: 'ผู้จุดธูปบอกดวงวิญญาณ (จุดธูปเคารพศพ)',
        icon: Flame,
        color: 'text-cyan-400',
        borderLeft: 'border-l-cyan-400',
        headerBg: 'bg-cyan-950/35 border-b border-cyan-500/20',
        ceremonies: ['watering', 'chanting', 'cremation']
    },
    {
        id: 'co_host_group',
        label: 'คณะเจ้าภาพร่วมสวดพระอภิธรรม (ถวายปัจจัย)',
        icon: Users,
        color: 'text-emerald-400',
        borderLeft: 'border-l-emerald-400',
        headerBg: 'bg-emerald-950/35 border-b border-emerald-500/20',
        ceremonies: ['chanting']
    },
    {
        id: 'wreath_giver',
        label: 'แขกที่วางหรีดเคารพศพ',
        icon: Flower2,
        color: 'text-rose-400',
        borderLeft: 'border-l-rose-400',
        headerBg: 'bg-rose-950/35 border-b border-rose-500/20',
        ceremonies: ['watering', 'chanting', 'cremation']
    },
    {
        id: 'donation_recipient',
        label: 'ตัวแทนหน่วยงานรับมอบเงินบริจาค / สิ่งของ',
        icon: Gift,
        color: 'text-teal-400',
        borderLeft: 'border-l-teal-400',
        headerBg: 'bg-teal-950/35 border-b border-teal-500/20',
        ceremonies: ['cremation']
    },
    {
        id: 'performance_group',
        label: 'ชุดการแสดงก่อนพิธีทอดผ้าบังสุกุล',
        icon: Music,
        color: 'text-purple-400',
        borderLeft: 'border-l-purple-400',
        headerBg: 'bg-purple-950/35 border-b border-purple-500/20',
        ceremonies: ['cremation']
    },
    {
        id: 'pangsukul',
        label: 'ผู้ทอดผ้าบังสุกุล (เรียงลำดับชุด)',
        icon: Users,
        color: 'text-blue-400',
        borderLeft: 'border-l-blue-400',
        headerBg: 'bg-blue-950/35 border-b border-blue-500/20',
        ceremonies: ['chanting', 'cremation']
    },
    {
        id: 'cremation_chair',
        label: 'ประธานพิธีฌาปนกิจ / ประชุมเพลิง',
        icon: Sparkles,
        color: 'text-amber-300',
        borderLeft: 'border-l-amber-300',
        headerBg: 'bg-amber-900/30 border-b border-amber-400/20',
        ceremonies: ['cremation']
    },
];
const ORG_TYPE_OPTIONS = [
    'โรงเรียน',
    'วัด / สำนักสงฆ์',
    'ศูนย์พัฒนาเด็กเล็ก',
    'โรงพยาบาล / รพ.สต.',
    'มูลนิธิ / สมาคม',
    'หน่วยงานราชการ / อปท.',
    'อื่นๆ',
];

function FuneralRolesContent() {
    const supabase = createClient();
    const searchParams = useSearchParams();
    const eventId = searchParams.get('event_id') || '';

    const [eventData, setEventData] = useState<any>(null);
    const [sessions, setSessions] = useState<FuneralSession[]>([]);
    const [activeSessionId, setActiveSessionId] = useState<string>('');
    const [attendees, setAttendees] = useState<Attendee[]>([]);
    const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showImportModal, setShowImportModal] = useState(false);
    const [enlargedPhoto, setEnlargedPhoto] = useState<{
        url: string;
        title: string;
        subtitle?: string;
        bio?: string;
    } | null>(null);
    const [showCardUploadModal, setShowCardUploadModal] = useState(false);
    const [cardFrontFile, setCardFrontFile] = useState<File | null>(null);
    const [cardInsideFile, setCardInsideFile] = useState<File | null>(null);
    const [isSavingCardImages, setIsSavingCardImages] = useState(false);

    // Modal ลิงก์ที่ตั้งสถานที่จัดงาน (บำเพ็ญกุศล & ฌาปนกิจ)
    const [showVenueModal, setShowVenueModal] = useState(false);
    const [meritVenueName, setMeritVenueName] = useState('');
    const [meritVenueUrl, setMeritVenueUrl] = useState('');
    const [cremationVenueName, setCremationVenueName] = useState('');
    const [cremationVenueUrl, setCremationVenueUrl] = useState('');
    const [isSavingVenues, setIsSavingVenues] = useState(false);

    // ดึงเฉพาะ URL กรณีผู้ใช้คัดลอกข้อความติดมากับลิงก์แชร์จาก Google Maps บนมือถือ
    const normalizeVenueUrl = (raw: string): string | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;

        const match = trimmed.match(/https?:\/\/[^\s]+/i);
        const candidate = match ? match[0] : `https://${trimmed}`;

        try {
            const parsed = new URL(candidate);
            if (
                (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
                !parsed.hostname.includes('.')
            ) {
                return null;
            }
            return parsed.toString();
        } catch {
            return null;
        }
    };

    const handleOpenVenueModal = () => {
        const meta = eventData?.meta_data || {};
        setMeritVenueName(meta.merit_venue_name || '');
        setMeritVenueUrl(meta.merit_venue_url || '');
        setCremationVenueName(meta.cremation_venue_name || '');
        setCremationVenueUrl(meta.cremation_venue_url || '');
        setShowVenueModal(true);
    };

    const handlePreviewVenueUrl = (raw: string) => {
        const url = normalizeVenueUrl(raw);
        if (!url) {
            alert('กรุณากรอกลิงก์ URL ที่ถูกต้อง (เช่น https://maps.app.goo.gl/...)');
            return;
        }
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleSaveVenueUrls = async () => {
        if (!eventId) return;

        const normalizedMeritUrl = meritVenueUrl.trim() ? normalizeVenueUrl(meritVenueUrl) : null;
        const normalizedCremationUrl = cremationVenueUrl.trim() ? normalizeVenueUrl(cremationVenueUrl) : null;

        if (meritVenueUrl.trim() && !normalizedMeritUrl) {
            alert('ลิงก์สถานที่บำเพ็ญกุศลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
            return;
        }
        if (cremationVenueUrl.trim() && !normalizedCremationUrl) {
            alert('ลิงก์สถานที่พิธีฌาปนกิจไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
            return;
        }

        setIsSavingVenues(true);
        try {
            // ดึง meta_data ล่าสุดก่อนรวม เพื่อป้องกันเขียนทับค่าอื่นที่แก้อยู่คนละแท็บ
            const { data: latestEvt, error: fetchErr } = await supabase
                .from('events')
                .select('meta_data')
                .eq('id', eventId)
                .single();
            if (fetchErr) throw fetchErr;

            const updatedMeta = {
                ...(latestEvt?.meta_data || eventData?.meta_data || {}),
                merit_venue_name: meritVenueName.trim() || null,
                merit_venue_url: normalizedMeritUrl,
                cremation_venue_name: cremationVenueName.trim() || null,
                cremation_venue_url: normalizedCremationUrl,
            };

            const { error: updateErr } = await supabase
                .from('events')
                .update({ meta_data: updatedMeta })
                .eq('id', eventId);
            if (updateErr) throw updateErr;

            setEventData((prev: any) => ({ ...prev, meta_data: updatedMeta }));
            setMeritVenueUrl(normalizedMeritUrl || '');
            setCremationVenueUrl(normalizedCremationUrl || '');
            setShowVenueModal(false);
            alert('✅ บันทึกลิงก์ที่ตั้งสถานที่จัดงานเรียบร้อยแล้ว');
        } catch (err: any) {
            alert(`บันทึกไม่สำเร็จ: ${err.message}`);
        } finally {
            setIsSavingVenues(false);
        }
    };

    const savedVenueCount =
        (eventData?.meta_data?.merit_venue_url ? 1 : 0) +
        (eventData?.meta_data?.cremation_venue_url ? 1 : 0);


    const handleSaveCardImages = async () => {
        if (!eventId) return;
        setIsSavingCardImages(true);
        try {
            const currentMeta = eventData?.meta_data || {};
            let frontUrl = currentMeta.card_front_url || null;
            let insideUrl = currentMeta.card_inside_url || null;

            if (cardFrontFile) {
                const ext = cardFrontFile.name.split('.').pop() || 'jpg';
                const path = `funeral-cards/${eventId}/front_${Date.now()}.${ext}`;
                const { error } = await supabase.storage.from('vip-profiles').upload(path, cardFrontFile);
                if (error) throw error;
                frontUrl = supabase.storage.from('vip-profiles').getPublicUrl(path).data.publicUrl;
            }

            if (cardInsideFile) {
                const ext = cardInsideFile.name.split('.').pop() || 'jpg';
                const path = `funeral-cards/${eventId}/inside_${Date.now()}.${ext}`;
                const { error } = await supabase.storage.from('vip-profiles').upload(path, cardInsideFile);
                if (error) throw error;
                insideUrl = supabase.storage.from('vip-profiles').getPublicUrl(path).data.publicUrl;
            }

            const updatedMeta = {
                ...currentMeta,
                card_front_url: frontUrl,
                card_inside_url: insideUrl,
            };

            const { error: updateErr } = await supabase
                .from('events')
                .update({ meta_data: updatedMeta })
                .eq('id', eventId);

            if (updateErr) throw updateErr;

            setEventData((prev: any) => ({ ...prev, meta_data: updatedMeta }));
            setCardFrontFile(null);
            setCardInsideFile(null);
            setShowCardUploadModal(false);
            alert('✅ บันทึกภาพการ์ดเชิญเรียบร้อยแล้ว');
        } catch (err: any) {
            alert(`อัปโหลดไม่สำเร็จ: ${err.message}`);
        } finally {
            setIsSavingCardImages(false);
        }
    };

    // Modal สร้างรอบพิธีใหม่
    const [showSessionModal, setShowSessionModal] = useState(false);
    const [newSessionTitle, setNewSessionTitle] = useState('พิธีสวดพระอภิธรรม คืนที่ 1');
    const [newSessionType, setNewSessionType] = useState<'watering' | 'chanting' | 'cremation'>('chanting');
    const [newSessionDate, setNewSessionDate] = useState(new Date().toISOString().split('T')[0]);
    const [newSessionTime, setNewSessionTime] = useState('19:00');

    // Modal เพิ่มผู้ปฏิบัติหน้าที่
    const [activeRoleModal, setActiveRoleModal] = useState<string | null>(null);
    const [assignMode, setAssignMode] = useState<'existing' | 'new'>('new');
    // 🌟 Multi-select & Search สำหรับแท็บ "เลือกจากคลังรายชื่อในงาน"
    const [selectedAttendeeIds, setSelectedAttendeeIds] = useState<string[]>([]);
    const [existingSearchTerm, setExistingSearchTerm] = useState('');
    const [existingFilterMode, setExistingFilterMode] = useState<'all' | 'unassigned' | 'selected'>('all');
    const [existingDisplayLimit, setExistingDisplayLimit] = useState(60);
    const [isSaving, setIsSaving] = useState(false);
    const [editingAssignment, setEditingAssignment] = useState<RoleAssignment | null>(null);

    // 🌟 เปิด Modal พร้อมดึงข้อมูลเดิมมาใส่ฟอร์ม
    const handleOpenEditModal = (item: RoleAssignment) => {
        const att = item.event_attendees;
        const extra = item.extra_details || {};

        setEditingAssignment(item);
        setActiveRoleModal(item.role_type);
        setAssignMode('new'); // แสดงฟอร์มกรอกข้อมูล

        setFormPrefix(att?.prefix || '');
        setFormFullname(att?.fullname || '');
        setFormPosition(att?.position || '');
        setFormOrg(extra.org_name || att?.organization || '');
        setFormRelation(att?.bio_note || '');
        setFormGroupName(item.group_name || '');
        setFormNote(item.note || '');

        setFormImageFile(null);
        setFormImagePreview(getItemImageUrl(item));

        setFormWreathStyle(extra.wreath_style || '');

        // ข้อมูลเฉพาะบทบาท: หน่วยงานรับมอบเงินบริจาค / สิ่งของ
        setFormOrgType(extra.org_type || 'โรงเรียน');
        setFormAffiliation(extra.affiliation || '');
        setFormDistrict(extra.district || '');
        setFormProvince(extra.province || '');

        const parsedCash = parseCashAmount(extra);
        setFormCashAmount(parsedCash > 0 ? String(parsedCash) : '');

        const parsedItems = parseDonatedItems(extra);
        setFormDonatedItems(
            parsedItems.length > 0
                ? parsedItems.map((it) => ({
                    name: it.name,
                    qty: String(it.qty),
                    unit: it.unit || 'ชิ้น',
                }))
                : [{ name: '', qty: '1', unit: 'ตัว' }]
        );
        // ล้างข้อความเก่าเมื่อแปลงเข้าแถวรายการได้แล้ว กันเผลอคืนค่าเดิมตอนกดลบแถวจนว่าง
        setFormItems(parsedItems.length > 0 ? '' : (extra.items || ''));
        setFormSourceNote(extra.source_note || '');

        // ข้อมูลเฉพาะบทบาท: ชุดการแสดง
        setFormActName(extra.act_name || '');
        setFormPerformers(extra.performers || '');
        setFormTrainers(extra.trainers || '');
        setFormDirector(extra.director || '');
    };
    // Form ข้อมูลบุคคลใหม่ + รูปภาพ + ข้อมูลเฉพาะบทบาท
    const [formPrefix, setFormPrefix] = useState('');
    const [formFullname, setFormFullname] = useState('');
    const [formPosition, setFormPosition] = useState('');
    const [formOrg, setFormOrg] = useState('');
    const [formRelation, setFormRelation] = useState(''); // เกียรติประวัติ / ความเกี่ยวข้อง
    const [formGroupName, setFormGroupName] = useState('');
    const [formNote, setFormNote] = useState('');
    const [formImageFile, setFormImageFile] = useState<File | null>(null);
    const [formImagePreview, setFormImagePreview] = useState<string | null>(null);
    const [formWreathStyle, setFormWreathStyle] = useState('');
    const [formCashAmount, setFormCashAmount] = useState('');
    const [formItems, setFormItems] = useState('');
    const [formActName, setFormActName] = useState('');
    const [formPerformers, setFormPerformers] = useState('');
    const [formTrainers, setFormTrainers] = useState('');
    const [formDirector, setFormDirector] = useState('');
    // พับ / กางการ์ดบทบาท (ไม่แตะฐานข้อมูล)
    const [collapsedRoles, setCollapsedRoles] = useState<Record<string, boolean>>({});
    const toggleRoleCollapse = (roleId: string) => {
        setCollapsedRoles((prev) => ({ ...prev, [roleId]: !prev[roleId] }));
    };
    const collapseAllRoles = () => {
        const next: Record<string, boolean> = {};
        visibleRoles.forEach((r) => { next[r.id] = true; });
        setCollapsedRoles(next);
    };
    const expandAllRoles = () => setCollapsedRoles({});

    // ข้อมูลสรุปการรับมอบทุน/สิ่งของ (รวมทั้งงาน หรือเฉพาะรอบนี้)
    const [allEventDonations, setAllEventDonations] = useState<RoleAssignment[]>([]);
    const [donationSummaryScope, setDonationSummaryScope] = useState<'all' | 'session'>('all');
    const [isSavingCashVisibility, setIsSavingCashVisibility] = useState(false);

    // ฟิลด์เพิ่มเติมเฉพาะ donation_recipient
    const [formOrgType, setFormOrgType] = useState('โรงเรียน');
    const [formAffiliation, setFormAffiliation] = useState('');
    const [formDistrict, setFormDistrict] = useState('');
    const [formProvince, setFormProvince] = useState('');
    const [formDonatedItems, setFormDonatedItems] = useState<{ name: string; qty: string; unit: string }[]>([
        { name: '', qty: '1', unit: 'ตัว' },
    ]);
    const [formSourceNote, setFormSourceNote] = useState('');

    const showCashOnMc = eventData?.meta_data?.show_donation_cash_on_mc === true;

    const handleToggleShowCashOnMc = async () => {
        if (!eventId || isSavingCashVisibility) return;
        setIsSavingCashVisibility(true);
        try {
            const { data: latestEvt, error: fetchErr } = await supabase
                .from('events')
                .select('meta_data')
                .eq('id', eventId)
                .single();
            if (fetchErr) throw fetchErr;

            const nextVal = !showCashOnMc;
            const updatedMeta = {
                ...(latestEvt?.meta_data || eventData?.meta_data || {}),
                show_donation_cash_on_mc: nextVal,
            };

            const { error: updateErr } = await supabase
                .from('events')
                .update({ meta_data: updatedMeta })
                .eq('id', eventId);
            if (updateErr) throw updateErr;

            setEventData((prev: any) => (prev ? { ...prev, meta_data: updatedMeta } : prev));
        } catch (err: any) {
            alert(`บันทึกการตั้งค่าไม่สำเร็จ: ${err?.message || ''}`);
        } finally {
            setIsSavingCashVisibility(false);
        }
    };

    const fetchAllEventDonations = async () => {
        if (!eventId) return;
        const { data } = await supabase
            .from('funeral_role_assignments')
            .select(`*, event_attendees (*, global_profiles (profile_image_url))`)
            .eq('event_id', eventId)
            .eq('role_type', 'donation_recipient')
            .order('sequence_order', { ascending: true });
        if (data) setAllEventDonations(data as RoleAssignment[]);
    };
    const fetchAllData = async () => {
        if (!eventId) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const [evtRes, sessRes, attRes] = await Promise.all([
                supabase.from('events').select('*').eq('id', eventId).single(),
                supabase.from('funeral_sessions').select('*').eq('event_id', eventId).order('session_date', { ascending: true }).order('start_time', { ascending: true }),
                supabase
                    .from('event_attendees')
                    .select('*, global_profiles (profile_image_url)')
                    .eq('event_id', eventId)
                    .order('created_at', { ascending: false })
            ]);

            if (evtRes.data) setEventData(evtRes.data);
            if (attRes.data) setAttendees(attRes.data as any[]);
            if (sessRes.data) {
                setSessions(sessRes.data);
                if (sessRes.data.length > 0 && !activeSessionId) {
                    setActiveSessionId(sessRes.data[0].id);
                }
            }
        } finally {
            setIsLoading(false);
        }
    };

    const fetchAssignments = async (sessId: string) => {
        if (!sessId) return;
        const { data } = await supabase
            .from('funeral_role_assignments')
            .select(`*, event_attendees (*, global_profiles (profile_image_url))`)
            .eq('session_id', sessId)
            .order('sequence_order', { ascending: true });
        if (data) setAssignments(data as any[]);
    };

    useEffect(() => {
        fetchAllData();
    }, [eventId]);

    useEffect(() => {
        if (!activeSessionId) return;
        fetchAssignments(activeSessionId);

        const channel = supabase
            .channel(`funeral_roles_${activeSessionId}`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'funeral_role_assignments',
                filter: `session_id=eq.${activeSessionId}`
            }, () => {
                fetchAssignments(activeSessionId);
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [activeSessionId]);

    const activeSession = useMemo(
        () => sessions.find(s => s.id === activeSessionId) || null,
        [sessions, activeSessionId]
    );

    const visibleRoles = useMemo(() => {
        if (!activeSession) return ROLE_DEFINITIONS;
        return ROLE_DEFINITIONS.filter(r => r.ceremonies.includes(activeSession.ceremony_type));
    }, [activeSession]);

    const getAttendeeThumbUrl = (att: Attendee): string | null => {
        const raw = att.global_profiles?.profile_image_url || att.gift_image_url || null;
        if (!raw || typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
        const cleanPath = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
        return supabase.storage.from('vip-profiles').getPublicUrl(cleanPath).data?.publicUrl || null;
    };

    // แสดงพรีวิวรูปเฉพาะตอนเลือก 1 คน
    const selectedExistingAttendee = useMemo(
        () =>
            selectedAttendeeIds.length === 1
                ? attendees.find((a) => a.id === selectedAttendeeIds[0]) || null
                : null,
        [attendees, selectedAttendeeIds]
    );

    // เก็บ attendee_id ที่มีอยู่ในหมวดนี้ของรอบพิธีปัจจุบันแล้ว (กันเพิ่มซ้ำ)
    const assignedInActiveRoleSet = useMemo(() => {
        if (!activeRoleModal) return new Set<string>();
        return new Set(
            assignments
                .filter((a) => a.role_type === activeRoleModal)
                .map((a) => a.attendee_id)
        );
    }, [assignments, activeRoleModal]);

    // Map เก็บลำดับที่ติ๊กเลือก (#1, #2, ...) เพื่อค้นหาแบบ O(1)
    const selectedOrderMap = useMemo(() => {
        const map = new Map<string, number>();
        selectedAttendeeIds.forEach((id, idx) => map.set(id, idx + 1));
        return map;
    }, [selectedAttendeeIds]);

    // กรองรายชื่อจากคลัง (รองรับคำนำหน้า ชื่อ ตำแหน่ง หน่วยงาน เกียรติประวัติ และประเภท)
    const filteredExistingAttendees = useMemo(() => {
        const rawKw = existingSearchTerm.trim().toLowerCase();
        const compactKw = rawKw.replace(/\s+/g, '');

        return attendees.filter((a) => {
            const isAlreadyAssigned = assignedInActiveRoleSet.has(a.id);
            const isSelected = selectedOrderMap.has(a.id);

            if (existingFilterMode === 'unassigned' && isAlreadyAssigned) return false;
            if (existingFilterMode === 'selected' && !isSelected) return false;

            if (!compactKw) return true;

            const haystack = `${a.prefix || ''} ${a.fullname || ''} ${a.position || ''} ${a.organization || ''} ${a.bio_note || ''} ${a.attendee_type || ''}`.toLowerCase();
            return haystack.includes(rawKw) || haystack.replace(/\s+/g, '').includes(compactKw);
        });
    }, [attendees, existingSearchTerm, existingFilterMode, assignedInActiveRoleSet, selectedOrderMap]);

    // เฉพาะรายการที่ผ่านการกรองและยังไม่อยู่ในหมวดนี้ (สำหรับปุ่มเลือกทั้งหมด)
    const selectableFilteredIds = useMemo(
        () =>
            filteredExistingAttendees
                .filter((a) => !assignedInActiveRoleSet.has(a.id))
                .map((a) => a.id),
        [filteredExistingAttendees, assignedInActiveRoleSet]
    );

    const visibleExistingAttendees = useMemo(
        () => filteredExistingAttendees.slice(0, existingDisplayLimit),
        [filteredExistingAttendees, existingDisplayLimit]
    );

    const allFilteredSelected =
        selectableFilteredIds.length > 0 &&
        selectableFilteredIds.every((id) => selectedOrderMap.has(id));

    const toggleSelectAttendee = (id: string) => {
        if (assignedInActiveRoleSet.has(id)) return;
        setSelectedAttendeeIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const handleToggleSelectAllFiltered = () => {
        if (allFilteredSelected) {
            const toRemove = new Set(selectableFilteredIds);
            setSelectedAttendeeIds((prev) => prev.filter((id) => !toRemove.has(id)));
        } else {
            setSelectedAttendeeIds((prev) => Array.from(new Set([...prev, ...selectableFilteredIds])));
        }
    };

    const getItemImageUrl = (item: RoleAssignment): string | null => {
        return (
            item.extra_details?.image_url ||
            item.event_attendees?.global_profiles?.profile_image_url ||
            item.event_attendees?.gift_image_url ||
            null
        );
    };

    const handleCreateSession = async () => {
        if (!eventId || !newSessionTitle.trim()) return;
        setIsSaving(true);
        try {
            const { data, error } = await supabase.from('funeral_sessions').insert([{
                event_id: eventId,
                title: newSessionTitle.trim(),
                ceremony_type: newSessionType,
                day_number: sessions.length + 1,
                session_date: newSessionDate,
                start_time: newSessionTime
            }]).select().single();

            if (error) {
                alert(`บันทึกไม่สำเร็จ: ${error.message}`);
                return;
            }

            if (data) {
                setSessions(prev => [...prev, data]);
                setActiveSessionId(data.id);
                setShowSessionModal(false);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleReveal = async (assignment: RoleAssignment) => {
        const nextState = !assignment.is_revealed;
        setAssignments(prev => prev.map(a => a.id === assignment.id ? { ...a, is_revealed: nextState } : a));
        await supabase
            .from('funeral_role_assignments')
            .update({ is_revealed: nextState, updated_at: new Date().toISOString() })
            .eq('id', assignment.id);
    };

    const handleRevealRoleGroup = async (roleType: string, reveal: boolean) => {
        if (!activeSessionId) return;
        setAssignments(prev => prev.map(a => a.role_type === roleType ? { ...a, is_revealed: reveal } : a));
        await supabase
            .from('funeral_role_assignments')
            .update({ is_revealed: reveal, updated_at: new Date().toISOString() })
            .eq('session_id', activeSessionId)
            .eq('role_type', roleType);
    };

    const handleDeleteAssignment = async (id: string) => {
        if (!confirm('ต้องการนำรายชื่อนี้ออกจากรอบพิธีนี้ใช่หรือไม่?')) return;
        await supabase.from('funeral_role_assignments').delete().eq('id', id);
        setAssignments(prev => prev.filter(a => a.id !== id));
    };

    const handleCopyMonksFromPrevious = async () => {
        const currIdx = sessions.findIndex(s => s.id === activeSessionId);
        if (currIdx <= 0) return alert('ไม่มีรอบพิธีก่อนหน้าให้คัดลอกครับ');
        const prevSessionId = sessions[currIdx - 1].id;

        const { data: prevMonks } = await supabase
            .from('funeral_role_assignments')
            .select('*')
            .eq('session_id', prevSessionId)
            .eq('role_type', 'monk_chanting');

        if (!prevMonks || prevMonks.length === 0) return alert('ไม่พบรายชื่อพระสงฆ์ในรอบก่อนหน้า');

        const payload = prevMonks.map(m => ({
            event_id: eventId,
            session_id: activeSessionId,
            attendee_id: m.attendee_id,
            role_type: 'monk_chanting',
            sequence_order: m.sequence_order,
            is_revealed: false,
            note: m.note
        }));

        await supabase.from('funeral_role_assignments').insert(payload);
        fetchAssignments(activeSessionId);
    };

    const resetRoleForm = () => {
        setFormPrefix(''); setFormFullname(''); setFormPosition('');
        setFormOrg(''); setFormRelation(''); setFormGroupName('');
        setFormNote(''); setFormCashAmount(''); setFormItems('');
        setFormActName(''); setFormPerformers(''); setFormTrainers(''); setFormDirector('');
        setFormWreathStyle(''); setFormImageFile(null); setFormImagePreview(null);
        setSelectedAttendeeIds([]);
        setExistingSearchTerm('');
        setExistingFilterMode('all');
        setExistingDisplayLimit(60);
        setEditingAssignment(null);
        setFormOrgType('โรงเรียน');
        setFormAffiliation('');
        setFormDistrict('');
        setFormProvince('');
        setFormDonatedItems([{ name: '', qty: '1', unit: 'ตัว' }]);
        setFormSourceNote('');
    };

    const handleSaveAssignment = async () => {
        if (!activeRoleModal || !activeSessionId) return;
        setIsSaving(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();

            // 1. อัปโหลดรูปภาพใหม่ (ถ้ามีการเลือกไฟล์)
            let uploadedImageUrl: string | null = null;
            if (formImageFile) {
                const ext = formImageFile.name.split('.').pop() || 'jpg';
                const filePath = `profiles/${eventId}/funeral_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
                const { error: upErr } = await supabase.storage.from('vip-profiles').upload(filePath, formImageFile);
                if (!upErr) {
                    uploadedImageUrl = supabase.storage.from('vip-profiles').getPublicUrl(filePath).data.publicUrl;
                }
            }

            // เตรียม extra_details ตามบทบาท
            const buildExtraDetails = (prevExtra: any = {}) => {
                const extra: any = { ...prevExtra };
                if (uploadedImageUrl) extra.image_url = uploadedImageUrl;
                if (activeRoleModal === 'wreath_giver') {
                    extra.wreath_style = formWreathStyle.trim();
                } else if (activeRoleModal === 'donation_recipient') {
                    const numericCash = parseCashAmount({ cash_amount: formCashAmount });
                    const cleanItems: DonatedItemEntry[] = formDonatedItems
                        .map((it) => ({
                            name: it.name.trim(),
                            qty: parseFloat(it.qty) || 0,
                            unit: it.unit.trim() || 'ชิ้น',
                        }))
                        .filter((it) => it.name !== '' && it.qty > 0);
                    const summaryText =
                        cleanItems.length > 0
                            ? formatDonationItemsSummary(cleanItems)
                            : formItems.trim();

                    extra.org_name = formOrg.trim();
                    extra.org_type = formOrgType.trim();
                    extra.affiliation = formAffiliation.trim();
                    extra.district = formDistrict.trim();
                    extra.province = formProvince.trim();
                    extra.cash_amount_num = numericCash;
                    extra.cash_amount = numericCash > 0 ? `${numericCash.toLocaleString('th-TH')} บาท` : '';
                    extra.donated_items = cleanItems;
                    extra.items = summaryText;
                    extra.source_note = formSourceNote.trim();
                }
                return extra;
            };

            // ==========================================
            // ✏️ โหมดแก้ไขข้อมูลเดิม (EDIT MODE)
            // ==========================================
            if (editingAssignment) {
                const displayName = activeRoleModal === 'performance_group'
                    ? (formActName.trim() || formOrg.trim() || 'ชุดการแสดง')
                    : activeRoleModal === 'donation_recipient'
                        ? (formFullname.trim() || formOrg.trim() || 'หน่วยงานรับมอบ')
                        : formFullname.trim();

                if (!displayName) {
                    alert('กรุณากรอกชื่อ-สกุล หรือชื่อชุดการแสดง');
                    setIsSaving(false);
                    return;
                }

                // 1) อัปเดตข้อมูลบุคคลใน event_attendees
                const { error: attUpdateErr } = await supabase
                    .from('event_attendees')
                    .update({
                        prefix: formPrefix.trim(),
                        fullname: displayName,
                        position: formPosition.trim(),
                        organization: formOrg.trim(),
                        bio_note: formRelation.trim(),
                    })
                    .eq('id', editingAssignment.attendee_id);

                if (attUpdateErr) throw attUpdateErr;

                // 2) อัปเดตสมุดพกส่วนตัว global_profiles (ถ้าผูก profile_id ไว้)
                const profileId = editingAssignment.event_attendees?.profile_id;
                if (profileId && activeRoleModal !== 'performance_group') {
                    const [fName, ...restName] = displayName.split(/\s+/);
                    const gpUpdate: any = {
                        prefix: formPrefix.trim(),
                        first_name: fName,
                        last_name: restName.join(' ') || null,
                        position: formPosition.trim(),
                        organization: formOrg.trim(),
                        bio_note: formRelation.trim(),
                        updated_at: new Date().toISOString(),
                    };
                    if (uploadedImageUrl) gpUpdate.profile_image_url = uploadedImageUrl;
                    await supabase.from('global_profiles').update(gpUpdate).eq('id', profileId);
                }

                // 3) อัปเดตบทบาทใน funeral_role_assignments
                const { error: roleUpdateErr } = await supabase
                    .from('funeral_role_assignments')
                    .update({
                        group_name: formGroupName.trim() || null,
                        note: formNote.trim() || null,
                        extra_details: buildExtraDetails(editingAssignment.extra_details),
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', editingAssignment.id);

                if (roleUpdateErr) throw roleUpdateErr;

                resetRoleForm();
                setActiveRoleModal(null);
                await Promise.all([fetchAssignments(activeSessionId), fetchAllData()]);
                return;
            }

            // ==========================================
            // ➕ โหมดเพิ่มใหม่ (CREATE MODE)
            // ==========================================
            // คำนวณเลขลำดับสูงสุดที่มีอยู่ในหมวดนี้
            const existingInRole = assignments.filter(a => a.role_type === activeRoleModal);
            const maxSeq = existingInRole.reduce((max, row) => Math.max(max, row.sequence_order || 0), 0);

            // ==========================================
            // ☑️ โหมดเลือกจากคลังรายชื่อในงาน (รองรับหลายรายชื่อ)
            // ==========================================
            if (assignMode === 'existing') {
                const idsToInsert = selectedAttendeeIds.filter(id => !assignedInActiveRoleSet.has(id));
                if (idsToInsert.length === 0) {
                    alert('กรุณาติ๊กเลือกรายชื่ออย่างน้อย 1 ท่าน');
                    setIsSaving(false);
                    return;
                }

                const rowsToInsert = idsToInsert.map((attId, idx) => {
                    const attObj = attendees.find(a => a.id === attId);
                    const existingImg = attObj ? getAttendeeThumbUrl(attObj) : null;
                    const finalImg = (idsToInsert.length === 1 && uploadedImageUrl)
                        ? uploadedImageUrl
                        : existingImg;

                    const extra = buildExtraDetails();
                    if (finalImg) extra.image_url = finalImg;
                    else delete extra.image_url;

                    if (
                        (activeRoleModal === 'donation_recipient' || activeRoleModal === 'performance_group') &&
                        !extra.org_name &&
                        attObj?.organization
                    ) {
                        extra.org_name = attObj.organization;
                    }

                    return {
                        event_id: eventId,
                        session_id: activeSessionId,
                        attendee_id: attId,
                        role_type: activeRoleModal,
                        group_name: formGroupName.trim() || null,
                        sequence_order: maxSeq + idx + 1,
                        is_revealed: false,
                        note: formNote.trim() || null,
                        extra_details: extra,
                    };
                });

                const { error: bulkErr } = await supabase
                    .from('funeral_role_assignments')
                    .insert(rowsToInsert);

                if (bulkErr) throw bulkErr;

                resetRoleForm();
                setActiveRoleModal(null);
                await fetchAssignments(activeSessionId);
                return;
            }

            // ==========================================
            // ➕ โหมดเพิ่มรายชื่อใหม่ (CREATE NEW)
            // ==========================================
            const displayName = activeRoleModal === 'performance_group'
                ? (formActName.trim() || formOrg.trim() || 'ชุดการแสดง')
                : formFullname.trim();

            if (!displayName) {
                alert('กรุณากรอกชื่อ-สกุล หรือชื่อชุดการแสดง');
                setIsSaving(false);
                return;
            }

            const attendeeType = activeRoleModal === 'monk_chanting' ? 'monk'
                : activeRoleModal === 'co_host_group' ? 'co_host' : 'vip';

            let newProfileId: string | null = null;
            if (activeRoleModal !== 'performance_group' && user?.id) {
                const [fName, ...restName] = displayName.split(/\s+/);
                const { data: gp } = await supabase
                    .from('global_profiles')
                    .insert([{
                        user_id: user.id,
                        person_type: attendeeType === 'monk' ? 'monk' : 'layperson',
                        prefix: formPrefix.trim(),
                        first_name: fName,
                        last_name: restName.join(' ') || null,
                        position: formPosition.trim(),
                        organization: formOrg.trim(),
                        bio_note: formRelation.trim(),
                        profile_image_url: uploadedImageUrl,
                    }])
                    .select('id')
                    .single();
                if (gp) newProfileId = gp.id;
            }

            const { data: newAtt, error: attErr } = await supabase
                .from('event_attendees')
                .insert([{
                    event_id: eventId,
                    profile_id: newProfileId,
                    attendee_type: attendeeType,
                    prefix: formPrefix.trim(),
                    fullname: displayName,
                    position: formPosition.trim(),
                    organization: formOrg.trim(),
                    bio_note: formRelation.trim(),
                    status: 'pending',
                }])
                .select('*, global_profiles (profile_image_url)')
                .single();

            if (attErr || !newAtt) throw attErr;
            setAttendees(prev => [newAtt as any, ...prev]);

            const { error: roleInsertErr } = await supabase
                .from('funeral_role_assignments')
                .insert([{
                    event_id: eventId,
                    session_id: activeSessionId,
                    attendee_id: newAtt.id,
                    role_type: activeRoleModal,
                    group_name: formGroupName.trim() || null,
                    sequence_order: maxSeq + 1,
                    is_revealed: false,
                    note: formNote.trim() || null,
                    extra_details: buildExtraDetails(),
                }]);

            if (roleInsertErr) throw roleInsertErr;

            resetRoleForm();
            setActiveRoleModal(null);
            fetchAssignments(activeSessionId);
        } catch (err: any) {
            console.error(err);
            alert(`เกิดข้อผิดพลาดในการบันทึกข้อมูล: ${err.message || ''}`);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#020617] text-slate-100 font-sans pb-16">
            {/* ================= STICKY HEADER ================= */}
            <header className="sticky top-0 z-40 bg-[#0b1430]/95 backdrop-blur-xl border-b border-white/10 shadow-xl">
                <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-3">
                        <Link
                            href={`/events/event-dashboard/${eventId}`}
                            className="p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-colors"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <h1 className="text-lg md:text-xl font-black text-white flex items-center gap-2">
                                <Flame className="text-amber-400" size={20} />
                                จัดการบทบาทและคิวงานศพรายวัน
                            </h1>
                            <p className="text-xs text-slate-400 mt-0.5">
                                {eventData?.title || 'ระบบเตรียมรายชื่อและยืนยันเปิดเผยข้อมูลให้พิธีกรแบบ Realtime'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => setShowCardUploadModal(true)}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition-all"
                        >
                            <ImageIcon size={14} /> ภาพการ์ดเชิญจริง
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenVenueModal}
                            className="flex items-center gap-1.5 px-3 py-2 bg-teal-500/15 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 rounded-lg text-xs font-bold transition-all"
                        >
                            <MapPin size={14} /> พิกัดสถานที่
                            {savedVenueCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-teal-500/25 text-[10px] font-mono">
                                    {savedVenueCount}/2
                                </span>
                            )}
                        </button>
                        <button
                            onClick={() => setShowImportModal(true)}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/40 rounded-xl text-xs font-bold transition-all"
                        >
                            <Users size={14} /> นำเข้ารายชื่อ
                        </button>
                        <Link
                            href={`/officialeventdashboard/script-builder?event_id=${eventId}`}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-white/10 transition-all"
                        >
                            <FileText size={14} className="text-cyan-400" /> สคริปต์พิธีกร
                        </Link>
                        <Link
                            href={`/funeraleventdashboard/mc-live?event_id=${eventId}&session_id=${activeSessionId}`}
                            target="_blank"
                            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black rounded-xl text-xs font-black shadow-[0_0_15px_rgba(245,158,11,0.3)] transition-all"
                        >
                            <MonitorPlay size={14} /> เปิดหน้าจอพิธีกร (MC Live)
                        </Link>
                    </div>
                </div>

                {/* SESSION TABS */}
                <div className="max-w-7xl mx-auto px-4 md:px-6 pb-3 flex items-center gap-2 overflow-x-auto custom-scrollbar">
                    {sessions.map((sess) => {
                        const isActive = sess.id === activeSessionId;
                        return (
                            <button
                                key={sess.id}
                                onClick={() => setActiveSessionId(sess.id)}
                                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border flex items-center gap-2 ${isActive
                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                                    }`}
                            >
                                <Calendar size={13} />
                                <span>{sess.title}</span>
                                <span className="text-[10px] opacity-70">({sess.start_time} น.)</span>
                            </button>
                        );
                    })}
                    <button
                        onClick={() => setShowSessionModal(true)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-dashed border-emerald-500/40 flex items-center gap-1.5 transition-all"
                    >
                        <Plus size={14} /> เพิ่มรอบพิธี / วันใหม่
                    </button>
                    {activeSession && (
                        <div className="ml-auto flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={collapseAllRoles}
                                className="px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 flex items-center gap-1"
                                title="พับการ์ดบทบาททั้งหมด"
                            >
                                <ChevronsDownUp size={13} /> พับทั้งหมด
                            </button>
                            <button
                                type="button"
                                onClick={expandAllRoles}
                                className="px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap bg-slate-800/80 hover:bg-slate-700 text-cyan-300 hover:text-cyan-200 border border-white/10 flex items-center gap-1"
                                title="กางการ์ดบทบาททั้งหมด"
                            >
                                <ChevronsUpDown size={13} /> กางทั้งหมด
                            </button>
                        </div>
                    )}

                    <Link
                        href={`/funeraleventdashboard/print-center?event_id=${encodeURIComponent(eventId)}${activeSessionId ? `&session_id=${encodeURIComponent(activeSessionId)}` : ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-600/25 hover:bg-teal-600/45 text-teal-200 border border-cyan-400/40 rounded-xl text-xs font-bold transition-all"
                    >
                        <Printer size={14} /> ศูนย์การพิมพ์ (A4)
                    </Link>
                </div>
            </header>

            {/* ================= MAIN WORKSPACE ================= */}
            <main className="max-w-7xl mx-auto px-4 md:px-6 py-6">
                {isLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
                        <Loader2 className="animate-spin text-amber-400" size={32} />
                        <span className="text-sm font-bold">กำลังโหลดข้อมูลรอบพิธี...</span>
                    </div>
                ) : !activeSession ? (
                    <div className="py-20 text-center bg-slate-900/50 border border-dashed border-white/10 rounded-3xl">
                        <Calendar className="mx-auto text-slate-500 mb-3" size={40} />
                        <h2 className="text-lg font-bold text-white mb-2">ยังไม่มีรอบพิธีในงานนี้</h2>
                        <button
                            onClick={() => setShowSessionModal(true)}
                            className="mt-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-black text-sm rounded-xl inline-flex items-center gap-2"
                        >
                            <Plus size={16} /> สร้างรอบพิธีแรก
                        </button>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {/* การ์ดสรุปยอดหน่วยงานรับมอบทุนบริจาคและสิ่งของ */}
                        <DonationSummaryCard
                            assignments={donationSummaryScope === 'all' ? allEventDonations : assignments}
                            eventId={eventId}
                            showCashAmount={true}
                            collapsible={true}
                            defaultCollapsed={false}
                            headerExtra={
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {sessions.length > 1 && (
                                        <div className="flex bg-black/50 p-0.5 rounded-lg border border-white/10 text-[10px] font-bold">
                                            <button
                                                type="button"
                                                onClick={() => setDonationSummaryScope('all')}
                                                className={`px-2 py-1 rounded ${donationSummaryScope === 'all'
                                                    ? 'bg-teal-600 text-white'
                                                    : 'text-slate-400 hover:text-white'
                                                    }`}
                                            >
                                                รวมทั้งงาน
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDonationSummaryScope('session')}
                                                className={`px-2 py-1 rounded ${donationSummaryScope === 'session'
                                                    ? 'bg-teal-600 text-white'
                                                    : 'text-slate-400 hover:text-white'
                                                    }`}
                                            >
                                                เฉพาะรอบนี้
                                            </button>
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        disabled={isSavingCashVisibility}
                                        onClick={handleToggleShowCashOnMc}
                                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition-all whitespace-nowrap disabled:opacity-40 ${showCashOnMc
                                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                            : 'bg-black/40 border-white/15 text-slate-300 hover:text-white'
                                            }`}
                                        title="ควบคุมว่าหน้าจอพิธีกร (MC Live) จะแสดงจำนวนเงินหรือไม่"
                                    >
                                        {showCashOnMc ? 'จอพิธีกร: แสดงเงิน' : 'จอพิธีกร: ซ่อนเงิน'}
                                    </button>
                                </div>
                            }
                        />
                        <CondolenceApprovalCard
                            eventId={eventId}
                            defaultCollapsed={true}
                            onAutoPublishChange={(enabled) =>
                                setEventData((prev: any) =>
                                    prev
                                        ? { ...prev, meta_data: { ...(prev.meta_data || {}), condolence_auto_publish: enabled } }
                                        : prev
                                )
                            }
                        />
                        {/* Grid การ์ดบทบาท (ใช้ items-start เพื่อไม่ให้การ์ดที่พับไว้ยืดความสูงตามการ์ดข้างเคียง) */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                            {visibleRoles.map((role) => {
                                const Icon = role.icon;
                                const roleItems = assignments.filter(a => a.role_type === role.id);
                                const allRevealed = roleItems.length > 0 && roleItems.every(i => i.is_revealed);
                                const isCollapsed = !!collapsedRoles[role.id];

                                return (
                                    <div
                                        key={role.id}
                                        className={`bg-slate-900/65 backdrop-blur-md border-y border-r border-white/10 border-l-[5px] ${role.borderLeft} rounded-3xl overflow-hidden flex flex-col shadow-lg`}
                                    >
                                        {/* Role Card Header (กดชื่อการ์ดหรือปุ่มลูกศรเพื่อพับ/กางได้) */}
                                        <div className={`px-5 py-4 flex flex-wrap items-center justify-between gap-2 ${role.headerBg} ${isCollapsed ? 'border-b-0' : ''}`}>
                                            <button
                                                type="button"
                                                onClick={() => toggleRoleCollapse(role.id)}
                                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer hover:brightness-110"
                                                title={isCollapsed ? 'กดเพื่อกางการ์ด' : 'กดเพื่อพับการ์ด'}
                                            >
                                                <div className={`p-2 rounded-xl bg-black/40 ${role.color} shrink-0`}>
                                                    <Icon size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className={`text-sm font-black ${role.color} truncate`}>
                                                        {role.label} ({roleItems.length})
                                                    </h3>
                                                </div>
                                            </button>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {role.id === 'monk_chanting' && sessions.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={handleCopyMonksFromPrevious}
                                                        className="px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                                    >
                                                        <Copy size={12} /> ดึงจากคืนก่อน
                                                    </button>
                                                )}
                                                {roleItems.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRevealRoleGroup(role.id, !allRevealed)}
                                                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${allRevealed
                                                            ? 'bg-slate-800 text-slate-300 border-slate-700'
                                                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                                            }`}
                                                    >
                                                        {allRevealed ? 'ซ่อนทั้งหมด' : 'เปิดเผยทั้งหมด'}
                                                    </button>
                                                )}
                                                <Link
                                                    href={`/funeraleventdashboard/print-center?event_id=${encodeURIComponent(eventId)}&doc=${role.id}${activeSessionId ? `&session_id=${encodeURIComponent(activeSessionId)}` : ''}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1.5 rounded-lg bg-black/35 hover:bg-teal-600/40 text-cyan-300 border border-white/10 transition-colors"
                                                    title={`เปิดพิมพ์ A4: ${role.label}`}
                                                >
                                                    <Printer size={14} />
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => { resetRoleForm(); setActiveRoleModal(role.id); }}
                                                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
                                                >
                                                    <Plus size={14} /> เพิ่ม
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleRoleCollapse(role.id)}
                                                    className="p-1.5 rounded-lg bg-black/35 hover:bg-black/60 text-slate-300 hover:text-white border border-white/10 transition-colors"
                                                    title={isCollapsed ? 'กางการ์ด' : 'พับการ์ด'}
                                                >
                                                    {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                                                </button>
                                            </div>
                                        </div>

                                        {/* Role Items List (ซ่อนเมื่อพับการ์ด) */}
                                        {!isCollapsed && (
                                            <div className="p-4 space-y-2.5 flex-1">
                                                {roleItems.length === 0 ? (
                                                    <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-white/5 rounded-2xl">
                                                        ยังไม่ได้กำหนดรายชื่อในหมวดนี้
                                                    </div>
                                                ) : (
                                                    roleItems.map((item, idx) => {
                                                        const att = item.event_attendees;
                                                        const extra = item.extra_details || {};
                                                        const thumbUrl = getItemImageUrl(item);

                                                        return (
                                                            <div
                                                                key={item.id}
                                                                className={`p-3 rounded-2xl border-y border-r border-l-4 ${role.borderLeft} transition-all flex items-start justify-between gap-3 ${item.is_revealed
                                                                    ? 'bg-emerald-950/25 border-y-emerald-500/40 border-r-emerald-500/40'
                                                                    : 'bg-black/40 border-y-white/10 border-r-white/10 opacity-85'
                                                                    }`}
                                                            >
                                                                <div className="flex items-start gap-3 min-w-0">
                                                                    <span className="w-6 h-6 rounded-lg bg-white/5 text-cyan-400 font-mono text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                                                                        {idx + 1}
                                                                    </span>

                                                                    {/* Thumbnail รูปบุคคล/พวงหรีด */}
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
                                                                            className="w-11 h-12 rounded-lg overflow-hidden border border-white/20 hover:border-amber-400 transition-all hover:scale-105 shrink-0 bg-black block"
                                                                            title="แตะเพื่อขยายภาพใหญ่"
                                                                        >
                                                                            <img src={thumbUrl} alt={att?.fullname} className="w-full h-full object-cover" />
                                                                        </button>
                                                                    ) : (
                                                                        <div className="w-11 h-12 rounded-lg bg-black/50 border border-white/5 flex items-center justify-center text-slate-600 shrink-0">
                                                                            <ImageIcon size={16} />
                                                                        </div>
                                                                    )}

                                                                    <div className="min-w-0">
                                                                        {item.group_name && (
                                                                            <span className="inline-block text-[10px] font-black text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded mb-1">
                                                                                คณะ: {item.group_name}
                                                                            </span>
                                                                        )}
                                                                        <div className="text-sm font-bold text-white leading-snug">
                                                                            {att?.prefix}{att?.fullname}
                                                                        </div>
                                                                        {(att?.position || att?.organization) && (
                                                                            <div className="text-xs text-slate-300 mt-0.5">
                                                                                {att?.position} {att?.organization && <span className="text-cyan-400">• {att.organization}</span>}
                                                                            </div>
                                                                        )}
                                                                        {att?.bio_note && (
                                                                            <div className="text-[11px] text-amber-200/80 mt-0.5">
                                                                                เกียรติประวัติ/ความเกี่ยวข้อง: {att.bio_note}
                                                                            </div>
                                                                        )}

                                                                        {role.id === 'wreath_giver' && extra.wreath_style && (
                                                                            <div className="mt-1 text-[11px] text-rose-300 bg-rose-950/40 px-2 py-1 rounded-lg">
                                                                                💐 พวงหรีด: {extra.wreath_style}
                                                                            </div>
                                                                        )}
                                                                        {role.id === 'donation_recipient' && (
                                                                            <div className="mt-1.5 text-[11px] bg-teal-950/50 border border-teal-500/30 rounded-lg px-2.5 py-1.5 text-teal-200 space-y-0.5">
                                                                                {(extra.org_type || extra.affiliation || extra.district || extra.province) && (
                                                                                    <div className="text-cyan-300">
                                                                                        {[
                                                                                            extra.org_type,
                                                                                            extra.affiliation,
                                                                                            [extra.district ? `อ.${extra.district}` : '', extra.province ? `จ.${extra.province}` : ''].filter(Boolean).join(' '),
                                                                                        ].filter(Boolean).join(' • ')}
                                                                                    </div>
                                                                                )}
                                                                                {extra.cash_amount && <div>💰 เงินมอบทุน: <strong className="text-amber-300">{extra.cash_amount}</strong></div>}
                                                                                {extra.items && <div>📦 สิ่งของที่มอบ: <strong className="text-emerald-300">{extra.items}</strong></div>}
                                                                                {extra.source_note && <div className="text-slate-300/80">ที่มา: {extra.source_note}</div>}
                                                                            </div>
                                                                        )}
                                                                        {role.id === 'performance_group' && (
                                                                            <div className="mt-1.5 text-[11px] bg-purple-950/50 border border-purple-500/30 rounded-lg px-2.5 py-1.5 text-purple-200 space-y-0.5">
                                                                                {extra.performers && <div>💃 ผู้แสดง: {extra.performers}</div>}
                                                                                {extra.trainers && <div>🎓 ผู้ฝึกสอน: {extra.trainers}</div>}
                                                                                {extra.director && <div>🏫 ผู้อำนวยการฝึกสอน: {extra.director}</div>}
                                                                            </div>
                                                                        )}
                                                                        {item.note && (
                                                                            <div className="text-[11px] text-amber-300/80 italic mt-1">หมายเหตุ: {item.note}</div>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                <div className="flex flex-col items-end gap-2 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleToggleReveal(item)}
                                                                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 transition-all border ${item.is_revealed
                                                                            ? 'bg-[#00E676] text-black border-[#00E676] shadow-[0_0_12px_rgba(0,230,118,0.4)]'
                                                                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                                                                            }`}
                                                                    >
                                                                        {item.is_revealed ? <Eye size={13} /> : <EyeOff size={13} />}
                                                                        {item.is_revealed ? 'เปิดเผยแล้ว' : 'ซ่อนอยู่'}
                                                                    </button>
                                                                    <div className="flex items-center gap-1">

                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenEditModal(item)}
                                                                            className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-colors"
                                                                            title="แก้ไขข้อมูลแขก"
                                                                        >
                                                                            <Edit3 size={14} />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleDeleteAssignment(item.id)}
                                                                            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                                                            title="ลบออกจากรอบนี้"
                                                                        >
                                                                            <Trash2 size={14} />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </main>

            {/* ================= MODAL: สร้างรอบพิธีใหม่ ================= */}
            {showSessionModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-[#0f172a] border border-white/10 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                        <div className="flex justify-between items-center border-b border-white/10 pb-3">
                            <h3 className="font-black text-base text-white">เพิ่มรอบพิธี / วันจัดงาน</h3>
                            <button onClick={() => setShowSessionModal(false)} className="text-slate-400 hover:text-white"><X size={18} /></button>
                        </div>
                        <div className="space-y-3 text-xs">
                            <div>
                                <label className="text-slate-400 font-bold block mb-1">ประเภทพิธี</label>
                                <select
                                    value={newSessionType}
                                    onChange={(e) => {
                                        const val = e.target.value as any;
                                        setNewSessionType(val);
                                        if (val === 'watering') setNewSessionTitle('พิธีรดน้ำศพ');
                                        if (val === 'chanting') setNewSessionTitle(`พิธีสวดพระอภิธรรม คืนที่ ${sessions.length + 1}`);
                                        if (val === 'cremation') setNewSessionTitle('พิธีฌาปนกิจศพ');
                                    }}
                                    className="w-full bg-black border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none"
                                >
                                    <option value="watering">พิธีรดน้ำศพ</option>
                                    <option value="chanting">พิธีบำเพ็ญกุศล สวดพระอภิธรรม (ภาคค่ำ)</option>
                                    <option value="cremation">พิธีฌาปนกิจศพ / พระราชทานเพลิง</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-slate-400 font-bold block mb-1">ชื่อรอบพิธี</label>
                                <input type="text" value={newSessionTitle} onChange={e => setNewSessionTitle(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">วันที่</label>
                                    <input type="date" value={newSessionDate} onChange={e => setNewSessionDate(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none" />
                                </div>
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">เวลาเริ่ม</label>
                                    <input type="time" value={newSessionTime} onChange={e => setNewSessionTime(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none" />
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-2 pt-3 border-t border-white/10">
                            <button onClick={() => setShowSessionModal(false)} className="flex-1 py-2.5 bg-slate-800 rounded-xl text-xs font-bold">ยกเลิก</button>
                            <button onClick={handleCreateSession} disabled={isSaving} className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-black rounded-xl text-xs font-black">
                                {isSaving ? 'กำลังบันทึก...' : 'สร้างรอบพิธี'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= MODAL: เพิ่มรายชื่อในบทบาท (รองรับรูปภาพทุกกลุ่ม) ================= */}
            {activeRoleModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-[#0f172a] border border-cyan-500/30 rounded-3xl p-6 w-full max-w-lg space-y-4 shadow-2xl my-auto">
                        <div className="flex justify-between items-center border-b border-white/10 pb-3">
                            <h3 className="font-black text-base text-cyan-400 flex items-center gap-2">
                                <UserPlus size={18} />
                                {ROLE_DEFINITIONS.find(r => r.id === activeRoleModal)?.label}
                            </h3>
                            <button onClick={() => setActiveRoleModal(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
                        </div>

                        <div className="flex bg-black p-1 rounded-xl border border-white/10 text-xs font-bold">
                            <button onClick={() => setAssignMode('new')} className={`flex-1 py-2 rounded-lg transition-all ${assignMode === 'new' ? 'bg-cyan-600 text-white' : 'text-slate-400'}`}>
                                + เพิ่มรายชื่อใหม่
                            </button>
                            <button onClick={() => setAssignMode('existing')} className={`flex-1 py-2 rounded-lg transition-all ${assignMode === 'existing' ? 'bg-cyan-600 text-white' : 'text-slate-400'}`}>
                                เลือกจากคลังรายชื่อในงาน ({attendees.length})
                            </button>
                        </div>

                        <div className="space-y-3 text-xs max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
                            {/* กล่องอัปโหลดรูปภาพ (ใช้ได้ทุกกลุ่ม ทั้งรูปบุคคล หรือรูปพวงหรีด) */}
                            <div className="p-3 bg-black/40 border border-white/10 rounded-2xl flex items-center gap-4">
                                <div className="w-16 h-20 rounded-xl bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                                    {formImagePreview ? (
                                        <img src={formImagePreview} alt="Preview" className="w-full h-full object-cover" />
                                    ) : selectedExistingAttendee?.global_profiles?.profile_image_url ? (
                                        <img src={selectedExistingAttendee.global_profiles.profile_image_url} alt="Existing" className="w-full h-full object-cover" />
                                    ) : (
                                        <ImageIcon size={22} className="text-slate-600" />
                                    )}
                                </div>
                                <div className="flex-1 space-y-1.5">
                                    <div className="font-bold text-white">
                                        {activeRoleModal === 'wreath_giver' ? 'แนบภาพพวงหรีด / ภาพผู้วางหรีด' : 'แนบภาพบุคคล (แสดงบนหน้าจอพิธีกร)'}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg font-bold cursor-pointer flex items-center gap-1 border border-white/10">
                                            <Camera size={13} /> ถ่ายภาพ
                                            <input
                                                type="file"
                                                accept="image/*"
                                                capture="environment"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f) { setFormImageFile(f); setFormImagePreview(URL.createObjectURL(f)); }
                                                }}
                                            />
                                        </label>
                                        <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg font-bold cursor-pointer flex items-center gap-1 border border-white/10">
                                            <Upload size={13} /> เลือกรูป
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f) { setFormImageFile(f); setFormImagePreview(URL.createObjectURL(f)); }
                                                }}
                                            />
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {assignMode === 'existing' ? (
                                <div className="space-y-3">
                                    {/* ช่องค้นหา */}
                                    <div className="relative">
                                        <Search size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={existingSearchTerm}
                                            onChange={(e) => {
                                                setExistingSearchTerm(e.target.value);
                                                setExistingDisplayLimit(60);
                                            }}
                                            placeholder="ค้นหาชื่อ, คำนำหน้า, ตำแหน่ง, หน่วยงาน หรือเกียรติประวัติ..."
                                            className="w-full bg-black/70 border border-white/15 rounded-xl pl-9 pr-9 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                                        />
                                        {existingSearchTerm && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setExistingSearchTerm('');
                                                    setExistingDisplayLimit(60);
                                                }}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                                                title="ล้างคำค้นหา"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>

                                    {/* แถบตัวกรอง + เลือกทั้งหมด/ล้างที่เลือก */}
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1 bg-black/50 p-1 rounded-lg border border-white/10 text-[11px] font-bold">
                                            {[
                                                { id: 'all' as const, label: `ทั้งหมด (${attendees.length})` },
                                                {
                                                    id: 'unassigned' as const,
                                                    label: `ยังไม่เพิ่ม (${attendees.filter((a) => !assignedInActiveRoleSet.has(a.id)).length})`,
                                                },
                                                { id: 'selected' as const, label: `เลือกไว้ (${selectedAttendeeIds.length})` },
                                            ].map((tab) => (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setExistingFilterMode(tab.id);
                                                        setExistingDisplayLimit(60);
                                                    }}
                                                    className={`px-2.5 py-1 rounded-md transition-all ${existingFilterMode === tab.id
                                                        ? 'bg-cyan-600 text-white'
                                                        : 'text-slate-400 hover:text-white'
                                                        }`}
                                                >
                                                    {tab.label}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="flex items-center gap-1.5 text-[11px]">
                                            <button
                                                type="button"
                                                disabled={selectableFilteredIds.length === 0}
                                                onClick={handleToggleSelectAllFiltered}
                                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-cyan-300 border border-white/10 rounded-lg font-bold"
                                            >
                                                {allFilteredSelected
                                                    ? `ยกเลิกที่แสดง (${selectableFilteredIds.length})`
                                                    : `เลือกทั้งหมดตามคำค้น (${selectableFilteredIds.length})`}
                                            </button>
                                            {selectedAttendeeIds.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedAttendeeIds([])}
                                                    className="px-2 py-1 bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-500/30 rounded-lg font-bold"
                                                >
                                                    ล้างทั้งหมด
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* แจ้งจำนวนที่พบและที่เลือก */}
                                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                                        <span>
                                            พบ {filteredExistingAttendees.length} รายชื่อ
                                            {existingSearchTerm.trim() ? ` สำหรับ "${existingSearchTerm.trim()}"` : ''}
                                        </span>
                                        <span className="font-bold text-emerald-400">
                                            เลือกแล้ว {selectedAttendeeIds.length} ท่าน
                                        </span>
                                    </div>

                                    {/* รายการแบบ Checkbox เลื่อนได้ */}
                                    <div className="max-h-[300px] overflow-y-auto custom-scrollbar border border-white/10 rounded-xl bg-black/40 divide-y divide-white/5">
                                        {visibleExistingAttendees.length === 0 ? (
                                            <div className="py-10 text-center text-xs text-slate-500">
                                                ไม่พบรายชื่อที่ตรงกับเงื่อนไขการค้นหา
                                            </div>
                                        ) : (
                                            visibleExistingAttendees.map((a) => {
                                                const isAlreadyAssigned = assignedInActiveRoleSet.has(a.id);
                                                const selOrder = selectedOrderMap.get(a.id);
                                                const isChecked = !!selOrder;
                                                const thumbUrl = getAttendeeThumbUrl(a);

                                                return (
                                                    <label
                                                        key={a.id}
                                                        className={`flex items-start gap-3 p-2.5 transition-colors ${isAlreadyAssigned
                                                            ? 'opacity-45 cursor-not-allowed bg-black/30'
                                                            : isChecked
                                                                ? 'bg-cyan-950/45 hover:bg-cyan-950/60 cursor-pointer'
                                                                : 'hover:bg-white/5 cursor-pointer'
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            disabled={isAlreadyAssigned}
                                                            onChange={() => toggleSelectAttendee(a.id)}
                                                            className="mt-2.5 w-4 h-4 accent-cyan-400 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                                        />

                                                        {thumbUrl ? (
                                                            <img
                                                                src={thumbUrl}
                                                                alt={a.fullname}
                                                                className="w-10 h-11 rounded-md object-cover border border-white/15 shrink-0 bg-black"
                                                            />
                                                        ) : (
                                                            <div className="w-10 h-11 rounded-md bg-slate-900 border border-white/10 flex items-center justify-center text-slate-600 shrink-0">
                                                                <ImageIcon size={15} />
                                                            </div>
                                                        )}

                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <span className="text-xs font-bold text-white leading-snug">
                                                                    {a.prefix}{a.fullname}
                                                                </span>
                                                                {isChecked && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-cyan-500 text-black font-mono text-[10px] font-black">
                                                                        #{selOrder}
                                                                    </span>
                                                                )}
                                                                {isAlreadyAssigned && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                                                        เพิ่มแล้วในหมวดนี้
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {(a.position || a.organization) && (
                                                                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                                                                    {a.position}
                                                                    {a.position && a.organization ? ' • ' : ''}
                                                                    <span className="text-cyan-400/90">{a.organization}</span>
                                                                </div>
                                                            )}
                                                            {a.bio_note && (
                                                                <div className="text-[10px] text-amber-200/80 line-clamp-1 mt-0.5">
                                                                    {a.bio_note}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </label>
                                                );
                                            })
                                        )}

                                        {filteredExistingAttendees.length > existingDisplayLimit && (
                                            <div className="p-2.5 flex items-center justify-center gap-2 bg-black/50">
                                                <button
                                                    type="button"
                                                    onClick={() => setExistingDisplayLimit((prev) => prev + 60)}
                                                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg text-[11px] font-bold border border-white/10"
                                                >
                                                    แสดงเพิ่มอีก 60 รายชื่อ (เหลือ {filteredExistingAttendees.length - existingDisplayLimit})
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setExistingDisplayLimit(filteredExistingAttendees.length)}
                                                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-lg text-[11px] font-bold border border-white/10"
                                                >
                                                    แสดงทั้งหมด
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {activeRoleModal === 'co_host_group' && (
                                        <div>
                                            <label className="text-amber-400 font-bold block mb-1">
                                                ชื่อคณะเจ้าภาพร่วม (ใช้ร่วมกันกับรายชื่อที่เลือก)
                                            </label>
                                            <input
                                                type="text"
                                                value={formGroupName}
                                                onChange={(e) => setFormGroupName(e.target.value)}
                                                placeholder="ระบุชื่อคณะ"
                                                className="w-full bg-black border border-amber-500/40 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-400"
                                            />
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {activeRoleModal === 'co_host_group' && (
                                        <div>
                                            <label className="text-amber-400 font-bold block mb-1">ชื่อคณะเจ้าภาพร่วม</label>
                                            <input type="text" value={formGroupName} onChange={e => setFormGroupName(e.target.value)} placeholder="ระบุชื่อคณะ" className="w-full bg-black border border-amber-500/40 rounded-xl px-3 py-2 text-white outline-none" />
                                        </div>
                                    )}

                                    {activeRoleModal === 'performance_group' ? (
                                        <>
                                            <div>
                                                <label className="text-purple-400 font-bold block mb-1">ชื่อชุดการแสดง *</label>
                                                <input type="text" value={formActName} onChange={e => setFormActName(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                            </div>
                                            <div>
                                                <label className="text-slate-400 font-bold block mb-1">หน่วยงาน / โรงเรียน</label>
                                                <input type="text" value={formOrg} onChange={e => setFormOrg(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                            </div>
                                            <div>
                                                <label className="text-slate-400 font-bold block mb-1">รายชื่อผู้แสดง</label>
                                                <textarea rows={2} value={formPerformers} onChange={e => setFormPerformers(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-slate-400 font-bold block mb-1">ผู้ฝึกสอน</label>
                                                    <input type="text" value={formTrainers} onChange={e => setFormTrainers(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                                <div>
                                                    <label className="text-slate-400 font-bold block mb-1">ผู้อำนวยการฝึกสอน</label>
                                                    <input type="text" value={formDirector} onChange={e => setFormDirector(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                    <label className="text-slate-400 font-bold block mb-1">{activeRoleModal === 'monk_chanting' ? 'สมณศักดิ์' : 'คำนำหน้า'}</label>
                                                    <input type="text" value={formPrefix} onChange={e => setFormPrefix(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-slate-400 font-bold block mb-1">ชื่อ - นามสกุล *</label>
                                                    <input type="text" value={formFullname} onChange={e => setFormFullname(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="text-slate-400 font-bold block mb-1">ตำแหน่ง</label>
                                                    <input type="text" value={formPosition} onChange={e => setFormPosition(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                                <div>
                                                    <label className="text-slate-400 font-bold block mb-1">{activeRoleModal === 'monk_chanting' ? 'วัด' : 'หน่วยงาน'}</label>
                                                    <input type="text" value={formOrg} onChange={e => setFormOrg(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="text-slate-400 font-bold block mb-1">เกียรติประวัติ / ความเกี่ยวข้องกับเจ้าภาพ</label>
                                                <input type="text" value={formRelation} onChange={e => setFormRelation(e.target.value)} placeholder="เช่น อดีตผู้บังคับบัญชา, เพื่อนร่วมรุ่น" className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                                            </div>
                                        </>
                                    )}
                                </>
                            )}

                            {/* ฟิลด์เฉพาะ: พวงหรีด */}
                            {activeRoleModal === 'wreath_giver' && (
                                <div>
                                    <label className="text-rose-400 font-bold block mb-1">รายละเอียดพวงหรีด</label>
                                    <input type="text" value={formWreathStyle} onChange={e => setFormWreathStyle(e.target.value)} placeholder="เช่น พวงหรีดพัดลม, พวงหรีดดอกไม้สด, พวงหรีดผ้าห่ม" className="w-full bg-black border border-rose-500/40 rounded-xl px-3 py-2 text-white outline-none" />
                                </div>
                            )}

                            {/* ฟิลด์เฉพาะ: รับมอบบริจาค */}
                            {activeRoleModal === 'donation_recipient' && (
                                <div className="p-3.5 bg-teal-950/30 border border-teal-500/35 rounded-xl space-y-3">
                                    <div className="text-xs font-black text-teal-300">
                                        รายละเอียดหน่วยงานและรายการมอบทุน / สิ่งของ
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="text-slate-300 font-bold block mb-1">ประเภทหน่วยงาน</label>
                                            <select
                                                value={formOrgType}
                                                onChange={(e) => setFormOrgType(e.target.value)}
                                                className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-teal-400"
                                            >
                                                {ORG_TYPE_OPTIONS.map((t) => (
                                                    <option key={t} value={t}>{t}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-slate-300 font-bold block mb-1">สังกัด</label>
                                            <input
                                                type="text"
                                                value={formAffiliation}
                                                onChange={(e) => setFormAffiliation(e.target.value)}
                                                placeholder="เช่น สพป. / สพม. / อปท. / คณะสงฆ์"
                                                className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-teal-400"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="text-slate-300 font-bold block mb-1">อำเภอ</label>
                                            <input
                                                type="text"
                                                value={formDistrict}
                                                onChange={(e) => setFormDistrict(e.target.value)}
                                                placeholder="ระบุอำเภอ"
                                                className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-teal-400"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-slate-300 font-bold block mb-1">จังหวัด</label>
                                            <input
                                                type="text"
                                                value={formProvince}
                                                onChange={(e) => setFormProvince(e.target.value)}
                                                placeholder="ระบุจังหวัด"
                                                className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-teal-400"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="text-amber-300 font-bold block mb-1">จำนวนเงินมอบทุน (บาท)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={formCashAmount}
                                                onChange={(e) => setFormCashAmount(e.target.value)}
                                                placeholder="เช่น 10000"
                                                className="w-full bg-black border border-amber-500/40 rounded-lg px-2.5 py-2 text-amber-200 font-mono outline-none focus:border-amber-400"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-slate-300 font-bold block mb-1">ที่มา / หมายเหตุสิ่งของ</label>
                                            <input
                                                type="text"
                                                value={formSourceNote}
                                                onChange={(e) => setFormSourceNote(e.target.value)}
                                                placeholder="เช่น เงินเจ้าภาพ, พวงหรีดแขก"
                                                className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-white outline-none focus:border-teal-400"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2 pt-1 border-t border-white/10">
                                        <div className="flex items-center justify-between">
                                            <label className="text-emerald-300 font-bold">
                                                รายการสิ่งของที่มอบ (เพิ่มได้หลายรายการ)
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setFormDonatedItems((prev) => [...prev, { name: '', qty: '1', unit: 'ชิ้น' }])
                                                }
                                                className="px-2 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/45 text-emerald-200 border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1"
                                            >
                                                <Plus size={11} /> เพิ่มสิ่งของ
                                            </button>
                                        </div>

                                        {formDonatedItems.map((it, idx) => (
                                            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                                                <input
                                                    type="text"
                                                    value={it.name}
                                                    onChange={(e) =>
                                                        setFormDonatedItems((prev) =>
                                                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                                                        )
                                                    }
                                                    placeholder="เช่น พัดลม (จากพวงหรีด)"
                                                    className="col-span-6 bg-black border border-white/15 rounded-lg px-2 py-1.5 text-white outline-none focus:border-emerald-400"
                                                />
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="any"
                                                    value={it.qty}
                                                    onChange={(e) =>
                                                        setFormDonatedItems((prev) =>
                                                            prev.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row))
                                                        )
                                                    }
                                                    placeholder="จำนวน"
                                                    className="col-span-2 bg-black border border-white/15 rounded-lg px-1.5 py-1.5 text-center font-mono text-emerald-200 outline-none focus:border-emerald-400"
                                                />
                                                <input
                                                    type="text"
                                                    value={it.unit}
                                                    onChange={(e) =>
                                                        setFormDonatedItems((prev) =>
                                                            prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                                                        )
                                                    }
                                                    placeholder="หน่วย"
                                                    className="col-span-3 bg-black border border-white/15 rounded-lg px-2 py-1.5 text-white outline-none focus:border-emerald-400"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setFormDonatedItems((prev) =>
                                                            prev.length > 1
                                                                ? prev.filter((_, i) => i !== idx)
                                                                : [{ name: '', qty: '1', unit: 'ตัว' }]
                                                        )
                                                    }
                                                    className="col-span-1 flex justify-center text-slate-400 hover:text-red-400 p-1"
                                                    title="ลบแถว"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="text-slate-400 font-bold block mb-1">หมายเหตุเพิ่มเติมสำหรับพิธีกร</label>
                                <input type="text" value={formNote} onChange={e => setFormNote(e.target.value)} className="w-full bg-black border border-white/15 rounded-xl px-3 py-2 text-white outline-none" />
                            </div>
                        </div>

                        <div className="flex gap-2 pt-3 border-t border-white/10">
                            <button onClick={() => setActiveRoleModal(null)} className="flex-1 py-2.5 bg-slate-800 rounded-xl text-xs font-bold">ยกเลิก</button>
                            <button onClick={handleSaveAssignment} disabled={isSaving} className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5">
                                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                บันทึก (สถานะซ่อนไว้ก่อน)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal นำเข้ารายชื่อจากสมุดพกส่วนตัวและงานเดิม */}
            <ImportAttendeesModal
                isOpen={showImportModal}
                onClose={() => setShowImportModal(false)}
                currentEventId={eventId}
                existingNames={attendees.map(a => a.fullname)}
                onSuccess={fetchAllData}
            />
            {/* ================= POPUP ขยายรูปภาพใหญ่แบบลอยตัว ================= */}
            {enlargedPhoto && (
                <div
                    className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setEnlargedPhoto(null)}
                >
                    <div
                        className="relative max-w-2xl w-full bg-[#0b1430] border-2 border-amber-400/50 rounded-2xl overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.9)]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setEnlargedPhoto(null)}
                            className="absolute top-4 right-4 z-10 p-2.5 bg-black/70 hover:bg-red-600 text-white rounded-full border border-white/20 transition-colors"
                        >
                            <X size={22} />
                        </button>
                        <div className="bg-black flex items-center justify-center max-h-[65vh] overflow-hidden">
                            <img src={enlargedPhoto.url} alt={enlargedPhoto.title} className="w-full max-h-[65vh] object-contain" />
                        </div>
                        <div className="p-5 bg-gradient-to-t from-[#060d20] to-[#0b1430] border-t border-white/10 text-center space-y-1">
                            <h3 className="text-xl md:text-2xl font-black text-amber-400">{enlargedPhoto.title}</h3>
                            {enlargedPhoto.subtitle && <p className="text-sm font-bold text-cyan-300">{enlargedPhoto.subtitle}</p>}
                            {enlargedPhoto.bio && <p className="text-xs text-slate-300 pt-2 max-w-xl mx-auto leading-relaxed">{enlargedPhoto.bio}</p>}
                        </div>
                    </div>
                </div>
            )}
            {showCardUploadModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-[#0f172a] border border-amber-500/30 rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl">
                        <div className="flex justify-between items-center border-b border-white/10 pb-3">
                            <h3 className="font-black text-base text-amber-400 flex items-center gap-2">
                                <ImageIcon size={18} /> อัปโหลดภาพการ์ดเชิญจริง (หน้าปก & ด้านใน)
                            </h3>
                            <button onClick={() => setShowCardUploadModal(false)} className="text-slate-400 hover:text-white">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            {/* 1. ด้านหน้าปกการ์ด */}
                            <div className="p-3 bg-black/40 border border-white/10 rounded-xl flex flex-col items-center gap-3">
                                <span className="font-bold text-slate-200">1. ด้านหน้าปกการ์ด</span>
                                <div className="w-28 h-36 rounded-lg bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center">
                                    {cardFrontFile ? (
                                        <img src={URL.createObjectURL(cardFrontFile)} alt="Front" className="w-full h-full object-cover" />
                                    ) : eventData?.meta_data?.card_front_url ? (
                                        <img src={eventData.meta_data.card_front_url} alt="Front" className="w-full h-full object-cover" />
                                    ) : (
                                        <ImageIcon size={24} className="text-slate-600" />
                                    )}
                                </div>
                                <label className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg font-bold text-center cursor-pointer border border-white/10">
                                    เลือกรูปหน้าปก
                                    <input type="file" accept="image/*" className="hidden" onChange={e => setCardFrontFile(e.target.files?.[0] || null)} />
                                </label>
                            </div>

                            {/* 2. ด้านในการ์ด */}
                            <div className="p-3 bg-black/40 border border-white/10 rounded-xl flex flex-col items-center gap-3">
                                <span className="font-bold text-slate-200">2. ด้านในการ์ด</span>
                                <div className="w-28 h-36 rounded-lg bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center">
                                    {cardInsideFile ? (
                                        <img src={URL.createObjectURL(cardInsideFile)} alt="Inside" className="w-full h-full object-cover" />
                                    ) : eventData?.meta_data?.card_inside_url ? (
                                        <img src={eventData.meta_data.card_inside_url} alt="Inside" className="w-full h-full object-cover" />
                                    ) : (
                                        <ImageIcon size={24} className="text-slate-600" />
                                    )}
                                </div>
                                <label className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg font-bold text-center cursor-pointer border border-white/10">
                                    เลือกรูปด้านใน
                                    <input type="file" accept="image/*" className="hidden" onChange={e => setCardInsideFile(e.target.files?.[0] || null)} />
                                </label>
                            </div>
                        </div>

                        <div className="flex gap-2 pt-3 border-t border-white/10">
                            <button onClick={() => setShowCardUploadModal(false)} className="flex-1 py-2.5 bg-slate-800 rounded-xl text-xs font-bold">ยกเลิก</button>
                            <button
                                onClick={handleSaveCardImages}
                                disabled={isSavingCardImages || (!cardFrontFile && !cardInsideFile)}
                                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
                            >
                                {isSavingCardImages ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                บันทึกภาพการ์ด
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* ================= MODAL: ลิงก์ที่ตั้งสถานที่จัดงาน ================= */}
            {showVenueModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setShowVenueModal(false)}
                >
                    <div
                        className="bg-[#0f172a] border border-teal-500/40 rounded-xl p-6 w-full max-w-lg space-y-4 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center border-b border-white/10 pb-3">
                            <h3 className="font-black text-base text-teal-300 flex items-center gap-2">
                                <MapPin size={18} /> ลิงก์ที่ตั้งสถานที่จัดงาน (Google Maps)
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowVenueModal(false)}
                                className="text-slate-400 hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="space-y-4 text-xs">
                            {/* 1. สถานที่บำเพ็ญกุศล */}
                            <div className="p-3.5 bg-black/45 border border-teal-500/25 rounded-lg space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-black text-teal-300">
                                        1. สถานที่บำเพ็ญกุศล (รดน้ำ / สวดพระอภิธรรม)
                                    </span>
                                    {meritVenueUrl.trim() && (
                                        <button
                                            type="button"
                                            onClick={() => setMeritVenueUrl('')}
                                            className="text-[11px] text-slate-400 hover:text-red-300 font-bold"
                                        >
                                            ล้างลิงก์
                                        </button>
                                    )}
                                </div>
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">
                                        ชื่อสถานที่ (ไม่บังคับ)
                                    </label>
                                    <input
                                        type="text"
                                        value={meritVenueName}
                                        onChange={(e) => setMeritVenueName(e.target.value)}
                                        placeholder="เช่น ศาลา 1 วัด... หรือ บ้านเจ้าภาพ"
                                        className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-white outline-none focus:border-teal-400"
                                    />
                                </div>
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">
                                        URL แผนที่สถานที่บำเพ็ญกุศล
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="url"
                                            value={meritVenueUrl}
                                            onChange={(e) => setMeritVenueUrl(e.target.value)}
                                            placeholder="https://maps.app.goo.gl/..."
                                            className="flex-1 bg-black border border-white/15 rounded-lg px-3 py-2 text-white outline-none focus:border-teal-400"
                                        />
                                        <button
                                            type="button"
                                            disabled={!meritVenueUrl.trim()}
                                            onClick={() => handlePreviewVenueUrl(meritVenueUrl)}
                                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-teal-300 border border-white/15 rounded-lg font-bold shrink-0 flex items-center gap-1"
                                            title="ทดสอบเปิดแผนที่"
                                        >
                                            <ExternalLink size={13} /> เปิดดู
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* 2. สถานที่พิธีฌาปนกิจ */}
                            <div className="p-3.5 bg-black/45 border border-amber-500/25 rounded-lg space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-black text-amber-300">
                                        2. สถานที่พิธีฌาปนกิจ (เมรุ / สุสาน)
                                    </span>
                                    <div className="flex items-center gap-2">
                                        {meritVenueUrl.trim() && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCremationVenueUrl(meritVenueUrl);
                                                    if (!cremationVenueName.trim() && meritVenueName.trim()) {
                                                        setCremationVenueName(meritVenueName);
                                                    }
                                                }}
                                                className="text-[11px] text-cyan-300 hover:text-cyan-200 font-bold flex items-center gap-1"
                                            >
                                                <Copy size={11} /> ใช้ลิงก์เดียวกับข้อ 1
                                            </button>
                                        )}
                                        {cremationVenueUrl.trim() && (
                                            <button
                                                type="button"
                                                onClick={() => setCremationVenueUrl('')}
                                                className="text-[11px] text-slate-400 hover:text-red-300 font-bold"
                                            >
                                                ล้างลิงก์
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">
                                        ชื่อสถานที่ (ไม่บังคับ)
                                    </label>
                                    <input
                                        type="text"
                                        value={cremationVenueName}
                                        onChange={(e) => setCremationVenueName(e.target.value)}
                                        placeholder="เช่น เมรุวัด..."
                                        className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-white outline-none focus:border-amber-400"
                                    />
                                </div>
                                <div>
                                    <label className="text-slate-400 font-bold block mb-1">
                                        URL แผนที่สถานที่พิธีฌาปนกิจ
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="url"
                                            value={cremationVenueUrl}
                                            onChange={(e) => setCremationVenueUrl(e.target.value)}
                                            placeholder="https://maps.app.goo.gl/..."
                                            className="flex-1 bg-black border border-white/15 rounded-lg px-3 py-2 text-white outline-none focus:border-amber-400"
                                        />
                                        <button
                                            type="button"
                                            disabled={!cremationVenueUrl.trim()}
                                            onClick={() => handlePreviewVenueUrl(cremationVenueUrl)}
                                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-amber-300 border border-white/15 rounded-lg font-bold shrink-0 flex items-center gap-1"
                                            title="ทดสอบเปิดแผนที่"
                                        >
                                            <ExternalLink size={13} /> เปิดดู
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-2 pt-3 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setShowVenueModal(false)}
                                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-bold"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveVenueUrls}
                                disabled={isSavingVenues}
                                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white rounded-lg text-xs font-black flex items-center justify-center gap-1.5"
                            >
                                {isSavingVenues ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                บันทึกที่ตั้งสถานที่
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function FuneralRolesPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[#020617] flex items-center justify-center text-amber-400 font-bold">กำลังโหลดระบบจัดการบทบาทงานศพ...</div>}>
            <RouteGuard allowedRoles={['admin', 'mc']}>
                <FuneralRolesContent />
            </RouteGuard>
        </Suspense>
    );
}