// app/(association)/smartassociation/dashboard/page.tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ExternalLink, FileText, LayoutDashboard, Settings, Users, Wallet } from 'lucide-react';
import { createClient } from '@/utils/supabase/server'; // ปรับพาธให้ตรงกับ app/a/[slug]/page.tsx
import { buildThemeCssVars, getReadableTextColor } from '@/lib/association/theme-utils';
import { THEME_PRESETS, type LogoBgMode } from '@/lib/association/theme-presets';
import { LogoAvatar } from '@/components/association/LogoAvatar';

export default async function AssociationDashboardPage() {
    const supabase = await createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) redirect('/login');

    const db = supabase.schema('assoc');
    const { data: membership } = await db
        .from('association_memberships')
        .select('association_id, role')
        .eq('user_id', userRes.user.id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

    if (!membership?.association_id) {
        redirect('/smartassociation/onboarding');
    }

    const [{ data: assoc }, { data: themeRow }] = await Promise.all([
        db
            .from('associations')
            .select('id, slug, name_th, name_en, logo_url, logo_bg_mode, onboarding_completed_at')
            .eq('id', membership.association_id)
            .maybeSingle(),
        db
            .from('association_themes')
            .select('bg_primary, bg_modal, border_accent, btn_primary')
            .eq('association_id', membership.association_id)
            .maybeSingle(),
    ]);

    if (!assoc || !assoc.onboarding_completed_at) {
        redirect('/smartassociation/onboarding');
    }

    const fallback = THEME_PRESETS[0];
    const theme = {
        bgPrimary: themeRow?.bg_primary ?? fallback.bgPrimary,
        bgModal: themeRow?.bg_modal ?? fallback.bgModal,
        borderAccent: themeRow?.border_accent ?? fallback.borderAccent,
        btnPrimary: themeRow?.btn_primary ?? fallback.btnPrimary,
    };
    const cssVars = buildThemeCssVars(theme);
    const btnText = getReadableTextColor(theme.btnPrimary);

    return (
        <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg)] px-4 py-8 text-white">
            <div className="mx-auto max-w-6xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--assoc-border)]/50 bg-[var(--assoc-modal)] p-5 shadow-lg">
                    <div className="flex items-center gap-4">
                        <LogoAvatar
                            src={assoc.logo_url}
                            alt={assoc.name_th}
                            mode={(assoc.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode}
                            sizeClass="h-14 w-14"
                        />
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-bold text-white">{assoc.name_th}</h1>
                                <span
                                    className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                                    style={{ borderColor: theme.borderAccent, color: theme.borderAccent }}
                                >
                                    {membership.role}
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-300">
                                {assoc.name_en || `URL: /a/${assoc.slug}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <Link
                            href={`/a/${assoc.slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-500/10 px-4 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                        >
                            เปิดหน้าเว็บสาธารณะ
                            <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                            href="/smartassociation/settings/profile"
                            style={{ backgroundColor: theme.btnPrimary, color: btnText }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow hover:brightness-110"
                        >
                            <Settings className="h-3.5 w-3.5" />
                            ตั้งค่าสมาคม
                        </Link>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                        { label: 'ภาพรวมระบบ', desc: 'พร้อมต่อยอด KPI และกราฟรายเดือน', icon: LayoutDashboard, href: '/smartassociation/dashboard' },
                        { label: 'ทะเบียนสมาชิก', desc: 'สมัครสมาชิก / นำเข้า Excel', icon: Users, href: '/smartassociation/members' },
                        { label: 'การเงินการบัญชี', desc: 'รับ-จ่าย สมุดเงินสด ใบสำคัญ', icon: Wallet, href: '/smartassociation/finance/categories' }, 
                        { label: 'ตั้งค่า & ธีม 4 สี', desc: 'โลโก้ กรรมการ และ Banner', icon: FileText, href: '/smartassociation/settings/profile' },
                    ].map((card) => {
                        const Icon = card.icon;
                        return (
                            <Link
                                key={card.label}
                                href={card.href}
                                className="rounded-xl border border-[var(--assoc-border-subtle)] bg-[var(--assoc-modal)]/85 p-5 transition hover:border-[var(--assoc-border)]"
                            >
                                <Icon className="h-5 w-5" style={{ color: theme.borderAccent }} />
                                <h2 className="mt-3 text-sm font-semibold text-white">{card.label}</h2>
                                <p className="mt-1 text-xs text-slate-300">{card.desc}</p>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </main>
    );
}