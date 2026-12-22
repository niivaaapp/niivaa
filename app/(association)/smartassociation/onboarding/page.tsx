// src/app/(association)/smartassociation/onboarding/page.tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { OnboardingWizard } from '@/components/association/OnboardingWizard';

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) redirect('/login');

  // หา association ที่ user มีสิทธิ์อยู่ (ถ้าเพิ่งสมัครใหม่จะยังเป็น undefined)
  const { data: membership } = await supabase
    .from('association_memberships')
    .select('association_id, role')
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .in('role', ['ADMIN', 'PRESIDENT'])
    .limit(1)
    .maybeSingle();

  let existingAssoc = null;
  if (membership?.association_id) {
    const { data: assoc } = await supabase
      .from('associations')
      .select('id, name_th, name_en, short_name_th, slug, assoc_type, is_registered_juristic, registration_no, tax_id, phone, email, address_line, subdistrict, district, province, postal_code, line_oa_id, logo_url, logo_bg_mode, fiscal_year_start_month, default_digit_mode, onboarding_completed_at')
      .eq('id', membership.association_id)
      .maybeSingle();

    if (assoc?.onboarding_completed_at) {
      redirect('/smartassociation/dashboard');
    }
    existingAssoc = assoc;
  }

  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <OnboardingWizard initialAssociation={existingAssoc} />
      </div>
    </main>
  );
}