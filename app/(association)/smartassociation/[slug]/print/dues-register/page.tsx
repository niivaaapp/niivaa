// app/(association)/smartassociation/[slug]/print/dues-register/page.tsx
import { A4PrintShell } from '@/components/association/A4PrintShell';
import { requireAssociationTenant } from '@/lib/association/tenant';
import {
  calcAgeYears,
  formatDigits,
  formatMoney,
  formatThaiDate,
  getBangkokTodayISO,
  getCurrentBuddhistYear,
  type DigitMode,
} from '@/lib/association/member-welfare-utils';

export const dynamic = 'force-dynamic';

interface MemberPrintRow {
  id: string;
  member_no: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  phone: string | null;
  birth_date: string | null;
  status: string;
}

interface ReceiptRow {
  member_id: string | null;
  total_amount: number | string | null;
  receipt_date: string | null;
  receipt_no: string | null;
  coverage_year_be: number | null;
  status: string | null;
}

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดรายงานทะเบียนการชำระเงินได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function PrintDuesRegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ year?: string; digits?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await requireAssociationTenant(slug);
  const { db } = ctx;
  const assocId = ctx.association.id;

  const currentYearBE = getCurrentBuddhistYear();
  const selectedYearBE =
    sp.year && /^\d{4}$/.test(sp.year) ? Number(sp.year) : currentYearBE;

  const [assocRes, boardRes, membersRes, receiptsRes] = await Promise.all([
    db
      .from('associations')
      .select(
        'id, slug, name_th, logo_url, seal_image_url, dues_label, annual_dues_rate, tracking_start_year_be, tracking_start_date, default_digit_mode'
      )
      .eq('id', assocId)
      .maybeSingle(),
    db
      .from('board_terms')
      .select('president_name, treasurer_name, secretary_name')
      .eq('association_id', assocId)
      .eq('is_current', true)
      .maybeSingle(),
    db
      .from('members')
      .select('id, member_no, prefix, first_name, last_name, phone, birth_date, status')
      .eq('association_id', assocId)
      .in('status', ['ACTIVE'])
      .order('member_no', { ascending: true }),
    db
      .from('receipts')
      .select('member_id, total_amount, receipt_date, receipt_no, coverage_year_be, status')
      .eq('association_id', assocId)
      .eq('coverage_year_be', selectedYearBE),
  ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (!assocRes.data) return <ErrorBox message="ไม่พบข้อมูลสมาคม" />;
  if (membersRes.error) return <ErrorBox message={membersRes.error.message} />;

  const assoc = assocRes.data;

  const digitMode: DigitMode =
    sp.digits === 'THAI' || sp.digits === 'ARABIC'
      ? sp.digits
      : assoc.default_digit_mode === 'THAI'
      ? 'THAI'
      : 'ARABIC';

  const startYear = assoc.tracking_start_year_be ?? currentYearBE - 1;
  const yearOptions: number[] = [];
  for (let y = currentYearBE + 2; y >= Math.min(startYear, currentYearBE - 3); y -= 1) {
    yearOptions.push(y);
  }

  const members = (membersRes.data ?? []) as unknown as MemberPrintRow[];
  const receipts = ((receiptsRes.data ?? []) as unknown as ReceiptRow[]).filter(
    (r) => r.status !== 'VOID' && r.status !== 'CANCELLED'
  );

  // รวมยอดการชำระของแต่ละสมาชิกในปี พ.ศ. ที่เลือก
  const payByMember = new Map<
    string,
    { amount: number; lastDate: string | null; receiptNos: string[] }
  >();
  for (const r of receipts) {
    if (!r.member_id) continue;
    const prev = payByMember.get(r.member_id) ?? {
      amount: 0,
      lastDate: null,
      receiptNos: [],
    };
    prev.amount += Number(r.total_amount) || 0;
    if (r.receipt_date && (!prev.lastDate || r.receipt_date > prev.lastDate)) {
      prev.lastDate = r.receipt_date;
    }
    if (r.receipt_no) prev.receiptNos.push(r.receipt_no);
    payByMember.set(r.member_id, prev);
  }

  const duesLabel = assoc.dues_label || 'ค่าบำรุงสมาคม';
  const annualRate = Number(assoc.annual_dues_rate) || 0;
  let paidCount = 0;
  let grandTotal = 0;
  for (const m of members) {
    const p = payByMember.get(m.id);
    if (p && p.amount > 0) {
      paidCount += 1;
      grandTotal += p.amount;
    }
  }
  const unpaidCount = Math.max(0, members.length - paidCount);
  const printedDate = formatThaiDate(getBangkokTodayISO(), digitMode, 'long');
  const startInfo = assoc.tracking_start_date
    ? formatThaiDate(assoc.tracking_start_date, digitMode, 'long')
    : assoc.tracking_start_year_be
    ? `ปี พ.ศ. ${formatDigits(assoc.tracking_start_year_be, digitMode)}`
    : '-';

  const board = boardRes.data;

  return (
    <A4PrintShell
      title={`รายงานการชำระ${duesLabel} ปี พ.ศ. ${selectedYearBE}`}
      backHref={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/members`}
      backLabel="กลับทะเบียนสมาชิก"
      digitMode={digitMode}
      yearOptions={yearOptions}
      selectedYear={selectedYearBE}
    >
      {/* Header */}
      <header className="flex items-start gap-4 border-b-2 border-black pb-3">
        {assoc.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={assoc.logo_url}
            alt={assoc.name_th}
            className="h-20 w-20 shrink-0 object-contain"
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center border border-slate-400 text-xs">
            โลโก้
          </div>
        )}
        <div className="flex-1 text-center">
          <h1 className="text-[19pt] font-bold leading-tight">
            ทะเบียนการชำระ{duesLabel}
          </h1>
          <p className="text-[17pt] font-bold leading-tight">{assoc.name_th}</p>
          <p className="mt-1 text-[14pt]">
            ประจำปี พ.ศ. {formatDigits(selectedYearBE, digitMode)} • พิมพ์เมื่อวันที่{' '}
            {printedDate}
          </p>
        </div>
        <div className="w-20 shrink-0" />
      </header>

      {/* Metadata Strip */}
      <section className="my-3 grid grid-cols-2 gap-x-4 gap-y-1 border border-slate-400 bg-slate-50 px-3 py-2 text-[14pt]">
        <p>
          <strong>เริ่มการเก็บข้อมูล:</strong> {startInfo}
        </p>
        <p>
          <strong>อัตราเงินฝากรายปี:</strong> {formatMoney(annualRate, digitMode)} บาท
        </p>
        <p>
          <strong>สมาชิกปกติทั้งหมด:</strong> {formatDigits(members.length, digitMode)}{' '}
          คน (ชำระแล้ว {formatDigits(paidCount, digitMode)} คน / ค้างชำระ{' '}
          {formatDigits(unpaidCount, digitMode)} คน)
        </p>
        <p>
          <strong>ยอดรับชำระรวมปีนี้:</strong> {formatMoney(grandTotal, digitMode)} บาท
        </p>
      </section>

      {receiptsRes.error && (
        <p className="mb-2 border border-amber-600 bg-amber-50 p-2 text-[12pt]">
          หมายเหตุ: อ่านข้อมูลการชำระจากตาราง receipts ไม่สำเร็จ ({receiptsRes.error.message})
        </p>
      )}

      {/* Main Table */}
      <table className="w-full border-collapse text-[13pt]">
        <thead>
          <tr className="bg-slate-100">
            <th className="w-10 border border-black px-1.5 py-1.5 text-center">ที่</th>
            <th className="w-20 border border-black px-1.5 py-1.5 text-center">
              เลขที่สมาชิก
            </th>
            <th className="border border-black px-2 py-1.5 text-left">ชื่อ - สกุล</th>
            <th className="w-28 border border-black px-1.5 py-1.5 text-center">
              หมายเลขโทรศัพท์
            </th>
            <th className="w-14 border border-black px-1 py-1.5 text-center">
              อายุ (ปี)
            </th>
            <th className="w-24 border border-black px-1.5 py-1.5 text-right">
              จำนวนเงิน
            </th>
            <th className="w-28 border border-black px-1.5 py-1.5 text-center">
              วันที่ชำระ / สถานะ
            </th>
          </tr>
        </thead>
        <tbody>
          {members.length === 0 ? (
            <tr>
              <td
                colSpan={7}
                className="border border-black px-3 py-6 text-center text-[14pt]"
              >
                ยังไม่มีรายชื่อสมาชิกปกติในระบบ
              </td>
            </tr>
          ) : (
            members.map((m, idx) => {
              const age = calcAgeYears(m.birth_date);
              const pay = payByMember.get(m.id);
              const paid = pay && pay.amount > 0;
              return (
                <tr key={m.id} className="break-inside-avoid">
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(idx + 1, digitMode)}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(m.member_no || '-', digitMode)}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {`${m.prefix ?? ''}${m.first_name} ${m.last_name}`.trim()}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(m.phone || '-', digitMode)}
                  </td>
                  <td className="border border-black px-1 py-1 text-center">
                    {age !== null ? formatDigits(age, digitMode) : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-right">
                    {paid ? formatMoney(pay.amount, digitMode) : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {paid
                      ? pay.lastDate
                        ? formatThaiDate(pay.lastDate, digitMode)
                        : 'ชำระแล้ว'
                      : 'ค้างชำระ'}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={5} className="border border-black px-2 py-1.5 text-right">
              รวมยอดชำระประจำปี พ.ศ. {formatDigits(selectedYearBE, digitMode)} ทั้งสิ้น
            </td>
            <td className="border border-black px-1.5 py-1.5 text-right">
              {formatMoney(grandTotal, digitMode)}
            </td>
            <td className="border border-black px-1.5 py-1.5 text-center">บาท</td>
          </tr>
        </tfoot>
      </table>

      {/* Signatories */}
      <footer className="mt-10 grid grid-cols-3 gap-4 break-inside-avoid text-center text-[14pt]">
        <div>
          <p className="mt-8">ลงชื่อ..........................................</p>
          <p>({board?.secretary_name || '....................................'})</p>
          <p>เลขานุการ / นายทะเบียน</p>
        </div>
        <div>
          <p className="mt-8">ลงชื่อ..........................................</p>
          <p>({board?.treasurer_name || '....................................'})</p>
          <p>เหรัญญิก</p>
        </div>
        <div>
          <p className="mt-8">ลงชื่อ..........................................</p>
          <p>({board?.president_name || '....................................'})</p>
          <p>ประธาน / นายกสมาคม</p>
        </div>
      </footer>
    </A4PrintShell>
  );
}