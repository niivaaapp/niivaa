// app/a/[slug]/register/page.tsx
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { createClient } from '@/utils/supabase/server';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import { PublicMemberRegisterForm } from '@/components/association/PublicMemberRegisterForm';
import type { LogoBgMode } from '@/lib/association/theme-presets';

export const dynamic = 'force-dynamic';

interface RegisterMeta {
  id: string;
  slug: string;
  name_th: string;
  name_en: string | null;
  logo_url: string | null;
  logo_bg_mode: LogoBgMode;
  entry_fee_label: string;
  dues_label: string;
  annual_dues_rate: number | string;
  tracking_start_year_be: number | null;
  welfare_terms_note: string | null;
  public_reg_open: boolean;
  application_clause_5?: string | null;
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
}

async function getMeta(slug: string): Promise<RegisterMeta | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema('assoc')
    .rpc('get_public_register_meta', { p_slug: slug });
  if (error || !data) return null;
  return data as RegisterMeta;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const meta = await getMeta(slug);
  if (!meta) return { title: 'ไม่พบข้อมูลสมาคม | NiiVaa' };
  return {
    title: `สมัครสมาชิก | ${meta.name_th}`,
    description: `แบบฟอร์มสมัครสมาชิกออนไลน์ ${meta.name_th}`,
  };
}

export default async function PublicRegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = await getMeta(slug);
  if (!meta) notFound();

  const cssVars = buildThemeCssVars(meta.theme);

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg)] px-4 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <PublicMemberRegisterForm meta={meta} />
      </div>
    </main>
  );
}