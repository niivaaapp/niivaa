// app/a/[slug]/page.tsx
import { cache } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import { buildThemeCssVars, getReadableTextColor } from '@/lib/association/theme-utils';
import type { LogoBgMode } from '@/lib/association/theme-presets';
import { LogoAvatar } from '@/components/association/LogoAvatar';

interface PortalBanner {
  id: string;
  mode: 'UPLOAD_IMAGE' | 'STUDIO_TEMPLATE';
  template_key: string | null;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  image_url: string | null;
  object_position: string | null;
  overlay_opacity: number | null;
  cta_label: string | null;
  cta_url: string | null;
}

interface PortalEvent {
  id: string;
  event_slug: string;
  event_type: string;
  title: string;
  start_date: string;
  end_date: string | null;
  location: string | null;
  registration_fee: number | string;
  status: string;
}

interface PortalData {
  association: {
    id: string;
    slug: string;
    assoc_type: string;
    name_th: string;
    name_en: string | null;
    vision_motto: string | null;
    logo_url: string | null;
    logo_bg_mode: LogoBgMode;
    address_line: string | null;
    subdistrict: string | null;
    district: string | null;
    province: string | null;
    postal_code: string | null;
    phone: string | null;
    email: string | null;
    line_oa_id: string | null;
    line_oa_qr_url: string | null;
    facebook_url: string | null;
    map_url: string | null;
  };
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
  current_board: {
    term_label: string;
    president_name: string;
    treasurer_name: string | null;
    secretary_name: string | null;
  } | null;
  banners: PortalBanner[];
  events: PortalEvent[];
  member_count: number | null;
  finance_summary: {
    total_income: number | string;
    total_expense: number | string;
  } | null;
}

const getPortalData = cache(async (slug: string): Promise<PortalData | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema('assoc')
    .rpc('public_association_portal', { p_slug: slug });

  if (error || !data) return null;
  return data as PortalData;
});

function safeHref(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function formatThaiDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatMoney(value: number | string): string {
  return (Number(value) || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const portal = await getPortalData(slug);
  if (!portal) return { title: 'ไม่พบข้อมูลสมาคม | NiiVaa' };

  return {
    title: `${portal.association.name_th} | NiiVaa`,
    description:
      portal.association.vision_motto ||
      portal.association.name_en ||
      `ศูนย์รวมข่าวสาร กิจกรรม และบริการสมาชิกของ ${portal.association.name_th}`,
    openGraph: {
      title: portal.association.name_th,
      description: portal.association.vision_motto || portal.association.name_en || undefined,
      images: portal.association.logo_url ? [portal.association.logo_url] : undefined,
    },
  };
}

export default async function PublicAssociationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const portal = await getPortalData(slug);
  if (!portal) notFound();

  const { association, theme, current_board, banners, events, member_count, finance_summary } =
    portal;
  const cssVars = buildThemeCssVars(theme);
  const btnText = getReadableTextColor(theme.btnPrimary);
  const hero = banners[0] ?? null;
  const heroCtaHref = safeHref(hero?.cta_url);
  const facebookHref = safeHref(association.facebook_url);
  const mapHref = safeHref(association.map_url);

  const fullAddress = [
    association.address_line,
    association.subdistrict ? `ต.${association.subdistrict}` : '',
    association.district ? `อ.${association.district}` : '',
    association.province ? `จ.${association.province}` : '',
    association.postal_code,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      style={cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-white"
    >
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--assoc-border-subtle)] bg-[var(--assoc-bg)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <LogoAvatar
              src={association.logo_url}
              alt={association.name_th}
              mode={association.logo_bg_mode}
              sizeClass="h-12 w-12"
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white sm:text-lg">
                {association.name_th}
              </h1>
              {association.name_en && (
                <p className="truncate text-xs text-slate-300">{association.name_en}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#contact"
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:border-[var(--assoc-border)]"
            >
              ติดต่อเรา
            </a>
            <Link
              href={`/smartassociation/${encodeURIComponent(association.slug)}/dashboard`}
              style={{ backgroundColor: theme.btnPrimary, color: btnText }}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow hover:brightness-110"
            >
              เข้าสู่ระบบจัดการ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:py-8">
        {/* Dynamic Hero Banner */}
        <section
          className="relative overflow-hidden rounded-2xl border p-6 shadow-xl sm:p-10"
          style={{
            backgroundColor: theme.bgModal,
            borderColor: theme.borderAccent,
          }}
        >
          {hero?.mode === 'UPLOAD_IMAGE' && hero.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hero.image_url}
              alt={hero.title}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: hero.object_position || '50% 50%' }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                hero?.mode === 'UPLOAD_IMAGE' && hero.image_url
                  ? `rgba(10, 17, 40, ${hero.overlay_opacity ?? 0.45})`
                  : `linear-gradient(125deg, ${theme.bgModal} 0%, ${theme.bgPrimary} 100%)`,
            }}
          />

          <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              {hero?.badge_text && (
                <span
                  className="inline-block rounded-full border px-3 py-0.5 text-xs font-medium"
                  style={{ borderColor: theme.borderAccent, color: theme.borderAccent }}
                >
                  {hero.badge_text}
                </span>
              )}
              <h2 className="text-2xl font-bold leading-snug text-white sm:text-4xl">
                {hero?.title || association.name_th}
              </h2>
              <p className="text-sm text-slate-200 sm:text-base">
                {hero?.subtitle ||
                  association.vision_motto ||
                  'ศูนย์รวมข่าวสาร กิจกรรม และบริการสมาชิกออนไลน์'}
              </p>
            </div>

            {hero?.cta_label && heroCtaHref && (
              <Link
                href={heroCtaHref}
                style={{ backgroundColor: theme.btnPrimary, color: btnText }}
                className="shrink-0 rounded-xl px-5 py-3 text-sm font-semibold shadow-lg transition hover:brightness-110"
              >
                {hero.cta_label}
              </Link>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: 'สมัครสมาชิกออนไลน์',
              desc: 'ยื่นข้อมูลเข้าเป็นสมาชิกใหม่',
              href: `/a/${encodeURIComponent(association.slug)}/register`,
              icon: Users,
            },
            {
              title: 'กิจกรรม & ประชุมใหญ่',
              desc: 'ดูตารางกิจกรรมและโครงการล่าสุด',
              href: '#events',
              icon: Calendar,
            },
            {
              title: 'ตรวจสอบใบเสร็จรับเงิน',
              desc: 'สแกน QR Code จากใบเสร็จเพื่อยืนยัน',
              href: '#board',
              icon: CheckCircle2,
            },
            {
              title: 'ช่องทางติดต่อ & LINE',
              desc: association.line_oa_id || 'สอบถามข้อมูลกับเจ้าหน้าที่',
              href: '#contact',
              icon: Phone,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.title}
                href={item.href}
                className="rounded-xl border border-[var(--assoc-border-subtle)] bg-[var(--assoc-modal)]/85 p-4 transition hover:border-[var(--assoc-border)]"
              >
                <Icon className="h-5 w-5" style={{ color: theme.borderAccent }} />
                <h3 className="mt-3 text-sm font-semibold text-white">{item.title}</h3>
                <p className="mt-1 text-xs text-slate-300">{item.desc}</p>
              </a>
            );
          })}
        </section>

        {/* Transparency Summary (เฉพาะเมื่อเปิดใน Settings) */}
        {(member_count !== null || finance_summary !== null) && (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {member_count !== null && (
              <div className="rounded-xl border border-white/15 bg-[var(--assoc-modal)]/70 p-4">
                <p className="text-xs text-slate-300">สมาชิกปัจจุบัน (Active)</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {member_count.toLocaleString('th-TH')} คน
                </p>
              </div>
            )}
            {finance_summary !== null && (
              <>
                <div className="rounded-xl border border-white/15 bg-[var(--assoc-modal)]/70 p-4">
                  <p className="text-xs text-slate-300">รายรับสะสมปีปัจจุบัน (บาท)</p>
                  <p className="mt-1 text-2xl font-bold" style={{ color: theme.borderAccent }}>
                    {formatMoney(finance_summary.total_income)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/15 bg-[var(--assoc-modal)]/70 p-4">
                  <p className="text-xs text-slate-300">รายจ่ายสะสมปีปัจจุบัน (บาท)</p>
                  <p className="mt-1 text-2xl font-bold text-white">
                    {formatMoney(finance_summary.total_expense)}
                  </p>
                </div>
              </>
            )}
          </section>
        )}

        {/* Events & Current Board */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section
            id="events"
            className="space-y-4 rounded-2xl border border-white/15 bg-[var(--assoc-modal)]/85 p-5 lg:col-span-2"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Calendar className="h-5 w-5" style={{ color: theme.borderAccent }} />
              กิจกรรมและโครงการล่าสุด
            </h2>
            {events.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-[var(--assoc-bg)]/50 p-6 text-center text-sm text-slate-300">
                ยังไม่มีกิจกรรมที่เปิดเผยแพร่ในขณะนี้
              </p>
            ) : (
              <div className="space-y-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-white/15 bg-[var(--assoc-bg)]/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                        style={{ borderColor: theme.borderAccent, color: theme.borderAccent }}
                      >
                        {ev.event_type} • {ev.status}
                      </span>
                      <span className="text-xs text-slate-300">
                        {formatThaiDate(ev.start_date)}
                        {ev.end_date ? ` – ${formatThaiDate(ev.end_date)}` : ''}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-white">{ev.title}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-4 text-xs text-slate-300">
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {ev.location}
                        </span>
                      )}
                      {Number(ev.registration_fee) > 0 && (
                        <span>ค่าลงทะเบียน {formatMoney(ev.registration_fee)} บาท</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section
            id="board"
            className="space-y-4 rounded-2xl border border-white/15 bg-[var(--assoc-modal)]/85 p-5"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Users className="h-5 w-5" style={{ color: theme.borderAccent }} />
              คณะกรรมการชุดปัจจุบัน
            </h2>
            {current_board ? (
              <div className="space-y-3 text-sm">
                <p
                  className="inline-block rounded-lg border px-2.5 py-1 text-xs font-medium"
                  style={{ borderColor: theme.borderAccent, color: theme.borderAccent }}
                >
                  {current_board.term_label}
                </p>
                <div className="space-y-2 rounded-xl border border-white/10 bg-[var(--assoc-bg)]/50 p-4">
                  <div>
                    <p className="text-xs text-slate-300">นายกสมาคม / ประธาน</p>
                    <p className="font-semibold text-white">{current_board.president_name}</p>
                  </div>
                  {current_board.treasurer_name && (
                    <div>
                      <p className="text-xs text-slate-300">เหรัญญิก</p>
                      <p className="font-medium text-white">{current_board.treasurer_name}</p>
                    </div>
                  )}
                  {current_board.secretary_name && (
                    <div>
                      <p className="text-xs text-slate-300">เลขานุการ</p>
                      <p className="font-medium text-white">{current_board.secretary_name}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-300">ยังไม่ได้ระบุข้อมูลคณะกรรมการ</p>
            )}
          </section>
        </div>
      </main>

      {/* Footer Contact */}
      <footer
        id="contact"
        className="mt-8 border-t border-[var(--assoc-border-subtle)] bg-[var(--assoc-modal)]/70"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-white">{association.name_th}</h3>
            {fullAddress && (
              <p className="flex items-start gap-2 text-xs text-slate-300">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: theme.borderAccent }} />
                {fullAddress}
              </p>
            )}
          </div>
          <div className="space-y-2 text-xs text-slate-300">
            {association.phone && (
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4" style={{ color: theme.borderAccent }} />
                {association.phone}
              </p>
            )}
            {association.email && (
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4" style={{ color: theme.borderAccent }} />
                {association.email}
              </p>
            )}
            {facebookHref && (
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-cyan-200 underline"
              >
                Facebook Page <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {mapHref && (
              <a
                href={mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-4 inline-flex items-center gap-1.5 text-cyan-200 underline"
              >
                Google Maps <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {association.line_oa_qr_url && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={association.line_oa_qr_url}
                alt="LINE OA QR"
                className="h-20 w-20 rounded-lg bg-white p-1"
              />
              <div className="text-xs">
                <p className="font-semibold text-white">LINE Official</p>
                <p className="text-slate-300">{association.line_oa_id || 'สแกนเพื่อติดต่อ'}</p>
              </div>
            </div>
          )}
        </div>
        <div className="border-t border-white/10 py-3 text-center text-[11px] text-slate-400">
          ขับเคลื่อนโดย NiiVaa SmartAssociation (niivaa.com)
        </div>
      </footer>
    </div>
  );
}