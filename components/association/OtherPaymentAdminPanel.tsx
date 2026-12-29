// components/association/OtherPaymentAdminPanel.tsx
'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    CalendarPlus,
    CheckCircle2,
    ExternalLink,
    Eye,
    Receipt,
    Trash2,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import { OtherPaymentForm } from './OtherPaymentForm';
import { ThaiDatePicker } from './ThaiDatePicker';
import {
    cancelEventExpenseAction,
    createAssocEventAction,
    createEventExpenseAction,
    getOtherSlipSignedUrlAction,
    reviewOtherReceiptAction,
    toggleAssocEventStatusAction,
} from '@/lib/association/other-payment-actions';
import type {
    AssocEventOption,
    EventExpenseRow,
    EventSummaryRow,
    FinanceCategoryOption,
    MemberPickerOption,
    OtherBankOption,
    OtherPaymentMethod,
    OtherReceiptRow,
    PublicAssocHeader,
} from '@/lib/association/other-payment-types';

type TabKey = 'entry' | 'history' | 'events';
type ToastState = { ok: boolean; text: string } | null;

interface Props {
    association: PublicAssocHeader;
    todayISO: string;
    defaultTimeHHMM: string;
    currentFY: number;
    theme: { bgPrimary: string; bgModal: string; borderAccent: string; btnPrimary: string };
    bankAccounts: OtherBankOption[];
    categories: FinanceCategoryOption[];
    events: AssocEventOption[];
    eventSummaries: EventSummaryRow[];
    expenses: EventExpenseRow[];
    receipts: OtherReceiptRow[];
    members: MemberPickerOption[];
}

const RECEIPT_STATUS_TH: Record<string, string> = {
    VERIFIED: 'ยืนยันแล้ว',
    PENDING: 'รอตรวจสอบ',
    REJECTED: 'ปฏิเสธ',
};

const EVENT_STATUS_TH: Record<string, string> = {
    DRAFT: 'ฉบับร่าง',
    OPEN: 'เปิดรับ',
    CLOSED: 'ปิดรับ',
    COMPLETED: 'เสร็จสิ้น',
    CANCELLED: 'ยกเลิก',
};

const OPT_STYLE = { backgroundColor: '#0a1128', color: '#ffffff' } as const;

function money(n: number) {
    const safe = Number.isFinite(n) ? n : 0;
    return safe.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** เลือกสีตัวอักษรขาวหรือเข้มให้ตัดกับสีปุ่ม theme.btnPrimary อัตโนมัติ */
function getReadableTextColor(bgColor?: string): string {
    const fallback = '#ffffff';
    if (!bgColor) return fallback;
    const trimmed = bgColor.trim();
    const m3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
    const m6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
    let r: number;
    let g: number;
    let b: number;

    if (m3) {
        r = parseInt(m3[1][0] + m3[1][0], 16);
        g = parseInt(m3[1][1] + m3[1][1], 16);
        b = parseInt(m3[1][2] + m3[1][2], 16);
    } else if (m6) {
        r = parseInt(m6[1].slice(0, 2), 16);
        g = parseInt(m6[1].slice(2, 4), 16);
        b = parseInt(m6[1].slice(4, 6), 16);
    } else {
        return fallback;
    }

    const toLinear = (v: number) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    return luminance > 0.19 ? '#0a1128' : '#ffffff';
}

/** อ่าน error จาก Server Action ได้อย่างปลอดภัยทั้งกรณีคืนค่า { ok, error } หรือ void */
function readActionError(res: unknown): string | null {
    if (res && typeof res === 'object' && 'ok' in res) {
        const parsed = res as { ok?: boolean; error?: string };
        if (parsed.ok === false) return parsed.error || 'ดำเนินการไม่สำเร็จ';
    }
    return null;
}

export function OtherPaymentAdminPanel({
    association,
    todayISO,
    defaultTimeHHMM,
    currentFY,
    theme,
    bankAccounts,
    categories,
    events,
    eventSummaries,
    expenses,
    receipts,
    members,
}: Props) {
    const router = useRouter();
    const [tab, setTab] = useState<TabKey>('entry');
    const [isPending, startTransition] = useTransition();
    const [toast, setToast] = useState<ToastState>(null);
    const [slipModalUrl, setSlipModalUrl] = useState<string | null>(null);

    // ฟอร์มสร้างกิจกรรมใหม่
    const [evTitle, setEvTitle] = useState('');
    const [evFY, setEvFY] = useState(currentFY);
    const [evDate, setEvDate] = useState('');
    const [evLocation, setEvLocation] = useState('');
    const [evFee, setEvFee] = useState('');
    const [evBankId, setEvBankId] = useState(bankAccounts[0]?.id ?? '');
    const [evPublic, setEvPublic] = useState(true);

    // ฟอร์มบันทึกรายจ่ายกิจกรรม
    const [expEventId, setExpEventId] = useState(events[0]?.id ?? '');
    const [expDate, setExpDate] = useState(todayISO);
    const [expDesc, setExpDesc] = useState('');
    const [expVendor, setExpVendor] = useState('');
    const [expAmount, setExpAmount] = useState('');
    const [expMethod, setExpMethod] = useState<OtherPaymentMethod>('BANK_TRANSFER');

    useEffect(() => {
        if (!slipModalUrl) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSlipModalUrl(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [slipModalUrl]);

    const encodedSlug = encodeURIComponent(association.slug);
    const pendingCount = receipts.filter((r) => r.status === 'PENDING').length;

    const btnBg = theme.btnPrimary?.trim() || '#facc15';
    const btnTextColor = getReadableTextColor(btnBg);

    const inputCls =
        'h-10 w-full rounded-lg border border-white/25 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 [color-scheme:dark] focus:border-[var(--assoc-border,#98FB98)] focus:outline-none';
    const labelCls = 'mb-1 block text-xs font-medium text-slate-200';

    return (
        <div className="space-y-5">
            {/* แถบสลับหน้าในระบบหลังบ้าน + ลิงก์แชร์หน้าสาธารณะ */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2">
                    {(
                        [
                            ['entry', 'บันทึกรับเงินอื่น ๆ', Receipt],
                            ['history', `ประวัติ / รอตรวจสอบ (${pendingCount})`, CheckCircle2],
                            ['events', `กิจกรรม & รายจ่าย (${events.length})`, CalendarPlus],
                        ] as Array<[TabKey, string, typeof Receipt]>
                    ).map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => {
                                setTab(key);
                                setToast(null);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition ${
                                tab === key
                                    ? 'border-2 border-[var(--assoc-border,#98FB98)] bg-[var(--assoc-modal,#002B49)] text-white shadow-md'
                                    : 'border border-white/25 bg-[#0a1128]/90 text-slate-100 hover:border-white/50 hover:bg-[#0a1128]'
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link
                        href={`/smartassociation/${encodedSlug}/finance/dues`}
                        className="inline-flex items-center rounded-lg border border-white/25 bg-[#0a1128]/90 px-3 py-1.5 font-medium text-white transition hover:border-[var(--assoc-border,#98FB98)] hover:bg-[#0a1128]"
                    >
                        หน้าค่าบำรุง (บัญชี 1)
                    </Link>
                    <Link
                        href={`/smartassociation/${encodedSlug}/dashboard`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0a1128]/90 px-3 py-1.5 font-medium text-white transition hover:border-[var(--assoc-border,#98FB98)] hover:bg-[#0a1128]"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        กลับแดชบอร์ด
                    </Link>
                    <Link
                        href={`/a/${encodedSlug}/payments/other`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/70 bg-[#0a1128]/95 px-3 py-1.5 font-medium text-cyan-200 transition hover:border-cyan-200 hover:bg-[#0a1128]"
                    >
                        <ExternalLink className="h-3.5 w-3.5" />
                        เปิดหน้าฟอร์มสำหรับผู้จ่าย
                    </Link>
                </div>
            </div>

            {toast && (
                <div
                    role="status"
                    className={`sticky top-3 z-30 flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-2.5 text-sm shadow-lg ${
                        toast.ok
                            ? 'border-emerald-400 bg-emerald-950 text-emerald-50'
                            : 'border-amber-400 bg-amber-950 text-amber-50'
                    }`}
                >
                    <span>{toast.text}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        aria-label="ปิดข้อความแจ้งเตือน"
                        className="rounded p-0.5 opacity-80 hover:opacity-100"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            )}

            {/* TAB 1: บันทึกรับเงิน */}
            {tab === 'entry' && (
                <OtherPaymentForm
                    mode="TREASURER"
                    association={association}
                    todayISO={todayISO}
                    defaultTimeHHMM={defaultTimeHHMM}
                    theme={theme}
                    bankAccounts={bankAccounts}
                    categories={categories}
                    events={events}
                    members={members}
                />
            )}

            {/* TAB 2: ประวัติ / ตรวจสอบสลิป */}
            {tab === 'history' && (
                <div className="rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 shadow-lg">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] text-left text-xs">
                            <thead className="border-b border-white/15 text-slate-200">
                                <tr>
                                    <th className="py-2 pr-2">วันที่ / เวลา</th>
                                    <th className="py-2 pr-2">ผู้ชำระ</th>
                                    <th className="py-2 pr-2">วิธี / บัญชี</th>
                                    <th className="py-2 pr-2">กิจกรรม / รายการ</th>
                                    <th className="py-2 pr-2 text-right">จำนวนเงิน</th>
                                    <th className="py-2 pr-2 text-center">สถานะ</th>
                                    <th className="py-2 text-right">จัดการ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                                {receipts.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-8 text-center text-slate-200">
                                            ยังไม่มีรายการรับเงินหรือสลิปรอตรวจสอบ
                                        </td>
                                    </tr>
                                ) : (
                                    receipts.map((r) => (
                                        <tr key={r.id}>
                                            <td className="py-2.5 pr-2 font-mono text-slate-100">
                                                {r.payment_date}
                                                {r.payment_time ? (
                                                    <div className="text-[11px] text-slate-300">
                                                        {r.payment_time.slice(0, 5)} น.
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="py-2.5 pr-2">
                                                <div className="font-medium text-white">{r.payer_name}</div>
                                                {r.payer_phone && (
                                                    <div className="text-[11px] text-slate-300">{r.payer_phone}</div>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-2 text-slate-200">
                                                <div>
                                                    {r.payment_method === 'CASH'
                                                        ? 'เงินสด'
                                                        : r.bank_account_label || '-'}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-2 text-slate-100">
                                                {r.event_title && (
                                                    <div className="text-[11px] font-semibold text-cyan-200">
                                                        กิจกรรม: {r.event_title}
                                                    </div>
                                                )}
                                                {r.items.map((it, idx) => (
                                                    <div key={idx}>{it.item_label_th}</div>
                                                ))}
                                            </td>
                                            <td className="py-2.5 pr-2 text-right font-mono font-semibold text-white">
                                                {money(r.total_amount)}
                                            </td>
                                            <td className="py-2.5 pr-2 text-center">
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                                        r.status === 'VERIFIED'
                                                            ? 'bg-emerald-950 text-emerald-200 ring-1 ring-emerald-400/70'
                                                            : r.status === 'PENDING'
                                                            ? 'bg-amber-950 text-amber-200 ring-1 ring-amber-400/70'
                                                            : 'bg-rose-950 text-rose-200 ring-1 ring-rose-400/70'
                                                    }`}
                                                >
                                                    {RECEIPT_STATUS_TH[r.status] ?? r.status}
                                                </span>
                                            </td>
                                            <td className="py-2.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {r.slip_storage_path && (
                                                        <button
                                                            type="button"
                                                            disabled={isPending}
                                                            onClick={() =>
                                                                startTransition(async () => {
                                                                    const res = await getOtherSlipSignedUrlAction(
                                                                        association.slug,
                                                                        r.slip_storage_path!
                                                                    );
                                                                    if (res.ok) setSlipModalUrl(res.url);
                                                                    else
                                                                        setToast({
                                                                            ok: false,
                                                                            text: res.error || 'เปิดภาพสลิปไม่สำเร็จ',
                                                                        });
                                                                })
                                                            }
                                                            className="inline-flex items-center gap-1 rounded border border-cyan-300/70 bg-[#0a1128] px-2 py-1 text-[11px] text-cyan-200 hover:bg-cyan-950 disabled:opacity-50"
                                                        >
                                                            <Eye className="h-3.5 w-3.5" /> สลิป
                                                        </button>
                                                    )}
                                                    {r.status === 'PENDING' && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={isPending}
                                                                onClick={() =>
                                                                    startTransition(async () => {
                                                                        const res = await reviewOtherReceiptAction(
                                                                            association.slug,
                                                                            r.id,
                                                                            'VERIFIED'
                                                                        );
                                                                        const err = readActionError(res);
                                                                        if (err) {
                                                                            setToast({ ok: false, text: err });
                                                                        } else {
                                                                            setToast({
                                                                                ok: true,
                                                                                text: `ยืนยันรายการของ ${r.payer_name} เรียบร้อยแล้ว`,
                                                                            });
                                                                            router.refresh();
                                                                        }
                                                                    })
                                                                }
                                                                className="inline-flex items-center gap-1 rounded border border-emerald-400/70 bg-emerald-950 px-2 py-1 text-[11px] text-emerald-100 hover:bg-emerald-900 disabled:opacity-50"
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" /> ยืนยัน
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isPending}
                                                                onClick={() => {
                                                                    if (
                                                                        !window.confirm(
                                                                            `ต้องการปฏิเสธรายการของ "${r.payer_name}" ใช่หรือไม่?`
                                                                        )
                                                                    ) {
                                                                        return;
                                                                    }
                                                                    startTransition(async () => {
                                                                        const res = await reviewOtherReceiptAction(
                                                                            association.slug,
                                                                            r.id,
                                                                            'REJECTED',
                                                                            'หลักฐานไม่ถูกต้อง'
                                                                        );
                                                                        const err = readActionError(res);
                                                                        if (err) {
                                                                            setToast({ ok: false, text: err });
                                                                        } else {
                                                                            setToast({
                                                                                ok: true,
                                                                                text: `ปฏิเสธรายการของ ${r.payer_name} แล้ว`,
                                                                            });
                                                                            router.refresh();
                                                                        }
                                                                    });
                                                                }}
                                                                className="inline-flex items-center gap-1 rounded border border-rose-400/70 bg-rose-950 px-2 py-1 text-[11px] text-rose-100 hover:bg-rose-900 disabled:opacity-50"
                                                            >
                                                                <XCircle className="h-3.5 w-3.5" /> ปฏิเสธ
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 3: กำหนดกิจกรรม + บันทึกรายจ่ายต่อกิจกรรม */}
            {tab === 'events' && (
                <div className="space-y-5">
                    {/* สรุปคงเหลือสุทธิรายกิจกรรม */}
                    {eventSummaries.length === 0 ? (
                        <div className="rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-5 text-center text-sm text-slate-200 shadow-lg">
                            ยังไม่มีกิจกรรม — เริ่มสร้างกิจกรรมแรกได้จากแบบฟอร์ม &ldquo;สร้างกิจกรรมใหม่&rdquo; ด้านล่างครับ
                        </div>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {eventSummaries.map((ev) => {
                                const encodedEventId = encodeURIComponent(ev.event_id);
                                return (
                                    <div
                                        key={ev.event_id}
                                        className="flex flex-col justify-between rounded-xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 text-xs shadow-lg"
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="font-bold text-white">{ev.title_th}</p>
                                                <span className="shrink-0 rounded bg-[#0a1128] px-2 py-0.5 text-[10px] font-medium text-slate-100">
                                                    {EVENT_STATUS_TH[ev.status] ?? ev.status}
                                                </span>
                                            </div>
                                            <p className="mt-0.5 text-[11px] text-slate-200">
                                                ปีบัญชี {ev.fiscal_year_be}{' '}
                                                {ev.event_date ? `• ${ev.event_date}` : ''}
                                            </p>
                                            <div className="mt-3 space-y-1 border-t border-white/15 pt-2">
                                                <div className="flex justify-between text-emerald-200">
                                                    <span>รายรับ (ยืนยันแล้ว)</span>
                                                    <span className="font-mono">
                                                        {money(ev.total_income_verified)}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between text-amber-200">
                                                    <span>รายจ่ายจริง</span>
                                                    <span className="font-mono">
                                                        {money(ev.total_expense)}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between border-t border-white/15 pt-1 font-bold text-white">
                                                    <span>คงเหลือสุทธิ</span>
                                                    <span
                                                        className={`font-mono ${
                                                            ev.net_balance < 0
                                                                ? 'text-rose-300'
                                                                : 'text-emerald-200'
                                                        }`}
                                                    >
                                                        {money(ev.net_balance)} บาท
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-1.5 pt-2">
                                            <Link
                                                href={`/smartassociation/${encodedSlug}/events/${encodedEventId}/survey`}
                                                className="rounded border border-amber-300/70 bg-amber-950 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900"
                                            >
                                                ตั้งค่าแบบสำรวจ
                                            </Link>
                                            <Link
                                                href={`/a/${encodedSlug}/payments/other?eventId=${encodedEventId}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="rounded border border-cyan-300/70 bg-[#0a1128] px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-950"
                                            >
                                                ลิงก์ชำระเงินงานนี้
                                            </Link>
                                            {ev.status === 'OPEN' ? (
                                                <button
                                                    type="button"
                                                    disabled={isPending}
                                                    onClick={() =>
                                                        startTransition(async () => {
                                                            const res = await toggleAssocEventStatusAction(
                                                                association.slug,
                                                                ev.event_id,
                                                                'CLOSED'
                                                            );
                                                            const err = readActionError(res);
                                                            if (err) setToast({ ok: false, text: err });
                                                            else {
                                                                setToast({
                                                                    ok: true,
                                                                    text: `ปิดรับกิจกรรม "${ev.title_th}" แล้ว`,
                                                                });
                                                                router.refresh();
                                                            }
                                                        })
                                                    }
                                                    className="rounded border border-white/25 bg-[#0a1128] px-2.5 py-1 text-[11px] text-slate-100 hover:border-white disabled:opacity-50"
                                                >
                                                    ปิดรับ
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={isPending}
                                                    onClick={() =>
                                                        startTransition(async () => {
                                                            const res = await toggleAssocEventStatusAction(
                                                                association.slug,
                                                                ev.event_id,
                                                                'OPEN'
                                                            );
                                                            const err = readActionError(res);
                                                            if (err) setToast({ ok: false, text: err });
                                                            else {
                                                                setToast({
                                                                    ok: true,
                                                                    text: `เปิดรับกิจกรรม "${ev.title_th}" แล้ว`,
                                                                });
                                                                router.refresh();
                                                            }
                                                        })
                                                    }
                                                    className="rounded border border-emerald-400/70 bg-emerald-950 px-2.5 py-1 text-[11px] text-emerald-100 hover:bg-emerald-900 disabled:opacity-50"
                                                >
                                                    เปิดรับใหม่
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div className="grid gap-5 lg:grid-cols-2">
                        {/* ฟอร์มสร้างกิจกรรม */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const cleanTitle = evTitle.trim();
                                if (!cleanTitle) {
                                    setToast({ ok: false, text: 'กรุณาระบุชื่อกิจกรรม' });
                                    return;
                                }
                                if (!Number.isInteger(evFY) || evFY < 2550 || evFY > 2700) {
                                    setToast({
                                        ok: false,
                                        text: 'กรุณาระบุปีบัญชี พ.ศ. ระหว่าง 2550 ถึง 2700',
                                    });
                                    return;
                                }
                                const feeValue = evFee.trim() !== '' ? Number(evFee) : null;
                                if (feeValue !== null && (!Number.isFinite(feeValue) || feeValue < 0)) {
                                    setToast({
                                        ok: false,
                                        text: 'ค่าลงทะเบียนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป',
                                    });
                                    return;
                                }

                                setToast(null);
                                startTransition(async () => {
                                    const res = await createAssocEventAction(association.slug, {
                                        titleTh: cleanTitle,
                                        fiscalYearBE: evFY,
                                        eventDate: evDate || undefined,
                                        locationTh: evLocation.trim() || undefined,
                                        defaultFeeAmount: feeValue,
                                        defaultBankAccountId: evBankId || null,
                                        isPublic: evPublic,
                                    });
                                    if (!res.ok) {
                                        setToast({
                                            ok: false,
                                            text: res.error || 'สร้างกิจกรรมไม่สำเร็จ',
                                        });
                                    } else {
                                        setEvTitle('');
                                        setEvDate('');
                                        setEvLocation('');
                                        setEvFee('');
                                        if (res.eventId) setExpEventId(res.eventId);
                                        setToast({
                                            ok: true,
                                            text: `สร้างกิจกรรม "${cleanTitle}" เรียบร้อยแล้ว`,
                                        });
                                        router.refresh();
                                    }
                                });
                            }}
                            className="space-y-3 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 shadow-lg"
                        >
                            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                                <CalendarPlus className="h-4 w-4 text-white" />
                                สร้างกิจกรรมใหม่ (รองรับหลายกิจกรรมต่อปี)
                            </h3>

                            <div>
                                <label className={labelCls}>ชื่อกิจกรรม *</label>
                                <input
                                    required
                                    className={inputCls}
                                    placeholder="เช่น งานสังสรรค์ปีใหม่ 2570"
                                    value={evTitle}
                                    onChange={(e) => setEvTitle(e.target.value)}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className={labelCls}>ปีบัญชี พ.ศ. *</label>
                                    <input
                                        required
                                        type="number"
                                        min={2550}
                                        max={2700}
                                        className={inputCls}
                                        value={evFY}
                                        onChange={(e) => setEvFY(Number(e.target.value))}
                                        placeholder="เช่น 2570"
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>ค่าลงทะเบียน (บาท)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        className={inputCls}
                                        value={evFee}
                                        onChange={(e) => setEvFee(e.target.value)}
                                        placeholder="เว้นว่าง = ตามศรัทธา"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>
                                    วันที่จัดกิจกรรม (เลือกปีล่วงหน้าได้ 2 ปี)
                                </label>
                                <ThaiDatePicker
                                    compact
                                    futureYears={2}
                                    value={evDate}
                                    onChange={setEvDate}
                                    optionBg="#0a1128"
                                    accentColor={theme.borderAccent}
                                />
                            </div>

                            <div>
                                <label className={labelCls}>สถานที่จัดงาน (ถ้ามี)</label>
                                <input
                                    className={inputCls}
                                    placeholder="เช่น ห้องประชุมสวนป่ารีสอร์ท"
                                    value={evLocation}
                                    onChange={(e) => setEvLocation(e.target.value)}
                                />
                            </div>

                            <div>
                                <label className={labelCls}>บัญชีธนาคารแนะนำสำหรับรับชำระ</label>
                                <select
                                    className={inputCls}
                                    value={evBankId}
                                    onChange={(e) => setEvBankId(e.target.value)}
                                >
                                    <option value="" style={OPT_STYLE}>
                                        {bankAccounts.length === 0
                                            ? '-- ยังไม่มีบัญชีธนาคาร (เว้นว่างได้) --'
                                            : '-- ไม่ระบุบัญชีแนะนำ --'}
                                    </option>
                                    {bankAccounts.map((b) => (
                                        <option key={b.id} value={b.id} style={OPT_STYLE}>
                                            บัญชีแนะนำ: {b.account_label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <label className="flex items-center gap-2 text-xs text-slate-100">
                                <input
                                    type="checkbox"
                                    checked={evPublic}
                                    onChange={(e) => setEvPublic(e.target.checked)}
                                />
                                เปิดให้เลือกในหน้าชำระเงินสาธารณะ (/a/{association.slug}/payments/other)
                            </label>

                            <button
                                type="submit"
                                disabled={isPending}
                                className="h-10 w-full rounded-lg border border-white/25 text-xs font-bold shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                style={{ backgroundColor: btnBg, color: btnTextColor }}
                            >
                                {isPending ? 'กำลังสร้างกิจกรรม...' : '+ เพิ่มกิจกรรม'}
                            </button>
                        </form>

                        {/* ฟอร์มบันทึกรายจ่ายกิจกรรม */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const cleanDesc = expDesc.trim();
                                const amountNum = Number(expAmount);
                                if (!expEventId) {
                                    setToast({ ok: false, text: 'กรุณาเลือกกิจกรรมก่อนบันทึกรายจ่าย' });
                                    return;
                                }
                                if (!cleanDesc) {
                                    setToast({ ok: false, text: 'กรุณาระบุรายละเอียดรายการจ่าย' });
                                    return;
                                }
                                if (!Number.isFinite(amountNum) || amountNum <= 0) {
                                    setToast({
                                        ok: false,
                                        text: 'จำนวนเงินรายจ่ายต้องมากกว่า 0 บาท',
                                    });
                                    return;
                                }

                                setToast(null);
                                startTransition(async () => {
                                    const res = await createEventExpenseAction(association.slug, {
                                        eventId: expEventId,
                                        expenseDate: expDate,
                                        description: cleanDesc,
                                        vendorName: expVendor.trim(),
                                        amount: amountNum,
                                        paymentMethod: expMethod,
                                    });
                                    if (!res.ok) {
                                        setToast({
                                            ok: false,
                                            text: res.error || 'บันทึกรายจ่ายไม่สำเร็จ',
                                        });
                                    } else {
                                        setExpDesc('');
                                        setExpVendor('');
                                        setExpAmount('');
                                        setToast({
                                            ok: true,
                                            text: 'บันทึกรายจ่ายกิจกรรมเรียบร้อยแล้ว',
                                        });
                                        router.refresh();
                                    }
                                });
                            }}
                            className="space-y-3 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 shadow-lg"
                        >
                            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                                <Wallet className="h-4 w-4 text-white" />
                                บันทึกรายจ่ายที่เกี่ยวข้องกับกิจกรรม
                            </h3>

                            <div>
                                <label className={labelCls}>เลือกกิจกรรม *</label>
                                <select
                                    required
                                    className={inputCls}
                                    value={expEventId}
                                    onChange={(e) => setExpEventId(e.target.value)}
                                >
                                    <option value="" style={OPT_STYLE}>
                                        {events.length === 0
                                            ? '-- ยังไม่มีกิจกรรม กรุณาสร้างฝั่งซ้ายก่อน --'
                                            : '-- เลือกกิจกรรม --'}
                                    </option>
                                    {events.map((ev) => (
                                        <option key={ev.id} value={ev.id} style={OPT_STYLE}>
                                            [ปี {ev.fiscal_year_be}] {ev.title_th}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className={labelCls}>วันที่จ่ายเงิน *</label>
                                <ThaiDatePicker
                                    required
                                    compact
                                    value={expDate}
                                    onChange={setExpDate}
                                    optionBg="#0a1128"
                                    accentColor={theme.borderAccent}
                                />
                            </div>

                            <div>
                                <label className={labelCls}>รายละเอียดรายการจ่าย *</label>
                                <input
                                    required
                                    className={inputCls}
                                    placeholder="เช่น ค่าอาหาร / ค่าเช่าสถานที่"
                                    value={expDesc}
                                    onChange={(e) => setExpDesc(e.target.value)}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className={labelCls}>ร้านค้า / ผู้รับเงิน</label>
                                    <input
                                        className={inputCls}
                                        placeholder="ชื่อร้านหรือผู้รับเงิน"
                                        value={expVendor}
                                        onChange={(e) => setExpVendor(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>จำนวนเงิน (บาท) *</label>
                                    <input
                                        required
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        className={`${inputCls} text-right font-mono`}
                                        placeholder="0.00"
                                        value={expAmount}
                                        onChange={(e) => setExpAmount(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className={labelCls}>ช่องทางชำระเงิน *</label>
                                <select
                                    className={inputCls}
                                    value={expMethod}
                                    onChange={(e) =>
                                        setExpMethod(e.target.value as OtherPaymentMethod)
                                    }
                                >
                                    <option value="BANK_TRANSFER" style={OPT_STYLE}>
                                        โอนเงินบัญชี
                                    </option>
                                    <option value="PROMPTPAY" style={OPT_STYLE}>
                                        พร้อมเพย์
                                    </option>
                                    <option value="CASH" style={OPT_STYLE}>
                                        เงินสด
                                    </option>
                                </select>
                            </div>

                            <button
                                type="submit"
                                disabled={isPending || !expEventId}
                                className="h-10 w-full rounded-lg border border-emerald-400/80 bg-emerald-950 text-xs font-bold text-emerald-100 transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isPending ? 'กำลังบันทึก...' : '+ บันทึกรายจ่าย'}
                            </button>
                        </form>
                    </div>

                    {/* รายการรายจ่ายล่าสุด */}
                    {expenses.length > 0 && (
                        <div className="rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4 shadow-lg">
                            <h3 className="mb-2 text-sm font-bold text-white">
                                รายการรายจ่ายกิจกรรมล่าสุด
                            </h3>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[640px] text-left text-xs">
                                    <thead className="border-b border-white/15 text-slate-200">
                                        <tr>
                                            <th className="py-1.5 pr-2">วันที่</th>
                                            <th className="py-1.5 pr-2">กิจกรรม</th>
                                            <th className="py-1.5 pr-2">รายละเอียด</th>
                                            <th className="py-1.5 pr-2 text-right">จำนวนเงิน</th>
                                            <th className="py-1.5 text-right">จัดการ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/10">
                                        {expenses.map((ex) => {
                                            const ev = events.find((x) => x.id === ex.event_id);
                                            const cancelled = ex.status === 'CANCELLED';
                                            return (
                                                <tr
                                                    key={ex.id}
                                                    className={
                                                        cancelled ? 'text-slate-300 opacity-60 line-through' : 'text-slate-100'
                                                    }
                                                >
                                                    <td className="py-2 pr-2 font-mono">
                                                        {ex.expense_date}
                                                    </td>
                                                    <td className="py-2 pr-2 text-cyan-200">
                                                        {ev?.title_th ?? '-'}
                                                    </td>
                                                    <td className="py-2 pr-2">{ex.description}</td>
                                                    <td className="py-2 pr-2 text-right font-mono">
                                                        {money(ex.amount)}
                                                    </td>
                                                    <td className="py-2 text-right">
                                                        {ex.status === 'ACTIVE' ? (
                                                            <button
                                                                type="button"
                                                                disabled={isPending}
                                                                onClick={() => {
                                                                    if (
                                                                        !window.confirm(
                                                                            `ต้องการยกเลิกรายจ่าย "${ex.description}" จำนวน ${money(ex.amount)} บาท ใช่หรือไม่?`
                                                                        )
                                                                    ) {
                                                                        return;
                                                                    }
                                                                    startTransition(async () => {
                                                                        const res =
                                                                            await cancelEventExpenseAction(
                                                                                association.slug,
                                                                                ex.id
                                                                            );
                                                                        const err =
                                                                            readActionError(res);
                                                                        if (err) {
                                                                            setToast({
                                                                                ok: false,
                                                                                text: err,
                                                                            });
                                                                        } else {
                                                                            setToast({
                                                                                ok: true,
                                                                                text: 'ยกเลิกรายการรายจ่ายเรียบร้อยแล้ว',
                                                                            });
                                                                            router.refresh();
                                                                        }
                                                                    });
                                                                }}
                                                                className="inline-flex items-center gap-1 rounded border border-rose-400/70 bg-rose-950 px-2 py-0.5 text-[11px] text-rose-100 hover:bg-rose-900 disabled:opacity-50"
                                                            >
                                                                <Trash2 className="h-3 w-3" /> ยกเลิก
                                                            </button>
                                                        ) : (
                                                            <span className="text-[11px] text-slate-300 no-underline">
                                                                ยกเลิกแล้ว
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Modal ดูภาพสลิป */}
            {slipModalUrl && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="ภาพสลิปหลักฐานการโอนเงิน"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
                    onClick={() => setSlipModalUrl(null)}
                >
                    <div
                        className="w-full max-w-lg rounded-2xl border border-white/25 bg-[var(--assoc-modal,#002B49)] p-3 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-bold text-white">สลิปหลักฐานการชำระเงิน</span>
                            <button
                                type="button"
                                onClick={() => setSlipModalUrl(null)}
                                aria-label="ปิดหน้าต่าง"
                                className="rounded p-1 text-slate-200 hover:text-white"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <img
                            src={slipModalUrl}
                            alt="สลิปหลักฐาน"
                            className="mx-auto max-h-[72vh] w-full rounded-lg bg-black/40 object-contain"
                        />
                        <div className="mt-3 flex gap-2">
                            <a
                                href={slipModalUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-cyan-300/70 bg-[#0a1128] py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-950"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                                เปิดภาพขนาดเต็ม
                            </a>
                            <button
                                type="button"
                                onClick={() => setSlipModalUrl(null)}
                                className="flex-1 rounded-lg border border-white/25 bg-[#0a1128] py-1.5 text-xs font-semibold text-white hover:border-white"
                            >
                                ปิดภาพ
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}