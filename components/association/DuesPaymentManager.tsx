// components/association/DuesPaymentManager.tsx
'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Landmark,
  Receipt,
  Upload,
  XCircle,
} from 'lucide-react';
import { ThaiDatePicker } from './ThaiDatePicker';
import {
  DEFAULT_BACKFILL_YEARS,
  formatFiscalYearLabel,
  isDateInFiscalYear,
} from '@/lib/association/fiscal-year';
import type {
  BackfillMatrixInputRow,
  BackfillPreviewItem,
  BankAccountRow,
  BankSummaryRow,
  DuesPaymentMode,
  FeeScheduleRow,
  MemberSimpleRow,
  PaymentMethod,
  ReceiptListRow,
} from '@/lib/association/payment-types';
import {
  commitBackfillMatrixAction,
  createDuesReceiptAction,
  previewBackfillMatrixAction,
  reviewReceiptAction,
} from '@/app/(association)/smartassociation/[slug]/finance/dues/actions';

type TabKey = 'entry' | 'history' | 'backfill' | 'accounts';

interface Props {
  slug: string;
  associationName: string;
  todayISO: string;
  currentFY: number;
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
  bankAccounts: BankAccountRow[];
  feeSchedules: FeeScheduleRow[];
  members: MemberSimpleRow[];
  receipts: ReceiptListRow[];
  bankSummary: BankSummaryRow[];
}

function money(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function DuesPaymentManager({
  slug,
  associationName,
  todayISO,
  currentFY,
  theme,
  bankAccounts,
  feeSchedules,
  members,
  receipts,
  bankSummary,
}: Props) {
  const [tab, setTab] = useState<TabKey>('entry');
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // บัญชีที่ใช้กับหมวดค่าบำรุง/สวัสดิการ (รองรับกรณีสมาคมมี 1 บัญชี ALL หรือหลายบัญชี MEMBER_DUES)
  const duesBankAccounts = useMemo(
    () => bankAccounts.filter((b) => b.is_active && b.purpose_scope !== 'GENERAL_RECEIPT'),
    [bankAccounts]
  );
  const defaultDuesBankId =
    duesBankAccounts.find((b) => b.is_default_for_scope)?.id ?? duesBankAccounts[0]?.id ?? '';

  // ---------- TAB 1: บันทึกรายการรับชำระ ----------
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [mode, setMode] = useState<DuesPaymentMode>('EXISTING_MEMBER');
  const [selectedYears, setSelectedYears] = useState<number[]>([currentFY]);
  const [paymentDate, setPaymentDate] = useState(todayISO);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [bankAccountId, setBankAccountId] = useState(defaultDuesBankId);
  const [autoVerify, setAutoVerify] = useState(true);
  const [note, setNote] = useState('');
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const idempRef = useRef(crypto.randomUUID());

  const availableYears = useMemo(() => {
    const fromDb = Array.from(new Set(feeSchedules.map((f) => f.fiscal_year_be)));
    const merged = Array.from(new Set([...DEFAULT_BACKFILL_YEARS, currentFY, ...fromDb]));
    return merged.sort((a, b) => a - b);
  }, [feeSchedules, currentFY]);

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

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId]
  );

  // ปรับโหมดอัตโนมัติตามประวัติจ่ายจริงเมื่อเลือกสมาชิกใหม่
  function handleSelectMember(id: string) {
    setSelectedMemberId(id);
    const m = members.find((x) => x.id === id);
    if (m) setMode(m.has_entry_fee ? 'EXISTING_MEMBER' : 'NEW_MEMBER');
  }

  const calcBreakdown = useMemo(() => {
    const sorted = [...selectedYears].sort((a, b) => a - b);
    const lines: Array<{ fy: number; label: string; amount: number }> = [];
    sorted.forEach((fy, idx) => {
      const byFY = feeSchedules.filter((f) => f.fiscal_year_be === fy);
      const getAmt = (code: string, fb: number) =>
        byFY.find((x) => x.item_code === code)?.amount ?? fb;
      if (mode === 'NEW_MEMBER' && idx === 0) {
        lines.push({ fy, label: 'ค่าธรรมเนียมแรกเข้า', amount: getAmt('ENTRY_FEE', 100) });
      }
      lines.push({ fy, label: 'ค่าบำรุงชมรมรายปี', amount: getAmt('ANNUAL_DUES', 50) });
      lines.push({
        fy,
        label: 'เงินฝากสงเคราะห์ล่วงหน้ารายปี',
        amount: getAmt('WELFARE_ADVANCE', 1200),
      });
    });
    return {
      lines,
      total: lines.reduce((s, x) => s + x.amount, 0),
    };
  }, [selectedYears, mode, feeSchedules]);

  const dateOutOfSelectedFY =
    selectedYears.length === 1 &&
    paymentDate &&
    !isDateInFiscalYear(paymentDate, selectedYears[0]);

  function toggleYear(fy: number) {
    setSelectedYears((prev) =>
      prev.includes(fy) ? prev.filter((y) => y !== fy) : [...prev, fy]
    );
  }

  function handleSubmitEntry(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const fd = new FormData();
    fd.set('memberId', selectedMemberId);
    fd.set('mode', mode);
    fd.set('fiscalYearsJson', JSON.stringify(selectedYears));
    fd.set('paymentDate', paymentDate);
    fd.set('paymentMethod', paymentMethod);
    fd.set('bankAccountId', paymentMethod === 'CASH' ? '' : bankAccountId);
    fd.set('autoVerify', String(autoVerify));
    fd.set('note', note);
    fd.set('idempotencyKey', idempRef.current);
    if (slipFile) fd.set('slipFile', slipFile);

    startTransition(async () => {
      const res = await createDuesReceiptAction(slug, fd);
      if (!res.ok) {
        setToast({ kind: 'err', text: res.error });
        return;
      }
      idempRef.current = crypto.randomUUID();
      setNote('');
      setSlipFile(null);
      setToast({
        kind: 'ok',
        text: `บันทึกรายการรับชำระสำเร็จ (สถานะ: ${res.status === 'VERIFIED' ? 'ยืนยันแล้ว' : 'รอตรวจสลิป'})`,
      });
    });
  }

  // ---------- TAB 2: กรองประวัติ ----------
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED' | 'REJECTED'>('ALL');
  const filteredReceipts = useMemo(
    () =>
      statusFilter === 'ALL'
        ? receipts
        : receipts.filter((r) => r.status === statusFilter),
    [receipts, statusFilter]
  );

  // ---------- TAB 3: นำเข้า Excel Matrix ย้อนหลัง ----------
  const [backfillYears, setBackfillYears] = useState<number[]>([...DEFAULT_BACKFILL_YEARS]);
  const [backfillBankId, setBackfillBankId] = useState(defaultDuesBankId);
  const [backfillMethod, setBackfillMethod] = useState<PaymentMethod>('LEGACY_UNKNOWN');
  const [backfillPreview, setBackfillPreview] = useState<BackfillPreviewItem[] | null>(null);

 async function handleDownloadTemplate() {
    const XLSX = await import('xlsx');
    const yearsSorted = [...backfillYears].sort((a, b) => a - b);

    const getRate = (fy: number, code: string, fallback: number): number => {
      const hit = feeSchedules.find(
        (f) => f.fiscal_year_be === fy && f.item_code === code
      );
      return hit ? Number(hit.amount) : fallback;
    };

    const refFY = yearsSorted[yearsSorted.length - 1] ?? currentFY;
    const entryAmt = getRate(refFY, 'ENTRY_FEE', 100);
    const annualAmt = getRate(refFY, 'ANNUAL_DUES', 50);
    const welfareAmt = getRate(refFY, 'WELFARE_ADVANCE', 1200);
    const pairAmt = annualAmt + welfareAmt;
    const fullNewAmt = entryAmt + pairAmt;

    // ---------- ชีทที่ 1: backfill_dues ----------
    const header = [
      'member_no',
      'full_name',
      'entry_fee_year',
      ...yearsSorted.map((y) => `fy_${y}`),
      'note',
      'คำแนะนำแถวตัวอย่าง',
    ];

    // ตัวอย่างที่ 1: สมาชิกเดิมชำระครบทุกปี
    const sample1 = [
      'SAMPLE-001',
      'พ.ต.อ. ตัวอย่างที่ 1 (สมาชิกเดิมจ่ายครบ)',
      '',
      ...yearsSorted.map((y) => {
        const a = getRate(y, 'ANNUAL_DUES', 50);
        const w = getRate(y, 'WELFARE_ADVANCE', 1200);
        return a + w;
      }),
      `สมาชิกเดิม ชำระครบ ${yearsSorted.length} ปี`,
      '<<< แถวตัวอย่างที่ 1 ก่อนอัปโหลดให้ลบทั้งแถวทิ้ง (หรือปล่อยไว้ระบบจะข้ามให้อัตโนมัติ)',
    ];

    // ตัวอย่างที่ 2: สมาชิกใหม่รวมค่าแรกเข้าในช่อง fy_YYYY (เว้น entry_fee_year)
    const joinIdx = yearsSorted.length >= 2 ? 1 : 0;
    const joinYear = yearsSorted[joinIdx];
    const sample2 = [
      'SAMPLE-002',
      'พ.ต.ท. ตัวอย่างที่ 2 (เข้าใหม่รวมแรกเข้า)',
      '',
      ...yearsSorted.map((y, idx) => {
        if (idx < joinIdx) return '';
        const e = getRate(y, 'ENTRY_FEE', 100);
        const a = getRate(y, 'ANNUAL_DUES', 50);
        const w = getRate(y, 'WELFARE_ADVANCE', 1200);
        return idx === joinIdx ? e + a + w : a + w;
      }),
      `เข้าใหม่ปี ${joinYear} (รวมแรกเข้า ${entryAmt}+${annualAmt}+${welfareAmt})`,
      '<<< แถวตัวอย่างที่ 2 ก่อนอัปโหลดให้ลบทั้งแถวทิ้ง (หรือปล่อยไว้ระบบจะข้ามให้อัตโนมัติ)',
    ];

    // ตัวอย่างที่ 3: แยกค่าแรกเข้าไว้ใน entry_fee_year + ชำระบางส่วนในปีล่าสุด
    const entryIdx = yearsSorted.length >= 3 ? yearsSorted.length - 2 : 0;
    const entryYear = yearsSorted[entryIdx];
    const partialIdx = yearsSorted.length >= 2 ? yearsSorted.length - 1 : -1;
    const sample3 = [
      'SAMPLE-003',
      'ร.ต.อ. ตัวอย่างที่ 3 (แยกแรกเข้า/จ่ายบางส่วน)',
      String(entryYear),
      ...yearsSorted.map((y, idx) => {
        if (idx < entryIdx) return '';
        const a = getRate(y, 'ANNUAL_DUES', 50);
        const w = getRate(y, 'WELFARE_ADVANCE', 1200);
        if (idx === partialIdx) return a;
        return a + w;
      }),
      partialIdx >= 0
        ? `แยกแรกเข้าปี ${entryYear} / ปี ${yearsSorted[partialIdx]} จ่ายเฉพาะค่าบำรุง ${getRate(yearsSorted[partialIdx], 'ANNUAL_DUES', 50)}`
        : `แยกแรกเข้าปี ${entryYear} ไว้ช่อง entry_fee_year`,
      '<<< แถวตัวอย่างที่ 3 ก่อนอัปโหลดให้ลบทั้งแถวทิ้ง (หรือปล่อยไว้ระบบจะข้ามให้อัตโนมัติ)',
    ];

    // รายชื่อสมาชิกจริง (เริ่มแถวที่ 5 ลงไป)
    const dataRows = members.map((m) => [
      m.member_no ?? '',
      [m.prefix, m.first_name, m.last_name].filter(Boolean).join(' '),
      '',
      ...yearsSorted.map(() => ''),
      '',
      '',
    ]);

    const wsMain = XLSX.utils.aoa_to_sheet([
      header,
      sample1,
      sample2,
      sample3,
      ...dataRows,
    ]);
    wsMain['!cols'] = [
      { wch: 14 }, // member_no
      { wch: 36 }, // full_name
      { wch: 15 }, // entry_fee_year
      ...yearsSorted.map(() => ({ wch: 11 })),
      { wch: 34 }, // note
      { wch: 52 }, // คำแนะนำแถวตัวอย่าง
    ];

    // ---------- ชีทที่ 2: วิธีกรอกข้อมูล ----------
    const yearRangeText =
      yearsSorted.length > 0
        ? `${yearsSorted[0]}–${yearsSorted[yearsSorted.length - 1]}`
        : `${currentFY}`;

    const guideAoa: Array<Array<string | number>> = [
      ['คู่มือการกรอกไฟล์ Excel นำเข้าข้อมูลการชำระเงินย้อนหลัง'],
      ['หน่วยงาน / สมาคม', associationName],
      ['ช่วงปีบัญชีที่นำเข้า', `ปีบัญชี ${yearRangeText} (1 ต.ค. ของปีก่อนหน้า – 30 ก.ย. ของปีบัญชี)`],
      [''],
      ['1. ขั้นตอนการใช้งาน (4 ขั้นตอน)'],
      ['ขั้นตอน', 'รายละเอียด'],
      ['1', 'กรอกข้อมูลในชีท "backfill_dues" เท่านั้น (คงชื่อชีทและหัวคอลัมน์แถวที่ 1 ไว้ตามเดิม)'],
      ['2', 'ดูตัวอย่าง 3 แถวบนสุด (SAMPLE-001 ถึง SAMPLE-003) จากนั้นลบทั้ง 3 แถวก่อนอัปโหลดจริง (หากลืมลบ ระบบจะข้ามแถวที่ขึ้นต้นด้วย SAMPLE- ให้อัตโนมัติ)'],
      ['3', 'กรอกยอดชำระเป็นตัวเลขในช่อง fy_YYYY ของสมาชิกที่ชำระแล้ว (ปีใดยังไม่ชำระให้เว้นว่าง)'],
      ['4', 'บันทึกเป็นไฟล์ .xlsx แล้วอัปโหลดที่แท็บ "นำเข้าย้อนหลัง Excel" เพื่อตรวจพรีวิว (Dry-run) ก่อนกดยืนยันนำเข้าจริง'],
      [''],
      ['2. คำอธิบายแต่ละคอลัมน์'],
      ['ชื่อคอลัมน์', 'จำเป็น?', 'คำอธิบาย', 'ตัวอย่างค่าที่กรอก'],
      ['member_no', 'จำเป็น', 'เลขทะเบียนสมาชิกสำหรับจับคู่กับระบบ (รองรับทั้งมีศูนย์นำหน้า เช่น 001 หรือ 1)', '001'],
      ['full_name', 'อ้างอิง', 'ชื่อ–สกุลสำหรับตรวจสายตาเท่านั้น ระบบจับคู่จาก member_no', 'พล.ต.ต. ตัวอย่าง ทดสอบ'],
      ['entry_fee_year', 'เว้นว่างได้', 'ระบุปี พ.ศ. กรณีแยกชำระค่าธรรมเนียมแรกเข้าต่างหาก (ต้องอยู่ในช่วงปีที่นำเข้า และห้ามกรอกซ้ำกับแถวที่ใส่ยอดรวมแรกเข้าไปแล้ว)', String(entryYear)],
      ...yearsSorted.map((y) => [
        `fy_${y}`,
        'กรอกเมื่อชำระ',
        `ยอดรวมที่ชำระในปีบัญชี ${y} (1 ต.ค. ${y - 1} – 30 ก.ย. ${y}) กรอกเป็นตัวเลขล้วน ไม่ต้องใส่คำว่า "บาท"`,
        `${pairAmt} หรือ ${fullNewAmt}`,
      ]),
      ['note', 'เว้นว่างได้', 'หมายเหตุเพิ่มเติม เช่น เลขที่ใบเสร็จกระดาษเก่า หรือชำระด้วยเงินสดเดิม', 'เงินสดเดิม ใบเสร็จ #12'],
      ['คำแนะนำแถวตัวอย่าง', 'ไม่นำเข้า', 'คอลัมน์เตือนเฉพาะแถวตัวอย่าง (SAMPLE-) ไม่มีผลต่อการนำเข้าข้อมูล', '(เว้นว่างสำหรับสมาชิกจริง)'],
      [''],
      ['3. ยอดเงินที่ระบบรองรับในแต่ละช่อง fy_YYYY (อ้างอิงอัตราปีบัญชี ' + refFY + ')'],
      ['ค่าที่กรอก', 'ความหมาย', 'รายการย่อยที่ระบบจะสร้างให้อัตโนมัติ'],
      ['(เว้นว่าง) หรือ 0', 'ยังไม่ชำระปีนั้น', 'ไม่สร้างรายการ (ยกเว้นปีนั้นตรงกับ entry_fee_year จะสร้างเฉพาะค่าแรกเข้า)'],
      [annualAmt, 'ชำระบางส่วน (ค่าบำรุงอย่างเดียว)', `ANNUAL_DUES = ${annualAmt} บาท`],
      [welfareAmt, 'ชำระบางส่วน (เงินฝากสงเคราะห์อย่างเดียว)', `WELFARE_ADVANCE = ${welfareAmt} บาท`],
      [pairAmt, 'สมาชิกเดิมชำระครบปี', `ANNUAL_DUES (${annualAmt}) + WELFARE_ADVANCE (${welfareAmt})`],
      [fullNewAmt, 'สมาชิกใหม่รวมค่าธรรมเนียมแรกเข้า', `ENTRY_FEE (${entryAmt}) + ANNUAL_DUES (${annualAmt}) + WELFARE_ADVANCE (${welfareAmt}) — ช่อง entry_fee_year ให้เว้นว่าง`],
      [''],
      ['4. คำอธิบายแถวตัวอย่าง 3 รูปแบบในชีท backfill_dues'],
      ['รหัสตัวอย่าง', 'กรณีที่สาธิต', 'ผลที่ระบบจะคำนวณให้ (ถ้าเป็นสมาชิกจริง)'],
      ['SAMPLE-001', 'สมาชิกเดิมที่ชำระครบทุกปี', `ปีละ ${pairAmt} บาท (ค่าบำรุง + เงินฝากสงเคราะห์)`],
      ['SAMPLE-002', `สมาชิกใหม่เข้าปี ${joinYear} แบบกรอกยอดรวม`, `ปี ${joinYear} = ${fullNewAmt} บาท (ระบบแตกเป็น 3 รายการให้เอง), ปีถัดไป = ${pairAmt} บาท`],
      ['SAMPLE-003', `แยกค่าแรกเข้าไว้ช่อง entry_fee_year (${entryYear}) และจ่ายบางส่วน`, `ปี ${entryYear} = ${pairAmt} + ค่าแรกเข้า ${entryAmt} = ${fullNewAmt} บาท` + (partialIdx >= 0 ? `, ปี ${yearsSorted[partialIdx]} = เฉพาะค่าบำรุง ${getRate(yearsSorted[partialIdx], 'ANNUAL_DUES', 50)} บาท` : '')],
      [''],
      ['5. ข้อควรระวังสำคัญ'],
      ['หัวข้อ', 'รายละเอียด'],
      ['รูปแบบตัวเลข', 'ห้ามพิมพ์คำว่า "บาท", เครื่องหมาย "-" หรือข้อความในช่อง fy_YYYY ให้ปล่อยว่างแทนหากยังไม่ชำระ'],
      ['หัวคอลัมน์', 'ห้ามแก้ไขหรือลบชื่อหัวคอลัมน์แถวที่ 1 เช่น member_no, entry_fee_year, fy_2566'],
      ['กันค่าแรกเข้าซ้ำ', `ค่าธรรมเนียมแรกเข้า (${entryAmt} บาท) บันทึกได้เพียง 1 ครั้งต่อสมาชิก 1 คน หากมีอยู่แล้วระบบจะข้ามอัตโนมัติ`],
      ['กันปีบัญชีซ้ำ', 'ปีบัญชีใดที่มีรายการในระบบแล้ว ตอนตรวจ Dry-run จะขึ้นสถานะ SKIP_DUPLICATE และข้ามให้อัตโนมัติ'],
      ['ยอดไม่ตรงอัตรา', `หากกรอกยอดที่ไม่ตรงกับ (${annualAmt} / ${welfareAmt} / ${pairAmt} / ${fullNewAmt}) ระบบจะขึ้น ERROR เพื่อป้องกันกรอกตกหล่น`],
      ['วันที่อ้างอิง', 'การนำเข้าย้อนหลังจะใช้วันที่ 1 ต.ค. ของปีก่อนหน้า (วันเริ่มปีบัญชี) เป็นวันที่ชำระอ้างอิง'],
    ];

    const wsGuide = XLSX.utils.aoa_to_sheet(guideAoa);
    wsGuide['!cols'] = [
      { wch: 24 },
      { wch: 22 },
      { wch: 56 },
      { wch: 30 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsMain, 'backfill_dues');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'วิธีกรอกข้อมูล');
    XLSX.writeFile(
      wb,
      `template-dues-${slug}-${yearsSorted[0]}-${yearsSorted[yearsSorted.length - 1]}.xlsx`
    );
  }

  async function handleUploadExcel(file: File) {
    setToast(null);
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheetName = wb.SheetNames.includes('backfill_dues')
      ? 'backfill_dues'
      : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

    const allRows: BackfillMatrixInputRow[] = json.map((raw, idx) => {
      const years: Record<number, string> = {};
      backfillYears.forEach((y) => {
        years[y] = String(raw[`fy_${y}`] ?? '').trim();
      });
      return {
        rowNo: idx + 2,
        memberNo: String(raw.member_no ?? '').trim(),
        fullName: String(raw.full_name ?? '').trim(),
        entryFeeYear: String(raw.entry_fee_year ?? '').trim(),
        years,
        note: String(raw.note ?? '').trim(),
      };
    });

    const isSampleRow = (r: BackfillMatrixInputRow) =>
      r.memberNo.toUpperCase().startsWith('SAMPLE-');
    const skippedSampleCount = allRows.filter(isSampleRow).length;
    const parsed = allRows.filter(
      (r) => !isSampleRow(r) && (r.memberNo || r.fullName)
    );

    if (parsed.length === 0) {
      setBackfillPreview(null);
      setToast({
        kind: 'err',
        text:
          skippedSampleCount > 0
            ? `พบเฉพาะแถวตัวอย่าง ${skippedSampleCount} แถว ยังไม่มีข้อมูลสมาชิกจริงสำหรับนำเข้า`
            : 'ไม่พบข้อมูลแถวสมาชิกในชีทที่อัปโหลด',
      });
      return;
    }

    startTransition(async () => {
      const res = await previewBackfillMatrixAction(slug, parsed, backfillYears);
      if (!res.ok) {
        setToast({ kind: 'err', text: res.error });
        return;
      }
      setBackfillPreview(res.preview);
      if (skippedSampleCount > 0) {
        setToast({
          kind: 'ok',
          text: `ตรวจพรีวิวเสร็จสิ้น (ข้ามแถวตัวอย่าง SAMPLE- อัตโนมัติ ${skippedSampleCount} แถว)`,
        });
      }
    });
  }

  
  function handleCommitBackfill() {
    if (!backfillPreview) return;
    startTransition(async () => {
      const res = await commitBackfillMatrixAction(
        slug,
        backfillPreview,
        backfillMethod === 'CASH' ? null : backfillBankId || null,
        backfillMethod,
        `นำเข้าย้อนหลัง Excel (${backfillYears.join(', ')})`
      );
      if (!res.ok) {
        setToast({ kind: 'err', text: res.error });
        return;
      }
      setBackfillPreview(null);
      setToast({
        kind: 'ok',
        text: `นำเข้าสำเร็จ ${res.insertedReceipts} ใบเสร็จ (ข้าม ${res.skipped}, ผิดพลาด ${res.failed})`,
      });
    });
  }

  // ---------- ยอดสรุปแยกตามบัญชีเงินฝาก ----------
  const totalByAccount = useMemo(() => {
    const map = new Map<string, { label: string; amount: number; count: number }>();
    for (const s of bankSummary) {
      const key = s.bank_account_id ?? 'CASH_OR_LEGACY';
      const cur = map.get(key) ?? { label: s.account_label, amount: 0, count: 0 };
      cur.amount += s.total_amount;
      cur.count += s.receipt_count;
      map.set(key, cur);
    }
    return Array.from(map.entries());
  }, [bankSummary]);

  const inputCls =
    'h-10 w-full rounded-lg border border-white/20 bg-[var(--assoc-bg,#0a1128)] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[var(--assoc-border,#98FB98)] focus:outline-none';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4">
        <div>
          <h1 className="text-lg font-bold text-white">
            บันทึกและตรวจสอบการชำระเงินค่าบำรุง / สวัสดิการ
          </h1>
          <p className="text-xs text-slate-300">
            {associationName} • {formatFiscalYearLabel(currentFY)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/smartassociation/${encodeURIComponent(slug)}/members`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:border-[var(--assoc-border,#98FB98)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ทะเบียนสมาชิก
          </Link>
          <Link
            href={`/smartassociation/${encodeURIComponent(slug)}/finance/categories`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:border-[var(--assoc-border,#98FB98)]"
          >
            หมวดรายรับ–รายจ่าย
          </Link>
        </div>
      </div>

      {/* สรุปยอดแยกตามบัญชีเงินฝาก */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bankAccounts.map((acc) => {
          const hit = totalByAccount.find(([k]) => k === acc.id)?.[1];
          return (
            <div
              key={acc.id}
              className="rounded-xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-3.5"
            >
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Landmark className="h-4 w-4" style={{ color: theme.borderAccent }} />
                <span className="truncate font-semibold text-white">{acc.account_label}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                {acc.bank_name_th} • {acc.account_number}
              </p>
              <p className="mt-2 text-xl font-bold text-white">
                {money(hit?.amount ?? 0)} <span className="text-xs font-normal">บาท</span>
              </p>
            </div>
          );
        })}
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-2.5 text-sm ${
            toast.kind === 'ok'
              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
              : 'border-amber-400/60 bg-amber-500/15 text-amber-100'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/15 pb-2">
        {(
          [
            ['entry', 'บันทึกชำระเงิน', Receipt],
            ['history', `ประวัติ / รอตรวจ (${receipts.filter((r) => r.status === 'PENDING').length})`, CheckCircle2],
            ['backfill', 'นำเข้าย้อนหลัง Excel (2566–2569)', FileSpreadsheet],
            ['accounts', 'บัญชีรับเงิน & อัตรา', Landmark],
          ] as Array<[TabKey, string, typeof Receipt]>
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[var(--assoc-border,#98FB98)] bg-white/10 text-white'
                  : 'border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: Entry Form ==================== */}
      {tab === 'entry' && (
        <form
          onSubmit={handleSubmitEntry}
          className="grid gap-5 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-5 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-7">
            {/* โหมดสมาชิกแรกเข้าใหม่ / สมาชิกเดิม */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                เลือกโหมดการรับชำระ
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['NEW_MEMBER', 'สมาชิกแรกเข้าใหม่ (1,350 บาท)'],
                    ['EXISTING_MEMBER', 'สมาชิกเดิม (1,250 บาท)'],
                  ] as Array<[DuesPaymentMode, string]>
                ).map(([mKey, mLabel]) => (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => setMode(mKey)}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                      mode === mKey
                        ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                        : 'border-white/20 bg-black/20 text-slate-300 hover:text-white'
                    }`}
                  >
                    {mLabel}
                  </button>
                ))}
              </div>
              {selectedMember?.has_entry_fee && mode === 'NEW_MEMBER' && (
                <p className="mt-1 text-xs text-amber-200">
                  สมาชิกท่านนี้เคยชำระค่าธรรมเนียมแรกเข้าแล้ว แนะนำสลับเป็นโหมด &ldquo;สมาชิกเดิม&rdquo;
                </p>
              )}
            </div>

            {/* ค้นหาและเลือกสมาชิก */}
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">ค้นหาชื่อ / เลขสมาชิก</label>
                <input
                  className={inputCls}
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อหรือเลขทะเบียน..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">เลือกสมาชิก *</label>
                <select
                  required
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

            {/* เลือกปีบัญชี (ติ๊กได้หลายปีกรณีจ่ายรวบยอด) */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                เลือกปีบัญชี (1 ต.ค. – 30 ก.ย.) * — ติ๊กหลายปีได้
              </label>
              <div className="flex flex-wrap gap-2">
                {availableYears.map((fy) => {
                  const alreadyPaid = Boolean(selectedMember?.paid_years[fy]);
                  const checked = selectedYears.includes(fy);
                  return (
                    <button
                      key={fy}
                      type="button"
                      disabled={alreadyPaid}
                      onClick={() => toggleYear(fy)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        alreadyPaid
                          ? 'cursor-not-allowed border-white/10 bg-white/5 text-slate-400 line-through'
                          : checked
                          ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                          : 'border-white/20 text-slate-200 hover:border-white'
                      }`}
                    >
                      ปี {fy} {alreadyPaid ? '(จ่ายแล้ว)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* วันที่ชำระ + ช่องทาง + บัญชีเงินฝากปลายทาง */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">วันที่ชำระ *</label>
                <ThaiDatePicker
                  required
                  compact
                  value={paymentDate}
                  onChange={setPaymentDate}
                  optionBg={theme.bgPrimary}
                  accentColor={theme.borderAccent}
                />
                {dateOutOfSelectedFY && (
                  <p className="mt-1 text-[11px] text-amber-200">
                    หมายเหตุ: วันที่ชำระอยู่นอกช่วงปีบัญชี {selectedYears[0]}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-200">ช่องทางรับเงิน</label>
                  <select
                    className={inputCls}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="BANK_TRANSFER">โอนผ่านบัญชีธนาคาร</option>
                    <option value="PROMPTPAY">พร้อมเพย์ (QR)</option>
                    <option value="CASH">เงินสด</option>
                  </select>
                </div>
                {paymentMethod !== 'CASH' && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-200">
                      บัญชีเงินฝากปลายทาง *
                    </label>
                    <select
                      required
                      className={inputCls}
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                    >
                      {duesBankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.account_label} ({b.account_number})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* สลิป + หมายเหตุ */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">
                  แนบภาพสลิปโอนเงิน (ย่อไฟล์ ≤ 2 MB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSlipFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-white/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">หมายเหตุ</label>
                <input
                  className={inputCls}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น โอนรวมจากบัญชีครอบครัว"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={autoVerify}
                onChange={(e) => setAutoVerify(e.target.checked)}
              />
              ยืนยันรายการทันที (สำหรับกรรมการตรวจเงินเข้าจริงแล้ว)
            </label>
          </div>

          {/* สรุปยอดด้านขวา */}
          <div className="flex flex-col justify-between rounded-xl border border-white/15 bg-[var(--assoc-bg,#0a1128)]/70 p-4 lg:col-span-5">
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-white">สรุปรายการรับชำระ</h2>
              <div className="divide-y divide-white/10 text-xs">
                {calcBreakdown.lines.map((line, i) => (
                  <div key={`${line.fy}-${line.label}-${i}`} className="flex justify-between py-2">
                    <span className="text-slate-200">
                      {line.label} <span className="text-slate-400">(ปี {line.fy})</span>
                    </span>
                    <span className="font-mono text-white">{money(line.amount)}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-baseline justify-between border-t border-white/20 pt-3">
                <span className="text-sm font-semibold text-white">รวมเป็นเงิน</span>
                <span className="text-2xl font-bold" style={{ color: theme.borderAccent }}>
                  {money(calcBreakdown.total)} บาท
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending || !selectedMemberId || selectedYears.length === 0}
              className="mt-5 h-11 w-full rounded-xl font-semibold text-[#0a1128] transition disabled:opacity-50"
              style={{ backgroundColor: theme.btnPrimary || '#facc15' }}
            >
              {isPending ? 'กำลังบันทึก...' : 'บันทึกรายการรับชำระ'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== TAB 2: ประวัติ / รอตรวจสอบ ==================== */}
      {tab === 'history' && (
        <div className="space-y-3 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4">
          <div className="flex flex-wrap gap-2">
            {(['ALL', 'PENDING', 'VERIFIED', 'REJECTED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  statusFilter === st
                    ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                    : 'border-white/20 text-slate-300'
                }`}
              >
                {st === 'ALL' ? 'ทั้งหมด' : st}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-white/15 text-slate-300">
                <tr>
                  <th className="py-2">วันที่ชำระ</th>
                  <th className="py-2">ผู้ชำระ</th>
                  <th className="py-2">บัญชีรับเงิน</th>
                  <th className="py-2">ปี / รายการ</th>
                  <th className="py-2 text-right">ยอดรวม</th>
                  <th className="py-2 text-center">สถานะ</th>
                  <th className="py-2 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredReceipts.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 font-mono text-slate-200">{r.payment_date}</td>
                    <td className="py-2.5 font-medium text-white">{r.payer_name}</td>
                    <td className="py-2.5 text-slate-300">{r.bank_account_label}</td>
                    <td className="py-2.5 text-slate-200">
                      {Array.from(new Set(r.items.map((x) => x.fiscal_year_be))).join(', ')}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-white">
                      {money(r.total_amount)}
                    </td>
                    <td className="py-2.5 text-center">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.status === 'VERIFIED'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : r.status === 'PENDING'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-red-500/20 text-red-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {r.status === 'PENDING' && (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await reviewReceiptAction(slug, r.id, 'VERIFIED');
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-emerald-400/60 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/15"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> ยืนยัน
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await reviewReceiptAction(slug, r.id, 'REJECTED', 'หลักฐานไม่ถูกต้อง');
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-red-400/60 px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/15"
                          >
                            <XCircle className="h-3.5 w-3.5" /> ปฏิเสธ
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: นำเข้า Excel Matrix ย้อนหลัง ==================== */}
      {tab === 'backfill' && (
        <div className="space-y-4 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-200">
                ปีบัญชีย้อนหลังที่จะนำเข้า (คั่นด้วยจุลภาค)
              </label>
              <input
                className={inputCls}
                value={backfillYears.join(',')}
                onChange={(e) => {
                  const arr = e.target.value
                    .split(',')
                    .map((s) => Number(s.trim()))
                    .filter((n) => n >= 2550 && n <= 2700);
                  if (arr.length > 0) setBackfillYears(Array.from(new Set(arr)).sort((a, b) => a - b));
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-200">วิธีชำระเดิม</label>
              <select
                className={inputCls}
                value={backfillMethod}
                onChange={(e) => setBackfillMethod(e.target.value as PaymentMethod)}
              >
                <option value="LEGACY_UNKNOWN">ข้อมูลย้อนหลัง (ไม่แยกช่องทาง)</option>
                <option value="BANK_TRANSFER">โอนเข้าบัญชีเงินฝาก</option>
                <option value="CASH">เงินสดเดิม</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-200">ผูกกับบัญชีเงินฝาก</label>
              <select
                className={inputCls}
                disabled={backfillMethod === 'CASH'}
                value={backfillBankId}
                onChange={(e) => setBackfillBankId(e.target.value)}
              >
                <option value="">ไม่ระบุบัญชี</option>
                {duesBankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.account_label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 px-3.5 py-2 text-xs font-semibold text-white hover:border-[var(--assoc-border,#98FB98)]"
            >
              <Download className="h-4 w-4" />
              ดาวน์โหลดเทมเพลต Excel (ดึงรายชื่อสมาชิกทั้งหมด)
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--assoc-border,#98FB98)]/70 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15">
              <Upload className="h-4 w-4" />
              อัปโหลดไฟล์ Excel เพื่อตรวจพรีวิว (Dry-run)
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadExcel(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <p className="text-[11px] text-slate-300">
            วิธีกรอก: คอลัมน์ <code className="text-white">fy_2566..fy_2569</code> กรอก <strong className="text-white">1250</strong> (สมาชิกเดิม), <strong className="text-white">1350</strong> (รวมค่าแรกเข้า 100), <strong className="text-white">50</strong> / <strong className="text-white">1200</strong> (บางส่วน) หรือเว้นว่างถ้ายังไม่ชำระ; หากจ่ายค่าแรกเข้าแยกปีให้ระบุปี พ.ศ. ในคอลัมน์ <code className="text-white">entry_fee_year</code>
          </p>

          {backfillPreview && (
            <div className="space-y-3 border-t border-white/15 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex gap-3">
                  <span className="text-emerald-200">
                    พร้อมนำเข้า: {backfillPreview.filter((x) => x.level === 'READY').length} คน
                  </span>
                  <span className="text-amber-200">
                    ข้าม (มีแล้ว/ว่าง): {backfillPreview.filter((x) => x.level === 'SKIP_DUPLICATE').length} คน
                  </span>
                  <span className="text-red-200">
                    ผิดพลาด: {backfillPreview.filter((x) => x.level === 'ERROR').length} คน
                  </span>
                </div>
                <button
                  type="button"
                  disabled={
                    isPending ||
                    backfillPreview.filter((x) => x.level === 'READY').length === 0
                  }
                  onClick={handleCommitBackfill}
                  className="rounded-lg px-4 py-2 text-xs font-bold text-[#0a1128] disabled:opacity-50"
                  style={{ backgroundColor: theme.btnPrimary || '#facc15' }}
                >
                  ยืนยันนำเข้าเฉพาะแถวที่พร้อม
                </button>
              </div>

              <div className="max-h-96 overflow-y-auto rounded-lg border border-white/15">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--assoc-bg,#0a1128)] text-slate-300">
                    <tr>
                      <th className="px-3 py-2">แถว</th>
                      <th className="px-3 py-2">เลขสมาชิก</th>
                      <th className="px-3 py-2">ชื่อ–สกุล</th>
                      <th className="px-3 py-2">สถานะ</th>
                      <th className="px-3 py-2 text-right">ยอดนำเข้า</th>
                      <th className="px-3 py-2">หมายเหตุตรวจ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {backfillPreview.map((r) => (
                      <tr key={`${r.rowNo}-${r.memberNo}`}>
                        <td className="px-3 py-1.5 font-mono text-slate-400">{r.rowNo}</td>
                        <td className="px-3 py-1.5 font-mono">{r.memberNo}</td>
                        <td className="px-3 py-1.5">{r.memberName}</td>
                        <td className="px-3 py-1.5">
                          <span
                            className={
                              r.level === 'READY'
                                ? 'text-emerald-200'
                                : r.level === 'SKIP_DUPLICATE'
                                ? 'text-amber-200'
                                : 'text-red-200'
                            }
                          >
                            {r.level}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono">{money(r.totalAmount)}</td>
                        <td className="px-3 py-1.5 text-slate-300">{r.messages.join(' • ') || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: บัญชีรับเงิน & อัตรา ==================== */}
      {tab === 'accounts' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4">
            <h2 className="text-sm font-bold text-white">บัญชีเงินฝากของสมาคม ({bankAccounts.length})</h2>
            {bankAccounts.map((b) => (
              <div key={b.id} className="rounded-xl border border-white/15 bg-black/20 p-3 text-xs">
                <p className="font-semibold text-white">{b.account_label}</p>
                <p className="text-slate-300">
                  {b.bank_name_th} • เลขบัญชี: {b.account_number} • ชื่อบัญชี: {b.account_name_th}
                </p>
                <p className="mt-1 text-[11px]" style={{ color: theme.borderAccent }}>
                  ขอบเขต: {b.purpose_scope}
                  {b.allowed_item_codes ? ` (${b.allowed_item_codes.join(', ')})` : ' (ทุกหมวดที่นอกเหนือบัญชี 1)'}
                </p>
              </div>
            ))}
          </div>
          <div className="space-y-2 rounded-2xl border border-white/15 bg-[var(--assoc-modal,#002B49)] p-4">
            <h2 className="text-sm font-bold text-white">อัตราค่าธรรมเนียมรายปีบัญชี</h2>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/15 text-slate-300">
                  <tr>
                    <th className="py-1.5">ปีบัญชี</th>
                    <th className="py-1.5">รายการ</th>
                    <th className="py-1.5 text-right">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {feeSchedules.map((f) => (
                    <tr key={f.id}>
                      <td className="py-1.5 font-mono">{f.fiscal_year_be}</td>
                      <td className="py-1.5">{f.item_label_th}</td>
                      <td className="py-1.5 text-right font-mono">{money(f.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}