// components/association/FinanceVouchersClient.tsx
'use client';

import {
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  calcFiscalYearBE,
  formatBaht,
  formatThaiShortDate,
  fromSatang,
  toSatang,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  cancelVoucherAction,
  deleteDraftVoucherAction,
  postVoucherAndRecordTxAction,
  saveVoucherDraftAction,
  uploadVoucherAttachmentAction,
} from '@/lib/association/finance-voucher-actions';
import type { VoucherListItemDTO } from '@/lib/association/finance-voucher-types';
import {
  escapeCsvCell,
  type EventOption,
  type TxStatus,
} from '@/lib/association/finance-tx-types';

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canDraft: boolean;
  canPost: boolean;
  todayIso: string;
  fiscalYearStartMonth: number;
  funds: FundTypeOption[];
  categories: FinanceCategoryOption[];
  bankAccounts: BankAccountRow[];
  events: EventOption[];
  initialItems: VoucherListItemDTO[];
}

const inputCls =
  'h-10 w-full rounded-xl border border-white/25 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none [color-scheme:dark] disabled:opacity-60';
const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

async function compressBillImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('อ่านไฟล์รูปภาพไม่สำเร็จ'));
      el.src = imgUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    );
    if (!blob) return file;
    return new File([blob], `${Date.now()}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function FinanceVouchersClient({
  slug,
  associationName,
  currentRole,
  canDraft,
  canPost,
  todayIso,
  fiscalYearStartMonth,
  funds,
  categories,
  bankAccounts,
  events,
  initialItems,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);

  const activeFunds = useMemo(() => funds.filter((f) => f.is_active), [funds]);
  const activeBanks = useMemo(() => bankAccounts.filter((b) => b.is_active), [bankAccounts]);
  const expenseCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.is_active && (c.direction === 'EXPENSE' || c.direction === 'PAY')
      ),
    [categories]
  );

  // ฟอร์มสร้าง / แก้ไขฉบับร่าง
  const [editId, setEditId] = useState<string | null>(null);
  const [voucherDate, setVoucherDate] = useState(todayIso);
  const [fundTypeId, setFundTypeId] = useState(activeFunds[0]?.id ?? '');
  const [bankAccountId, setBankAccountId] = useState('');
  const [financeCategoryId, setFinanceCategoryId] = useState('');
  const [eventId, setEventId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState('');

  // ตัวกรอง
  const defaultFyBe = useMemo(
    () => calcFiscalYearBE(todayIso, fiscalYearStartMonth),
    [todayIso, fiscalYearStartMonth]
  );
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<'ALL' | string>('ALL');
  const [fundFilter, setFundFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TxStatus>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Feedback & Modals
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    warning?: string;
  } | null>(null);
  const [confirmPost, setConfirmPost] = useState<VoucherListItemDTO | null>(null);
  const [postPayMethod, setPostPayMethod] = useState<'TRANSFER' | 'CHEQUE'>('TRANSFER');
  const [postRefNo, setPostRefNo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<VoucherListItemDTO | null>(null);
  const [cancelTarget, setCancelTarget] = useState<VoucherListItemDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!confirmPost && !confirmDelete && !cancelTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmPost(null);
        setConfirmDelete(null);
        setCancelTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmPost, confirmDelete, cancelTarget]);

  const fundById = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
  const bankById = useMemo(() => new Map(bankAccounts.map((b) => [b.id, b])), [bankAccounts]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const yearOptions = useMemo(() => {
    const s = new Set<number>([defaultFyBe]);
    for (const it of initialItems) s.add(it.fiscal_year_be);
    return Array.from(s).sort((a, b) => b - a);
  }, [initialItems, defaultFyBe]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (yearFilter !== 'ALL' && String(item.fiscal_year_be) !== yearFilter) return false;
      if (fundFilter !== 'ALL' && item.fund_type_id !== fundFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.voucher_date < dateFrom) return false;
      if (dateTo && item.voucher_date > dateTo) return false;
      if (!q) return true;
      return `${item.voucher_no ?? ''} ${item.payee_name} ${item.description} ${item.linked_tx_no ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [initialItems, search, yearFilter, fundFilter, statusFilter, dateFrom, dateTo]);

  const kpi = useMemo(() => {
    let postedSatang = 0;
    let postedCount = 0;
    let draftCount = 0;
    let cancelledCount = 0;

    for (const item of filteredItems) {
      if (item.status === 'POSTED') {
        postedCount += 1;
        postedSatang += toSatang(item.amount);
      } else if (item.status === 'DRAFT') {
        draftCount += 1;
      } else if (item.status === 'CANCELLED') {
        cancelledCount += 1;
      }
    }
    return {
      postedAmount: fromSatang(postedSatang),
      postedCount,
      draftCount,
      cancelledCount,
    };
  }, [filteredItems]);

  function resetForm() {
    setEditId(null);
    setVoucherDate(todayIso);
    setFundTypeId(activeFunds[0]?.id ?? '');
    setBankAccountId('');
    setFinanceCategoryId('');
    setEventId('');
    setPayeeName('');
    setAmount('');
    setDescription('');
    setIsRecurring(false);
    setAttachmentUrl('');
  }

  function startEdit(item: VoucherListItemDTO) {
    setEditId(item.id);
    setVoucherDate(item.voucher_date);
    setFundTypeId(item.fund_type_id);
    setBankAccountId(item.bank_account_id ?? '');
    setFinanceCategoryId(item.finance_category_id ?? '');
    setEventId(item.event_id ?? '');
    setPayeeName(item.payee_name);
    setAmount(String(item.amount));
    setDescription(item.description);
    setIsRecurring(item.is_recurring);
    setAttachmentUrl(item.attachment_url ?? '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploading(true);
    try {
      const compressed = await compressBillImage(file);
      const fd = new FormData();
      fd.set('slug', slug);
      fd.set('fiscalYearBe', String(calcFiscalYearBE(voucherDate, fiscalYearStartMonth)));
      fd.set('file', compressed);
      const res = await uploadVoucherAttachmentAction(fd);
      if (!res.ok || !res.url) {
        setFeedback({ ok: false, text: res.error ?? 'อัปโหลดรูปหลักฐานไม่สำเร็จ' });
      } else {
        setAttachmentUrl(res.url);
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleSaveSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveVoucherDraftAction({
        slug,
        editId,
        voucherDate,
        fundTypeId,
        bankAccountId: bankAccountId || null,
        financeCategoryId: financeCategoryId || null,
        eventId: eventId || null,
        payeeName,
        amount,
        description,
        isRecurring,
        attachmentUrl: attachmentUrl || null,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'บันทึกไม่สำเร็จ' });
        return;
      }
      resetForm();
      setFeedback({ ok: true, text: res.message ?? 'บันทึกฉบับร่างเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleActionDone(res: {
    ok: boolean;
    message?: string;
    warning?: string;
    error?: string;
  }) {
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'ดำเนินการไม่สำเร็จ' });
      return;
    }
    setFeedback({
      ok: true,
      text: res.message ?? 'ดำเนินการเรียบร้อยแล้ว',
      warning: res.warning,
    });
    router.refresh();
  }

  function exportCsv() {
    const headers = [
      'วันที่',
      'ปีบัญชี พ.ศ.',
      'เลขที่ใบสำคัญจ่าย',
      'สถานะ',
      'ผู้รับเงิน',
      'รายละเอียด',
      'กองทุน',
      'หมวดรายจ่าย',
      'บัญชีจ่าย',
      'รายจ่ายประจำ',
      'จำนวนเงิน (บาท)',
      'เลขรายการบัญชีที่ผูก',
      'เหตุผลยกเลิก',
    ];
    const rows = filteredItems.map((it) => {
      const f = fundById.get(it.fund_type_id);
      const c = it.finance_category_id ? catById.get(it.finance_category_id) : null;
      const b = it.bank_account_id ? bankById.get(it.bank_account_id) : null;
      return [
        it.voucher_date,
        it.fiscal_year_be,
        it.voucher_no ?? '',
        it.status,
        it.payee_name,
        it.description,
        f ? f.name_th : '',
        c ? c.name_th : '',
        b ? `${b.bank_code} ${b.account_no}` : 'เงินสด',
        it.is_recurring ? 'ใช่' : 'ไม่ใช่',
        it.amount.toFixed(2),
        it.linked_tx_no ?? '',
        it.cancel_reason ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vouchers-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-200">
              <span>{associationName}</span>
              <span>•</span>
              <span className="font-mono text-amber-200">/{slug}</span>
              <span className="rounded-full border border-emerald-400/60 bg-emerald-950/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-100">
                {currentRole}
              </span>
            </div>
            <h1 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <FileText className="h-6 w-6 shrink-0 text-[#facc15]" />
              ทะเบียนใบสำคัญจ่าย (PV-) & พิมพ์เอกสาร A4
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Payment Vouchers — ร่างใบขอเบิก แนบบิลร้านค้า อนุมัติลงบัญชีรายจ่ายอัตโนมัติ และพิมพ์ A4
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-[#0d3b43] px-3 py-2 font-semibold text-emerald-100 hover:bg-[#114c56] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ทะเบียนรับ–จ่าย
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/receipts`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ทะเบียนใบเสร็จ
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-white hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              แดชบอร์ด
            </Link>
          </div>
        </div>
      </header>

      {/* KPI */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-amber-100">ยอดจ่ายรวม (POSTED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#facc15]">
            {formatBaht(kpi.postedAmount)} ฿
          </div>
        </div>
        <div className="rounded-xl border border-emerald-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-emerald-100">อนุมัติแล้ว (POSTED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#34d399]">
            {kpi.postedCount} ใบ
          </div>
        </div>
        <div className="rounded-xl border border-cyan-400/50 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-cyan-100">รอตรวจ/อนุมัติ (DRAFT)</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#38bdf8]">
            {kpi.draftCount} ใบ
          </div>
        </div>
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5">
          <div className="text-[11px] text-slate-200">ยกเลิกแล้ว (CANCELLED)</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {kpi.cancelledCount} ใบ
          </div>
        </div>
      </section>

      {!canPost && canDraft && (
        <div className="flex items-start gap-2.5 rounded-xl border border-cyan-400/50 bg-[#002B49] px-4 py-3 text-xs text-cyan-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38bdf8]" />
          <p>
            บทบาท <strong>{currentRole}</strong> สามารถจัดทำและแก้ไขใบสำคัญจ่าย{' '}
            <strong>ฉบับร่าง (DRAFT)</strong> ได้ เมื่อเสร็จแล้วแจ้ง <strong>ADMIN</strong> หรือ{' '}
            <strong>TREASURER</strong> กดอนุมัติออกเลข <code>PV-</code> และลงบัญชีจริงครับ
          </p>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
              : 'border-amber-400/70 bg-amber-950/90 text-amber-100'
          }`}
        >
          <div className="space-y-1">
            <p className="font-semibold">{feedback.text}</p>
            {feedback.warning && <p className="text-xs text-amber-200">{feedback.warning}</p>}
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-white/10"
            aria-label="ปิดแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ฟอร์มร่างใบสำคัญจ่าย */}
      {canDraft && (
        <section className="rounded-2xl border border-[#f59e0b]/60 bg-[#002B49] p-5 shadow-xl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Plus className="h-5 w-5 text-[#facc15]" />
              {editId ? 'แก้ไขใบสำคัญจ่ายฉบับร่าง (DRAFT)' : 'สร้างใบสำคัญจ่ายฉบับร่างใหม่'}
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-300">ประเภทเอกสาร: PAYMENT</span>
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-cyan-200 underline hover:text-white"
                >
                  ยกเลิกการแก้ไข
                </button>
              )}
            </div>
          </div>

          {activeFunds.length === 0 ? (
            <div className="rounded-xl border border-amber-400/60 bg-amber-950/80 p-3 text-xs text-amber-100">
              ยังไม่มีกองทุนที่เปิดใช้งาน กรุณาไปสร้างกองทุนที่หน้า{' '}
              <Link
                href={`/smartassociation/${encodeURIComponent(slug)}/finance/categories`}
                className="font-bold underline"
              >
                กองทุน & หมวดรับ–จ่าย
              </Link>{' '}
              ก่อนครับ
            </div>
          ) : (
            <form onSubmit={handleSaveSubmit} className="space-y-3">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs text-slate-200">
                    วันที่ใบสำคัญจ่าย (ค.ศ.) *
                  </label>
                  <input
                    required
                    type="date"
                    value={voucherDate}
                    onChange={(e) => setVoucherDate(e.target.value)}
                    className={inputCls}
                  />
                  <span className="mt-0.5 block text-[11px] text-cyan-200">
                    ปีบัญชี พ.ศ. {calcFiscalYearBE(voucherDate, fiscalYearStartMonth)}
                  </span>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">
                    จ่ายให้แก่ / ผู้รับเงิน / ร้านค้า *
                  </label>
                  <input
                    required
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="เช่น ร้าน... / นาย..."
                    className={inputCls}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs text-slate-200">จำนวนเงิน (บาท) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className={`${inputCls} font-mono font-bold`}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs text-slate-200">กองทุน *</label>
                  <select
                    required
                    value={fundTypeId}
                    onChange={(e) => setFundTypeId(e.target.value)}
                    className={inputCls}
                  >
                    {activeFunds.map((f) => (
                      <option key={f.id} value={f.id} style={optStyle}>
                        [{f.code}] {f.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">
                    บัญชีที่จ่ายออก (ว่าง = เงินสดในมือ)
                  </label>
                  <select
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      เงินสดในมือ (CASH)
                    </option>
                    {activeBanks.map((b) => (
                      <option key={b.id} value={b.id} style={optStyle}>
                        {b.bank_code} • {b.account_no} ({b.account_name})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">หมวดรายจ่าย</label>
                  <select
                    value={financeCategoryId}
                    onChange={(e) => setFinanceCategoryId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — ไม่ระบุ / เลือกภายหลัง —
                    </option>
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.id} style={optStyle}>
                        [{c.code}] {c.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs text-slate-200">ผูกกิจกรรม (ถ้ามี)</label>
                  <select
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — ไม่ผูกกิจกรรม —
                    </option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id} style={optStyle}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-12">
                  <label className="mb-1 block text-xs text-slate-200">
                    รายละเอียดการจ่ายเงิน *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="เช่น ค่าอาหารว่างและเครื่องดื่มการประชุมคณะกรรมการ ครั้งที่ 1/2570"
                    className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
                  />
                </div>
              </div>

              {/* แนบไฟล์บิล/หลักฐาน */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-[#0a1128]/60 p-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <ImageIcon className="h-4 w-4" />
                  แนบรูปบิล/ใบเสร็จร้านค้า:
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-[#002B49] px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:border-cyan-300">
                  {uploading ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดรูปภาพ'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                </label>
                <input
                  type="url"
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="หรือวาง URL (https://...)"
                  className="h-8 min-w-[200px] flex-1 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
                />
                {attachmentUrl && /^https?:\/\//i.test(attachmentUrl) && (
                  <a
                    href={attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-emerald-200 underline"
                  >
                    ดูภาพ <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="h-4 w-4 accent-[#facc15]"
                  />
                  รายจ่ายประจำต่อเนื่อง (เช่น ค่าอินเทอร์เน็ต/ค่าเช่า/ค่าดูแลระบบรายเดือน)
                </label>

                <button
                  type="submit"
                  disabled={isPending || uploading}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] shadow hover:bg-amber-300 disabled:opacity-50"
                >
                  {isPending ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {editId ? 'บันทึกการแก้ไขฉบับร่าง' : 'บันทึกเป็นฉบับร่าง (DRAFT)'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <section className="rounded-2xl border border-white/15 bg-[#002B49] p-4 shadow-lg">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลข PV- ชื่อผู้รับเงิน รายละเอียด..."
              className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกปีบัญชี พ.ศ.
            </option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)} style={optStyle}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={fundFilter}
            onChange={(e) => setFundFilter(e.target.value)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกกองทุน
            </option>
            {funds.map((f) => (
              <option key={f.id} value={f.id} style={optStyle}>
                [{f.code}] {f.name_th}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TxStatus)}
            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white [color-scheme:dark] lg:col-span-2"
          >
            <option value="ALL" style={optStyle}>
              ทุกสถานะ
            </option>
            <option value="DRAFT" style={optStyle}>
              DRAFT
            </option>
            <option value="POSTED" style={optStyle}>
              POSTED
            </option>
            <option value="CANCELLED" style={optStyle}>
              CANCELLED
            </option>
          </select>
          <div className="flex items-center gap-1.5 text-xs text-slate-300 lg:col-span-2 lg:justify-end">
            <span>แสดง {filteredItems.length} / {initialItems.length} ใบ</span>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-200">
          <span>ช่วงวันที่:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 rounded-lg border border-white/25 bg-[#0a1128] px-2 text-xs text-white [color-scheme:dark]"
          />
          <span>ถึง</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 rounded-lg border border-white/25 bg-[#0a1128] px-2 text-xs text-white [color-scheme:dark]"
          />
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49] shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
            <thead className="border-b border-white/15 bg-[#092b31] text-xs text-amber-200">
              <tr>
                <th className="px-3.5 py-3">เลขที่ / วันที่</th>
                <th className="px-3 py-3">ผู้รับเงิน / รายละเอียด</th>
                <th className="px-3 py-3">กองทุน / ช่องทาง</th>
                <th className="px-3 py-3 text-right">จำนวนเงิน (฿)</th>
                <th className="px-3 py-3 text-center">สถานะ</th>
                <th className="px-3.5 py-3 text-right">พิมพ์ / จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-300">
                    ยังไม่มีใบสำคัญจ่ายที่ตรงกับตัวกรอง
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const fund = fundById.get(item.fund_type_id);
                  const bank = item.bank_account_id ? bankById.get(item.bank_account_id) : null;
                  const printHref = `/smartassociation/${encodeURIComponent(slug)}/print/voucher/${item.id}`;
                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-white/5 ${
                        item.status === 'CANCELLED' ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-3.5 py-3 align-top">
                        <div className="font-mono text-xs font-bold text-amber-200">
                          {item.voucher_no || 'ยังไม่ลงเลข'}
                        </div>
                        <div className="mt-0.5 whitespace-nowrap text-xs text-slate-200">
                          {formatThaiShortDate(item.voucher_date)}
                        </div>
                        {item.is_recurring && (
                          <span className="mt-1 inline-block rounded border border-cyan-400/50 bg-cyan-950 px-1.5 py-0.5 text-[10px] text-cyan-200">
                            จ่ายประจำ
                          </span>
                        )}
                      </td>

                      <td className="max-w-[280px] px-3 py-3 align-top">
                        <div className="text-xs font-semibold text-white">{item.payee_name}</div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-200">
                          {item.description}
                        </div>
                        {item.status === 'CANCELLED' && item.cancel_reason && (
                          <div className="mt-0.5 text-[11px] text-amber-200">
                            ยกเลิก: {item.cancel_reason}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top text-[11px] text-slate-200">
                        <div>{fund ? `[${fund.code}] ${fund.name_th}` : '-'}</div>
                        <div className="mt-0.5 font-mono text-cyan-100">
                          {bank ? `${bank.bank_code} • ${bank.account_no}` : 'เงินสดในมือ'}
                        </div>
                        {item.attachment_url && (
                          <a
                            href={item.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-cyan-200 underline hover:text-white"
                          >
                            ดูบิลแนบ <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </td>

                      <td
                        className={`whitespace-nowrap px-3 py-3 text-right align-top font-mono text-sm font-bold ${
                          item.status === 'CANCELLED'
                            ? 'text-slate-400 line-through'
                            : 'text-[#facc15]'
                        }`}
                      >
                        {formatBaht(item.amount)}
                      </td>

                      <td className="px-3 py-3 text-center align-top">
                        {item.status === 'POSTED' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            POSTED
                          </span>
                        )}
                        {item.status === 'DRAFT' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            <Edit3 className="h-3 w-3" />
                            DRAFT
                          </span>
                        )}
                        {item.status === 'CANCELLED' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-400/40 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            <Ban className="h-3 w-3" />
                            CANCELLED
                          </span>
                        )}
                        {item.linked_tx_no && (
                          <div className="mt-0.5 font-mono text-[10px] text-cyan-200">
                            บัญชี: {item.linked_tx_no}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 text-right align-top">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <Link
                            href={printHref}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/60 bg-[#0a1128] px-2 py-1 text-[11px] font-semibold text-cyan-100 hover:border-cyan-300"
                            title="พิมพ์ใบสำคัญจ่าย A4"
                          >
                            <Printer className="h-3 w-3" />
                            พิมพ์
                          </Link>

                          {canDraft && item.status === 'DRAFT' && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="rounded-lg border border-cyan-400/50 bg-[#0a1128] p-1.5 text-cyan-200 hover:border-cyan-300"
                                title="แก้ไขฉบับร่าง"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(item)}
                                className="rounded-lg border border-amber-400/50 bg-amber-950 p-1.5 text-amber-200 hover:bg-amber-900"
                                title="ลบฉบับร่าง"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}

                          {canPost && item.status === 'DRAFT' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPostPayMethod('TRANSFER');
                                setPostRefNo('');
                                setConfirmPost(item);
                              }}
                              className="rounded-lg bg-[#facc15] px-2 py-1 text-[11px] font-bold text-[#0a1128] hover:bg-amber-300"
                            >
                              อนุมัติ POST
                            </button>
                          )}

                          {canPost && item.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelReason('');
                                setCancelTarget(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950 px-2 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900"
                            >
                              <Ban className="h-3 w-3" />
                              ยกเลิก
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirm POST Modal */}
      {confirmPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmPost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#facc15] bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-[#facc15]">
              <Lock className="h-5 w-5" />
              อนุมัติ & ลงบัญชีใบสำคัญจ่าย (POSTED)
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              อนุมัติจ่ายให้ <strong>{confirmPost.payee_name}</strong> จำนวน{' '}
              <strong className="font-mono text-amber-200">
                {formatBaht(confirmPost.amount)} บาท
              </strong>{' '}
              และสร้างรายการ <code>EXPENSE</code> ในทะเบียนรับ–จ่ายพร้อมเลข{' '}
              <code>PV-{confirmPost.fiscal_year_be}-XXXX</code> หรือไม่?
            </p>

            {confirmPost.bank_account_id && (
              <div className="space-y-2 rounded-xl border border-white/15 bg-[#0a1128] p-3 text-xs">
                <div>
                  <label className="mb-1 block text-slate-300">ช่องทางจ่ายจากบัญชีธนาคาร</label>
                  <select
                    value={postPayMethod}
                    onChange={(e) =>
                      setPostPayMethod(e.target.value as 'TRANSFER' | 'CHEQUE')
                    }
                    className="h-9 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white [color-scheme:dark]"
                  >
                    <option value="TRANSFER" style={optStyle}>
                      โอนเงินธนาคาร (TRANSFER)
                    </option>
                    <option value="CHEQUE" style={optStyle}>
                      สั่งจ่ายเช็ค (CHEQUE)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">
                    เลขอ้างอิงสลิป / เลขที่เช็ค (ถ้ามี)
                  </label>
                  <input
                    value={postRefNo}
                    onChange={(e) => setPostRefNo(e.target.value)}
                    placeholder="Ref / Cheque No."
                    className="h-9 w-full rounded-lg border border-white/25 bg-[#002B49] px-2.5 font-mono text-xs text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPost(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await postVoucherAndRecordTxAction({
                      slug,
                      voucherId: confirmPost.id,
                      paymentMethod: confirmPost.bank_account_id ? postPayMethod : 'CASH',
                      referenceNo: postRefNo || null,
                    });
                    setConfirmPost(null);
                    handleActionDone(res);
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                {isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                ยืนยันอนุมัติ POST
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Draft */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-amber-200">
              <Trash2 className="h-5 w-5" />
              ยืนยันลบใบสำคัญจ่ายฉบับร่าง
            </h3>
            <p className="text-xs text-slate-200">
              ต้องการลบฉบับร่างของ <strong>{confirmDelete.payee_name}</strong> ยอด{' '}
              <strong className="font-mono">{formatBaht(confirmDelete.amount)} บาท</strong>{' '}
              หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await deleteDraftVoucherAction({
                      slug,
                      voucherId: confirmDelete.id,
                    });
                    setConfirmDelete(null);
                    handleActionDone(res);
                  })
                }
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0a1128]"
              >
                ยืนยันลบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Voucher Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setCancelTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-amber-200">
              <Ban className="h-5 w-5" />
              ยกเลิกใบสำคัญจ่าย ({cancelTarget.voucher_no || 'DRAFT'})
            </h3>
            <p className="text-xs text-slate-200">
              ระบุเหตุผลการยกเลิกอย่างน้อย 2 ตัวอักษร ระบบจะเก็บประวัติเดิมไว้เป็น Audit Trail
              และยกเลิกรายการรายจ่ายที่ผูกไว้ในทะเบียนรับ–จ่ายพร้อมกัน
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="เช่น ระบุจำนวนเงินผิด ยกเลิกเพื่อจัดทำใบใหม่"
              className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isPending || cancelReason.trim().length < 2}
                onClick={() =>
                  startTransition(async () => {
                    const res = await cancelVoucherAction({
                      slug,
                      voucherId: cancelTarget.id,
                      cancelReason,
                    });
                    setCancelTarget(null);
                    handleActionDone(res);
                  })
                }
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0a1128] disabled:opacity-50"
              >
                ยืนยันยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}