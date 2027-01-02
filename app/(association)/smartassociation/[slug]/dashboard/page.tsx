// app/(association)/smartassociation/[slug]/dashboard/page.tsx
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  CalendarPlus,
  ClipboardList,
  ExternalLink,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Landmark,
  LayoutGrid,
  List,
  Printer,
  Receipt,
  Scale,
  Settings,
  Shield,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { LogoAvatar } from '@/components/association/LogoAvatar';
import { RECEIPT_VIEW_ROLES } from '@/lib/association/finance-receipt-types';
import { FINANCE_VIEW_ROLES } from '@/lib/association/finance-settings-types';
import { requireAssociationTenant } from '@/lib/association/tenant';
import { formatThaiDateText } from '@/lib/association/survey-data';

export const dynamic = 'force-dynamic';

interface DashboardCard {
  key: string;
  title: string;
  desc: string;
  href: string;
  icon: LucideIcon;
  external?: boolean;
  staffOnly: boolean;
  roles?: readonly string[];
}

interface DashboardEventRow {
  id: string;
  title: string;
  start_date: string;
  status: string;
  fiscal_year_be: number;
}

interface DashboardSurveyRow {
  id: string;
  event_id: string;
  title: string;
  is_open: boolean;
}

interface DashboardResponseRow {
  event_id: string;
  attendance_status: string;
}

const EVENT_STATUS_TH: Record<string, string> = {
  DRAFT: 'ฉบับร่าง',
  OPEN: 'เปิดรับ',
  CLOSED: 'ปิดรับ',
  COMPLETED: 'เสร็จสิ้น',
  CANCELLED: 'ยกเลิก',
};

export default async function AssociationDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug, { allowMember: true });
  const encodedSlug = encodeURIComponent(ctx.association.slug);
  const basePath = `/smartassociation/${encodedSlug}`;
  const roleStr = String(ctx.role);
  const isStaff = ctx.role !== 'MEMBER';

  let events: DashboardEventRow[] = [];
  const surveyByEvent = new Map<string, DashboardSurveyRow>();
  const responseCountByEvent = new Map<
    string,
    { total: number; attending: number }
  >();

  if (isStaff) {
    const evRes = await ctx.db
      .from('association_events')
      .select('id, title, start_date, status, fiscal_year_be')
      .eq('association_id', ctx.association.id)
      .order('start_date', { ascending: false })
      .limit(10);

    if (evRes.error) {
      console.error('Dashboard association_events error:', evRes.error);
    } else if (evRes.data && evRes.data.length > 0) {
      events = evRes.data as DashboardEventRow[];
      const eventIds = events.map((ev) => ev.id);

      const [surveyRes, respRes] = await Promise.all([
        ctx.db
          .from('event_surveys')
          .select('id, event_id, title, is_open')
          .eq('association_id', ctx.association.id)
          .in('event_id', eventIds),
        ctx.db
          .from('event_survey_responses')
          .select('event_id, attendance_status')
          .eq('association_id', ctx.association.id)
          .in('event_id', eventIds),
      ]);

      if (surveyRes.error) {
        console.error('Dashboard event_surveys error:', surveyRes.error);
      } else if (surveyRes.data) {
        for (const s of surveyRes.data as DashboardSurveyRow[]) {
          surveyByEvent.set(s.event_id, s);
        }
      }

      if (respRes.error) {
        console.error('Dashboard event_survey_responses error:', respRes.error);
      } else if (respRes.data) {
        for (const r of respRes.data as DashboardResponseRow[]) {
          const cur = responseCountByEvent.get(r.event_id) ?? {
            total: 0,
            attending: 0,
          };
          cur.total += 1;
          if (r.attendance_status === 'ATTENDING') cur.attending += 1;
          responseCountByEvent.set(r.event_id, cur);
        }
      }
    }
  }

  const latestSurveyEvent = events.find((ev) => surveyByEvent.has(ev.id));
  const targetSurveyEvent = latestSurveyEvent ?? events[0] ?? null;
  const targetSurveyCounts = targetSurveyEvent
    ? responseCountByEvent.get(targetSurveyEvent.id) ?? {
        total: 0,
        attending: 0,
      }
    : { total: 0, attending: 0 };

  const surveyCardHref = targetSurveyEvent
    ? `${basePath}/events/${encodeURIComponent(targetSurveyEvent.id)}/survey`
    : `${basePath}/finance/other`;

  const surveyCardDesc = targetSurveyEvent
    ? latestSurveyEvent
      ? `ล่าสุด: ${targetSurveyEvent.title} (ตอบแล้ว ${targetSurveyCounts.total} ราย / เข้าร่วม ${targetSurveyCounts.attending} ราย)`
      : `กิจกรรมล่าสุด: ${targetSurveyEvent.title} (กดเพื่อเปิดตั้งค่าแบบสำรวจ)`
    : 'ยังไม่มีกิจกรรม กดเพื่อสร้างกิจกรรมและเปิดรับแบบสำรวจผู้ร่วมงาน';

  const cards: DashboardCard[] = [
    {
      key: 'members',
      title: 'ทะเบียนสมาชิก',
      desc: 'อนุมัติผู้สมัคร จัดการรายชื่อ และผู้รับประโยชน์ 2 ลำดับ',
      href: `${basePath}/members`,
      icon: Users,
      staffOnly: true,
    },
    {
      key: 'finance-categories',
      title: 'การเงินการบัญชี',
      desc: 'ตั้งค่าชื่อเรียกเงินรายปี อัตราเรียกเก็บ และหมวดรับ–จ่าย',
      href: `${basePath}/finance/categories`,
      icon: Wallet,
      staffOnly: true,
    },
    {
      key: 'finance-other',
      title: 'กิจกรรม & การเงินอื่นๆ',
      desc: 'สร้างกิจกรรม บันทึกรับเงินอื่น ๆ ตรวจสลิป และบันทึกรายจ่ายกิจกรรม',
      href: `${basePath}/finance/other`,
      icon: CalendarPlus,
      staffOnly: true,
    },
    {
      key: 'event-survey',
      title: 'ผลการสำรวจข้อมูลกิจกรรม',
      desc: surveyCardDesc,
      href: surveyCardHref,
      icon: ClipboardList,
      staffOnly: true,
    },
    {
      key: 'settings-profile',
      title: 'ตั้งค่า & ธีม 6 สี',
      desc: 'โลโก้ ตราประทับ คณะกรรมการลงนาม และชุดสีสมาคม',
      href: `${basePath}/settings/profile`,
      icon: Settings,
      staffOnly: true,
    },
    {
      key: 'settings-banners',
      title: 'Banner Studio',
      desc: 'จัดการแบนเนอร์ข่าวสาร กิจกรรม และประชุมใหญ่หน้าเว็บสาธารณะ',
      href: `${basePath}/settings/banners`,
      icon: ImageIcon,
      staffOnly: true,
    },
    {
      key: 'settings-roles',
      title: 'จัดการสิทธิ์กรรมการ',
      desc: 'เพิ่ม/ระงับสิทธิ์และกำหนดบทบาท ADMIN, นายก, เหรัญญิก, เลขา, นายทะเบียน, ผู้ตรวจสอบ',
      href: `${basePath}/settings/roles`,
      icon: Shield,
      staffOnly: true,
    },
    {
      key: 'print-dues',
      title: 'พิมพ์รายงาน A4 ชำระรายปี',
      desc: 'รองรับ TH SarabunPSK / IT๙ สลับเลขอารบิกและเลขไทย',
      href: `${basePath}/print/dues-register`,
      icon: Printer,
      external: true,
      staffOnly: true,
    },
    {
      key: 'public-home',
      title: 'หน้าเว็บสาธารณะ',
      desc: `เปิดดูหน้าสมาชิก /a/${ctx.association.slug}`,
      href: `/a/${encodedSlug}`,
      icon: LayoutGrid,
      external: true,
      staffOnly: false,
    },
  ].filter((item) => isStaff || !item.staffOnly);

  const allFinanceCards: DashboardCard[] = [
    {
      key: 'finance-settings',
      title: 'ตั้งค่าการเงิน & Day-0',
      desc: 'บัญชีธนาคารหลัก ผูกบัญชีรับโอน อัตราค่าบำรุงรายปี พ.ศ. และยอดยกมาตั้งต้น',
      href: `${basePath}/finance/settings`,
      icon: Landmark,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
    {
      key: 'finance-dues',
      title: 'รับชำระค่าบำรุงรายปี',
      desc: 'บันทึกและติดตามการชำระค่าบำรุงสมาชิกแยกตามปี พ.ศ. และบัญชีรับโอน',
      href: `${basePath}/finance/dues`,
      icon: CalendarCheck,
      staffOnly: true,
      roles: RECEIPT_VIEW_ROLES,
    },
    {
      key: 'finance-transactions-new',
      title: 'บันทึกรับ–จ่าย / ฝาก–ถอน',
      desc: 'รับเงิน จ่ายเงิน ฝาก–ถอนธนาคาร โอนข้ามบัญชี/กองทุน และปรับปรุงยอด',
      href: `${basePath}/finance/transactions/new`,
      icon: FilePlus2,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
    {
      key: 'finance-transactions',
      title: 'ทะเบียนรายการรับ–จ่าย',
      desc: 'ค้นหา กรอง ลงบัญชีฉบับร่าง ยกเลิกตาม Audit Trail และส่งออก CSV',
      href: `${basePath}/finance/transactions`,
      icon: List,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
    {
      key: 'finance-receipts',
      title: 'ทะเบียนใบเสร็จรับเงิน (RC-)',
      desc: 'ค้นหา พิมพ์ใบเสร็จ A4 ต้นฉบับ/สำเนา/2 ใบต่อแผ่น พร้อมตัวอักษรเงินบาทไทย',
      href: `${basePath}/finance/receipts`,
      icon: Receipt,
      staffOnly: true,
      roles: RECEIPT_VIEW_ROLES,
    },
    {
      key: 'finance-vouchers',
      title: 'ทะเบียนใบสำคัญจ่าย (PV-)',
      desc: 'ร่างใบขอเบิก แนบรูปบิลร้านค้า อนุมัติลงบัญชีรายจ่ายอัตโนมัติ และพิมพ์ A4',
      href: `${basePath}/finance/vouchers`,
      icon: FileText,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
    {
      key: 'finance-cashbook',
      title: 'สมุดรับ–จ่าย (Cashbook)',
      desc: 'สมุดเงินสด 3 ช่อง เงินฝากธนาคาร สรุปแยกหมวดหมู่ และพิมพ์ A4 แนวนอน',
      href: `${basePath}/finance/cashbook`,
      icon: BookOpen,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
    {
      key: 'finance-daily-report',
      title: 'รายงานเงินคงเหลือประจำวัน',
      desc: 'กระทบยอด 2 ฝั่ง (Diff = 0.00) ปิดงวดล็อกวัน เทียบสมุดคู่ฝาก และพิมพ์ A4',
      href: `${basePath}/finance/daily-report`,
      icon: Scale,
      staffOnly: true,
      roles: FINANCE_VIEW_ROLES,
    },
  ];

  const financeCards = allFinanceCards.filter(
    (item) =>
      (isStaff || !item.staffOnly) &&
      (!item.roles || item.roles.includes(roleStr))
  );

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] px-4 py-8 text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Back Link */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/smartassociation"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0a1128]/90 px-3 py-1.5 text-xs font-medium text-white transition hover:border-[var(--assoc-border)] hover:bg-[#0a1128]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าศูนย์รวมสมาคม (สลับ / สร้างสมาคมเพิ่ม)
          </Link>
          <span className="rounded-lg border border-white/15 bg-[#0a1128]/85 px-2.5 py-1 font-mono text-xs text-white">
            /{ctx.association.slug}/dashboard
          </span>
        </div>

        {/* Association Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--assoc-border)]/45 bg-[var(--assoc-modal)] p-5 shadow-xl">
          <div className="flex min-w-0 items-center gap-4">
            <LogoAvatar
              src={ctx.association.logo_url}
              alt={ctx.association.name_th}
              mode={ctx.association.logo_bg_mode}
              sizeClass="h-14 w-14"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-black text-white sm:text-xl">
                  {ctx.association.name_th}
                </h1>
                <span className="rounded-full border border-white/40 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  {ctx.role}
                </span>
              </div>
              {ctx.association.name_en && (
                <p className="truncate text-xs text-white/75">
                  {ctx.association.name_en}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/a/${encodedSlug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-[#0a1128]/80 px-3.5 py-2 text-xs font-semibold text-cyan-100 hover:border-cyan-200 hover:bg-[#0a1128]"
            >
              เปิดหน้าเว็บสาธารณะ
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            {isStaff && (
              <Link
                href={`${basePath}/settings/profile`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/25 px-3.5 py-2 text-xs font-semibold text-white hover:border-[var(--assoc-border)]"
              >
                <Settings className="h-3.5 w-3.5" />
                ตั้งค่าสมาคม
              </Link>
            )}
          </div>
        </header>

        {/* Action Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.key}
                href={card.href}
                target={card.external ? '_blank' : undefined}
                className="group flex flex-col gap-3 rounded-2xl border border-white/20 bg-[var(--assoc-modal)] p-5 shadow-lg transition hover:border-[var(--assoc-border)] hover:brightness-110"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/20 text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  {card.external && (
                    <ExternalLink className="h-4 w-4 text-white/60 group-hover:text-white" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">{card.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-white/80">
                    {card.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>

        {/* Smart Finance Cards (Role-filtered) */}
        {financeCards.length > 0 && (
          <section className="space-y-3 rounded-2xl border border-[var(--assoc-border)]/45 bg-[#0a1128]/60 p-5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-[#facc15]" />
                <h2 className="text-sm font-bold text-white sm:text-base">
                  ระบบบัญชีและการเงิน (Smart Finance)
                </h2>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Link
                  href={`${basePath}/finance/categories`}
                  className="rounded-lg border border-white/25 bg-[#0a1128]/85 px-2.5 py-1 text-slate-100 hover:border-[var(--assoc-border)]"
                >
                  กองทุน & หมวดรับ–จ่าย
                </Link>
                <Link
                  href={`${basePath}/finance/other`}
                  className="rounded-lg border border-white/25 bg-[#0a1128]/85 px-2.5 py-1 text-slate-100 hover:border-[var(--assoc-border)]"
                >
                  รายรับอื่น ๆ / ตรวจสลิป
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {financeCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.key}
                    href={card.href}
                    className="group flex flex-col gap-2.5 rounded-2xl border border-white/20 bg-[var(--assoc-modal)] p-4 shadow-md transition hover:border-[var(--assoc-border)] hover:brightness-110"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/20 text-[#facc15]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-white/80">
                        {card.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Recent Event Surveys Quick List (Staff only) */}
        {isStaff && events.length > 0 && (
          <section className="space-y-3 rounded-2xl border border-white/20 bg-[var(--assoc-modal)] p-5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-white" />
                <h2 className="text-sm font-bold text-white">
                  แบบสำรวจกิจกรรมล่าสุด ({events.length} กิจกรรม)
                </h2>
              </div>
              <Link
                href={`${basePath}/finance/other`}
                className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-[#0a1128]/85 px-3 py-1.5 text-xs font-medium text-white hover:border-[var(--assoc-border)]"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                จัดการ / สร้างกิจกรรมเพิ่ม
              </Link>
            </div>

            <div className="divide-y divide-white/15">
              {events.slice(0, 5).map((ev) => {
                const survey = surveyByEvent.get(ev.id);
                const counts = responseCountByEvent.get(ev.id) ?? {
                  total: 0,
                  attending: 0,
                };
                const encodedEventId = encodeURIComponent(ev.id);
                return (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{ev.title}</span>
                        <span className="rounded-full border border-white/25 bg-[#0a1128]/70 px-2 py-0.5 text-[10px] text-white/90">
                          {EVENT_STATUS_TH[ev.status] ?? ev.status}
                        </span>
                        {survey && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              survey.is_open
                                ? 'bg-emerald-950 text-emerald-200 ring-1 ring-emerald-400/70'
                                : 'bg-slate-800 text-slate-200'
                            }`}
                          >
                            {survey.is_open ? 'เปิดรับคำตอบ' : 'ปิดรับคำตอบ'}
                          </span>
                        )}
                      </div>
                      <p className="text-white/80">
                        วันที่จัดงาน: {formatThaiDateText(ev.start_date)} • ปีบัญชี{' '}
                        {ev.fiscal_year_be}
                        {survey
                          ? ` • ตอบแล้ว ${counts.total} ราย (เข้าร่วม ${counts.attending} ราย)`
                          : ' • ยังไม่ได้ตั้งค่าแบบสำรวจ'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`${basePath}/events/${encodedEventId}/survey`}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/30 bg-[#0a1128] px-3 py-1.5 font-semibold text-white hover:border-[var(--assoc-border)]"
                      >
                        <ClipboardList className="h-3.5 w-3.5" />
                        {survey ? 'ดูผล / ตั้งค่า' : 'เปิดตั้งค่าแบบสำรวจ'}
                      </Link>
                      {survey && (
                        <>
                          <Link
                            href={`/a/${encodedSlug}/events/${encodedEventId}/survey`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/60 bg-[#0a1128]/90 px-2.5 py-1.5 font-medium text-cyan-100 hover:border-cyan-200"
                          >
                            หน้าตอบ (LINE)
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          <Link
                            href={`${basePath}/print/event-survey/${encodedEventId}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-950 px-2.5 py-1.5 font-medium text-emerald-100 hover:border-emerald-300"
                          >
                            <Printer className="h-3 w-3" />
                            พิมพ์ A4
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}