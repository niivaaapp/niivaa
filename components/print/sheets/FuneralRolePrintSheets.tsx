'use client';

import React from 'react';
import { buildPangsukulSets, type PairingConfig } from '@/lib/pangsukulPairing';
import type { PrintEventSummary } from './EmbeddedDocumentSheets';

export interface PrintSession {
    id: string;
    event_id: string;
    ceremony_type: 'watering' | 'chanting' | 'cremation' | 'merit_making' | string;
    day_number?: number;
    title: string;
    session_date: string;
    start_time: string;
}

export interface PrintAssignment {
    id: string;
    event_id: string;
    session_id: string;
    attendee_id?: string;
    role_type: string;
    group_name?: string | null;
    sequence_order: number;
    is_revealed: boolean;
    is_completed: boolean;
    note?: string | null;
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
        [key: string]: any;
    } | null;
    event_attendees?: {
        prefix?: string;
        fullname?: string;
        position?: string;
        organization?: string;
        bio_note?: string;
        gift_image_url?: string;
        global_profiles?: {
            profile_image_url?: string;
        } | null;
    } | null;
}

export type ThumbSize = 'sm' | 'md' | 'lg';
export type WreathLayout = 'table' | 'grid2' | 'grid3';

const THUMB_DIM: Record<ThumbSize, string> = {
    sm: 'w-12 h-14',
    md: 'w-16 h-20',
    lg: 'w-24 h-28',
};

const formatThaiDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function SheetHeader({
    badge,
    badgeColor = '#0a1128',
    title,
    eventData,
    countText,
    subtitle,
    inkSaver = false,
}: {
    badge: string;
    badgeColor?: string;
    title: string;
    eventData: PrintEventSummary | null;
    countText?: string;
    subtitle?: string;
    inkSaver?: boolean;
}) {
    const accent = inkSaver ? '#0f172a' : badgeColor;
    return (
        <header className="pb-3 mb-4 flex items-start justify-between gap-4" style={{ borderBottom: `2.5px solid ${accent}` }}>
            <div className="space-y-1 min-w-0">
                <div
                    className="inline-block px-2.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-wider uppercase text-white"
                    style={{ backgroundColor: accent }}
                >
                    {badge}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">{title}</h2>
                <p className="text-[11px] text-slate-600">
                    {eventData?.title || ''}
                    {eventData?.meta_data?.deceased_name ? ` • อุทิศแด่ ${eventData.meta_data.deceased_name}` : ''}
                </p>
                {subtitle && <p className="text-[10.5px] font-bold text-slate-700">{subtitle}</p>}
            </div>
            <div className="text-right shrink-0 space-y-0.5">
                {countText && (
                    <div
                        className="text-[11px] font-black px-2.5 py-0.5 rounded-lg border"
                        style={{ color: accent, borderColor: `${accent}55` }}
                    >
                        {countText}
                    </div>
                )}
                <div className="text-[9.5px] text-slate-500">
                    พิมพ์ {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
            </div>
        </header>
    );
}

// --------------------------------------------------------
// ใบปะหน้าสารบัญกรณีพิมพ์รวมหลายเอกสาร (Batch Packet)
// --------------------------------------------------------
export function PacketCoverSheet({
    eventData,
    items,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    items: { index: number; label: string; category: string; countText: string }[];
    customHeading?: string;
}) {
    return (
        <div className="min-h-[240mm] flex flex-col justify-between py-6 px-2">
            <div className="space-y-8">
                <div className="rounded-2xl bg-[#0a1128] text-white p-8 space-y-3 border-l-[8px] border-teal-400">
                    <div className="text-[10px] font-bold tracking-[0.22em] text-cyan-300 uppercase">
                        NiiVaa SmartEvent • Print Command Packet
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black leading-tight">
                        {customHeading?.trim() || 'ชุดเอกสารประกอบพิธีการ (A4)'}
                    </h1>
                    <div className="text-base font-bold text-amber-300">
                        {eventData?.title || 'งานบำเพ็ญกุศลและพิธีฌาปนกิจ'}
                    </div>
                    {eventData?.meta_data?.deceased_name && (
                        <div className="text-sm text-slate-200">อุทิศแด่: {eventData.meta_data.deceased_name}</div>
                    )}
                    <div className="pt-2 text-xs text-slate-300">
                        {[eventData?.location_hotel || eventData?.meta_data?.merit_venue_name, eventData?.location_province ? `จ.${eventData.location_province}` : '']
                            .filter(Boolean)
                            .join(' ')}
                    </div>
                </div>

                <div className="space-y-3">
                    <h2 className="text-sm font-black text-[#0a1128] uppercase tracking-wider border-b-2 border-[#0a1128] pb-1.5">
                        สารบัญเอกสารในชุดนี้ ({items.length} รายการ)
                    </h2>
                    <table className="w-full border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-100 text-slate-800">
                                <th className="py-2.5 px-3 border border-slate-300 text-center w-14">ลำดับ</th>
                                <th className="py-2.5 px-3 border border-slate-300 text-left">รายการเอกสาร</th>
                                <th className="py-2.5 px-3 border border-slate-300 text-center w-28">หมวดหมู่</th>
                                <th className="py-2.5 px-3 border border-slate-300 text-right w-32">ปริมาณข้อมูล</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((it) => (
                                <tr key={it.index}>
                                    <td className="py-2.5 px-3 border border-slate-300 text-center font-mono font-black text-[#0a1128]">
                                        {String(it.index).padStart(2, '0')}
                                    </td>
                                    <td className="py-2.5 px-3 border border-slate-300 font-bold text-slate-900">{it.label}</td>
                                    <td className="py-2.5 px-3 border border-slate-300 text-center text-slate-600">{it.category}</td>
                                    <td className="py-2.5 px-3 border border-slate-300 text-right font-mono font-bold text-teal-800">
                                        {it.countText}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="border-t border-slate-200 pt-4 flex items-center justify-between text-[11px] text-slate-500">
                <span>ชุดเอกสารสร้างจากศูนย์การพิมพ์กลาง NiiVaa SmartEvent</span>
                <span>
                    วันที่จัดพิมพ์:{' '}
                    {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
            </div>
        </div>
    );
}

// Helper: แยกข้อมูลตาม session_id ตามลำดับวันเวลา
function groupBySession(
    assignments: PrintAssignment[],
    sessions: PrintSession[]
): { session: PrintSession | null; items: PrintAssignment[] }[] {
    const sessionOrder = new Map(sessions.map((s, idx) => [s.id, idx]));
    const map = new Map<string, PrintAssignment[]>();
    for (const a of assignments) {
        const k = a.session_id || 'none';
        if (!map.has(k)) map.set(k, []);
        map.get(k)!.push(a);
    }
    return Array.from(map.entries())
        .sort(([ka], [kb]) => (sessionOrder.get(ka) ?? 999) - (sessionOrder.get(kb) ?? 999))
        .map(([key, items]) => ({
            session: sessions.find((s) => s.id === key) || null,
            items: items.sort(
                (a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id)
            ),
        }));
}

// --------------------------------------------------------
// 1. คณะเจ้าภาพร่วมสวดพระอภิธรรม (แยกตามวันและคณะ)
// --------------------------------------------------------
export function CoHostPrintSheet({
    eventData,
    sessions,
    assignments,
    fontSizePx,
    showNotes,
    showCheckboxes,
    inkSaver,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    sessions: PrintSession[];
    assignments: PrintAssignment[];
    fontSizePx: number;
    showNotes: boolean;
    showCheckboxes: boolean;
    inkSaver: boolean;
    customHeading?: string;
}) {
    const grouped = groupBySession(
        assignments.filter((a) => a.role_type === 'co_host_group'),
        sessions
    );
    const totalCount = grouped.reduce((s, g) => s + g.items.length, 0);

    return (
        <div>
            <SheetHeader
                badge="คณะเจ้าภาพร่วม"
                badgeColor="#0f766e"
                title={customHeading?.trim() || 'รายชื่อแขกและคณะบุคคลร่วมเป็นเจ้าภาพสวดพระอภิธรรม'}
                eventData={eventData}
                countText={`รวม ${totalCount} รายการ`}
                inkSaver={inkSaver}
            />

            {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    ไม่พบรายชื่อคณะเจ้าภาพร่วมสวดพระอภิธรรมในตัวกรองที่เลือก
                </div>
            ) : (
                <div className="space-y-5">
                    {grouped.map(({ session, items }) => {
                        // จัดกลุ่มย่อยตามชื่อคณะ (group_name)
                        const byCommittee = new Map<string, PrintAssignment[]>();
                        for (const it of items) {
                            const gName = it.group_name?.trim() || 'ไม่ระบุชื่อคณะ';
                            if (!byCommittee.has(gName)) byCommittee.set(gName, []);
                            byCommittee.get(gName)!.push(it);
                        }

                        return (
                            <section key={session?.id || 'none'} className="space-y-2 break-inside-avoid-page">
                                <div
                                    className="px-3 py-1.5 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs font-black"
                                    style={{
                                        backgroundColor: inkSaver ? '#f1f5f9' : '#0a1128',
                                        color: inkSaver ? '#0f172a' : '#f8fafc',
                                    }}
                                >
                                    <span>
                                        {session ? `${session.title} • ${formatThaiDate(session.session_date)} (${session.start_time} น.)` : 'ไม่ระบุรอบพิธี'}
                                    </span>
                                    <span className={inkSaver ? 'text-slate-700' : 'text-cyan-300'}>
                                        {items.length} รายชื่อ ({byCommittee.size} คณะ)
                                    </span>
                                </div>

                                <table className="w-full border-collapse" style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}>
                                    <thead>
                                        <tr className="bg-slate-100 text-slate-800">
                                            <th className="py-1.5 px-2 border border-slate-300 text-center w-10">ที่</th>
                                            <th className="py-1.5 px-2.5 border border-slate-300 text-left w-44">คณะ / หน่วยงาน</th>
                                            <th className="py-1.5 px-2.5 border border-slate-300 text-left">ชื่อ-นามสกุล / ตำแหน่ง</th>
                                            {showNotes && <th className="py-1.5 px-2 border border-slate-300 text-left w-36">หมายเหตุ</th>}
                                            {showCheckboxes && <th className="py-1.5 px-1.5 border border-slate-300 text-center w-14">มาถึง</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item, idx) => {
                                            const att = item.event_attendees;
                                            return (
                                                <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                                                    <td className="py-1.5 px-2 border border-slate-300 text-center font-mono font-bold align-top">
                                                        {idx + 1}
                                                    </td>
                                                    <td className="py-1.5 px-2.5 border border-slate-300 align-top font-bold text-slate-900">
                                                        {item.group_name?.trim() || att?.organization || '-'}
                                                    </td>
                                                    <td className="py-1.5 px-2.5 border border-slate-300 align-top">
                                                        <div className="font-bold text-slate-900">
                                                            {att?.prefix}{att?.fullname}
                                                        </div>
                                                        {(att?.position || att?.organization) && (
                                                            <div className="text-[0.88em] text-slate-600">
                                                                {[att?.position, item.group_name ? att?.organization : ''].filter(Boolean).join(' • ')}
                                                            </div>
                                                        )}
                                                    </td>
                                                    {showNotes && (
                                                        <td className="py-1.5 px-2 border border-slate-300 align-top text-[0.88em] text-slate-600">
                                                            {item.note || '-'}
                                                        </td>
                                                    )}
                                                    {showCheckboxes && (
                                                        <td className="py-1.5 px-1.5 border border-slate-300 text-center align-middle">
                                                            <span className="inline-block w-4 h-4 border-2 border-slate-500 rounded-sm" />
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// --------------------------------------------------------
// 2. รายชื่อพระสงฆ์ (สวดพระอภิธรรม / พิจารณาผ้าบังสุกุล)
// --------------------------------------------------------
export function MonksPrintSheet({
    eventData,
    sessions,
    assignments,
    fontSizePx,
    showImages,
    showNotes,
    showCheckboxes,
    thumbSize,
    inkSaver,
    resolveImage,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    sessions: PrintSession[];
    assignments: PrintAssignment[];
    fontSizePx: number;
    showImages: boolean;
    showNotes: boolean;
    showCheckboxes: boolean;
    thumbSize: ThumbSize;
    inkSaver: boolean;
    resolveImage: (a: PrintAssignment) => string | null;
    customHeading?: string;
}) {
    const grouped = groupBySession(
        assignments.filter((a) => a.role_type === 'monk_chanting'),
        sessions
    );
    const totalCount = grouped.reduce((s, g) => s + g.items.length, 0);

    return (
        <div>
            <SheetHeader
                badge="รายชื่อพระสงฆ์"
                badgeColor="#b45309"
                title={customHeading?.trim() || 'รายชื่อพระสงฆ์ (สวดพระอภิธรรม / พิจารณาผ้าบังสุกุล)'}
                eventData={eventData}
                countText={`รวม ${totalCount} รูป`}
                inkSaver={inkSaver}
            />

            {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    ไม่พบรายชื่อพระสงฆ์ในตัวกรองที่เลือก
                </div>
            ) : (
                <div className="space-y-5">
                    {grouped.map(({ session, items }) => (
                        <section key={session?.id || 'none'} className="space-y-2">
                            <div
                                className="px-3 py-1.5 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs font-black"
                                style={{
                                    backgroundColor: inkSaver ? '#f1f5f9' : '#78350f',
                                    color: inkSaver ? '#0f172a' : '#fef3c7',
                                }}
                            >
                                <span>
                                    {session ? `${session.title} • ${formatThaiDate(session.session_date)} (${session.start_time} น.)` : 'ไม่ระบุรอบพิธี'}
                                </span>
                                <span>{items.length} รูป</span>
                            </div>

                            <table className="w-full border-collapse" style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}>
                                <thead>
                                    <tr className="bg-amber-50/70 text-slate-900">
                                        <th className="py-1.5 px-2 border border-slate-300 text-center w-10">ที่</th>
                                        {showImages && <th className="py-1.5 px-2 border border-slate-300 text-center w-16">รูป</th>}
                                        <th className="py-1.5 px-2.5 border border-slate-300 text-left">สมณศักดิ์ / ชื่อ-ฉายา</th>
                                        <th className="py-1.5 px-2.5 border border-slate-300 text-left w-40">ตำแหน่ง / วัด</th>
                                        {showNotes && <th className="py-1.5 px-2 border border-slate-300 text-left w-28">หมายเหตุ</th>}
                                        {showCheckboxes && <th className="py-1.5 px-1.5 border border-slate-300 text-center w-16">ถวายปัจจัย</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((item, idx) => {
                                        const att = item.event_attendees;
                                        const img = showImages ? resolveImage(item) : null;
                                        return (
                                            <tr key={item.id} className="break-inside-avoid">
                                                <td className="py-2 px-2 border border-slate-300 text-center font-mono font-bold align-middle">
                                                    {idx + 1}
                                                </td>
                                                {showImages && (
                                                    <td className="py-1.5 px-1.5 border border-slate-300 text-center align-middle">
                                                        {img ? (
                                                            <img
                                                                src={img}
                                                                alt={att?.fullname || 'พระสงฆ์'}
                                                                loading="eager"
                                                                decoding="sync"
                                                                className={`${THUMB_DIM[thumbSize]} object-cover rounded mx-auto border border-slate-300`}
                                                            />
                                                        ) : (
                                                            <div className={`${THUMB_DIM[thumbSize]} bg-slate-100 border border-dashed border-slate-300 rounded mx-auto flex items-center justify-center text-[9px] text-slate-400`}>
                                                                ไม่มีรูป
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                                <td className="py-2 px-2.5 border border-slate-300 align-middle">
                                                    <div className="font-bold text-slate-900">
                                                        {att?.prefix}{att?.fullname}
                                                    </div>
                                                    {att?.bio_note && (
                                                        <div className="text-[0.86em] text-slate-600 mt-0.5">{att.bio_note}</div>
                                                    )}
                                                </td>
                                                <td className="py-2 px-2.5 border border-slate-300 align-middle text-[0.92em] text-slate-700">
                                                    <div>{att?.position || '-'}</div>
                                                    {att?.organization && <div className="font-semibold text-slate-900">{att.organization}</div>}
                                                </td>
                                                {showNotes && (
                                                    <td className="py-2 px-2 border border-slate-300 align-middle text-[0.88em] text-slate-600">
                                                        {item.note || '-'}
                                                    </td>
                                                )}
                                                {showCheckboxes && (
                                                    <td className="py-2 px-1.5 border border-slate-300 text-center align-middle">
                                                        <span className="inline-block w-4 h-4 border-2 border-slate-500 rounded-sm" />
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}

// --------------------------------------------------------
// 3. ทะเบียนแขกที่วางพวงหรีด พร้อมภาพ Thumbnail (ตาราง / การ์ด Grid)
// --------------------------------------------------------
export function WreathsPrintSheet({
    eventData,
    assignments,
    fontSizePx,
    layout,
    thumbSize,
    showImages,
    showNotes,
    showCheckboxes,
    inkSaver,
    resolveImage,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    assignments: PrintAssignment[];
    fontSizePx: number;
    layout: WreathLayout;
    thumbSize: ThumbSize;
    showImages: boolean;
    showNotes: boolean;
    showCheckboxes: boolean;
    inkSaver: boolean;
    resolveImage: (a: PrintAssignment) => string | null;
    customHeading?: string;
}) {
    const items = assignments
        .filter((a) => a.role_type === 'wreath_giver')
        .sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id));

    return (
        <div>
            <SheetHeader
                badge="ทะเบียนพวงหรีดเคารพศพ"
                badgeColor="#0369a1"
                title={customHeading?.trim() || 'รายชื่อแขกผู้มีเกียรติที่วางพวงหรีดเคารพศพ'}
                eventData={eventData}
                countText={`รวม ${items.length} พวง`}
                inkSaver={inkSaver}
            />

            {items.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    ไม่พบรายชื่อแขกที่วางพวงหรีดในตัวกรองที่เลือก
                </div>
            ) : layout === 'table' ? (
                <table className="w-full border-collapse" style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}>
                    <thead>
                        <tr className="bg-[#0a1128] text-white">
                            <th className="py-2 px-1.5 border border-[#0a1128] text-center w-9">ที่</th>
                            {showImages && <th className="py-2 px-2 border border-[#0a1128] text-center w-24">ภาพพวงหรีด</th>}
                            <th className="py-2 px-2.5 border border-[#0a1128] text-left">ผู้มอบ / ตำแหน่ง / หน่วยงาน</th>
                            <th className="py-2 px-2 border border-[#0a1128] text-left w-36">ประเภทพวงหรีด</th>
                            {showNotes && <th className="py-2 px-2 border border-[#0a1128] text-left w-28">หมายเหตุ</th>}
                            {showCheckboxes && <th className="py-2 px-1.5 border border-[#0a1128] text-center w-14">ส่งต่อ</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item, idx) => {
                            const att = item.event_attendees;
                            const img = showImages ? resolveImage(item) : null;
                            return (
                                <tr key={item.id} className={`break-inside-avoid ${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                                    <td className="py-2 px-1.5 border border-slate-300 text-center font-mono font-bold align-middle">
                                        {idx + 1}
                                    </td>
                                    {showImages && (
                                        <td className="py-1.5 px-1.5 border border-slate-300 text-center align-middle">
                                            {img ? (
                                                <img
                                                    src={img}
                                                    alt={att?.fullname || 'พวงหรีด'}
                                                    loading="eager"
                                                    decoding="sync"
                                                    className={`${THUMB_DIM[thumbSize]} object-cover rounded-md mx-auto border border-slate-300 bg-white`}
                                                />
                                            ) : (
                                                <div className={`${THUMB_DIM[thumbSize]} rounded-md mx-auto border border-dashed border-slate-300 bg-slate-100 flex items-center justify-center text-[9px] text-slate-400`}>
                                                    ไม่มีภาพ
                                                </div>
                                            )}
                                        </td>
                                    )}
                                    <td className="py-2 px-2.5 border border-slate-300 align-middle">
                                        <div className="font-bold text-slate-900">
                                            {att?.prefix}{att?.fullname}
                                        </div>
                                        {(att?.position || att?.organization) && (
                                            <div className="text-[0.88em] text-slate-600 mt-0.5">
                                                {[att?.position, att?.organization].filter(Boolean).join(' • ')}
                                            </div>
                                        )}
                                    </td>
                                    <td className="py-2 px-2 border border-slate-300 align-middle text-[0.9em] text-slate-800">
                                        {item.extra_details?.wreath_style || '-'}
                                    </td>
                                    {showNotes && (
                                        <td className="py-2 px-2 border border-slate-300 align-middle text-[0.86em] text-slate-600">
                                            {item.note || '-'}
                                        </td>
                                    )}
                                    {showCheckboxes && (
                                        <td className="py-2 px-1.5 border border-slate-300 text-center align-middle">
                                            <span className="inline-block w-4 h-4 border-2 border-slate-500 rounded-sm" />
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : (
                <div className={`grid gap-3 ${layout === 'grid3' ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {items.map((item, idx) => {
                        const att = item.event_attendees;
                        const img = showImages ? resolveImage(item) : null;
                        return (
                            <div
                                key={item.id}
                                className="rounded-xl border border-slate-300 overflow-hidden bg-white break-inside-avoid flex flex-col"
                            >
                                {showImages && (
                                    <div className="bg-slate-100 h-44 flex items-center justify-center overflow-hidden relative border-b border-slate-200">
                                        {img ? (
                                            <img
                                                src={img}
                                                alt={att?.fullname || 'พวงหรีด'}
                                                loading="eager"
                                                decoding="sync"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span className="text-xs text-slate-400">ยังไม่มีภาพพวงหรีด</span>
                                        )}
                                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0a1128] text-white font-mono text-[10px] font-black">
                                            #{idx + 1}
                                        </span>
                                    </div>
                                )}
                                <div className="p-2.5 space-y-0.5 text-[11px] flex-1">
                                    {!showImages && (
                                        <div className="font-mono text-[10px] font-black text-[#0a1128]">#{idx + 1}</div>
                                    )}
                                    <div className="font-bold text-slate-900 leading-snug">
                                        {att?.prefix}{att?.fullname}
                                    </div>
                                    {(att?.position || att?.organization) && (
                                        <div className="text-[10px] text-slate-600 leading-snug">
                                            {[att?.position, att?.organization].filter(Boolean).join(' • ')}
                                        </div>
                                    )}
                                    {item.extra_details?.wreath_style && (
                                        <div className="text-[10px] font-bold text-sky-800 pt-0.5">
                                            {item.extra_details.wreath_style}
                                        </div>
                                    )}
                                    {showNotes && item.note && (
                                        <div className="text-[9.5px] text-slate-500 italic">{item.note}</div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// --------------------------------------------------------
// 4. รายชื่อแขกคู่ขนานพระสงฆ์ พิธีทอดผ้าบังสุกุล (ชุดประธาน -> ชุดที่ 1 (ชุดเปิด) -> ชุดที่ 2...)
// --------------------------------------------------------
// --------------------------------------------------------
// 4. รายชื่อแขกคู่ขนานพระสงฆ์ พิธีทอดผ้าบังสุกุล
// กติกา: คู่ที่ 1 (อาวุโสสูงสุด) = ชุดประธาน (เชิญลำดับท้ายสุด)
//        คู่ที่ 2 เป็นต้นไป = ชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ... (เชิญก่อนตามลำดับ)
// --------------------------------------------------------
// --------------------------------------------------------
// 4. รายชื่อแขกคู่ขนานพระสงฆ์ พิธีทอดผ้าบังสุกุล
// กติกา: คู่ที่ 1 (อาวุโสสูงสุด) = ชุดประธาน (เชิญลำดับท้ายสุด)
//        คู่ที่ 2 เป็นต้นไป = ชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ... (เชิญก่อนตามลำดับ)
// --------------------------------------------------------
export type PresidingSourceMode = 'auto' | 'chair_role' | 'first_pangsukul';

function normalizePersonText(value?: string | null): string {
  return (value || '').replace(/\s+/g, '').trim().toLowerCase();
}

function isSameAssignmentPerson(a: PrintAssignment, b: PrintAssignment): boolean {
  if (a.id === b.id) return true;
  if (a.attendee_id && b.attendee_id && a.attendee_id === b.attendee_id) return true;
  const fullA = normalizePersonText(`${a.event_attendees?.prefix || ''}${a.event_attendees?.fullname || ''}`);
  const fullB = normalizePersonText(`${b.event_attendees?.prefix || ''}${b.event_attendees?.fullname || ''}`);
  if (fullA && fullB && fullA === fullB) return true;
  const rawA = normalizePersonText(a.event_attendees?.fullname);
  const rawB = normalizePersonText(b.event_attendees?.fullname);
  return Boolean(rawA && rawB && rawA === rawB);
}

export interface ResolvedPangsukulLayout {
  chairItem: PrintAssignment | null;
  presidingMonk: PrintAssignment | null;
  remainingGuests: PrintAssignment[];
  monksForSets: PrintAssignment[];
  monkOffset: number;
  effectiveSkipPresiding: boolean;
  sets: ReturnType<typeof buildPangsukulSets<PrintAssignment>>;
  totalPairs: number;
  usedSource: 'first_pangsukul' | 'chair_role' | 'none';
  deduplicatedChairFromGuests: boolean;
  hasDuplicateChairs: boolean;
  monkCountInFilter: number;
}

export function resolvePangsukulLayout({
  assignments,
  pairingConfig,
  hasPresidingSet = true,
  presidingSource = 'auto',
  skipPresidingMonk = true,
  ignoreLeadingOneWithoutChair = true,
}: {
  assignments: PrintAssignment[];
  pairingConfig: PairingConfig;
  hasPresidingSet?: boolean;
  presidingSource?: PresidingSourceMode;
  skipPresidingMonk?: boolean;
  ignoreLeadingOneWithoutChair?: boolean;
}): ResolvedPangsukulLayout {
  const chairList = assignments
    .filter((a) => a.role_type === 'cremation_chair')
    .sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id));

  const allGuests = assignments
    .filter((a) => a.role_type === 'pangsukul')
    .sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id));

  const monks = assignments
    .filter((a) => a.role_type === 'monk_chanting')
    .sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id));

  const safeDefaultSize = Math.max(1, Number(pairingConfig.defaultSize) || 4);
  const safeSetSizes =
    Array.isArray(pairingConfig.setSizes) && pairingConfig.setSizes.length > 0
      ? pairingConfig.setSizes.map((n) => Math.max(1, Number(n) || 1))
      : [safeDefaultSize];
  const firstSetSize = safeSetSizes[0];
  const slicedSizes = safeSetSizes.slice(1);
  const nextSizesAfterChair = slicedSizes.length > 0 ? slicedSizes : [safeDefaultSize];

  let chairItem: PrintAssignment | null = null;
  let usedSource: 'first_pangsukul' | 'chair_role' | 'none' = 'none';
  let remainingGuests = allGuests;
  let effectiveSetSizes = safeSetSizes;
  let deduplicatedChairFromGuests = false;

  if (hasPresidingSet !== false) {
    if (presidingSource === 'first_pangsukul') {
      if (allGuests.length > 0) {
        chairItem = allGuests[0];
        usedSource = 'first_pangsukul';
        remainingGuests = allGuests.slice(1);
        effectiveSetSizes = firstSetSize === 1 ? nextSizesAfterChair : safeSetSizes;
      }
    } else if (presidingSource === 'chair_role') {
      if (chairList.length > 0) {
        chairItem = chairList[0];
        usedSource = 'chair_role';
        const filtered = allGuests.filter((g) => !isSameAssignmentPerson(g, chairList[0]));
        deduplicatedChairFromGuests = filtered.length < allGuests.length;
        remainingGuests = filtered;
        effectiveSetSizes = firstSetSize === 1 ? nextSizesAfterChair : safeSetSizes;
      }
    } else {
      if (chairList.length > 0) {
        chairItem = chairList[0];
        usedSource = 'chair_role';
        const filtered = allGuests.filter((g) => !isSameAssignmentPerson(g, chairList[0]));
        deduplicatedChairFromGuests = filtered.length < allGuests.length;
        remainingGuests = filtered;
        effectiveSetSizes = firstSetSize === 1 ? nextSizesAfterChair : safeSetSizes;
      } else if (allGuests.length > 0) {
        chairItem = allGuests[0];
        usedSource = 'first_pangsukul';
        remainingGuests = allGuests.slice(1);
        effectiveSetSizes = firstSetSize === 1 ? nextSizesAfterChair : safeSetSizes;
      }
    }
  } else if (ignoreLeadingOneWithoutChair && firstSetSize === 1 && safeDefaultSize > 1) {
    // กรณีไม่มีชุดประธานแต่ setSizes เดิมค้างเลข [1] ไว้ ให้ชุดที่ 1 (ชุดเปิด) ใช้ขนาดชุดปกติ
    effectiveSetSizes = nextSizesAfterChair;
  }

  const hasDuplicateChairs = hasPresidingSet !== false && usedSource === 'chair_role' && chairList.length > 1;
  const presidingMonk = chairItem ? monks[0] || null : null;
  const effectiveSkipPresiding = Boolean(chairItem && skipPresidingMonk !== false);
  const monksForSets = effectiveSkipPresiding ? monks.slice(1) : monks;
  const monkOffset = effectiveSkipPresiding ? 1 : 0;

  const sets = buildPangsukulSets(remainingGuests, monksForSets, {
    ...pairingConfig,
    defaultSize: safeDefaultSize,
    setSizes: effectiveSetSizes,
  });

  const totalPairs = (chairItem ? 1 : 0) + remainingGuests.length;

  return {
    chairItem,
    presidingMonk,
    remainingGuests,
    monksForSets,
    monkOffset,
    effectiveSkipPresiding,
    sets,
    totalPairs,
    usedSource,
    deduplicatedChairFromGuests,
    hasDuplicateChairs,
    monkCountInFilter: monks.length,
  };
}

export function PangsukulPrintSheet({
  eventData,
  assignments,
  pairingConfig,
  fontSizePx,
  showCheckboxes,
  inkSaver,
  customHeading,
  hasPresidingSet = true,
  presidingSource = 'auto',
  skipPresidingMonk = true,
  ignoreLeadingOneWithoutChair = true,
  ceremonyLabel,
  hiddenChairCount = 0,
  hiddenPangsukulCount = 0,
  onEnablePresiding,
  onDisablePresiding,
  onShowAllRevealed,
}: {
  eventData: PrintEventSummary | null;
  assignments: PrintAssignment[];
  pairingConfig: PairingConfig;
  fontSizePx: number;
  showCheckboxes: boolean;
  inkSaver: boolean;
  customHeading?: string;
  hasPresidingSet?: boolean;
  presidingSource?: PresidingSourceMode;
  skipPresidingMonk?: boolean;
  ignoreLeadingOneWithoutChair?: boolean;
  ceremonyLabel?: string;
  hiddenChairCount?: number;
  hiddenPangsukulCount?: number;
  onEnablePresiding?: () => void;
  onDisablePresiding?: () => void;
  onShowAllRevealed?: () => void;
}) {
  const layout = resolvePangsukulLayout({
    assignments,
    pairingConfig,
    hasPresidingSet,
    presidingSource,
    skipPresidingMonk,
    ignoreLeadingOneWithoutChair,
  });

  const {
    chairItem,
    presidingMonk,
    remainingGuests,
    monksForSets,
    monkOffset,
    effectiveSkipPresiding,
    sets,
    totalPairs,
    usedSource,
    deduplicatedChairFromGuests,
    hasDuplicateChairs,
    monkCountInFilter,
  } = layout;

  const allowPresiding = hasPresidingSet !== false;
  const countText = chairItem
    ? sets.length > 0
      ? `ชุดประธาน + ${sets.length} ชุด (รวม ${totalPairs} คู่)`
      : 'ชุดประธาน 1 คู่'
    : `รวม ${sets.length} ชุด (${remainingGuests.length} คู่)`;

  const modeNoteParts = [
    !allowPresiding
      ? ceremonyLabel
        ? `${ceremonyLabel} (ไม่มีชุดประธานทอดผ้า)`
        : 'ไม่มีชุดประธานทอดผ้า'
      : '',
    chairItem && sets.length > 0
      ? `ลำดับการเชิญจริง: ชุดที่ 1 (ชุดเปิด)${sets.length > 1 ? ` → ชุดที่ ${sets.length}` : ''} → ชุดประธาน (ลำดับท้ายสุด)`
      : '',
    chairItem && effectiveSkipPresiding
      ? 'ชุดที่ 1 (ชุดเปิด) เริ่มจากพระรูปที่ 2'
      : chairItem
        ? 'ชุดที่ 1 (ชุดเปิด) เริ่มจากพระรูปที่ 1'
        : '',
    pairingConfig.repeatMonks
      ? 'วนรายชื่อพระสงฆ์ซ้ำตามลำดับ'
      : 'จับคู่ตามลำดับจริง 1 ต่อ 1',
  ].filter(Boolean);

  const defaultTitle = allowPresiding
    ? 'รายชื่อประธานพิธีทอดผ้าบังสุกุลและแขกผู้ทอดผ้า คู่ขนานพระสงฆ์พิจารณาผ้า'
    : 'รายชื่อแขกผู้ทอดผ้าบังสุกุล คู่ขนานพระสงฆ์พิจารณาผ้า';

  const chairGuest = chairItem?.event_attendees;
  const chairMonk = presidingMonk?.event_attendees;
  const chairLeftHeading =
    usedSource === 'first_pangsukul'
      ? 'ฝั่งซ้าย • ประธานพิธีทอดผ้าบังสุกุล (คู่ที่ 1 ในรายชื่อ)'
      : 'ฝั่งซ้าย • ประธานพิธีทอดผ้าบังสุกุล (ฝ่ายฆราวาส)';

  return (
    <div>
      <SheetHeader
        badge="พิธีทอดผ้าบังสุกุล (คู่ขนาน)"
        badgeColor="#0f294a"
        title={customHeading?.trim() || defaultTitle}
        eventData={eventData}
        countText={totalPairs > 0 ? countText : '0 รายการ'}
        subtitle={`โหมด: ${modeNoteParts.join(' • ')}`}
        inkSaver={inkSaver}
      />

      {/* แถบแจ้งเตือนกรณีถูกตัวกรอง "เฉพาะรายชื่อที่เปิดเผยแล้ว" กรองออก */}
      {(hiddenChairCount > 0 || hiddenPangsukulCount > 0) && (
        <div className="print:hidden mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-400 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            กำลังซ่อนรายการที่ยังสถานะ <strong>&ldquo;ซ่อนอยู่&rdquo;</strong>{' '}
            {hiddenChairCount > 0 ? `(ประธานพิธี ${hiddenChairCount} ท่าน` : '('}
            {hiddenChairCount > 0 && hiddenPangsukulCount > 0 ? ' • ' : ''}
            {hiddenPangsukulCount > 0 ? `ผู้ทอดผ้าฯ ${hiddenPangsukulCount} ท่าน` : ''}
            {')'} เพราะเปิดตัวกรอง <strong>&ldquo;เฉพาะรายชื่อที่เปิดเผยแล้ว&rdquo;</strong>
          </span>
          {onShowAllRevealed && (
            <button
              type="button"
              onClick={onShowAllRevealed}
              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0"
            >
              แสดงรวมรายชื่อที่ซ่อนอยู่
            </button>
          )}
        </div>
      )}

      {/* แถบสลับด่วนเมื่อรอบพิธีนี้ซ่อนชุดประธานอยู่ */}
      {!allowPresiding && totalPairs > 0 && (
        <div className="print:hidden mb-3 px-3 py-2 rounded-lg bg-sky-50 border border-sky-400 text-sky-950 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            ขณะนี้ซ่อน <strong>&ldquo;ชุดประธาน&rdquo;</strong> อยู่
            {ceremonyLabel ? ` (${ceremonyLabel})` : ''} จึงเริ่มที่ <strong>ชุดที่ 1 (ชุดเปิด)</strong> ทันที
          </span>
          {onEnablePresiding && (
            <button
              type="button"
              onClick={onEnablePresiding}
              className="px-2.5 py-1 rounded-md bg-[#0a1128] hover:bg-slate-800 text-amber-300 font-bold text-[11px] shrink-0"
            >
              แสดงชุดประธานไว้ด้านบน
            </button>
          )}
        </div>
      )}

      {allowPresiding && chairItem && onDisablePresiding && (
        <div className="print:hidden mb-3 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <span>
            {usedSource === 'first_pangsukul'
              ? 'กำลังใช้คู่ที่ 1 ในรายชื่อทอดผ้าเป็น "ชุดประธาน" และเริ่มคู่ที่ 2 เป็น "ชุดที่ 1 (ชุดเปิด)"'
              : deduplicatedChairFromGuests
                ? 'ใช้ "ประธานพิธีฌาปนกิจ" เป็น "ชุดประธาน" และตัดชื่อซ้ำออกจากชุดที่ 1 (ชุดเปิด) แล้ว'
                : 'แสดง "ชุดประธาน" ไว้ด้านบนก่อนเริ่ม "ชุดที่ 1 (ชุดเปิด)"'}
          </span>
          <button
            type="button"
            onClick={onDisablePresiding}
            className="px-2 py-0.5 rounded border border-slate-400 bg-white hover:bg-slate-200 text-slate-800 font-bold text-[10.5px] shrink-0"
          >
            ซ่อนชุดประธาน
          </button>
        </div>
      )}

      {hasDuplicateChairs && (
        <div className="print:hidden mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-400 text-amber-900 text-xs font-bold">
          พบรายชื่อประธานพิธี (cremation_chair) {assignments.filter((a) => a.role_type === 'cremation_chair').length} ท่าน — ใบพิมพ์นี้แสดงเฉพาะลำดับแรกสุด กรุณาลบรายการซ้ำในหน้าจัดการบทบาท
        </div>
      )}

      {monkCountInFilter === 0 && (chairItem || remainingGuests.length > 0) && (
        <div className="print:hidden mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-400 text-amber-900 text-xs">
          ไม่พบรายชื่อพระสงฆ์ (<strong>monk_chanting</strong>) ในตัวกรองที่เลือก — กรุณาตรวจช่อง <strong>&ldquo;ขอบเขตรอบพิธี&rdquo;</strong> หรือ <strong>&ldquo;เฉพาะรายชื่อที่เปิดเผยแล้ว&rdquo;</strong> ในแผง Print Inspector
        </div>
      )}

      {chairItem && effectiveSkipPresiding && monkCountInFilter === 1 && remainingGuests.length > 0 && (
        <div className="print:hidden mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs">
          รอบพิธีนี้มีรายชื่อพระสงฆ์เพียง <strong>1 รูป</strong> (จับคู่กับ <strong>ชุดประธาน</strong> แล้ว) — หากต้องการให้ชุดที่ 1 มีพระสงฆ์คู่ด้วย กรุณาเปลี่ยน <strong>ขอบเขตรอบพิธี</strong> เป็น <strong>&ldquo;ทุกรอบพิธี&rdquo;</strong> หรือเพิ่มรายชื่อพระสงฆ์ในรอบนี้
        </div>
      )}

      {!chairItem && sets.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
          ไม่พบรายชื่อประธานหรือผู้ทอดผ้าบังสุกุลในตัวกรองที่เลือก
        </div>
      ) : (
        <div className="space-y-4">
          {/* ================= ส่วนบนสุด: ชุดประธาน (อาวุโสสูงสุด • เชิญลำดับท้ายสุด) ================= */}
          {chairItem && (
            <section
              className={`rounded-xl overflow-hidden break-inside-avoid ${
                inkSaver ? 'border-2 border-slate-800' : 'border-2 border-[#0a1128]'
              }`}
            >
              <div
                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-black"
                style={{
                  backgroundColor: inkSaver ? '#e2e8f0' : '#0a1128',
                  color: inkSaver ? '#0f172a' : '#fef3c7',
                  borderBottom: inkSaver ? '1px solid #475569' : '2px solid #d97706',
                }}
              >
                <span>ชุดประธาน • ประธานพิธีทอดผ้าบังสุกุล</span>
                <span className={inkSaver ? 'text-slate-700' : 'text-cyan-300'}>
                  1 คู่ (เชิญลำดับท้ายสุด)
                </span>
              </div>

              <table
                className="w-full border-collapse table-fixed"
                style={{ fontSize: `${Math.max(10, fontSizePx)}px` }}
              >
                <thead>
                  <tr>
                    <th className="py-1.5 px-1 border border-slate-300 text-center w-24 bg-slate-100 text-[0.85em]">
                      ชุด
                    </th>
                    <th
                      className="py-1.5 px-2.5 border border-slate-300 text-left text-[0.9em]"
                      style={{
                        backgroundColor: inkSaver ? '#f8fafc' : '#e0f2fe',
                        color: '#0c4a6e',
                      }}
                    >
                      {chairLeftHeading}
                    </th>
                    <th
                      className="py-1.5 px-2.5 border border-slate-300 text-left text-[0.9em]"
                      style={{
                        backgroundColor: inkSaver ? '#f8fafc' : '#fef3c7',
                        color: '#78350f',
                      }}
                    >
                      ฝั่งขวา • ประธานฝ่ายสงฆ์ (รูปที่ 1)
                    </th>
                    {showCheckboxes && (
                      <th className="py-1.5 px-1 border border-slate-300 text-center w-14 bg-slate-100 text-[0.85em]">
                        เชิญแล้ว
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  <tr className={inkSaver ? 'bg-white' : 'bg-amber-50/30'}>
                    <td className="py-2.5 px-1 border border-slate-300 text-center align-middle">
                      <span
                        className="inline-block px-1.5 py-0.5 rounded font-black text-[0.76em] whitespace-nowrap"
                        style={{
                          backgroundColor: inkSaver ? '#e2e8f0' : '#0a1128',
                          color: inkSaver ? '#0f172a' : '#fbbf24',
                        }}
                      >
                        ชุดประธาน
                      </span>
                      <div className="text-[0.68em] font-bold text-slate-600 mt-0.5 leading-tight">
                        เชิญท้ายสุด
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 align-top">
                      <div className="font-black text-slate-900">
                        {chairGuest?.prefix}
                        {chairGuest?.fullname}
                      </div>
                      {(chairGuest?.position || chairGuest?.organization) && (
                        <div className="text-[0.86em] text-slate-700 mt-0.5">
                          {[chairGuest?.position, chairGuest?.organization].filter(Boolean).join(' • ')}
                        </div>
                      )}
                      {chairItem.note && (
                        <div className="text-[0.82em] text-slate-500 italic mt-0.5">
                          หมายเหตุ: {chairItem.note}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 align-top">
                      {chairMonk ? (
                        <>
                          <div className="font-black text-slate-900">
                            {chairMonk.prefix}
                            {chairMonk.fullname}
                            <span className="ml-1.5 text-[0.78em] font-mono font-bold text-slate-500">
                              (รูปที่ 1)
                            </span>
                          </div>
                          {(chairMonk.position || chairMonk.organization) && (
                            <div className="text-[0.86em] text-slate-700 mt-0.5">
                              {[chairMonk.position, chairMonk.organization].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400 italic">- ยังไม่มีรายชื่อประธานฝ่ายสงฆ์ -</span>
                      )}
                    </td>
                    {showCheckboxes && (
                      <td className="py-2.5 px-1 border border-slate-300 text-center align-middle">
                        <span className="inline-block w-4 h-4 border-2 border-slate-600 rounded-sm" />
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* หัวคั่นระบุลำดับการเชิญขึ้นทอดผ้าจริง */}
          {chairItem && sets.length > 0 && (
            <div className="pt-1 flex items-center gap-2 text-[11px] font-black text-[#0a1128]">
              <span>
                {sets.length > 1
                  ? `ลำดับการเชิญจริง: ชุดที่ 1 (ชุดเปิด) – ชุดที่ ${sets.length} (เชิญก่อนชุดประธาน)`
                  : 'ลำดับการเชิญจริง: ชุดที่ 1 (ชุดเปิด) (เชิญก่อนชุดประธาน)'}
              </span>
              <span className="flex-1 border-b border-dashed border-slate-400" />
            </div>
          )}

          {/* ================= แขกทอดผ้าบังสุกุล: ชุดที่ 1 (ชุดเปิด), ชุดที่ 2, ... ================= */}
          {sets.map((setObj) => {
            const isOpeningSet = setObj.setNumber === 1;
            const setTitle = isOpeningSet ? 'ชุดที่ 1 (ชุดเปิด)' : `ชุดที่ ${setObj.setNumber}`;
            const startHint =
              isOpeningSet && chairItem && (usedSource === 'first_pangsukul' || deduplicatedChairFromGuests)
                ? ' (เริ่มจากคู่ที่ 2 ในรายชื่อ)'
                : '';

            return (
              <section
                key={setObj.setNumber}
                className="rounded-xl border border-slate-400 overflow-hidden break-inside-avoid"
              >
                <div
                  className="px-3 py-1.5 flex items-center justify-between text-xs font-black"
                  style={{
                    backgroundColor: inkSaver ? '#f1f5f9' : '#0a1128',
                    color: inkSaver ? '#0f172a' : '#ffffff',
                  }}
                >
                  <span>
                    {setTitle}
                    {startHint && (
                      <span className={`font-normal text-[10.5px] ${inkSaver ? 'text-slate-600' : 'text-cyan-200'}`}>
                        {startHint}
                      </span>
                    )}
                  </span>
                  <span className={inkSaver ? 'text-slate-700' : 'text-amber-300'}>
                    {isOpeningSet && chairItem
                      ? `เชิญลำดับแรก • จำนวน ${setObj.rows.length} คู่`
                      : `จำนวน ${setObj.rows.length} คู่`}
                  </span>
                </div>

                <table
                  className="w-full border-collapse table-fixed"
                  style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}
                >
                  <thead>
                    <tr>
                      <th className="py-1.5 px-1 border border-slate-300 text-center w-24 bg-slate-100">
                        รหัส
                      </th>
                      <th
                        className="py-1.5 px-2.5 border border-slate-300 text-left"
                        style={{ backgroundColor: inkSaver ? '#f8fafc' : '#e0f2fe', color: '#0c4a6e' }}
                      >
                        ฝั่งซ้าย • แขกผู้ขึ้นทอดผ้าบังสุกุล
                      </th>
                      <th
                        className="py-1.5 px-2.5 border border-slate-300 text-left"
                        style={{ backgroundColor: inkSaver ? '#f8fafc' : '#fef3c7', color: '#78350f' }}
                      >
                        ฝั่งขวา • พระสงฆ์พิจารณาผ้าบังสุกุล
                      </th>
                      {showCheckboxes && (
                        <th className="py-1.5 px-1 border border-slate-300 text-center w-14 bg-slate-100">
                          เชิญแล้ว
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {setObj.rows.map((row) => {
                      const g = row.guest.event_attendees;
                      const m = row.monk?.event_attendees;
                      const monkSeqNum =
                        monksForSets.length > 0 && pairingConfig.repeatMonks
                          ? (row.globalIndex % monksForSets.length) + 1 + monkOffset
                          : row.globalIndex + 1 + monkOffset;

                      return (
                        <tr key={row.guest.id}>
                          <td className="py-2 px-1 border border-slate-300 text-center font-mono font-black text-[#0a1128]">
                            {setObj.setNumber}.{row.subIndex}
                          </td>
                          <td className="py-2 px-2.5 border border-slate-300 align-top">
                            <div className="font-bold text-slate-900">
                              {g?.prefix}
                              {g?.fullname}
                            </div>
                            {(g?.position || g?.organization) && (
                              <div className="text-[0.86em] text-slate-600">
                                {[g?.position, g?.organization].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2.5 border border-slate-300 align-top">
                            {m ? (
                              <>
                                <div className="font-bold text-slate-900">
                                  {m.prefix}
                                  {m.fullname}
                                  <span className="ml-1.5 text-[0.78em] font-mono font-bold text-slate-500">
                                    (รูปที่ {monkSeqNum})
                                  </span>
                                </div>
                                {(m.position || m.organization) && (
                                  <div className="text-[0.86em] text-slate-600">
                                    {[m.position, m.organization].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400 italic">- ยังไม่มีพระสงฆ์จับคู่ -</span>
                            )}
                          </td>
                          {showCheckboxes && (
                            <td className="py-2 px-1 border border-slate-300 text-center align-middle">
                              <span className="inline-block w-4 h-4 border-2 border-slate-500 rounded-sm" />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------------
// 5. ประธานจุดธูปเทียน & ประธานพิธีฌาปนกิจ
// --------------------------------------------------------
// ลำดับพิธีการคงที่เสมอ: 1 พระรัตนตรัย -> 2 พระธรรม -> 3 เคารพศพ -> 4 ประธานฌาปนกิจ
const CHAIR_ROLE_ORDER = [
    'incense_buddha',
    'incense_dhamma',
    'incense_deceased',
    'cremation_chair',
] as const;

const CHAIR_ROLE_LABELS: Record<string, string> = {
    incense_buddha: 'ประธานจุดธูปเทียนบูชาพระรัตนตรัย',
    incense_dhamma: 'ผู้จุดธูปเทียนบูชาพระธรรม',
    incense_deceased: 'ผู้จุดธูปเคารพศพ (บอกดวงวิญญาณ)',
    cremation_chair: 'ประธานพิธีฌาปนกิจ / ประชุมเพลิง',
};

function getChairRolePriority(roleType: string): number {
    const idx = CHAIR_ROLE_ORDER.indexOf(roleType as (typeof CHAIR_ROLE_ORDER)[number]);
    return idx === -1 ? 99 : idx;
}

export function IncenseChairsPrintSheet({
    eventData,
    sessions,
    assignments,
    fontSizePx,
    showNotes,
    inkSaver,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    sessions: PrintSession[];
    assignments: PrintAssignment[];
    fontSizePx: number;
    showNotes: boolean;
    inkSaver: boolean;
    customHeading?: string;
}) {
    const chairRoles: readonly string[] = CHAIR_ROLE_ORDER;
    const grouped = groupBySession(
        assignments.filter((a) => chairRoles.includes(a.role_type)),
        sessions
    );
    const totalCount = grouped.reduce((s, g) => s + g.items.length, 0);

    return (
        <div>
            <SheetHeader
                badge="ฝ่ายปฏิคมและพิธีการ"
                badgeColor="#0f766e"
                title={customHeading?.trim() || 'สรุปรายชื่อประธานจุดธูปเทียนและประธานพิธี'}
                eventData={eventData}
                countText={`รวม ${totalCount} ตำแหน่ง`}
                subtitle="เรียงลำดับพิธี: 1. พระรัตนตรัย • 2. พระธรรม • 3. เคารพศพ • 4. ประธานพิธีฌาปนกิจ"
                inkSaver={inkSaver}
            />

            {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    ไม่พบรายชื่อประธานจุดธูปหรือประธานพิธีในตัวกรองที่เลือก
                </div>
            ) : (
                <div className="space-y-4">
                    {grouped.map(({ session, items }) => {
                        // บังคับเรียงตามลำดับบทบาทคงที่ก่อน แล้วค่อยเรียง sequence_order ภายในบทบาทเดียวกัน
                        const sortedItems = [...items].sort((a, b) => {
                            const pa = getChairRolePriority(a.role_type);
                            const pb = getChairRolePriority(b.role_type);
                            if (pa !== pb) return pa - pb;
                            const sa = a.sequence_order || 0;
                            const sb = b.sequence_order || 0;
                            if (sa !== sb) return sa - sb;
                            return a.id.localeCompare(b.id);
                        });

                        return (
                            <section key={session?.id || 'none'} className="space-y-1.5 break-inside-avoid">
                                <div
                                    className="px-3 py-1.5 rounded-lg text-xs font-black"
                                    style={{
                                        backgroundColor: inkSaver ? '#f1f5f9' : '#0a1128',
                                        color: inkSaver ? '#0f172a' : '#f8fafc',
                                    }}
                                >
                                    {session
                                        ? `${session.title} • ${formatThaiDate(session.session_date)} (${session.start_time} น.)`
                                        : 'ไม่ระบุรอบพิธี'}
                                </div>
                                <table className="w-full border-collapse" style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}>
                                    <thead>
                                        <tr className="bg-slate-100 text-slate-800">
                                            <th className="py-1.5 px-1.5 border border-slate-300 text-center w-11">ลำดับ</th>
                                            <th className="py-1.5 px-2.5 border border-slate-300 text-left w-56">บทบาทหน้าที่</th>
                                            <th className="py-1.5 px-2.5 border border-slate-300 text-left">รายชื่อ / ตำแหน่ง / หน่วยงาน</th>
                                            {showNotes && <th className="py-1.5 px-2 border border-slate-300 text-left w-32">หมายเหตุ</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedItems.map((item, idx) => {
                                            const att = item.event_attendees;
                                            return (
                                                <tr key={item.id}>
                                                    <td className="py-2 px-1.5 border border-slate-300 text-center font-mono font-black text-[#0a1128] align-top">
                                                        {idx + 1}
                                                    </td>
                                                    <td className="py-2 px-2.5 border border-slate-300 font-bold text-slate-800 align-top">
                                                        {CHAIR_ROLE_LABELS[item.role_type] || item.role_type}
                                                    </td>
                                                    <td className="py-2 px-2.5 border border-slate-300 align-top">
                                                        <div className="font-bold text-slate-900">
                                                            {att?.prefix}{att?.fullname}
                                                        </div>
                                                        {(att?.position || att?.organization) && (
                                                            <div className="text-[0.88em] text-slate-600">
                                                                {[att?.position, att?.organization].filter(Boolean).join(' • ')}
                                                            </div>
                                                        )}
                                                    </td>
                                                    {showNotes && (
                                                        <td className="py-2 px-2 border border-slate-300 text-[0.88em] text-slate-600 align-top">
                                                            {item.note || '-'}
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// --------------------------------------------------------
// 6. รายละเอียดชุดการแสดงก่อนพิธีทอดผ้าบังสุกุล
// --------------------------------------------------------
export function PerformancePrintSheet({
    eventData,
    assignments,
    fontSizePx,
    showImages,
    inkSaver,
    resolveImage,
    customHeading,
}: {
    eventData: PrintEventSummary | null;
    assignments: PrintAssignment[];
    fontSizePx: number;
    showImages: boolean;
    inkSaver: boolean;
    resolveImage: (a: PrintAssignment) => string | null;
    customHeading?: string;
}) {
    const items = assignments
        .filter((a) => a.role_type === 'performance_group')
        .sort((a, b) => (a.sequence_order || 0) - (b.sequence_order || 0) || a.id.localeCompare(b.id));

    return (
        <div>
            <SheetHeader
                badge="ชุดการแสดงก่อนทอดผ้าบังสุกุล"
                badgeColor="#0f294a"
                title={customHeading?.trim() || 'รายละเอียดชุดการแสดงหน้าหีบศพ'}
                eventData={eventData}
                countText={`รวม ${items.length} ชุด`}
                inkSaver={inkSaver}
            />

            {items.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    ไม่พบข้อมูลชุดการแสดงในตัวกรองที่เลือก
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item, idx) => {
                        const extra = item.extra_details || {};
                        const att = item.event_attendees;
                        const img = showImages ? resolveImage(item) : null;
                        return (
                            <section
                                key={item.id}
                                className="rounded-xl border border-slate-300 p-3.5 flex gap-4 items-start break-inside-avoid"
                                style={{ fontSize: `${Math.max(10, fontSizePx - 1)}px` }}
                            >
                                {img && (
                                    <img
                                        src={img}
                                        alt={extra.act_name || att?.fullname || 'ชุดการแสดง'}
                                        loading="eager"
                                        decoding="sync"
                                        className="w-24 h-28 object-cover rounded-lg border border-slate-300 shrink-0"
                                    />
                                )}
                                <div className="min-w-0 space-y-1 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded bg-[#0a1128] text-white font-mono text-[10px] font-black">
                                            ชุดที่ {idx + 1}
                                        </span>
                                        <h3 className="font-black text-slate-900 text-base">
                                            {extra.act_name || att?.fullname || 'ชุดการแสดง'}
                                        </h3>
                                    </div>
                                    {(extra.org_name || att?.organization) && (
                                        <div className="font-bold text-teal-800">
                                            หน่วยงาน / โรงเรียน: {extra.org_name || att?.organization}
                                        </div>
                                    )}
                                    {extra.performers && (
                                        <div className="text-slate-700"><strong>ผู้แสดง:</strong> {extra.performers}</div>
                                    )}
                                    {extra.trainers && (
                                        <div className="text-slate-700"><strong>ผู้ฝึกสอน:</strong> {extra.trainers}</div>
                                    )}
                                    {extra.director && (
                                        <div className="text-slate-700"><strong>ผู้อำนวยการฝึกสอน:</strong> {extra.director}</div>
                                    )}
                                    {item.note && (
                                        <div className="text-slate-500 italic">หมายเหตุ: {item.note}</div>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}