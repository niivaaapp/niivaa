// app/(association)/smartassociation/[slug]/print/member-welfare/[memberId]/page.tsx
import { notFound } from 'next/navigation';
import { A4PrintShell } from '@/components/association/A4PrintShell';
import { requireAssociationTenant } from '@/lib/association/tenant';
import {
  calcAgeYears,
  formatDigits,
  formatMoney,
  formatThaiDate,
  getBangkokTodayISO,
  getClaimTypeLabel,
  getGenderLabel,
  getMemberStatusMeta,
  getRelationshipLabel,
  type DigitMode,
} from '@/lib/association/member-welfare-utils';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface BeneficiaryPrintRow {
  priority: 1 | 2;
  full_name: string;
  gender: string | null;
  relationship: string;
  relationship_other: string | null;
  phone: string | null;
  address_text: string | null;
  is_deceased: boolean;
  deceased_date: string | null;
}

interface DepositReceiptRow {
  id: string;
  receipt_no: string | null;
  receipt_date: string | null;
  coverage_year_be: number | null;
  total_amount: number | string | null;
  status: string | null;
}

interface WelfareClaimRow {
  id: string;
  claim_type: string | null;
  benefit_label: string | null;
  description: string | null;
  amount: number | string | null;
  paid_date: string | null;
  claim_date: string | null;
  status: string | null;
}

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดรายงานข้อมูลสมาชิกรายบุคคลได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function PrintMemberWelfarePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; memberId: string }>;
  searchParams: Promise<{ digits?: string }>;
}) {
  const { slug, memberId } = await params;
  const sp = await searchParams;
  const ctx = await requireAssociationTenant(slug);
  const { db } = ctx;
  const assocId = ctx.association.id;

  if (!UUID_RE.test(memberId)) {
    notFound();
  }

  const [assocRes, boardRes, memberRes, benRes, receiptsRes, claimsRes] =
    await Promise.all([
      db
        .from('associations')
        .select(
          'id, slug, name_th, logo_url, seal_image_url, dues_label, annual_dues_rate, tracking_start_year_be, tracking_start_date, welfare_terms_note, default_digit_mode'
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
        .select(
          'id, member_no, prefix, first_name, last_name, national_id_masked, phone, email, address_text, birth_date, joined_date, note, status'
        )
        .eq('id', memberId)
        .eq('association_id', assocId)
        .maybeSingle(),
      db
        .from('member_beneficiaries')
        .select(
          'priority, full_name, gender, relationship, relationship_other, phone, address_text, is_deceased, deceased_date'
        )
        .eq('association_id', assocId)
        .eq('member_id', memberId)
        .order('priority', { ascending: true }),
      db
        .from('receipts')
        .select('id, receipt_no, receipt_date, coverage_year_be, total_amount, status')
        .eq('association_id', assocId)
        .eq('member_id', memberId)
        .order('coverage_year_be', { ascending: true })
        .order('receipt_date', { ascending: true }),
      db
        .from('welfare_claims')
        .select('id, claim_type, benefit_label, description, amount, paid_date, claim_date, status')
        .eq('association_id', assocId)
        .eq('member_id', memberId)
        .order('paid_date', { ascending: true }),
    ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (!assocRes.data) return <ErrorBox message="ไม่พบข้อมูลสมาคม" />;
  if (memberRes.error) return <ErrorBox message={memberRes.error.message} />;

  const assoc = assocRes.data;
  const member = memberRes.data;
  if (!member) notFound();

  const digitMode: DigitMode =
    sp.digits === 'THAI' || sp.digits === 'ARABIC'
      ? sp.digits
      : assoc.default_digit_mode === 'THAI'
      ? 'THAI'
      : 'ARABIC';

  const beneficiaries = (benRes.data ?? []) as unknown as BeneficiaryPrintRow[];
  const b1 = beneficiaries.find((b) => b.priority === 1);
  const b2 = beneficiaries.find((b) => b.priority === 2);

  const receipts = ((receiptsRes.data ?? []) as unknown as DepositReceiptRow[]).filter(
    (r) => r.status !== 'VOID' && r.status !== 'CANCELLED'
  );
  const claims = ((claimsRes.data ?? []) as unknown as WelfareClaimRow[]).filter(
    (c) => c.status !== 'REJECTED' && c.status !== 'CANCELLED'
  );

  const totalDeposits = receipts.reduce(
    (sum, r) => sum + (Number(r.total_amount) || 0),
    0
  );
  const totalWelfare = claims.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  const age = calcAgeYears(member.birth_date);
  const duesLabel = assoc.dues_label || 'เงินฝากเพื่อสงเคราะห์ล่วงหน้า';
  const annualRate = Number(assoc.annual_dues_rate) || 0;
  const startInfo = assoc.tracking_start_date
    ? formatThaiDate(assoc.tracking_start_date, digitMode, 'long')
    : assoc.tracking_start_year_be
    ? `ปี พ.ศ. ${formatDigits(assoc.tracking_start_year_be, digitMode)}`
    : '-';
  const printedDate = formatThaiDate(getBangkokTodayISO(), digitMode, 'long');
  const fullName = `${member.prefix ?? ''}${member.first_name} ${member.last_name}`.trim();
  const statusLabel = getMemberStatusMeta(member.status).label;
  const board = boardRes.data;

  return (
    <A4PrintShell
      title={`รายงานรายบุคคล — ${fullName}`}
      backHref={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/members`}
      backLabel="กลับทะเบียนสมาชิก"
      digitMode={digitMode}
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
            รายงานข้อมูล{duesLabel} รายบุคคล
          </h1>
          <p className="text-[17pt] font-bold leading-tight">{assoc.name_th}</p>
          <p className="mt-1 text-[13.5pt]">
            เริ่มการเก็บข้อมูล: {startInfo} • อัตรารายปี {formatMoney(annualRate, digitMode)} บาท • พิมพ์เมื่อ {printedDate}
          </p>
        </div>
        <div className="w-20 shrink-0" />
      </header>

      {/* Section 1: Member Profile */}
      <section className="mt-4">
        <h2 className="mb-1.5 text-[15.5pt] font-bold">๑. ข้อมูลประจำตัวสมาชิก</h2>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 border border-black px-3 py-2.5 text-[14pt]">
          <p>
            <strong>เลขที่สมาชิก:</strong> {formatDigits(member.member_no || '-', digitMode)}
          </p>
          <p>
            <strong>สถานะสมาชิก:</strong> {statusLabel}
          </p>
          <p>
            <strong>ชื่อ - สกุล:</strong> {fullName}
          </p>
          <p>
            <strong>หมายเลขโทรศัพท์:</strong> {formatDigits(member.phone || '-', digitMode)}
          </p>
          <p>
            <strong>วันเกิด:</strong> {formatThaiDate(member.birth_date, digitMode, 'long')}
          </p>
          <p>
            <strong>อายุปีปัจจุบัน:</strong>{' '}
            {age !== null ? `${formatDigits(age, digitMode)} ปี` : '-'}
          </p>
          <p>
            <strong>เลขประจำตัวประชาชน:</strong>{' '}
            {formatDigits(member.national_id_masked || '-', digitMode)}
          </p>
          <p>
            <strong>วันที่สมัคร:</strong>{' '}
            {formatThaiDate(member.joined_date, digitMode, 'long')}
          </p>
          <p className="col-span-2">
            <strong>ที่อยู่:</strong> {formatDigits(member.address_text || '-', digitMode)}
          </p>
          {member.note && (
            <p className="col-span-2">
              <strong>หมายเหตุ:</strong> {formatDigits(member.note, digitMode)}
            </p>
          )}
        </div>
      </section>

      {/* Section 2: Beneficiaries */}
      <section className="mt-4">
        <h2 className="mb-1.5 text-[15.5pt] font-bold">
          ๒. ผู้รับผลประโยชน์สวัสดิการ (รายที่ ๒ สำรองสิทธิ์เมื่อรายที่ ๑ เสียชีวิตเท่านั้น)
        </h2>
        <table className="w-full border-collapse text-[13.5pt]">
          <thead>
            <tr className="bg-slate-100">
              <th className="w-16 border border-black px-1.5 py-1 text-center">ลำดับ</th>
              <th className="border border-black px-2 py-1 text-left">ชื่อ - สกุล</th>
              <th className="w-14 border border-black px-1 py-1 text-center">เพศ</th>
              <th className="w-24 border border-black px-1.5 py-1 text-center">
                ความเกี่ยวข้อง
              </th>
              <th className="w-28 border border-black px-1.5 py-1 text-center">
                โทรศัพท์
              </th>
              <th className="w-36 border border-black px-1.5 py-1 text-center">
                สถานะสิทธิ์
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              { p: 1, item: b1 },
              { p: 2, item: b2 },
            ].map(({ p, item }) => {
              const entitlementText = !item
                ? '-'
                : p === 1
                ? item.is_deceased
                  ? `เสียชีวิตแล้ว${item.deceased_date ? ` (${formatThaiDate(item.deceased_date, digitMode)})` : ''}`
                  : 'ผู้รับสิทธิ์หลัก'
                : b1?.is_deceased && !item.is_deceased
                ? 'เลื่อนเป็นผู้รับสิทธิ์แล้ว'
                : item.is_deceased
                ? 'เสียชีวิตแล้ว'
                : 'สำรองสิทธิ์ (รอสิทธิ์)';
              return (
                <tr key={p}>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(p, digitMode)}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {item ? item.full_name : 'ไม่ได้ระบุ'}
                    {item?.address_text && (
                      <span className="block text-[12pt] text-slate-700">
                        ที่อยู่: {formatDigits(item.address_text, digitMode)}
                      </span>
                    )}
                  </td>
                  <td className="border border-black px-1 py-1 text-center">
                    {item ? getGenderLabel(item.gender) : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {item
                      ? getRelationshipLabel(item.relationship, item.relationship_other)
                      : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {item?.phone ? formatDigits(item.phone, digitMode) : '-'}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {entitlementText}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Section 3: Annual Deposit History */}
      <section className="mt-4">
        <h2 className="mb-1.5 text-[15.5pt] font-bold">
          ๓. ประวัติการชำระ{duesLabel}
        </h2>
        {receiptsRes.error && (
          <p className="mb-1 text-[12pt] text-amber-800">
            หมายเหตุ: อ่านตาราง receipts ไม่สำเร็จ ({receiptsRes.error.message})
          </p>
        )}
        <table className="w-full border-collapse text-[13.5pt]">
          <thead>
            <tr className="bg-slate-100">
              <th className="w-12 border border-black px-1.5 py-1 text-center">ที่</th>
              <th className="w-24 border border-black px-1.5 py-1 text-center">ปี พ.ศ.</th>
              <th className="w-32 border border-black px-2 py-1 text-right">
                จำนวนเงิน (บาท)
              </th>
              <th className="w-36 border border-black px-1.5 py-1 text-center">
                วันที่ชำระ
              </th>
              <th className="border border-black px-2 py-1 text-left">
                เลขที่ใบเสร็จ / อ้างอิง
              </th>
            </tr>
          </thead>
          <tbody>
            {receipts.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-black px-3 py-3 text-center">
                  ยังไม่มีประวัติการชำระเงินในระบบ
                </td>
              </tr>
            ) : (
              receipts.map((r, idx) => (
                <tr key={r.id}>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(idx + 1, digitMode)}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {r.coverage_year_be
                      ? formatDigits(r.coverage_year_be, digitMode)
                      : '-'}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {formatMoney(r.total_amount, digitMode)}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatThaiDate(r.receipt_date, digitMode, 'short')}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {formatDigits(r.receipt_no || '-', digitMode)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={2} className="border border-black px-2 py-1 text-right">
                รวมเงินชำระสะสม
              </td>
              <td className="border border-black px-2 py-1 text-right">
                {formatMoney(totalDeposits, digitMode)}
              </td>
              <td colSpan={2} className="border border-black px-2 py-1">
                บาท
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Section 4: Welfare Received History */}
      <section className="mt-4">
        <h2 className="mb-1.5 text-[15.5pt] font-bold">
          ๔. ข้อมูลการได้รับสวัสดิการ
        </h2>
        {claimsRes.error && (
          <p className="mb-1 text-[12pt] text-amber-800">
            หมายเหตุ: อ่านตาราง welfare_claims ไม่สำเร็จ ({claimsRes.error.message})
          </p>
        )}
        <table className="w-full border-collapse text-[13.5pt]">
          <thead>
            <tr className="bg-slate-100">
              <th className="w-12 border border-black px-1.5 py-1 text-center">ที่</th>
              <th className="w-28 border border-black px-1.5 py-1 text-center">
                วันที่ได้รับ
              </th>
              <th className="w-44 border border-black px-2 py-1 text-left">
                ประเภทสวัสดิการ
              </th>
              <th className="border border-black px-2 py-1 text-left">รายละเอียด</th>
              <th className="w-28 border border-black px-2 py-1 text-right">
                จำนวนเงิน (บาท)
              </th>
            </tr>
          </thead>
          <tbody>
            {claims.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-black px-3 py-3 text-center">
                  ยังไม่มีประวัติการได้รับสวัสดิการ
                </td>
              </tr>
            ) : (
              claims.map((c, idx) => (
                <tr key={c.id}>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatDigits(idx + 1, digitMode)}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {formatThaiDate(c.paid_date || c.claim_date, digitMode, 'short')}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {c.benefit_label || getClaimTypeLabel(c.claim_type)}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {formatDigits(c.description || '-', digitMode)}
                  </td>
                  <td className="border border-black px-2 py-1 text-right">
                    {formatMoney(c.amount, digitMode)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={4} className="border border-black px-2 py-1 text-right">
                รวมยอดสวัสดิการที่ได้รับทั้งสิ้น
              </td>
              <td className="border border-black px-2 py-1 text-right">
                {formatMoney(totalWelfare, digitMode)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {assoc.welfare_terms_note && (
        <p className="mt-3 text-[13pt]">
          <strong>หมายเหตุข้อบังคับ:</strong> {assoc.welfare_terms_note}
        </p>
      )}

      {/* Signatories */}
      <footer className="mt-10 grid grid-cols-3 gap-4 break-inside-avoid text-center text-[14pt]">
        <div>
          <p className="mt-8">ลงชื่อ..........................................</p>
          <p>({fullName})</p>
          <p>สมาชิกผู้ตรวจสอบข้อมูล</p>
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