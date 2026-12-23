// app/(association)/smartassociation/actions.ts
'use server';

import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/utils/supabase/server';
import { validateAssocSlug } from '@/lib/association/slug';

export async function checkSlugAvailabilityAction(rawSlug: string) {
  const check = validateAssocSlug(rawSlug);
  if (!check.valid) {
    return {
      ok: false as const,
      available: false,
      slug: rawSlug.trim().toLowerCase(),
      error: check.error,
    };
  }

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (url && serviceKey) {
      const admin = createAdminClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await admin
        .schema('assoc')
        .from('associations')
        .select('id')
        .eq('slug', check.slug)
        .maybeSingle();

      if (error) {
        return {
          ok: false as const,
          available: false,
          slug: check.slug,
          error: error.message,
        };
      }

      return {
        ok: true as const,
        available: !data,
        slug: check.slug,
      };
    }

    // Fallback กรณีเครื่อง dev ไม่ได้ตั้ง SUPABASE_SERVICE_ROLE_KEY
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .schema('assoc')
      .rpc('get_public_register_meta', { p_slug: check.slug });

    if (error) {
      return {
        ok: false as const,
        available: false,
        slug: check.slug,
        error: error.message,
      };
    }

    return {
      ok: true as const,
      available: !data,
      slug: check.slug,
    };
  } catch (err) {
    return {
      ok: false as const,
      available: false,
      slug: check.slug,
      error:
        err instanceof Error
          ? err.message
          : 'ไม่สามารถตรวจสอบชื่อ URL ได้ในขณะนี้',
    };
  }
}