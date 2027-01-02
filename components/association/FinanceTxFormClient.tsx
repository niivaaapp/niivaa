// components/association/FinanceTxFormClient.tsx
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
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Coins,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  Landmark,
  List,
  Lock,
  Receipt,
  RefreshCw,
  Save,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  calcFiscalYearBE,
  formatBaht,
  formatThaiShortDate,
  parseMoneyInput,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  saveFinancialTransactionAction,
  uploadFinanceAttachmentAction,
} from '@/lib/association/finance-tx-actions';
import {
  PAYMENT_METHOD_OPTIONS,
  RECEIPT_SOURCE_OPTIONS,
  TX_MODE_META,
  TX_MODE_VALUES,
  type AdjustmentDirection,
  type EventOption,
  type MemberOption,
  type PaymentMethod,
  type ReceiptSource,
  type TxEditableDraftDTO,
  type TxMode,
} from '@/lib/association/finance-tx-types';

interface Props {
  slug: string;
  associationName: string;
  currentRole: string;
  canEdit: boolean;
  todayIso: string;
  fiscalYearStartMonth: number;
  openingDate: string | null;
  lastClosedDate: string | null;
  funds: FundTypeOption[];
  categories: FinanceCategoryOption[];
  bankAccounts: BankAccountRow[];
  events: EventOption[];
  members: MemberOption[];
  initialMode: TxMode;
  initialDraft: TxEditableDraftDTO | null;
}

const inputCls =
  'h-10 w-full rounded-xl border border-white/25 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none [color-scheme:dark] disabled:opacity-60';
const optStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

const MODE_ICONS: Record<TxMode, typeof TrendingUp> = {
  RECEIVE: TrendingUp,
  PAY: TrendingDown,
  DEPOSIT: Landmark,
  WITHDRAW: Wallet,
  TRANSFER: ArrowRightLeft,
  ADJUSTMENT: SlidersHorizontal,
};

async function compressSlipImage(file: File): Promise<File> {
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

export function FinanceTxFormClient({
  slug,
  associationName,
  currentRole,
  canEdit,
  todayIso,
  fiscalYearStartMonth,
  openingDate,
  lastClosedDate,
  funds,
  categories,
  bankAccounts,
  events,
  members,
  initialMode,
  initialDraft,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);

  const activeFunds = useMemo(() => funds.filter((f) => f.is_active), [funds]);
  const activeBanks = useMemo(() => bankAccounts.filter((b) => b.is_active), [bankAccounts]);
  const defaultBankId = activeBanks.find((b) => b.is_default)?.id ?? activeBanks[0]?.id ?? '';
  const defaultFundId = activeFunds[0]?.id ?? '';

  const [txMode, setTxMode] = useState<TxMode>(initialDraft?.tx_mode ?? initialMode);
  const [txDate, setTxDate] = useState(initialDraft?.tx_date ?? todayIso);
  const [amount, setAmount] = useState(initialDraft ? String(initialDraft.amount) : '');
  const [fundTypeId, setFundTypeId] = useState(initialDraft?.fund_type_id ?? defaultFundId);
  const [counterFundTypeId, setCounterFundTypeId] = useState(
    initialDraft?.counter_fund_type_id ?? ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => {
    if (initialDraft) return initialDraft.payment_method;
    if (initialMode === 'DEPOSIT') return 'CASH';
    if (initialMode === 'WITHDRAW' || initialMode === 'TRANSFER') return 'TRANSFER';
    return 'CASH';
  });
  const [bankAccountId, setBankAccountId] = useState(() => {
    if (initialDraft) return initialDraft.bank_account_id ?? '';
    if (initialMode === 'WITHDRAW') return defaultBankId;
    return '';
  });
  const [counterAccountId, setCounterAccountId] = useState(() => {
    if (initialDraft) return initialDraft.counter_account_id ?? '';
    if (initialMode === 'DEPOSIT') return defaultBankId;
    return '';
  });
  const [adjustmentDirection, setAdjustmentDirection] = useState<AdjustmentDirection>(
    initialDraft?.adjustment_direction ?? 'IN'
  );
  const [financeCategoryId, setFinanceCategoryId] = useState(
    initialDraft?.finance_category_id ?? ''
  );
  const [description, setDescription] = useState(initialDraft?.description ?? '');
  const [payeeOrPayer, setPayeeOrPayer] = useState(initialDraft?.payee_or_payer ?? '');
  const [referenceNo, setReferenceNo] = useState(initialDraft?.reference_no ?? '');
  const [eventId, setEventId] = useState(initialDraft?.event_id ?? '');
  const [memberId, setMemberId] = useState(initialDraft?.member_id ?? '');
  const [attachmentUrl, setAttachmentUrl] = useState(initialDraft?.attachment_url ?? '');

  // ตัวเลือกออกใบเสร็จ (เฉพาะโหมด RECEIVE)
  const [issueReceipt, setIssueReceipt] = useState(
    initialDraft ? Boolean(initialDraft.receipt_id) : true
  );
  const [receiptSource, setReceiptSource] = useState<ReceiptSource>(
    initialDraft?.receipt_source ?? 'OTHER'
  );
  const [coverageYearBe, setCoverageYearBe] = useState(
    initialDraft?.coverage_year_be ? String(initialDraft.coverage_year_be) : ''
  );

  // Feedback / Modal
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    txNo: string | null;
    receiptNo: string | null;
    message: string;
    warning?: string;
    wasPosted: boolean;
  } | null>(null);
  const [confirmPostOpen, setConfirmPostOpen] = useState(false);

  useEffect(() => {
    if (!confirmPostOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmPostOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmPostOpen]);

  const fiscalYearBe = useMemo(
    () => calcFiscalYearBE(txDate, fiscalYearStartMonth),
    [txDate, fiscalYearStartMonth]
  );

  const fundById = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
  const bankById = useMemo(() => new Map(bankAccounts.map((b) => [b.id, b])), [bankAccounts]);

  const filteredCategories = useMemo(() => {
    const active = categories.filter((c) => c.is_active);
    if (txMode === 'RECEIVE') {
      return active.filter((c) => c.direction === 'INCOME' || c.direction === 'RECEIVE');
    }
    if (txMode === 'PAY') {
      return active.filter((c) => c.direction === 'EXPENSE' || c.direction === 'PAY');
    }
    return active;
  }, [categories, txMode]);

  function switchMode(next: TxMode) {
    setTxMode(next);
    setErrorMsg(null);
    setFinanceCategoryId('');
    if (next === 'DEPOSIT') {
      setPaymentMethod('CASH');
      setBankAccountId('');
      setCounterAccountId((prev) => prev || defaultBankId);
    } else if (next === 'WITHDRAW') {
      setPaymentMethod('TRANSFER');
      setBankAccountId((prev) => prev || defaultBankId);
      setCounterAccountId('');
    } else if (next === 'TRANSFER') {
      setPaymentMethod('TRANSFER');
      setBankAccountId((prev) => prev || defaultBankId);
      setCounterAccountId('');
    } else if (next === 'RECEIVE' || next === 'PAY' || next === 'ADJUSTMENT') {
      setCounterAccountId('');
      setCounterFundTypeId('');
    }
  }

  function handleMemberPick(nextMemberId: string) {
    setMemberId(nextMemberId);
    if (nextMemberId && !payeeOrPayer.trim()) {
      const m = members.find((x) => x.id === nextMemberId);
      if (m) setPayeeOrPayer(m.full_name);
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const compressed = await compressSlipImage(file);
      const fd = new FormData();
      fd.set('slug', slug);
      fd.set('fiscalYearBe', String(fiscalYearBe));
      fd.set('file', compressed);
      const res = await uploadFinanceAttachmentAction(fd);
      if (!res.ok || !res.url) {
        setErrorMsg(res.error ?? 'อัปโหลดรูปหลักฐานไม่สำเร็จ');
      } else {
        setAttachmentUrl(res.url);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function resetForAnotherEntry() {
    setSavedResult(null);
    setErrorMsg(null);
    setAmount('');
    setDescription('');
    setPayeeOrPayer('');
    setReferenceNo('');
    setMemberId('');
    setAttachmentUrl('');
    if (initialDraft) {
      router.push(`/smartassociation/${encodeURIComponent(slug)}/finance/transactions/new?type=${txMode}`);
    }
  }

  function submitTx(saveMode: 'DRAFT' | 'POST') {
    setErrorMsg(null);
    setConfirmPostOpen(false);
    startTransition(async () => {
      const res = await saveFinancialTransactionAction({
        slug,
        editId: initialDraft?.id ?? null,
        txMode,
        txDate,
        amount,
        fundTypeId,
        counterFundTypeId: counterFundTypeId || null,
        financeCategoryId: financeCategoryId || null,
        bankAccountId: bankAccountId || null,
        counterAccountId: counterAccountId || null,
        adjustmentDirection: txMode === 'ADJUSTMENT' ? adjustmentDirection : null,
        paymentMethod,
        description,
        payeeOrPayer: payeeOrPayer || null,
        referenceNo: referenceNo || null,
        eventId: eventId || null,
        memberId: memberId || null,
        attachmentUrl: attachmentUrl || null,
        issueReceipt: txMode === 'RECEIVE' ? issueReceipt : false,
        receiptSource: txMode === 'RECEIVE' ? receiptSource : null,
        coverageYearBe: txMode === 'RECEIVE' && issueReceipt ? coverageYearBe : null,
        saveMode,
      });

      if (!res.ok) {
        setErrorMsg(res.error ?? 'บันทึกรายการไม่สำเร็จ');
        return;
      }

      setSavedResult({
        txNo: res.txNo ?? null,
        receiptNo: res.receiptNo ?? null,
        message: res.message ?? 'บันทึกเรียบร้อยแล้ว',
        warning: res.warning,
        wasPosted: saveMode === 'POST' && !res.warning,
      });
      router.refresh();
    });
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setConfirmPostOpen(true);
  }

  // พรีวิวผลกระทบทางบัญชีแบบเรียลไทม์
  const preview = useMemo(() => {
    const amt = parseMoneyInput(amount) ?? 0;
    const bankLabel = (id: string) => {
      if (!id) return 'เงินสดในมือ';
      const b = bankById.get(id);
      return b ? `${b.bank_code} (${b.account_no})` : 'บัญชีธนาคาร';
    };
    const fundLabel = (id: string) => {
      const f = fundById.get(id);
      return f ? `[${f.code}] ${f.name_th}` : 'ยังไม่เลือกกองทุน';
    };

    const lines: Array<{ label: string; delta: string; positive: boolean }> = [];
    if (amt > 0) {
      if (txMode === 'RECEIVE') {
        const target = paymentMethod === 'CASH' ? '' : bankAccountId;
        lines.push({ label: bankLabel(target), delta: `+${formatBaht(amt)} ฿`, positive: true });
        lines.push({ label: `กองทุน ${fundLabel(fundTypeId)}`, delta: `+${formatBaht(amt)} ฿`, positive: true });
      } else if (txMode === 'PAY') {
        const target = paymentMethod === 'CASH' ? '' : bankAccountId;
        lines.push({ label: bankLabel(target), delta: `−${formatBaht(amt)} ฿`, positive: false });
        lines.push({ label: `กองทุน ${fundLabel(fundTypeId)}`, delta: `−${formatBaht(amt)} ฿`, positive: false });
      } else if (txMode === 'DEPOSIT') {
        lines.push({ label: 'เงินสดในมือ', delta: `−${formatBaht(amt)} ฿`, positive: false });
        lines.push({ label: bankLabel(counterAccountId), delta: `+${formatBaht(amt)} ฿`, positive: true });
        if (counterFundTypeId && counterFundTypeId !== fundTypeId) {
          lines.push({ label: `กองทุน ${fundLabel(fundTypeId)}`, delta: `−${formatBaht(amt)} ฿`, positive: false });
          lines.push({ label: `กองทุน ${fundLabel(counterFundTypeId)}`, delta: `+${formatBaht(amt)} ฿`, positive: true });
        }
      } else if (txMode === 'WITHDRAW') {
        lines.push({ label: bankLabel(bankAccountId), delta: `−${formatBaht(amt)} ฿`, positive: false });
        lines.push({ label: 'เงินสดในมือ', delta: `+${formatBaht(amt)} ฿`, positive: true });
        if (counterFundTypeId && counterFundTypeId !== fundTypeId) {
          lines.push({ label: `กองทุน ${fundLabel(fundTypeId)}`, delta: `−${formatBaht(amt)} ฿`, positive: false });
          lines.push({ label: `กองทุน ${fundLabel(counterFundTypeId)}`, delta: `+${formatBaht(amt)} ฿`, positive: true });
        }
      } else if (txMode === 'TRANSFER') {
        lines.push({ label: `ต้นทาง: ${bankLabel(bankAccountId)}`, delta: `−${formatBaht(amt)} ฿`, positive: false });
        lines.push({ label: `ปลายทาง: ${bankLabel(counterAccountId)}`, delta: `+${formatBaht(amt)} ฿`, positive: true });
        if (counterFundTypeId && counterFundTypeId !== fundTypeId) {
          lines.push({ label: `กองทุน ${fundLabel(fundTypeId)}`, delta: `−${formatBaht(amt)} ฿`, positive: false });
          lines.push({ label: `กองทุน ${fundLabel(counterFundTypeId)}`, delta: `+${formatBaht(amt)} ฿`, positive: true });
        }
      } else {
        const isIn = adjustmentDirection === 'IN';
        const target = paymentMethod === 'CASH' ? '' : bankAccountId;
        lines.push({
          label: bankLabel(target),
          delta: `${isIn ? '+' : '−'}${formatBaht(amt)} ฿`,
          positive: isIn,
        });
        lines.push({
          label: `กองทุน ${fundLabel(fundTypeId)}`,
          delta: `${isIn ? '+' : '−'}${formatBaht(amt)} ฿`,
          positive: isIn,
        });
      }
    }

    const docPreview =
      txMode === 'RECEIVE'
        ? issueReceipt
          ? `RC-${fiscalYearBe}-XXXX`
          : 'ไม่ออกใบเสร็จ (tx_no ว่าง)'
        : txMode === 'PAY'
        ? `PV-${fiscalYearBe}-XXXX`
        : txMode === 'ADJUSTMENT'
        ? `ADJ-${fiscalYearBe}-XXXX`
        : `TR-${fiscalYearBe}-XXXX`;

    return { amt, lines, docPreview };
  }, [
    amount,
    txMode,
    paymentMethod,
    bankAccountId,
    counterAccountId,
    fundTypeId,
    counterFundTypeId,
    adjustmentDirection,
    issueReceipt,
    fiscalYearBe,
    bankById,
    fundById,
  ]);

  const modeMeta = TX_MODE_META[txMode];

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
              {initialDraft
                ? 'แก้ไขรายการฉบับร่าง (DRAFT)'
                : 'บันทึกรายการรับ–จ่าย ฝาก–ถอน & โอนเงิน'}
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Record Transaction — แยกการย้ายเงินสด↔ธนาคารออกจากรายรับ–รายจ่ายอัตโนมัติ
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-[#0d3b43] px-3 py-2 font-semibold text-cyan-100 hover:bg-[#114c56]"
            >
              <List className="h-3.5 w-3.5" />
              ดูรายการทั้งหมด
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/finance/settings`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 font-semibold text-slate-100 hover:border-cyan-300"
            >
              ตั้งค่าการเงิน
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

      {/* Alerts */}
      {!openingDate && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-4 py-3 text-xs text-amber-100">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" />
            <span>
              สมาคมนี้ยังไม่ได้ยืนยัน <strong>ยอดยกมาตั้งต้น (Day-0)</strong> — คุณสามารถบันทึกฉบับร่างหรือรายการได้
              แต่แนะนำให้ตั้งค่ายอดยกมาในหน้าตั้งค่าการเงินก่อนเพื่อให้ยอดคงเหลือในสมุดบัญชีแม่นยำครับ
            </span>
          </div>
          <Link
            href={`/smartassociation/${encodeURIComponent(slug)}/finance/settings`}
            className="rounded-lg bg-[#facc15] px-3 py-1.5 font-bold text-[#0a1128] hover:bg-amber-300"
          >
            ตั้งค่ายอดยกมา
          </Link>
        </div>
      )}

      {openingDate && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-400/35 bg-[#002B49] px-4 py-2.5 text-xs text-cyan-100">
          <Info className="h-4 w-4 shrink-0 text-[#38bdf8]" />
          <span>
            วันที่รายการต้องอยู่หลังวันที่ยอดยกมา Day-0 (<strong>{formatThaiShortDate(openingDate)}</strong>)
            {lastClosedDate ? (
              <>
                {' '}
                และหลังวันที่ปิดงวดประจำวันล่าสุด (<strong>{formatThaiShortDate(lastClosedDate)}</strong>)
              </>
            ) : null}
          </span>
        </div>
      )}

      {!canEdit && (
        <div className="rounded-xl border border-amber-400/60 bg-amber-950/85 px-4 py-3 text-xs text-amber-100 sm:text-sm">
          บทบาท <strong>{currentRole}</strong> อยู่ในโหมดอ่านอย่างเดียว — เฉพาะ <strong>ADMIN</strong> และ{' '}
          <strong>TREASURER</strong> เท่านั้นที่บันทึกรายการได้
        </div>
      )}

      {/* Result Banner */}
      {savedResult && (
        <section className="rounded-2xl border-2 border-emerald-400/80 bg-emerald-950/90 p-5 text-emerald-50 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-base font-bold text-emerald-200">
                <CheckCircle2 className="h-5 w-5" />
                {savedResult.message}
              </h2>
              <div className="flex flex-wrap gap-3 font-mono text-xs text-white">
                {savedResult.txNo && <span>เลขที่รายการ: {savedResult.txNo}</span>}
                {savedResult.receiptNo && <span>เลขที่ใบเสร็จ: {savedResult.receiptNo}</span>}
              </div>
              {savedResult.warning && (
                <p className="text-xs text-amber-200">{savedResult.warning}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={resetForAnotherEntry}
                className="rounded-xl bg-[#facc15] px-4 py-2 font-bold text-[#0a1128] hover:bg-amber-300"
              >
                + บันทึกรายการถัดไป
              </button>
              <Link
                href={`/smartassociation/${encodeURIComponent(slug)}/finance/transactions`}
                className="rounded-xl border border-white/30 bg-[#0a1128] px-4 py-2 font-semibold text-white hover:border-cyan-300"
              >
                ไปหน้ารายการทั้งหมด
              </Link>
            </div>
          </div>
        </section>
      )}

      {errorMsg && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-400/75 bg-amber-950/90 px-4 py-3 text-sm text-amber-100">
          <p className="font-semibold">{errorMsg}</p>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="rounded p-1 hover:bg-white/10"
            aria-label="ปิดแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 6 Mode Tabs */}
      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {TX_MODE_VALUES.map((m) => {
          const meta = TX_MODE_META[m];
          const Icon = MODE_ICONS[m];
          const active = txMode === m;
          return (
            <button
              key={m}
              type="button"
              disabled={!canEdit}
              onClick={() => switchMode(m)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition disabled:opacity-60 ${
                active
                  ? `${meta.tabActiveClass} shadow-lg`
                  : 'border-white/20 bg-[#002B49] text-slate-100 hover:border-cyan-300'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{meta.shortTh}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Form + Live Preview */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleFormSubmit}
          className="space-y-4 rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl lg:col-span-8"
        >
          <div className="border-b border-white/15 pb-3">
            <h2 className="text-base font-bold text-white sm:text-lg">
              {modeMeta.labelTh}{' '}
              <span className="font-mono text-xs text-cyan-200">({modeMeta.labelEn})</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-200">{modeMeta.descTh}</p>
          </div>

          {activeFunds.length === 0 && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-950/80 p-3 text-xs text-amber-100">
              ยังไม่มีกองทุนที่เปิดใช้งาน กรุณาไปสร้างกองทุนที่หน้า{' '}
              <Link
                href={`/smartassociation/${encodeURIComponent(slug)}/finance/categories`}
                className="font-bold underline"
              >
                กองทุน & หมวดรับ–จ่าย
              </Link>{' '}
              ก่อนบันทึกรายการครับ
            </div>
          )}

          {/* แถว 1: วันที่ + จำนวนเงิน */}
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs text-slate-200">วันที่ทำรายการ (ค.ศ.) *</label>
              <input
                type="date"
                required
                disabled={!canEdit}
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className={inputCls}
              />
              <span className="mt-0.5 block text-[11px] text-cyan-200">
                ปีบัญชี พ.ศ. {fiscalYearBe}
              </span>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs text-slate-200">จำนวนเงิน (บาท) *</label>
              <input
                type="number"
                required
                step="0.01"
                min="0.01"
                disabled={!canEdit}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className={`${inputCls} font-mono text-base font-bold`}
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs text-slate-200">
                {txMode === 'TRANSFER' || txMode === 'DEPOSIT' || txMode === 'WITHDRAW'
                  ? 'กองทุนต้นทาง *'
                  : 'กองทุน *'}
              </label>
              <select
                required
                disabled={!canEdit}
                value={fundTypeId}
                onChange={(e) => setFundTypeId(e.target.value)}
                className={inputCls}
              >
                <option value="" style={optStyle}>
                  — เลือกกองทุน —
                </option>
                {activeFunds.map((f) => (
                  <option key={f.id} value={f.id} style={optStyle}>
                    [{f.code}] {f.name_th}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* แถว 2: ช่องทาง & บัญชีตามโหมด */}
          {(txMode === 'RECEIVE' || txMode === 'PAY') && (
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">ช่องทางชำระเงิน *</label>
                <select
                  disabled={!canEdit}
                  value={paymentMethod}
                  onChange={(e) => {
                    const nextPm = e.target.value as PaymentMethod;
                    setPaymentMethod(nextPm);
                    if (nextPm === 'CASH') setBankAccountId('');
                    else if (!bankAccountId && defaultBankId) setBankAccountId(defaultBankId);
                  }}
                  className={inputCls}
                >
                  {PAYMENT_METHOD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} style={optStyle}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  บัญชีธนาคาร {paymentMethod !== 'CASH' ? '*' : '(เงินสดในมือ)'}
                </label>
                <select
                  required={paymentMethod !== 'CASH'}
                  disabled={!canEdit || paymentMethod === 'CASH'}
                  value={paymentMethod === 'CASH' ? '' : bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    {paymentMethod === 'CASH' ? 'เงินสดในมือ (CASH)' : '— เลือกบัญชีธนาคาร —'}
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no} ({b.account_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">
                  หมวด{txMode === 'RECEIVE' ? 'รายรับ' : 'รายจ่าย'}
                </label>
                <select
                  disabled={!canEdit}
                  value={financeCategoryId}
                  onChange={(e) => setFinanceCategoryId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    — ไม่ระบุ / เลือกภายหลัง —
                  </option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id} style={optStyle}>
                      [{c.code}] {c.name_th}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {txMode === 'DEPOSIT' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">บัญชีต้นทาง</label>
                <input disabled value="เงินสดในมือ (Cash on Hand)" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">
                  บัญชีธนาคารปลายทาง (นำฝากเข้า) *
                </label>
                <select
                  required
                  disabled={!canEdit}
                  value={counterAccountId}
                  onChange={(e) => setCounterAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    — เลือกบัญชีธนาคารปลายทาง —
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no} ({b.account_name})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {txMode === 'WITHDRAW' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-200">
                  บัญชีธนาคารต้นทาง (ถอนออก) *
                </label>
                <select
                  required
                  disabled={!canEdit}
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    — เลือกบัญชีธนาคารต้นทาง —
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no} ({b.account_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">ปลายทาง</label>
                <input disabled value="เงินสดในมือ (Cash on Hand)" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">วิธีถอน</label>
                <select
                  disabled={!canEdit}
                  value={paymentMethod === 'CHEQUE' ? 'CHEQUE' : 'TRANSFER'}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className={inputCls}
                >
                  <option value="TRANSFER" style={optStyle}>
                    ถอนผ่านสมุด/ATM (TRANSFER)
                  </option>
                  <option value="CHEQUE" style={optStyle}>
                    เช็คเงินสด (CHEQUE)
                  </option>
                </select>
              </div>
            </div>
          )}

          {txMode === 'TRANSFER' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-200">บัญชีต้นทาง</label>
                <select
                  disabled={!canEdit}
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    เงินสดในมือ (CASH)
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">บัญชีปลายทาง</label>
                <select
                  disabled={!canEdit}
                  value={counterAccountId}
                  onChange={(e) => setCounterAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    เงินสดในมือ (CASH)
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">
                  กองทุนปลายทาง (ถ้าโอนข้ามกองทุน)
                </label>
                <select
                  disabled={!canEdit}
                  value={counterFundTypeId}
                  onChange={(e) => setCounterFundTypeId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    — กองทุนเดิม —
                  </option>
                  {activeFunds.map((f) => (
                    <option key={f.id} value={f.id} style={optStyle}>
                      [{f.code}] {f.name_th}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {txMode === 'ADJUSTMENT' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-200">ทิศทางการปรับปรุง *</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['IN', 'เพิ่ม (+ IN)'],
                      ['OUT', 'ลด (− OUT)'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setAdjustmentDirection(val)}
                      className={`h-10 rounded-xl border text-xs font-bold transition ${
                        adjustmentDirection === val
                          ? val === 'IN'
                            ? 'border-emerald-300 bg-emerald-400 text-[#0a1128]'
                            : 'border-amber-300 bg-[#facc15] text-[#0a1128]'
                          : 'border-white/25 bg-[#0a1128] text-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">ที่เก็บเงินที่ปรับปรุง</label>
                <select
                  disabled={!canEdit}
                  value={paymentMethod}
                  onChange={(e) => {
                    const m = e.target.value as PaymentMethod;
                    setPaymentMethod(m);
                    if (m === 'CASH') setBankAccountId('');
                    else if (!bankAccountId && defaultBankId) setBankAccountId(defaultBankId);
                  }}
                  className={inputCls}
                >
                  <option value="CASH" style={optStyle}>
                    เงินสดในมือ (CASH)
                  </option>
                  <option value="TRANSFER" style={optStyle}>
                    บัญชีธนาคาร
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">บัญชีธนาคาร</label>
                <select
                  disabled={!canEdit || paymentMethod === 'CASH'}
                  required={paymentMethod !== 'CASH'}
                  value={paymentMethod === 'CASH' ? '' : bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optStyle}>
                    {paymentMethod === 'CASH' ? 'เงินสดในมือ' : '— เลือกบัญชีธนาคาร —'}
                  </option>
                  {activeBanks.map((b) => (
                    <option key={b.id} value={b.id} style={optStyle}>
                      {b.bank_code} • {b.account_no}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* แถว 3: รายละเอียด & ผู้รับ/ผู้จ่าย */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-slate-200">รายละเอียดรายการ *</label>
              <textarea
                rows={2}
                required
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  txMode === 'DEPOSIT'
                    ? 'เช่น นำเงินสดค่าบำรุงฝากเข้าบัญชีออมทรัพย์กรุงไทย'
                    : txMode === 'WITHDRAW'
                    ? 'เช่น ถอนเงินสดมาสำรองจ่ายค่าจัดประชุมใหญ่'
                    : 'ระบุรายละเอียดรายการรับ–จ่ายให้ชัดเจนเพื่อง่ายต่อการตรวจสอบบัญชี'
                }
                className="w-full rounded-xl border border-white/25 bg-[#0a1128] p-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs text-slate-200">
                  {txMode === 'RECEIVE'
                    ? 'ผู้จ่ายเงิน / ผู้บริจาค'
                    : txMode === 'PAY'
                    ? 'ผู้รับเงิน / ร้านค้า'
                    : 'ผู้ดำเนินการ / หมายเหตุชื่อ'}
                </label>
                <input
                  disabled={!canEdit}
                  value={payeeOrPayer}
                  onChange={(e) => setPayeeOrPayer(e.target.value)}
                  placeholder="ชื่อบุคคล หน่วยงาน หรือร้านค้า"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs text-slate-200">เลขอ้างอิง/เช็ค/สลิป</label>
                <input
                  disabled={!canEdit}
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="Ref / No."
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs text-slate-200">ผูกกิจกรรม (ถ้ามี)</label>
                <select
                  disabled={!canEdit}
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
            </div>

            {(txMode === 'RECEIVE' || txMode === 'PAY') && (
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs text-slate-200">
                    เชื่อมทะเบียนสมาชิก (ถ้าเกี่ยวข้อง)
                  </label>
                  <select
                    disabled={!canEdit}
                    value={memberId}
                    onChange={(e) => handleMemberPick(e.target.value)}
                    className={inputCls}
                  >
                    <option value="" style={optStyle}>
                      — บุคคล/หน่วยงานภายนอก หรือไม่ระบุ —
                    </option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id} style={optStyle}>
                        {m.member_no ? `[${m.member_no}] ` : ''}
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* ตัวเลือกออกใบเสร็จรับเงิน (RECEIVE เท่านั้น) */}
          {txMode === 'RECEIVE' && (
            <div className="space-y-3 rounded-xl border border-emerald-400/40 bg-[#0d3b43]/70 p-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-emerald-100">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={issueReceipt}
                  onChange={(e) => setIssueReceipt(e.target.checked)}
                  className="h-4 w-4 accent-[#34d399]"
                />
                <Receipt className="h-4 w-4" />
                ออกใบเสร็จรับเงิน (assoc.receipts + receipt_items) พร้อมกัน
              </label>

              {issueReceipt && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-slate-200">
                      ประเภทรายรับในใบเสร็จ (receipt_source)
                    </label>
                    <select
                      disabled={!canEdit}
                      value={receiptSource}
                      onChange={(e) => setReceiptSource(e.target.value as ReceiptSource)}
                      className={inputCls}
                    >
                      {RECEIPT_SOURCE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value} style={optStyle}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-200">
                      ปี พ.ศ. ที่คุ้มครอง (ถ้ามี)
                    </label>
                    <input
                      type="number"
                      min="2500"
                      max="2650"
                      disabled={!canEdit}
                      value={coverageYearBe}
                      onChange={(e) => setCoverageYearBe(e.target.value)}
                      placeholder={`เช่น ${fiscalYearBe}`}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
              )}
              {!issueReceipt && (
                <p className="text-[11px] text-amber-200">
                  กรณีไม่ติ๊กออกใบเสร็จ (เช่น ดอกเบี้ยเงินฝากธนาคาร) ระบบจะไม่รันเลข <code>RC-</code>{' '}
                  และเว้น <code>tx_no</code> ว่างไว้เพื่อไม่ให้เลขใบเสร็จขาดตอนครับ
                </p>
              )}
            </div>
          )}

          {/* แนบรูปสลิป / ใบเสร็จร้านค้า */}
          <div className="space-y-2.5 rounded-xl border border-white/15 bg-[#0a1128]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                <ImageIcon className="h-4 w-4" />
                แนบภาพสลิป / ใบนำฝาก / บิลหลักฐาน (PNG, JPG, WebP)
              </label>
              {canEdit && (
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
              )}
            </div>
            <input
              type="url"
              disabled={!canEdit}
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="หรือวาง URL ลิงก์หลักฐาน (https://...)"
              className={`${inputCls} h-9 text-xs`}
            />
            {attachmentUrl && /^https?:\/\//i.test(attachmentUrl) && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <img
                  src={attachmentUrl}
                  alt="ตัวอย่างหลักฐาน"
                  className="h-16 w-16 rounded-lg border border-white/25 object-cover"
                />
                <a
                  href={attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cyan-200 underline hover:text-white"
                >
                  เปิดดูภาพเต็ม <ExternalLink className="h-3 w-3" />
                </a>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setAttachmentUrl('')}
                    className="text-xs text-amber-200 underline hover:text-white"
                  >
                    ล้างรูป
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          {canEdit && (
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isPending || uploading || activeFunds.length === 0}
                onClick={() => submitTx('DRAFT')}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-400/60 bg-[#0a1128] px-4 text-xs font-bold text-cyan-100 hover:border-cyan-300 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                บันทึกฉบับร่าง (DRAFT)
              </button>
              <button
                type="submit"
                disabled={isPending || uploading || activeFunds.length === 0}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] shadow hover:bg-amber-300 disabled:opacity-50"
              >
                {isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                บันทึกและลงบัญชีจริง (POSTED)
              </button>
            </div>
          )}
        </form>

        {/* Right Panel: Accounting Effect Preview */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-amber-400/50 bg-[#002B49] p-5 shadow-xl">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#facc15]">
              <Coins className="h-4 w-4" />
              พรีวิวผลกระทบทางบัญชี
            </h3>
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-300">ประเภทในฐานข้อมูล</span>
                <span className="font-mono font-bold text-cyan-200">{modeMeta.dbTxType}</span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-300">นับเป็นรายรับ–รายจ่ายประจำปี</span>
                <span
                  className={
                    modeMeta.countsAsIncomeExpense
                      ? 'font-bold text-emerald-200'
                      : 'font-bold text-slate-200'
                  }
                >
                  {modeMeta.countsAsIncomeExpense ? 'นับรวม' : 'ไม่นับ (ย้าย/ปรับปรุง)'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-300">เลขเอกสารเมื่อ POSTED</span>
                <span className="font-mono text-amber-200">{preview.docPreview}</span>
              </div>

              <div className="pt-1">
                <div className="mb-1.5 text-[11px] font-semibold text-slate-200">
                  ยอดที่จะเปลี่ยนแปลง:
                </div>
                {preview.lines.length === 0 ? (
                  <p className="rounded-lg bg-[#0a1128] px-3 py-2 text-slate-400">
                    กรอกจำนวนเงินเพื่อดูผลกระทบต่อบัญชีและกองทุน
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {preview.lines.map((line, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0a1128] px-3 py-2"
                      >
                        <span className="truncate text-slate-200">{line.label}</span>
                        <span
                          className={`shrink-0 font-mono font-bold ${
                            line.positive ? 'text-[#34d399]' : 'text-[#facc15]'
                          }`}
                        >
                          {line.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#092b31] p-4 text-xs leading-relaxed text-slate-200">
            <p className="font-bold text-cyan-200">หลักเกณฑ์สำคัญ</p>
            <ul className="mt-1.5 space-y-1">
              <li>• รายการ <strong>ฝาก–ถอนธนาคาร</strong> จะย้ายเงินสด↔ธนาคารโดยไม่ทำให้รายรับ–รายจ่ายประจำปีพองเกินจริง</li>
              <li>• รายการสถานะ <strong>POSTED</strong> จะแก้ไขจำนวนเงิน วันที่ บัญชี หรือกองทุนโดยตรงไม่ได้ (ต้องยกเลิกพร้อมเหตุผลเพื่อเก็บ Audit Trail)</li>
              <li>• หากยังไม่แน่ใจ สามารถกด <strong>บันทึกฉบับร่าง (DRAFT)</strong> ไว้ให้กรรมการตรวจทานก่อนลงบัญชีจริงได้ครับ</li>
            </ul>
          </div>
        </aside>
      </div>

      {/* Confirm Post Modal */}
      {confirmPostOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmPostOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#facc15] bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-[#facc15]">
              <Lock className="h-5 w-5" />
              ยืนยันลงบัญชีจริง (POSTED)
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              ยืนยันบันทึก <strong>{modeMeta.labelTh}</strong> จำนวน{' '}
              <strong className="font-mono text-emerald-200">
                {formatBaht(preview.amt)} บาท
              </strong>{' '}
              วันที่ <strong>{formatThaiShortDate(txDate)}</strong> และออกเลขที่เอกสาร{' '}
              <strong className="font-mono text-amber-200">{preview.docPreview}</strong> หรือไม่?
              <span className="mt-1 block text-amber-200">
                เมื่อลงบัญชีจริงแล้วจะลบหรือแก้จำนวนเงินย้อนหลังตรง ๆ ไม่ได้ครับ
              </span>
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPostOpen(false)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs text-white"
              >
                กลับไปตรวจทาน
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => submitTx('POST')}
                className="rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300"
              >
                {isPending ? 'กำลังลงบัญชี...' : 'ยืนยันลงบัญชีจริง'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}