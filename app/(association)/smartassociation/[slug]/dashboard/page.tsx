// app/(association)/smartassociation/[slug]/dashboard/page.tsx
import Link from 'next/link';
import {
  ArrowLeft,
  ExternalLink,
  Image as ImageIcon,
  LayoutGrid,
  Printer,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { LogoAvatar } from '@/components/association/LogoAvatar';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

export default async function AssociationDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug, { allowMember: true });
  const basePath = `/smartassociation/${encodeURIComponent(ctx.association.slug)}`;
  const isStaff = ctx.role !== 'MEMBER';

  const cards = [
    {
      title: 'ทะเบียนสมาชิก',
      desc: 'อนุมัติผู้สมัคร จัดการรายชื่อ และผู้รับประโยชน์ 2 ลำดับ',
      href: `${basePath}/members`,
      icon: Users,
      staffOnly: true,
    },
    {
      title: 'การเงินการบัญชี',
      desc: 'ตั้งค่าชื่อเรียกเงินรายปี อัตราเรียกเก็บ และหมวดรับ–จ่าย',
      href: `${basePath}/finance/categories`,
      icon: Wallet,
      staffOnly: true,
    },
    {
      title: 'ตั้งค่า & ธีม 4 สี',
      desc: 'โลโก้ ตราประทับ คณะกรรมการลงนาม และชุดสีสมาคม',
      href: `${basePath}/settings/profile`,
      icon: Settings,
      staffOnly: true,
    },
    {
      title: 'Banner Studio',
      desc: 'จัดการแบนเนอร์ข่าวสาร กิจกรรม และประชุมใหญ่หน้าเว็บสาธารณะ',
      href: `${basePath}/settings/banners`,
      icon: ImageIcon,
      staffOnly: true,
    },
    {
      title: 'พิมพ์รายงาน A4 ชำระรายปี',
      desc: 'รองรับ TH SarabunPSK / IT๙ สลับเลขอารบิกและเลขไทย',
      href: `${basePath}/print/dues-register`,
      icon: Printer,
      external: true,
      staffOnly: true,
    },
    {
      title: 'หน้าเว็บสาธารณะ',
      desc: `เปิดดูหน้าสมาชิก /a/${ctx.association.slug}`,
      href: `/a/${encodeURIComponent(ctx.association.slug)}`,
      icon: LayoutGrid,
      external: true,
      staffOnly: false,
    },
  ].filter((item) => isStaff || !item.staffOnly);

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] px-4 py-8 text-white"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Back Link */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/smartassociation"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าศูนย์รวมสมาคม (สลับ / สร้างสมาคมเพิ่ม)
          </Link>
          <span className="font-mono text-xs text-white/70">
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
              href={`/a/${encodeURIComponent(ctx.association.slug)}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/20"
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
                key={card.href}
                href={card.href}
                target={card.external ? '_blank' : undefined}
                className="group flex flex-col gap-3 rounded-2xl border border-white/20 bg-[var(--assoc-modal)] p-5 shadow-lg transition hover:border-[var(--assoc-border)] hover:brightness-110"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/20 text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  {card.external && (
                    <ExternalLink className="h-4 w-4 text-white/50 group-hover:text-white" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">{card.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-white/75">
                    {card.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      </div>
    </main>
  );
}