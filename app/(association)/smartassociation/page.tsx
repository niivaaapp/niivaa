// app/(association)/smartassociation/page.tsx
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Code2,
  Crown,
  ExternalLink,
  FolderCog,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  Palette,
  Printer,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import { LogoAvatar } from '@/components/association/LogoAvatar';
import { SmartAssociationBrandLogo } from '@/components/association/SmartAssociationBrandLogo';
import {
  PlatformTicker,
  type PlatformAnnouncementItem,
} from '@/components/association/PlatformTicker';
import { CreateAssociationTrigger } from '@/components/association/CreateAssociationTrigger';
import {
  CopyLinkButton,
  SmartAssociationGuideDrawer,
} from '@/components/association/SmartAssociationGuideDrawer';
import {
  ASSOC_PRE_SETUP_CHECKLIST,
  ASSOC_ROUTE_GROUPS,
  resolveAssocRouteDisplayPath,
  resolveAssocRouteHref,
  type AssocRouteGroupId,
  type AssocRouteItem,
} from '@/lib/association/routes';
import {
  FREE_MEMBER_LIMIT,
  PRO_MONTHLY_PRICE,
  PRO_YEARLY_EQUIV_MONTHLY,
  PRO_YEARLY_PRICE,
} from '@/lib/association/plans';
import {
  getAssociationPlanStatus,
  type AssociationPlanStatus,
} from '@/lib/association/quota';
import type { AssocRole, LogoBgMode } from '@/lib/association/theme-presets';

export const dynamic = 'force-dynamic';

const GROUP_ICON_MAP: Record<AssocRouteGroupId, typeof Users> = {
  entry: Sparkles,
  public: Globe,
  management: LayoutDashboard,
  finance: Wallet,
  reports: Printer,
  api: Code2,
};

const FEATURE_HIGHLIGHTS = [
  {
    icon: Globe,
    title: 'หน้าเว็บสาธารณะแยก URL',
    desc: 'รับลิงก์เฉพาะองค์กร /a/[slug] พร้อมโลโก้ ธีมสี 4 สี และ Banner Studio สำหรับแชร์เข้ากลุ่ม LINE',
  },
  {
    icon: UserPlus,
    title: 'สมัครออนไลน์ & ผู้รับประโยชน์',
    desc: 'กรอกใบสมัครผ่านมือถือได้ 24 ชม. เก็บผู้รับประโยชน์ 2 ลำดับ พร้อมเลื่อนสิทธิ์อัตโนมัติตามเงื่อนไข',
  },
  {
    icon: ShieldCheck,
    title: 'แยกสิทธิ์ตามมาตรฐาน PDPA',
    desc: 'เก็บเลขบัตรประชาชน 13 หลักแยกตารางจำกัดสิทธิ์ ดูได้เฉพาะบทบาทกรรมการที่ได้รับอนุญาต',
  },
  {
    icon: Wallet,
    title: 'เงินฝาก สวัสดิการ & บัญชี',
    desc: 'กำหนดชื่อเรียกเงินรายปี อัตราเรียกเก็บ และหมวดรายรับ–รายจ่ายให้ตรงตามข้อบังคับของแต่ละสมาคม',
  },
  {
    icon: Printer,
    title: 'พิมพ์รายงาน A4 มาตรฐานราชการ',
    desc: 'รองรับฟอนต์ TH SarabunPSK / IT๙ สลับเลขอารบิก–เลขไทย และดึงรายชื่อผู้ลงนามให้อัตโนมัติ',
  },
  {
    icon: Layers,
    title: 'Multi-Tenant แยกข้อมูลเด็ดขาด',
    desc: 'หนึ่งบัญชีดูแลหลายสมาคม/ชมรมได้พร้อมกัน เปิดแยกแท็บทำงานได้โดยข้อมูลไม่ปะปนกัน',
  },
] as const;

const DEFAULT_ANNOUNCEMENTS: PlatformAnnouncementItem[] = [
  {
    id: 'default-1',
    tag: 'อัปเดตระบบ',
    message:
      'NiiVaa SmartAssociation รองรับ Multi-Tenant แล้ว — สามารถสร้างและดูแลหลายสมาคม/ชมรมแยก URL ได้จากบัญชีเดียว',
  },
  {
    id: 'default-2',
    tag: 'แพ็กเกจฟรี',
    message: `เริ่มต้นใช้งานครบทุกฟีเจอร์ได้ฟรี (จำกัดสมาชิกปกติ ${FREE_MEMBER_LIMIT} คน) อัปเกรดเป็น Pro เมื่อต้องการไม่จำกัดจำนวนสมาชิก`,
    linkUrl: '/smartassociation/pricing',
    linkLabel: 'ดูแพ็กเกจ',
  },
  {
    id: 'default-3',
    tag: 'ข้อแนะนำ',
    message:
      'สมาชิกสามารถสมัครผ่านลิงก์ /a/[slug]/register บนมือถือได้ทันที หากล็อกอิน Google ใน LINE ไม่ผ่านให้เปิดผ่าน Chrome หรือ Safari',
  },
  {
    id: 'default-4',
    tag: 'เอกสาร A4',
    message:
      'รายงานพิมพ์ A4 รองรับทั้งโหมดเลขอารบิกและเลขไทย (TH Sarabun IT๙) พร้อมโลโก้และลายเซ็นกรรมการประจำวาระ',
  },
];

interface AssocCardData {
  id: string;
  slug: string;
  name_th: string;
  name_en: string | null;
  short_name_th: string | null;
  logo_url: string | null;
  logo_bg_mode: LogoBgMode;
  onboarding_completed_at: string | null;
  created_at: string | null;
  role: AssocRole;
  accentColor: string;
  plan: AssociationPlanStatus | null;
}

function formatThaiDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function StatusBadge({
  item,
  hasCompletedAssoc,
}: {
  item: AssocRouteItem;
  hasCompletedAssoc: boolean;
}) {
  if (item.status === 'planned') {
    return (
      <span className="rounded-full border border-slate-500/60 bg-slate-800/70 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
        แผนขั้นถัดไป
      </span>
    );
  }
  if (item.status === 'api') {
    return (
      <span className="rounded-full border border-sky-400/50 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
        API ภายใน
      </span>
    );
  }
  if (item.requiresAssociation && !hasCompletedAssoc) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
        <Lock className="h-2.5 w-2.5" />
        หลังสร้างสมาคม
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#98FB98]/60 bg-[#008080]/25 px-2.5 py-0.5 text-[10px] font-semibold text-[#98FB98]">
      <CheckCircle2 className="h-2.5 w-2.5" />
      พร้อมใช้งาน
    </span>
  );
}

function PreSetupChecklistGrid() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {ASSOC_PRE_SETUP_CHECKLIST.map((item) => (
        <div
          key={item.step}
          className="rounded-xl border border-cyan-400/20 bg-[#041226]/80 p-4"
        >
          <span className="font-mono text-xs font-black text-[#98FB98]">
            STEP {item.step}
          </span>
          <h3 className="mt-1 text-xs font-bold text-white">{item.title}</h3>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
            {item.detail}
          </p>
        </div>
      ))}
    </div>
  );
}

export default async function SmartAssociationHubPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const db = supabase.schema('assoc');

  const [userRes, annRes] = await Promise.all([
    supabase.auth.getUser(),
    db
      .from('platform_announcements')
      .select('id, tag, message, link_url, link_label, starts_at, ends_at')
      .eq('is_active', true)
      .order('priority', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const user = !userRes.error ? userRes.data.user : null;
  const isLoggedIn = Boolean(user);

  // ใช้ประกาศจาก Super Admin ในฐานข้อมูล (fallback เป็นข้อความเริ่มต้นถ้ายังไม่มีตาราง/ข้อมูล)
  const nowMs = Date.now();
  const dbAnnouncements: PlatformAnnouncementItem[] =
    !annRes.error && annRes.data
      ? (
          annRes.data as Array<{
            id: string;
            tag: string | null;
            message: string;
            link_url: string | null;
            link_label: string | null;
            starts_at: string | null;
            ends_at: string | null;
          }>
        )
          .filter((row) => {
            const startOk =
              !row.starts_at || new Date(row.starts_at).getTime() <= nowMs;
            const endOk =
              !row.ends_at || new Date(row.ends_at).getTime() >= nowMs;
            return startOk && endOk;
          })
          .map((row) => ({
            id: row.id,
            tag: row.tag,
            message: row.message,
            linkUrl: row.link_url,
            linkLabel: row.link_label,
          }))
      : [];

  const tickerItems =
    dbAnnouncements.length > 0 ? dbAnnouncements : DEFAULT_ANNOUNCEMENTS;

  const cards: AssocCardData[] = [];

  if (user) {
    const { data: memberships } = await db
      .from('association_memberships')
      .select('association_id, role, created_at')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    const memList = (memberships ?? []) as Array<{
      association_id: string;
      role: AssocRole;
      created_at?: string | null;
    }>;

    if (memList.length > 0) {
      const assocIds = memList.map((m) => m.association_id);

      let assocsQuery = await db
        .from('associations')
        .select(
          'id, slug, name_th, name_en, short_name_th, logo_url, logo_bg_mode, onboarding_completed_at, created_at'
        )
        .in('id', assocIds);

      // Fallback กรณีตาราง associations ยังไม่มีบางคอลัมน์ เช่น short_name_th หรือ created_at
      if (assocsQuery.error) {
        assocsQuery = (await db
          .from('associations')
          .select(
            'id, slug, name_th, name_en, logo_url, logo_bg_mode, onboarding_completed_at'
          )
          .in('id', assocIds)) as typeof assocsQuery;
      }

      const themesRes = await db
        .from('association_themes')
        .select('association_id, border_accent, bg_primary')
        .in('association_id', assocIds);

      const assocMap = new Map<
        string,
        {
          id: string;
          slug: string;
          name_th: string;
          name_en: string | null;
          short_name_th: string | null;
          logo_url: string | null;
          logo_bg_mode: LogoBgMode;
          onboarding_completed_at: string | null;
          created_at: string | null;
        }
      >();

      for (const a of (assocsQuery.data ?? []) as Array<Record<string, unknown>>) {
        assocMap.set(String(a.id), {
          id: String(a.id),
          slug: String(a.slug),
          name_th: String(a.name_th),
          name_en: (a.name_en as string | null) ?? null,
          short_name_th: (a.short_name_th as string | null) ?? null,
          logo_url: (a.logo_url as string | null) ?? null,
          logo_bg_mode: ((a.logo_bg_mode as string | null) ??
            'WHITE_CIRCLE') as LogoBgMode,
          onboarding_completed_at:
            (a.onboarding_completed_at as string | null) ?? null,
          created_at: (a.created_at as string | null) ?? null,
        });
      }

      const themeAccentMap = new Map<string, string>();
      for (const t of (themesRes.data ?? []) as Array<{
        association_id: string;
        border_accent: string | null;
        bg_primary: string | null;
      }>) {
        themeAccentMap.set(
          t.association_id,
          t.border_accent || t.bg_primary || '#22d3ee'
        );
      }

      const resolved = await Promise.all(
        memList.map(async (m) => {
          const a = assocMap.get(m.association_id);
          if (!a) return null;
          const isManager = m.role === 'ADMIN' || m.role === 'PRESIDENT';
          const plan = a.onboarding_completed_at
            ? await getAssociationPlanStatus(
                a.id,
                isManager ? user.id : undefined
              )
            : null;
          return {
            ...a,
            created_at:
              a.created_at || a.onboarding_completed_at || m.created_at || null,
            role: m.role,
            accentColor: themeAccentMap.get(a.id) ?? '#22d3ee',
            plan,
          } satisfies AssocCardData;
        })
      );

      for (const item of resolved) {
        if (item) cards.push(item);
      }
    }
  }

  const firstCompleted = cards.find((c) => Boolean(c.onboarding_completed_at));
  const hasCompletedAssoc = Boolean(firstCompleted);
  const hasAnyAssoc = cards.length > 0;
  const existingSummary = cards.map((c) => ({
    id: c.id,
    name_th: c.name_th,
    slug: c.slug,
  }));

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#020817] text-white">
      {/* Subtle Neon Grid & Ambient Glow Background (Navy / Teal / Cyan Only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.16]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(34,211,238,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(20,184,166,0.18) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(20,184,166,0.22),rgba(2,132,199,0.1)_45%,transparent_75%)]"
      />

      {/* 1. Top Marquee Ticker from Platform Super Admin */}
      <PlatformTicker items={tickerItems} />

      <div className="relative z-10 mx-auto max-w-6xl space-y-8 px-4 pb-24 pt-6 sm:pt-8">
        {/* 2. Platform Top Navigation Bar */}
        <header
          className={[
            'flex flex-wrap items-center justify-between gap-4 rounded-2xl',
            'border border-cyan-400/30 bg-[#04162d]/85 px-5 py-4 backdrop-blur-xl',
            'shadow-[0_0_30px_rgba(0,128,128,0.18)]',
          ].join(' ')}
        >
          <SmartAssociationBrandLogo size="md" showSubtitle />

          <nav className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="rounded-xl border border-white/15 bg-[#0a1128]/70 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60 hover:text-white"
            >
              หน้าหลัก NIIVAA
            </Link>
            <Link
              href="/smartassociation/pricing"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a1128]/70 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:border-[#98FB98]/70 hover:text-white"
            >
              <Crown className="h-3.5 w-3.5 text-[#98FB98]" />
              แพ็กเกจ &amp; ราคา
            </Link>
            <SmartAssociationGuideDrawer
              assocSlug={firstCompleted?.slug}
              assocName={null}
              isLoggedIn={isLoggedIn}
              hasCompletedAssoc={hasCompletedAssoc}
              triggerVariant="header"
            />
            {!isLoggedIn && (
              <Link
                href="/login?app=association&next=%2Fsmartassociation"
                className={[
                  'inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/60',
                  'bg-gradient-to-r from-[#0284c7] to-[#008080] px-4 py-2 text-xs font-bold',
                  'text-white shadow-[0_0_18px_rgba(34,211,238,0.28)] transition hover:brightness-110',
                ].join(' ')}
              >
                <LogIn className="h-3.5 w-3.5" />
                เข้าสู่ระบบ
              </Link>
            )}
          </nav>
        </header>

        {/* Denied Access Notice */}
        {sp.denied && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/70 bg-amber-500/15 px-4 py-3 text-sm text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              บัญชีนี้ไม่มีสิทธิ์เข้าจัดการสมาคม{' '}
              <strong className="font-mono">{sp.denied}</strong> กรุณาเลือกสมาคมที่คุณสังกัดหรือสร้างสมาคมใหม่
            </span>
          </div>
        )}

        {/* 3. Hero Welcome + Feature Highlights */}
        <section
          className={[
            'relative overflow-hidden rounded-3xl border border-cyan-400/35',
            'bg-gradient-to-br from-[#041830]/95 via-[#061c33]/90 to-[#020a18]/95',
            'p-6 shadow-[0_0_45px_rgba(0,128,128,0.2)] sm:p-8 lg:p-10',
          ].join(' ')}
        >
          {/* Neon Top & Bottom Accent Hairlines */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#98FB98]/70 to-transparent" />
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-teal-500/15 blur-3xl" />

          <div className="relative space-y-8">
            {/* Welcome Copy + State-Aware Primary Action */}
            <div className="mx-auto max-w-3xl space-y-4 text-center">
              <div
                className={[
                  'inline-flex items-center gap-2 rounded-full border',
                  'border-[#98FB98]/45 bg-[#008080]/20 px-3.5 py-1',
                  'text-[11px] font-bold text-[#98FB98]',
                ].join(' ')}
              >
                <Sparkles className="h-3.5 w-3.5" />
                ยินดีต้อนรับสู่ศูนย์กลาง NiiVaa SmartAssociation
              </div>

              <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.6rem]">
                ยกระดับการบริหาร{' '}
                <span
                  className={[
                    'bg-gradient-to-r from-cyan-300 via-teal-300 to-[#98FB98]',
                    'bg-clip-text text-transparent',
                    'drop-shadow-[0_0_16px_rgba(34,211,238,0.3)]',
                  ].join(' ')}
                >
                  สมาคมและชมรม
                </span>
                <span className="mt-1 block text-xl font-bold text-slate-200 sm:text-2xl">
                  ครบจบในแพลตฟอร์มเดียว โปร่งใส ตรวจสอบได้
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                จัดการทะเบียนสมาชิก ผู้รับประโยชน์ เงินฝาก สวัสดิการ บัญชี และเอกสารราชการ A4
                พร้อมหน้าเว็บไซต์สาธารณะเฉพาะของแต่ละองค์กร — แยกข้อมูลเป็นอิสระ ปลอดภัยตามหลัก PDPA
              </p>

              {/* State-aware Hero CTAs */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {!isLoggedIn ? (
                  <>
                    <CreateAssociationTrigger
                      isLoggedIn={false}
                      existingAssociations={[]}
                      variant="hero"
                      label="สร้างสมาคมของฉัน"
                    />
                    <Link
                      href="/login?app=association&next=%2Fsmartassociation"
                      className={[
                        'inline-flex items-center gap-2 rounded-2xl border border-cyan-400/50',
                        'bg-[#0a1128]/80 px-6 py-3.5 text-sm font-bold text-cyan-200',
                        'transition hover:border-[#98FB98] hover:text-white',
                      ].join(' ')}
                    >
                      <LogIn className="h-4 w-4" />
                      เข้าสู่ระบบผู้ดูแลเดิม
                    </Link>
                  </>
                ) : !hasAnyAssoc ? (
                  <div className="flex flex-col items-center gap-3">
                    <CreateAssociationTrigger
                      isLoggedIn
                      existingAssociations={[]}
                      variant="hero"
                      label="สร้างสมาคมของฉัน"
                    />
                    <p className="text-xs text-cyan-200/85">
                      บัญชีนี้ยังไม่มีสมาคม/ชมรม กดปุ่มด้านบนเพื่อจอง URL และเริ่มต้นใช้งานฟรี ({FREE_MEMBER_LIMIT} สมาชิก)
                    </p>
                  </div>
                ) : (
                  <>
                    <a
                      href="#my-associations"
                      className={[
                        'inline-flex items-center gap-2 rounded-2xl border border-[#98FB98]/65',
                        'bg-gradient-to-r from-[#0284c7] via-[#008080] to-[#0d9488]',
                        'px-6 py-3 text-sm font-black text-white',
                        'shadow-[0_0_24px_rgba(20,184,166,0.4)] transition hover:brightness-110',
                      ].join(' ')}
                    >
                      <Building2 className="h-4 w-4 text-[#98FB98]" />
                      เข้าสู่สมาคมของฉัน ({cards.length})
                      <ArrowRight className="h-4 w-4" />
                    </a>
                    <CreateAssociationTrigger
                      isLoggedIn
                      existingAssociations={existingSummary}
                      variant="outline"
                      label="สร้างสมาคมของฉัน"
                    />
                  </>
                )}
              </div>
            </div>

            {/* Thin Neon Divider */}
            <div className="h-px w-full bg-gradient-to-r from-transparent via-cyan-400/45 to-transparent" />

            {/* 6 Feature Highlights Grid */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURE_HIGHLIGHTS.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className={[
                      'group rounded-2xl border border-cyan-400/20 bg-[#020a18]/70 p-4',
                      'transition duration-200 hover:border-[#98FB98]/55',
                      'hover:shadow-[0_0_22px_rgba(20,184,166,0.18)]',
                    ].join(' ')}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={[
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                          'border border-cyan-400/40 bg-[#008080]/20 text-cyan-300',
                          'transition group-hover:border-[#98FB98]/70 group-hover:text-[#98FB98]',
                        ].join(' ')}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h2 className="text-sm font-bold text-white">{feat.title}</h2>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {feat.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Existing Associations Section (แสดงเมื่อ Login และมีสมาคมที่สร้างแล้ว) */}
        {isLoggedIn && hasAnyAssoc && (
          <section id="my-associations" className="scroll-mt-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-black text-white">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#98FB98] shadow-[0_0_10px_#98FB98]" />
                  สมาคม / ชมรมของคุณ ({cards.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  เลือกเข้าสู่ระบบจัดการของแต่ละสมาคม หรือกดสร้างสมาคมใหม่เพิ่มเติมได้จากปุ่มด้านขวา
                </p>
              </div>
              <CreateAssociationTrigger
                isLoggedIn
                existingAssociations={existingSummary}
                variant="button"
                label="สร้างสมาคมของฉัน"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {cards.map((assoc) => {
                const isDone = Boolean(assoc.onboarding_completed_at);
                const isStaff = assoc.role !== 'MEMBER';
                const plan = assoc.plan;
                const createdLabel = formatThaiDate(assoc.created_at);
                const pct =
                  plan && plan.maxMembers !== null
                    ? Math.min(
                        100,
                        Math.round((plan.activeMembers / plan.maxMembers) * 100)
                      )
                    : 100;

                return (
                  <article
                    key={assoc.id}
                    className={[
                      'flex flex-col justify-between overflow-hidden rounded-2xl',
                      'border border-cyan-400/30 bg-[#041830]/90 shadow-xl transition duration-200',
                      'hover:border-[#98FB98]/65 hover:shadow-[0_0_28px_rgba(20,184,166,0.2)]',
                    ].join(' ')}
                  >
                    {/* Top Theme Color Bar */}
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: assoc.accentColor }}
                    />

                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="space-y-4">
                        <div className="flex items-start gap-4">
                          <LogoAvatar
                            src={assoc.logo_url}
                            alt={assoc.name_th}
                            mode={assoc.logo_bg_mode}
                            sizeClass="h-16 w-16"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="truncate text-base font-black text-white sm:text-lg">
                              {assoc.name_th}
                            </h3>
                            <p className="truncate font-mono text-xs text-cyan-300">
                              /a/{assoc.slug}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
                              {createdLabel && (
                                <span className="inline-flex items-center gap-1 text-cyan-100/80">
                                  <Calendar className="h-3 w-3 text-[#98FB98]" />
                                  สร้างเมื่อ {createdLabel}
                                </span>
                              )}
                              {assoc.name_en && (
                                <span className="truncate text-slate-400">
                                  {assoc.name_en}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <span className="rounded-full border border-cyan-300/60 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                                {assoc.role}
                              </span>
                              {!isDone && (
                                <span className="rounded-full border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                  ยังตั้งค่าไม่เสร็จ
                                </span>
                              )}
                              {plan && (
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                    plan.tier === 'PRO'
                                      ? 'border-[#98FB98]/70 bg-[#008080]/30 text-[#98FB98]'
                                      : 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                                  }`}
                                >
                                  {plan.planName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Quota Progress Bar */}
                        {plan && (
                          <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#020a18]/75 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                              <span className="text-slate-300">
                                {plan.maxMembers === null
                                  ? `สมาชิกปกติ ${plan.activeMembers.toLocaleString('th-TH')} คน • ไม่จำกัด`
                                  : `สมาชิกปกติ ${plan.activeMembers} / ${plan.maxMembers} คน (รออนุมัติ ${plan.pendingMembers})`}
                              </span>
                              {plan.validUntil && (
                                <span className="text-[11px] text-slate-400">
                                  ใช้งานได้ถึง{' '}
                                  {new Date(plan.validUntil).toLocaleDateString(
                                    'th-TH'
                                  )}
                                </span>
                              )}
                            </div>
                            {plan.maxMembers !== null && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full rounded-full ${
                                    plan.isLimitReached
                                      ? 'bg-amber-400'
                                      : pct >= 80
                                      ? 'bg-cyan-400'
                                      : 'bg-[#98FB98]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Quick Sub-Page Chips */}
                        {isDone && isStaff && (
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              {
                                label: 'สมาชิก',
                                href: `/smartassociation/${assoc.slug}/members`,
                                icon: Users,
                              },
                              {
                                label: 'ตั้งค่า & ธีม',
                                href: `/smartassociation/${assoc.slug}/settings/profile`,
                                icon: Palette,
                              },
                              {
                                label: 'Banner Studio',
                                href: `/smartassociation/${assoc.slug}/settings/banners`,
                                icon: ImageIcon,
                              },
                              {
                                label: 'หมวดรับ–จ่าย',
                                href: `/smartassociation/${assoc.slug}/finance/categories`,
                                icon: Wallet,
                              },
                              {
                                label: 'พิมพ์ A4',
                                href: `/smartassociation/${assoc.slug}/print/dues-register`,
                                icon: Printer,
                                external: true,
                              },
                            ].map((chip) => {
                              const ChipIcon = chip.icon;
                              return (
                                <Link
                                  key={chip.href}
                                  href={chip.href}
                                  target={chip.external ? '_blank' : undefined}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#020a18]/75 px-2.5 py-1 text-[11px] text-slate-200 transition hover:border-cyan-400/60 hover:text-white"
                                >
                                  <ChipIcon className="h-3 w-3 text-cyan-300" />
                                  {chip.label}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Card Primary Actions */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3.5">
                        {isDone ? (
                          <>
                            <Link
                              href={`/smartassociation/${assoc.slug}/dashboard`}
                              className={[
                                'inline-flex items-center gap-1.5 rounded-xl border border-[#98FB98]/60',
                                'bg-gradient-to-r from-[#0284c7] to-[#008080] px-4 py-2 text-xs font-bold',
                                'text-white shadow-[0_0_16px_rgba(20,184,166,0.3)] transition hover:brightness-110',
                              ].join(' ')}
                            >
                              <LayoutDashboard className="h-3.5 w-3.5" />
                              เข้าสู่สมาคม
                            </Link>
                            <Link
                              href={`/a/${assoc.slug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                            >
                              หน้าเว็บสาธารณะ
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                            <CopyLinkButton
                              path={`/a/${assoc.slug}/register`}
                              label="คัดลอกลิงก์สมัคร"
                              compact
                            />
                          </>
                        ) : (
                          <Link
                            href={`/smartassociation/onboarding?slug=${encodeURIComponent(
                              assoc.slug
                            )}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#008080] px-4 py-2 text-xs font-bold text-white transition hover:brightness-110"
                          >
                            ตั้งค่าสมาคมต่อให้เสร็จ
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. Pricing Overview Strip */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-cyan-400/25 bg-[#041830]/75 p-5">
            <p className="text-xs font-bold text-cyan-300">
              Free Plan • 0 บาท / ต่อสมาคม
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              ใช้งานครบทุกฟีเจอร์ จำกัดสมาชิกปกติสูงสุด {FREE_MEMBER_LIMIT} คน
            </p>
          </div>
          <Link
            href="/smartassociation/pricing"
            className={[
              'group rounded-2xl border border-[#98FB98]/45 bg-[#041830]/85 p-5 transition',
              'hover:border-[#98FB98]/80 hover:bg-[#008080]/20 hover:shadow-[0_0_24px_rgba(152,251,152,0.16)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#98FB98]">
                Pro Plan • {PRO_MONTHLY_PRICE} ฿/เดือน หรือ{' '}
                {PRO_YEARLY_PRICE.toLocaleString('th-TH')} ฿/ปี
              </p>
              <ArrowRight className="h-4 w-4 text-[#98FB98] transition group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              ไม่จำกัดจำนวนสมาชิก • รายปีเฉลี่ย{' '}
              {PRO_YEARLY_EQUIV_MONTHLY.toLocaleString('th-TH', {
                minimumFractionDigits: 2,
              })}{' '}
              ฿/เดือน (ประหยัด 25%)
            </p>
          </Link>
        </section>

        {/* 6. Pre-Setup Checklist (เปิดอัตโนมัติสำหรับผู้ใช้ใหม่ / พับเก็บสำหรับผู้ใช้ที่มีสมาคมแล้ว) */}
        <details
          open={!hasAnyAssoc}
          className="group rounded-2xl border border-cyan-400/25 bg-[#04162d]/70 p-4"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-cyan-200">
            <span className="inline-flex items-center gap-2">
              <FolderCog className="h-4 w-4 text-[#98FB98]" />
              เช็กลิสต์สิ่งจำเป็น 5 ข้อก่อนสร้างสมาคม / ชมรม
            </span>
            <ChevronDown className="h-4 w-4 text-cyan-300 transition group-open:rotate-180" />
          </summary>
          <div className="mt-4">
            <PreSetupChecklistGrid />
          </div>
        </details>

        {/* 7. Collapsible Complete URL Directory */}
        <details className="group rounded-2xl border border-cyan-400/25 bg-[#04162d]/70 p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-cyan-200">
            <span className="inline-flex items-center gap-2">
              <Globe className="h-4 w-4 text-cyan-300" />
              ดูแผนผัง URL ทั้งหมดของระบบ (สำหรับผู้ดูแลระบบ)
            </span>
            <ChevronDown className="h-4 w-4 text-cyan-300 transition group-open:rotate-180" />
          </summary>
          <div className="mt-5 space-y-5">
            {ASSOC_ROUTE_GROUPS.map((group) => {
              const Icon = GROUP_ICON_MAP[group.id];
              return (
                <div
                  key={group.id}
                  className="rounded-2xl border border-white/10 bg-[#020a18]/65 p-4"
                >
                  <div className="mb-3 flex items-center gap-2.5 border-b border-white/10 pb-2.5">
                    <Icon className="h-4 w-4 text-cyan-300" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {group.title}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {group.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {group.items.map((item) => {
                      const displayPath = resolveAssocRouteDisplayPath(
                        item,
                        firstCompleted?.slug
                      );
                      const href = resolveAssocRouteHref(item, {
                        slug: firstCompleted?.slug,
                        hasCompletedAssoc,
                      });
                      return (
                        <article
                          key={item.id}
                          className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-[#041226]/80 p-3.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-xs font-bold text-white">
                                {item.label}
                              </h4>
                              <StatusBadge
                                item={item}
                                hasCompletedAssoc={hasCompletedAssoc}
                              />
                            </div>
                            <p className="break-all rounded-md bg-[#020617] px-2 py-1 font-mono text-[11px] text-cyan-200">
                              {item.status === 'api'
                                ? `POST ${displayPath}`
                                : displayPath}
                            </p>
                            <p className="text-[11px] text-slate-300">
                              {item.desc}
                            </p>
                          </div>
                          {href && (
                            <div className="flex justify-end">
                              <Link
                                href={href}
                                target={item.external ? '_blank' : undefined}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#008080]/80 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#008080]"
                              >
                                เปิดหน้านี้
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      </div>
    </main>
  );
}