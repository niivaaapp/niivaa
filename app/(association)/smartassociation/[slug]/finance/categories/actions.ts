// app/(association)/smartassociation/[slug]/finance/categories/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const categorySchema = z.object({
  associationId: z.string().uuid(),
  categoryId: z.string().uuid().optional().or(z.literal('')),
  direction: z.enum(['INCOME', 'EXPENSE']),
  categoryGroup: z.enum([
    'MEMBERSHIP',
    'DONATION',
    'EVENT_INCOME',
    'WELFARE_BENEFIT',
    'EVENT_EXPENSE',
    'OPERATING',
  ]),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'รหัสหมวดต้องมีอย่างน้อย 2 ตัวอักษร')
    .max(30)
    .regex(/^[A-Z0-9_]+$/, 'รหัสหมวดใช้ได้เฉพาะ A-Z, 0-9 และ _'),
  nameTh: z.string().trim().min(2, 'กรุณาระบุชื่อเรียกหมวดภาษาไทย').max(120),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  sortOrder: z.number().int().min(0).max(999).default(100),
  isActive: z.boolean().default(true),
});

const toggleSchema = z.object({
  associationId: z.string().uuid(),
  categoryId: z.string().uuid(),
  isActive: z.boolean(),
});

const deleteSchema = z.object({
  associationId: z.string().uuid(),
  categoryId: z.string().uuid(),
});

const duesConfigSchema = z.object({
  associationId: z.string().uuid(),
  entryFeeLabel: z.string().trim().min(2).max(120),
  duesLabel: z.string().trim().min(2).max(120),
  annualDuesRate: z.number().min(0, 'อัตราเงินต้องไม่ติดลบ'),
  trackingStartYearBe: z.number().int().min(2500).max(2650).nullable(),
  trackingStartDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal('')),
  welfareTermsNote: z.string().trim().max(500).optional().or(z.literal('')),
});

async function assertRole(associationId: string, allowed: string[]) {
  const supabase = await createClient();
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData.user) {
    return { ok: false as const, error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' };
  }

  const db = supabase.schema('assoc');
  const { data: mem, error: memErr } = await db
    .from('association_memberships')
    .select('role, is_active')
    .eq('association_id', associationId)
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (memErr) return { ok: false as const, error: memErr.message };
  if (!mem?.is_active || !allowed.includes(mem.role)) {
    return { ok: false as const, error: 'คุณไม่มีสิทธิ์แก้ไขข้อมูลส่วนนี้' };
  }

  const { data: assoc, error: assocErr } = await db
    .from('associations')
    .select('slug')
    .eq('id', associationId)
    .maybeSingle();

  if (assocErr) return { ok: false as const, error: assocErr.message };
  if (!assoc?.slug) return { ok: false as const, error: 'ไม่พบข้อมูลสมาคม' };

  return { ok: true as const, db, slug: assoc.slug as string };
}

function revalidateCategoryPaths(slug: string) {
  revalidatePath(`/smartassociation/${slug}/finance/categories`);
  revalidatePath(`/smartassociation/${slug}/finance/other`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
}

export async function saveFinanceCategoryAction(
  raw: z.infer<typeof categorySchema>
) {
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลหมวดไม่ถูกต้อง',
    };
  }
  const d = parsed.data;
  // สอดคล้องกับ RLS fin_cat_write: ADMIN, TREASURER
  const guard = await assertRole(d.associationId, ['ADMIN', 'TREASURER']);
  if (!guard.ok) return guard;

  const payload = {
    direction: d.direction,
    category_group: d.categoryGroup,
    code: d.code,
    name_th: d.nameTh,
    description: d.description || null,
    sort_order: d.sortOrder,
    is_active: d.isActive,
    updated_at: new Date().toISOString(),
  };

  if (d.categoryId) {
    const { data: updated, error } = await guard.db
      .from('finance_categories')
      .update(payload)
      .eq('id', d.categoryId)
      .eq('association_id', d.associationId)
      .select('id')
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false as const,
          error: `รหัสหมวด "${d.code}" ซ้ำในฝั่ง${d.direction === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}แล้ว`,
        };
      }
      return { ok: false as const, error: error.message };
    }
    if (!updated) {
      return { ok: false as const, error: 'ไม่พบหมวดบัญชีที่ต้องการแก้ไขในสมาคมนี้' };
    }
  } else {
    const { error } = await guard.db.from('finance_categories').insert({
      association_id: d.associationId,
      is_system: false,
      ...payload,
    });

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false as const,
          error: `รหัสหมวด "${d.code}" ซ้ำในฝั่ง${d.direction === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}แล้ว`,
        };
      }
      return { ok: false as const, error: error.message };
    }
  }

  revalidateCategoryPaths(guard.slug);
  return { ok: true as const };
}

export async function toggleFinanceCategoryAction(
  raw: z.infer<typeof toggleSchema>
) {
  const parsed = toggleSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: 'พารามิเตอร์ไม่ถูกต้อง' };
  }
  const d = parsed.data;
  const guard = await assertRole(d.associationId, ['ADMIN', 'TREASURER']);
  if (!guard.ok) return guard;

  const { data: updated, error } = await guard.db
    .from('finance_categories')
    .update({ is_active: d.isActive, updated_at: new Date().toISOString() })
    .eq('id', d.categoryId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!updated) {
    return { ok: false as const, error: 'ไม่พบหมวดบัญชีในสมาคมนี้' };
  }

  revalidateCategoryPaths(guard.slug);
  return { ok: true as const };
}

export async function deleteFinanceCategoryAction(
  raw: z.infer<typeof deleteSchema>
) {
  const parsed = deleteSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: 'พารามิเตอร์ไม่ถูกต้อง' };
  }
  const d = parsed.data;
  const guard = await assertRole(d.associationId, ['ADMIN', 'TREASURER']);
  if (!guard.ok) return guard;

  const { data: row, error: rowErr } = await guard.db
    .from('finance_categories')
    .select('is_system')
    .eq('id', d.categoryId)
    .eq('association_id', d.associationId)
    .maybeSingle();

  if (rowErr) return { ok: false as const, error: rowErr.message };
  if (!row) {
    return { ok: false as const, error: 'ไม่พบหมวดบัญชีที่ต้องการลบในสมาคมนี้' };
  }
  if (row.is_system) {
    return {
      ok: false as const,
      error: 'ไม่สามารถลบหมวดมาตรฐานระบบได้ (สามารถปิดใช้งานหรือเปลี่ยนชื่อเรียกได้)',
    };
  }

  const { data: deleted, error } = await guard.db
    .from('finance_categories')
    .delete()
    .eq('id', d.categoryId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!deleted) {
    return { ok: false as const, error: 'ไม่พบหมวดบัญชีที่ต้องการลบในสมาคมนี้' };
  }

  revalidateCategoryPaths(guard.slug);
  return { ok: true as const };
}

export async function updateAssociationDuesConfigAction(
  raw: z.infer<typeof duesConfigSchema>
) {
  const parsed = duesConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลการตั้งค่าไม่ถูกต้อง',
    };
  }
  const d = parsed.data;
  // ตาราง associations ปกติอนุญาตแก้ไขเฉพาะ ADMIN / PRESIDENT
  const guard = await assertRole(d.associationId, ['ADMIN', 'PRESIDENT']);
  if (!guard.ok) return guard;

  const { error } = await guard.db
    .from('associations')
    .update({
      entry_fee_label: d.entryFeeLabel,
      dues_label: d.duesLabel,
      annual_dues_rate: d.annualDuesRate,
      tracking_start_year_be: d.trackingStartYearBe,
      tracking_start_date: d.trackingStartDate || null,
      welfare_terms_note: d.welfareTermsNote || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', d.associationId);

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/smartassociation/${guard.slug}/finance/categories`);
  revalidatePath(`/smartassociation/${guard.slug}/finance/dues`);
  revalidatePath(`/smartassociation/${guard.slug}/members`);
  revalidatePath(`/smartassociation/${guard.slug}/print/dues-register`);
  revalidatePath(`/smartassociation/${guard.slug}/dashboard`);
  revalidatePath(`/a/${guard.slug}`);
  return { ok: true as const };
}