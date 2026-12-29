// components/association/OtherPaymentForm.tsx
'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
    Banknote,
    CalendarDays,
    CheckCircle2,
    Clock,
    Copy,
    FolderCog,
    Landmark,
    Plus,
    QrCode,
    ShieldCheck,
    Trash2,
    Upload,
} from 'lucide-react';
import { ThaiDatePicker } from './ThaiDatePicker';
import {
    createTreasurerOtherPaymentAction,
    submitPublicOtherPaymentAction,
} from '@/lib/association/other-payment-actions';
import type {
    AssocEventOption,
    FinanceCategoryOption,
    MemberPickerOption,
    OtherBankOption,
    OtherPaymentMethod,
    PayerType,
    PublicAssocHeader,
} from '@/lib/association/other-payment-types';

interface DraftLineItem {
    key: string;
    categoryId: string;
    itemCode: string;
    labelTh: string;
    amount: string;
}

interface Props {
    mode: 'PUBLIC' | 'TREASURER';
    association: PublicAssocHeader;
    todayISO: string;
    defaultTimeHHMM: string;
    theme: {
        bgPrimary: string;
        bgModal: string;
        borderAccent: string;
        btnPrimary: string;
    };
    bankAccounts: OtherBankOption[];
    categories: FinanceCategoryOption[];
    events: AssocEventOption[];
    initialEventId?: string;
    members?: MemberPickerOption[];
    /** กรณีสมาชิก/แอดมินล็อกอินอยู่แล้วบนหน้าสาธารณะ */
    prefillPayer?: { name: string; phone?: string; email?: string; memberNo?: string };
}

function formatMoney(n: number) {
    return n.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function getCurrentTimeHHMM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

async function compressImageIfNeeded(file: File): Promise<File> {
    if (!file.type.startsWith('image/') || file.size <= 350 * 1024) return file;
    return new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const maxW = 1280;
            const ratio = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * ratio);
            canvas.height = Math.round(img.height * ratio);
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(file);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
                (blob) => {
                    if (!blob) return resolve(file);
                    resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
                },
                'image/jpeg',
                0.78
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(file);
        };
        img.src = url;
    });
}

const PRESET_AMOUNTS = [200, 500, 1000, 2000, 5000];

export function OtherPaymentForm({
    mode,
    association,
    todayISO,
    defaultTimeHHMM,
    theme,
    bankAccounts,
    categories,
    events,
    initialEventId,
    members = [],
    prefillPayer,
}: Props) {
    const [isPending, startTransition] = useTransition();
    const idempRef = useRef(crypto.randomUUID());

    const incomeCategories = useMemo(
        () => categories.filter((c) => c.kind !== 'EXPENSE'),
        [categories]
    );

    const openEvents = useMemo(() => {
        if (mode !== 'PUBLIC') return events;
        const blocked = new Set(['DRAFT', 'CLOSED', 'CANCELLED', 'COMPLETED', 'ARCHIVED']);
        return events.filter((e) => e.is_public && !blocked.has(String(e.status || '').toUpperCase()));
    }, [events, mode]);

    const defaultBank = useMemo(
        () =>
            bankAccounts.find((b) => b.purpose_scope === 'GENERAL_RECEIPT' && b.is_default_for_scope) ??
            bankAccounts.find((b) => b.is_default_for_scope) ??
            bankAccounts[0] ??
            null,
        [bankAccounts]
    );

    const initialEvent = openEvents.find((e) => e.id === initialEventId) ?? null;

    const [payerType, setPayerType] = useState<PayerType>(
        prefillPayer?.memberNo ? 'MEMBER' : 'NON_MEMBER'
    );
    const [memberSearch, setMemberSearch] = useState('');
    const [selectedMemberId, setSelectedMemberId] = useState('');
    const [payerName, setPayerName] = useState(prefillPayer?.name ?? '');
    const [payerPhone, setPayerPhone] = useState(prefillPayer?.phone ?? '');
    const [payerEmail, setPayerEmail] = useState(prefillPayer?.email ?? '');
    const [reportedMemberNo, setReportedMemberNo] = useState(prefillPayer?.memberNo ?? '');

    const [selectedEventId, setSelectedEventId] = useState(initialEvent?.id ?? '');
    const [paymentMethod, setPaymentMethod] = useState<OtherPaymentMethod>('BANK_TRANSFER');
    const [bankAccountId, setBankAccountId] = useState(
        initialEvent?.default_bank_account_id ?? defaultBank?.id ?? ''
    );
    const [paymentDate, setPaymentDate] = useState(todayISO);
    const [paymentTime, setPaymentTime] = useState(defaultTimeHHMM);
    const [autoVerify, setAutoVerify] = useState(mode === 'TREASURER');
    const [note, setNote] = useState('');
    const [website, setWebsite] = useState(''); // honeypot

    const [items, setItems] = useState<DraftLineItem[]>(() => {
        const firstCat = incomeCategories.find((c) => c.id === initialEvent?.category_id) ?? incomeCategories[0];
        return [
            {
                key: 'row-1',
                categoryId: firstCat?.id ?? '',
                itemCode: initialEvent ? 'EVENT_FEE' : firstCat?.code ?? 'DONATION',
                labelTh: initialEvent
                    ? `ค่าลงทะเบียน/สนับสนุน: ${initialEvent.title_th}`
                    : firstCat?.label_th ?? 'เงินบริจาค / รายรับอื่น ๆ',
                amount: initialEvent?.default_fee_amount ? String(initialEvent.default_fee_amount) : '',
            },
        ];
    });

    const [slipFile, setSlipFile] = useState<File | null>(null);
    const [slipPreviewUrl, setSlipPreviewUrl] = useState<string | null>(null);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successInfo, setSuccessInfo] = useState<{ refCode: string; status: string } | null>(null);

    const selectedBank = bankAccounts.find((b) => b.id === bankAccountId) ?? null;
    const [hourVal, minuteVal] = (paymentTime || '00:00').split(':');

    const totalAmount = useMemo(
        () =>
            items.reduce((sum, it) => {
                const num = Number(it.amount.replace(/,/g, ''));
                return sum + (Number.isFinite(num) && num > 0 ? num : 0);
            }, 0),
        [items]
    );

    const filteredMembers = useMemo(() => {
        const q = memberSearch.trim().toLowerCase();
        if (!q) return members.slice(0, 60);
        return members
            .filter((m) =>
                `${m.member_no ?? ''} ${m.prefix ?? ''} ${m.first_name} ${m.last_name}`
                    .toLowerCase()
                    .includes(q)
            )
            .slice(0, 60);
    }, [members, memberSearch]);

    function handleSelectMember(id: string) {
        setSelectedMemberId(id);
        const m = members.find((x) => x.id === id);
        if (m) {
            setPayerName([m.prefix, m.first_name, m.last_name].filter(Boolean).join(' '));
            setPayerPhone(m.phone ?? '');
            setPayerEmail(m.email ?? '');
            setReportedMemberNo(m.member_no ?? '');
            setPayerType('MEMBER');
        }
    }

    function handleSelectEvent(evId: string) {
        setSelectedEventId(evId);
        const ev = openEvents.find((x) => x.id === evId);
        if (ev) {
            if (ev.default_bank_account_id && bankAccounts.some((b) => b.id === ev.default_bank_account_id)) {
                setBankAccountId(ev.default_bank_account_id);
            }
            setItems((prev) =>
                prev.map((row, idx) =>
                    idx === 0
                        ? {
                            ...row,
                            categoryId: ev.category_id ?? row.categoryId,
                            itemCode: 'EVENT_FEE',
                            labelTh: `ค่าลงทะเบียน/สนับสนุน: ${ev.title_th}`,
                            amount: ev.default_fee_amount ? String(ev.default_fee_amount) : row.amount,
                        }
                        : row
                )
            );
        }
    }

    function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
        const f = e.target.files?.[0];
        if (!f) return;
        void (async () => {
            const processed = await compressImageIfNeeded(f);
            setSlipFile(processed);
            if (slipPreviewUrl) URL.revokeObjectURL(slipPreviewUrl);
            setSlipPreviewUrl(URL.createObjectURL(processed));
        })();
    }

    function copyText(text: string, key: string) {
        void navigator.clipboard.writeText(text);
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 1800);
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErrorMsg(null);
        setSuccessInfo(null);

        const fd = new FormData();
        fd.set('payerType', payerType);
        fd.set('payerName', payerType === 'ANONYMOUS' ? 'ผู้ไม่ประสงค์ออกนาม' : payerName);
        fd.set('payerPhone', payerPhone);
        fd.set('payerEmail', payerEmail);
        fd.set('reportedMemberNo', reportedMemberNo);
        if (mode === 'TREASURER' && selectedMemberId) fd.set('memberId', selectedMemberId);
        fd.set('paymentMethod', paymentMethod);
        fd.set('bankAccountId', paymentMethod === 'CASH' ? '' : bankAccountId);
        fd.set('eventId', selectedEventId);
        fd.set('paymentDate', paymentDate);
        fd.set('paymentTime', paymentTime);
        fd.set('autoVerify', String(autoVerify));
        fd.set('note', note);
        fd.set('website', website);
        fd.set('idempotencyKey', idempRef.current);
        fd.set(
            'itemsJson',
            JSON.stringify(
                items.map((it) => ({
                    categoryId: it.categoryId || null,
                    itemCode: it.itemCode || 'OTHER_INCOME',
                    labelTh: it.labelTh,
                    amount: it.amount,
                    eventId: selectedEventId || null,
                }))
            )
        );
        if (slipFile) fd.set('slipFile', slipFile);

        startTransition(async () => {
            const res =
                mode === 'TREASURER'
                    ? await createTreasurerOtherPaymentAction(association.slug, fd)
                    : await submitPublicOtherPaymentAction(association.slug, fd);

            if (!res.ok) {
                setErrorMsg(res.error);
                return;
            }

            idempRef.current = crypto.randomUUID();
            setSuccessInfo({ refCode: res.refCode, status: res.status });
            setSlipFile(null);
            if (slipPreviewUrl) URL.revokeObjectURL(slipPreviewUrl);
            setSlipPreviewUrl(null);
            setNote('');
            setItems((prev) => [
                {
                    ...prev[0],
                    amount: '',
                },
            ]);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const inputCls =
        'h-10 w-full rounded-lg border border-white/20 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[var(--assoc-border,#98FB98)] focus:outline-none';
    const labelCls = 'mb-1 block text-xs font-medium text-slate-200';
    const eventsHref = `/a/${encodeURIComponent(association.slug)}#events`;
    const categoriesHref = `/smartassociation/${encodeURIComponent(association.slug)}/finance/categories`;

    return (
        <div className="space-y-5">
            {/* Header พร้อมโลโก้ชมรม + ปุ่มลิงก์ #events และ finance/categories */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 shadow-lg">
                <div className="flex items-center gap-3.5">
                    <div
                        className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--assoc-border,#98FB98)]/70 ${association.logo_bg_mode === 'WHITE_CIRCLE' ? 'bg-white p-1' : 'bg-white/10 p-0.5'
                            }`}
                    >
                        {association.logo_url ? (
                            <img
                                src={association.logo_url}
                                alt={association.name_th}
                                className="h-full w-full rounded-full object-contain"
                            />
                        ) : (
                            <Landmark className="h-7 w-7" style={{ color: theme.borderAccent }} />
                        )}
                    </div>
                    <div>
                        <p className="text-[11px] font-medium text-slate-300">{association.name_th}</p>
                        <h1 className="text-lg font-bold text-white">
                            {mode === 'TREASURER'
                                ? 'บันทึกรับชำระเงินประเภทอื่น ๆ (บริจาค / กิจกรรม / รายรับทั่วไป)'
                                : 'แจ้งชำระเงินประเภทอื่น ๆ (บริจาค / ร่วมกิจกรรม)'}
                        </h1>
                        <p className="text-[11px] text-slate-300">
                            รองรับทั้งเงินโอน พร้อมเพย์ และเงินสด พร้อมระบุวันที่และเวลาที่ชำระ
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link
                        href={eventsHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:border-cyan-200 hover:bg-cyan-500/20"
                    >
                        <CalendarDays className="h-3.5 w-3.5" />
                        กิจกรรมชมรม
                    </Link>
                    <Link
                        href={categoriesHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:border-emerald-300 hover:bg-emerald-500/25"
                    >
                        <FolderCog className="h-3.5 w-3.5" />
                        หมวดรายรับ–รายจ่าย
                    </Link>
                </div>
            </div>

            {/* แจ้งผลสำเร็จ */}
            {successInfo && (
                <div
                    role="status"
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-400/70 bg-emerald-500/15 p-4 text-sm text-emerald-100"
                >
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" />
                    <div>
                        <p className="font-bold text-white">
                            บันทึกรายการสำเร็จ • รหัสอ้างอิง <span className="font-mono">{successInfo.refCode}</span>
                        </p>
                        <p className="text-xs text-emerald-100/90">
                            สถานะปัจจุบัน:{' '}
                            {successInfo.status === 'VERIFIED'
                                ? 'ยืนยันการรับเงินเรียบร้อยแล้ว'
                                : 'รอเหรัญญิกตรวจสอบหลักฐานและยืนยันรายการ'}
                        </p>
                    </div>
                </div>
            )}

            {/* แจ้งเตือน Error */}
            {errorMsg && (
                <div
                    role="alert"
                    className="rounded-xl border border-amber-400/70 bg-amber-500/15 px-4 py-3 text-sm text-amber-100"
                >
                    {errorMsg}
                </div>
            )}

            <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12">
                {/* คอลัมน์ซ้าย: ฟอร์มกรอกข้อมูล */}
                <div className="space-y-5 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-5 lg:col-span-7">
                    {/* Honeypot */}
                    <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        className="hidden"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        name="website"
                    />

                    {/* 1) ข้อมูลผู้ชำระ */}
                    <section className="space-y-3">
                        <h2 className="text-sm font-bold text-white">1. ข้อมูลผู้ชำระ / ผู้บริจาค</h2>

                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    ['MEMBER', 'สมาชิกชมรม'],
                                    ['NON_MEMBER', 'บุคคลทั่วไป'],
                                    ['ANONYMOUS', 'ไม่ประสงค์ออกนาม'],
                                ] as Array<[PayerType, string]>
                            ).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setPayerType(key)}
                                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${payerType === key
                                            ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                                            : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                                        }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        {mode === 'TREASURER' && payerType === 'MEMBER' && members.length > 0 && (
                            <div className="grid gap-2 sm:grid-cols-2">
                                <div>
                                    <label className={labelCls}>ค้นหาชื่อ / เลขสมาชิก</label>
                                    <input
                                        className={inputCls}
                                        value={memberSearch}
                                        onChange={(e) => setMemberSearch(e.target.value)}
                                        placeholder="พิมพ์ชื่อหรือเลขทะเบียน..."
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>เลือกจากทะเบียนสมาชิก</label>
                                    <select
                                        className={inputCls}
                                        value={selectedMemberId}
                                        onChange={(e) => handleSelectMember(e.target.value)}
                                    >
                                        <option value="">-- เลือกสมาชิก --</option>
                                        {filteredMembers.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.member_no ? `[${m.member_no}] ` : ''}
                                                {[m.prefix, m.first_name, m.last_name].filter(Boolean).join(' ')}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        {payerType !== 'ANONYMOUS' && (
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <label className={labelCls}>ชื่อ–สกุล / หน่วยงานผู้ชำระ *</label>
                                    <input
                                        required
                                        className={inputCls}
                                        value={payerName}
                                        onChange={(e) => setPayerName(e.target.value)}
                                        placeholder="เช่น พ.ต.อ.สมชาย ใจดี หรือ ห้างร้าน..."
                                    />
                                </div>
                                {payerType === 'MEMBER' && mode === 'PUBLIC' && (
                                    <div>
                                        <label className={labelCls}>เลขทะเบียนสมาชิก (ถ้าจำได้)</label>
                                        <input
                                            className={inputCls}
                                            value={reportedMemberNo}
                                            onChange={(e) => setReportedMemberNo(e.target.value)}
                                            placeholder="เช่น 015"
                                        />
                                    </div>
                                )}
                                <div>
                                    <label className={labelCls}>เบอร์โทรศัพท์ (เพื่อติดต่อยืนยัน)</label>
                                    <input
                                        type="tel"
                                        className={inputCls}
                                        value={payerPhone}
                                        onChange={(e) => setPayerPhone(e.target.value)}
                                        placeholder="08x-xxx-xxxx"
                                    />
                                </div>
                                <div className={payerType === 'MEMBER' && mode === 'PUBLIC' ? 'sm:col-span-2' : ''}>
                                    <label className={labelCls}>อีเมล (ถ้ามี)</label>
                                    <input
                                        type="email"
                                        className={inputCls}
                                        value={payerEmail}
                                        onChange={(e) => setPayerEmail(e.target.value)}
                                        placeholder="name@example.com"
                                    />
                                </div>
                            </div>
                        )}
                    </section>

                    {/* 2) เลือกกิจกรรม (ไม่บังคับ) + รายการรับชำระ */}
                    <section className="space-y-3 border-t border-white/15 pt-4">
                        <h2 className="text-sm font-bold text-white">2. วัตถุประสงค์ / กิจกรรมและยอดเงิน</h2>

                        {openEvents.length > 0 && (
                            <div>
                                <label className={labelCls}>ผูกกับกิจกรรมของชมรม (ถ้ามี)</label>
                                <select
                                    className={inputCls}
                                    value={selectedEventId}
                                    onChange={(e) => handleSelectEvent(e.target.value)}
                                >
                                    <option value="">-- ไม่ผูกกิจกรรม (บริจาคทั่วไป / รายรับอื่น ๆ) --</option>
                                    {openEvents.map((ev) => (
                                        <option key={ev.id} value={ev.id}>
                                            [ปี {ev.fiscal_year_be}] {ev.title_th}
                                            {ev.default_fee_amount ? ` (${formatMoney(ev.default_fee_amount)} บาท)` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="space-y-2.5">
                            {items.map((row, idx) => (
                                <div
                                    key={row.key}
                                    className="grid gap-2 rounded-xl border border-white/15 bg-black/20 p-3 sm:grid-cols-12"
                                >
                                    <div className="sm:col-span-4">
                                        <label className="mb-1 block text-[11px] text-slate-300">หมวดรายรับ</label>
                                        <select
                                            className={inputCls}
                                            value={row.categoryId}
                                            onChange={(e) => {
                                                const cat = incomeCategories.find((c) => c.id === e.target.value);
                                                setItems((prev) =>
                                                    prev.map((it) =>
                                                        it.key === row.key
                                                            ? {
                                                                ...it,
                                                                categoryId: e.target.value,
                                                                itemCode: cat?.code ?? 'OTHER_INCOME',
                                                                labelTh: cat ? cat.label_th : it.labelTh,
                                                            }
                                                            : it
                                                    )
                                                );
                                            }}
                                        >
                                            <option value="">-- เลือกหมวด / กำหนดเอง --</option>
                                            {incomeCategories.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.label_th}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="sm:col-span-5">
                                        <label className="mb-1 block text-[11px] text-slate-300">รายละเอียดรายการ *</label>
                                        <input
                                            required
                                            className={inputCls}
                                            value={row.labelTh}
                                            onChange={(e) =>
                                                setItems((prev) =>
                                                    prev.map((it) =>
                                                        it.key === row.key ? { ...it, labelTh: e.target.value } : it
                                                    )
                                                )
                                            }
                                            placeholder="เช่น ร่วมบริจาคสมทบทุน..."
                                        />
                                    </div>
                                    <div className="sm:col-span-3">
                                        <label className="mb-1 block text-[11px] text-slate-300">จำนวนเงิน (บาท) *</label>
                                        <div className="flex gap-1">
                                            <input
                                                required
                                                inputMode="decimal"
                                                className={`${inputCls} text-right font-mono`}
                                                value={row.amount}
                                                onChange={(e) =>
                                                    setItems((prev) =>
                                                        prev.map((it) =>
                                                            it.key === row.key
                                                                ? { ...it, amount: e.target.value.replace(/[^\d.]/g, '') }
                                                                : it
                                                        )
                                                    )
                                                }
                                                placeholder="0"
                                            />
                                            {items.length > 1 && idx > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setItems((prev) => prev.filter((it) => it.key !== row.key))}
                                                    className="rounded-lg border border-red-400/50 px-2 text-red-200 hover:bg-red-500/15"
                                                    title="ลบแถว"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                                {PRESET_AMOUNTS.map((amt) => (
                                    <button
                                        key={amt}
                                        type="button"
                                        onClick={() =>
                                            setItems((prev) =>
                                                prev.map((it, idx) => (idx === 0 ? { ...it, amount: String(amt) } : it))
                                            )
                                        }
                                        className="rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] text-slate-200 hover:border-[var(--assoc-border,#98FB98)] hover:text-white"
                                    >
                                        +{formatMoney(amt)}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setItems((prev) => [
                                        ...prev,
                                        {
                                            key: `row-${Date.now()}`,
                                            categoryId: '',
                                            itemCode: 'OTHER_INCOME',
                                            labelTh: '',
                                            amount: '',
                                        },
                                    ])
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-white/25 px-2.5 py-1 text-xs text-white hover:border-[var(--assoc-border,#98FB98)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                เพิ่มรายการย่อย (1 สลิปหลายรายการ)
                            </button>
                        </div>
                    </section>

                    {/* 3) รูปแบบการชำระ + วันและเวลา */}
                    <section className="space-y-3 border-t border-white/15 pt-4">
                        <h2 className="text-sm font-bold text-white">3. วิธีชำระ วันที่ และเวลา</h2>

                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    ['BANK_TRANSFER', 'โอนเงินธนาคาร', Landmark],
                                    ['PROMPTPAY', 'พร้อมเพย์ (QR)', QrCode],
                                    ['CASH', 'เงินสด', Banknote],
                                ] as Array<[OtherPaymentMethod, string, typeof Landmark]>
                            ).map(([mKey, mLabel, Icon]) => (
                                <button
                                    key={mKey}
                                    type="button"
                                    onClick={() => setPaymentMethod(mKey)}
                                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${paymentMethod === mKey
                                            ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                                            : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                                        }`}
                                >
                                    <Icon className="h-4 w-4" style={{ color: paymentMethod === mKey ? theme.borderAccent : undefined }} />
                                    {mLabel}
                                </button>
                            ))}
                        </div>

                        {paymentMethod !== 'CASH' && (
                            <div className="space-y-2">
                                <label className={labelCls}>เลือกบัญชีเงินฝากปลายทางที่รับโอน *</label>
                                <select
                                    required
                                    className={inputCls}
                                    value={bankAccountId}
                                    onChange={(e) => setBankAccountId(e.target.value)}
                                >
                                    {bankAccounts.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.account_label} — {b.bank_name_th} ({b.account_number})
                                        </option>
                                    ))}
                                </select>
                                {selectedBank && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-300/40 bg-cyan-500/10 p-3 text-xs">
                                        <div>
                                            <p className="font-semibold text-white">{selectedBank.bank_name_th}</p>
                                            <p className="text-slate-200">
                                                ชื่อบัญชี: <span className="font-medium text-white">{selectedBank.account_name_th}</span>
                                            </p>
                                            <p className="font-mono text-sm font-bold text-cyan-200">
                                                {selectedBank.account_number}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => copyText(selectedBank.account_number_digits, 'acc')}
                                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/60 px-2.5 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/20"
                                        >
                                            <Copy className="h-3.5 w-3.5" />
                                            {copiedKey === 'acc' ? 'คัดลอกแล้ว' : 'คัดลอกเลขบัญชี'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className={labelCls}>
                                    {paymentMethod === 'CASH' ? 'วันที่ชำระเงินสด *' : 'วันที่โอนตามสลิป *'}
                                </label>
                                <ThaiDatePicker
                                    required
                                    compact
                                    maxDateISO={todayISO}
                                    value={paymentDate}
                                    onChange={setPaymentDate}
                                    optionBg={theme.bgPrimary}
                                    accentColor={theme.borderAccent}
                                />
                            </div>

                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-xs font-medium text-slate-200">
                                        {paymentMethod === 'CASH' ? 'เวลาที่ชำระ (24 ชม.) *' : 'เวลาที่โอนตามสลิป (24 ชม.) *'}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setPaymentTime(getCurrentTimeHHMM())}
                                        className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                                        style={{ color: theme.borderAccent }}
                                    >
                                        <Clock className="h-3 w-3" /> ตอนนี้
                                    </button>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <select
                                        required
                                        aria-label="ชั่วโมง"
                                        className={inputCls}
                                        value={hourVal ?? '00'}
                                        onChange={(e) => setPaymentTime(`${e.target.value}:${minuteVal ?? '00'}`)}
                                    >
                                        {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')).map((h) => (
                                            <option key={h} value={h}>
                                                {h} นาฬิกา
                                            </option>
                                        ))}
                                    </select>
                                    <select
                                        required
                                        aria-label="นาที"
                                        className={inputCls}
                                        value={minuteVal ?? '00'}
                                        onChange={(e) => setPaymentTime(`${hourVal ?? '00'}:${e.target.value}`)}
                                    >
                                        {Array.from({ length: 60 }, (_, m) => String(m).padStart(2, '0')).map((m) => (
                                            <option key={m} value={m}>
                                                {m} นาที
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <p className="mt-1 text-[11px] text-slate-300">
                                    เวลาที่ระบุ: <span className="font-mono font-semibold text-white">{paymentTime} น.</span>
                                </p>
                            </div>
                        </div>

                        <div>
                            <label className={labelCls}>หมายเหตุเพิ่มเติม</label>
                            <input
                                className={inputCls}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="เช่น ขอรับใบเสร็จกระดาษ / โอนผ่านบัญชีครอบครัว"
                            />
                        </div>

                        {mode === 'TREASURER' && (
                            <label className="flex items-center gap-2 text-xs text-slate-200">
                                <input
                                    type="checkbox"
                                    checked={autoVerify}
                                    onChange={(e) => setAutoVerify(e.target.checked)}
                                />
                                ยืนยันรายการรับเงินทันที (ตรวจเงินเข้าบัญชี/รับเงินสดเรียบร้อยแล้ว)
                            </label>
                        )}
                    </section>
                </div>

                {/* คอลัมน์ขวา: แนบสลิป + สรุปยอด + ปุ่มบันทึก */}
                <div className="space-y-4 lg:col-span-5">
                    <div className="rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-5">
                        <h2 className="mb-2 text-sm font-bold text-white">
                            {paymentMethod === 'CASH'
                                ? 'ภาพถ่ายใบเสร็จ/หลักฐานรับเงินสด (ไม่บังคับ)'
                                : mode === 'PUBLIC'
                                    ? 'อัปโหลดภาพสลิปโอนเงิน *'
                                    : 'อัปโหลดภาพสลิปโอนเงิน (แนะนำ)'}
                        </h2>

                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/25 bg-black/20 p-5 text-center transition hover:border-[var(--assoc-border,#98FB98)]">
                            <Upload className="mb-2 h-6 w-6" style={{ color: theme.borderAccent }} />
                            <span className="text-xs font-semibold text-white">
                                {slipFile ? slipFile.name : 'แตะเพื่อเลือกรูปสลิป (JPG / PNG / WebP)'}
                            </span>
                            <span className="mt-1 text-[11px] text-slate-300">
                                ระบบย่อขนาดรูปให้อัตโนมัติ (สูงสุด 2 MB)
                            </span>
                            <input type="file" accept="image/*" className="hidden" onChange={handlePickFile} />
                        </label>

                        {slipPreviewUrl && (
                            <div className="mt-3 overflow-hidden rounded-xl border border-white/15 bg-black/40 p-2">
                                <img
                                    src={slipPreviewUrl}
                                    alt="ตัวอย่างสลิป"
                                    className="mx-auto max-h-64 rounded-lg object-contain"
                                />
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-[var(--assoc-border,#98FB98)]/50 bg-[var(--assoc-modal,#002B49)] p-5">
                        <h2 className="text-sm font-bold text-white">สรุปรายการที่จะบันทึก</h2>
                        <div className="mt-3 divide-y divide-white/10 text-xs">
                            {items.map((it) => (
                                <div key={it.key} className="flex justify-between gap-2 py-2">
                                    <span className="text-slate-200">{it.labelTh || '(ยังไม่ระบุรายการ)'}</span>
                                    <span className="font-mono text-white">
                                        {formatMoney(Number(it.amount.replace(/,/g, '')) || 0)}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <div className="mt-3 flex items-baseline justify-between border-t border-white/20 pt-3">
                            <span className="text-sm font-semibold text-white">รวมเป็นเงิน</span>
                            <span className="text-2xl font-bold" style={{ color: theme.borderAccent }}>
                                {formatMoney(totalAmount)} บาท
                            </span>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-300">
                            <ShieldCheck className="h-4 w-4 text-emerald-300" />
                            <span>
                                วันที่/เวลาที่บันทึก: <strong className="text-white">{paymentDate} {paymentTime} น.</strong>
                            </span>
                        </div>

                        <button
                            type="submit"
                            disabled={isPending || totalAmount <= 0}
                            className="mt-4 h-11 w-full rounded-xl text-sm font-bold text-[#0a1128] transition disabled:opacity-50"
                            style={{ backgroundColor: theme.btnPrimary || '#facc15' }}
                        >
                            {isPending ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันบันทึกการชำระเงิน'}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}