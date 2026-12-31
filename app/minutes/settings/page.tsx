import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server'; // ปรับ path ตามโปรเจกต์ของคุณ
import { DEFAULT_TENANT_SETTINGS, TenantSettings } from '@/lib/minutes/types';
import SettingsClient from './SettingsClient';

export default async function MinutesSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?app=minutes');
  }

  const { data: memberRow } = await supabase
    .schema('minutes')
    .from('tenant_members')
    .select('tenant_id, tenants(id, name, org_type, default_settings)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  const tenant = Array.isArray(memberRow?.tenants)
    ? memberRow.tenants[0]
    : memberRow?.tenants;

  if (!tenant) {
    redirect('/minutes');
  }

  const mergedSettings: TenantSettings = {
    ...DEFAULT_TENANT_SETTINGS,
    ...(tenant.default_settings || {}),
    venue: {
      ...DEFAULT_TENANT_SETTINGS.venue,
      ...(tenant.default_settings?.venue || {}),
      org_name: tenant.default_settings?.venue?.org_name || tenant.name || '',
    },
    chairperson: {
      ...DEFAULT_TENANT_SETTINGS.chairperson,
      ...(tenant.default_settings?.chairperson || {}),
    },
    signatories: {
      recorder: {
        ...DEFAULT_TENANT_SETTINGS.signatories.recorder,
        ...(tenant.default_settings?.signatories?.recorder || {}),
      },
      reviewer_1: {
        ...DEFAULT_TENANT_SETTINGS.signatories.reviewer_1,
        ...(tenant.default_settings?.signatories?.reviewer_1 || {}),
      },
      reviewer_2: {
        ...DEFAULT_TENANT_SETTINGS.signatories.reviewer_2,
        ...(tenant.default_settings?.signatories?.reviewer_2 || {}),
      },
    },
    directory: tenant.default_settings?.directory || [],
  };

  return (
    <SettingsClient
      tenantId={tenant.id}
      initialName={tenant.name}
      initialOrgType={tenant.org_type}
      initialSettings={mergedSettings}
    />
  );
}