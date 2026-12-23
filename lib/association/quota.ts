// lib/association/quota.ts
import { createClient } from '@/utils/supabase/server';
import {
  ASSOC_APP_ID,
  FREE_MEMBER_LIMIT,
  type AssocPlanTier,
} from './plans';

export interface AssociationPlanStatus {
  tier: AssocPlanTier;
  planId: string | null;
  planName: string;
  billingCycle: string | null;
  validUntil: string | null;
  maxMembers: number | null; // null = ไม่จำกัด
  activeMembers: number;
  pendingMembers: number;
  remainingSlots: number | null; // null = ไม่จำกัด
  isLimitReached: boolean;
  isOverride: boolean;
}

interface JoinedPlan {
  id: string;
  app_id: string;
  name: string | null;
  tier: string | null;
  billing_cycle: string | null;
  features: { max_members?: number } | null;
}

interface RawSubscriptionRow {
  id: string;
  org_id: string;
  status: string | null;
  valid_until: string | null;
  plans: JoinedPlan | JoinedPlan[] | null;
}

function unwrapPlan(raw: RawSubscriptionRow['plans']): JoinedPlan | null {
  if (!raw) return null;
  return Array.isArray(raw) ? raw[0] ?? null : raw;
}

function getTierRank(tierRaw?: string | null): number {
  const t = (tierRaw ?? '').toLowerCase();
  if (t === 'premium') return 3;
  if (t === 'pro') return 2;
  if (t === 'standard') return 1;
  return 0;
}

function isSubscriptionActive(row: RawSubscriptionRow, nowMs: number): boolean {
  const st = (row.status ?? '').toLowerCase();
  const statusOk = !st || st === 'active' || st === 'trialing';
  if (!statusOk) return false;
  if (!row.valid_until) return true;
  const endMs = new Date(row.valid_until).getTime();
  return Number.isFinite(endMs) && endMs > nowMs;
}

export async function getAssociationPlanStatus(
  associationId: string,
  ownerUserId?: string | null
): Promise<AssociationPlanStatus> {
  const supabase = await createClient();
  const db = supabase.schema('assoc');

  const [activeRes, pendingRes, overrideRes] = await Promise.all([
    db
      .from('members')
      .select('id', { count: 'exact', head: true })
      .eq('association_id', associationId)
      .eq('status', 'ACTIVE'),
    db
      .from('members')
      .select('id', { count: 'exact', head: true })
      .eq('association_id', associationId)
      .eq('status', 'PENDING'),
    db
      .from('associations')
      .select('max_members_override')
      .eq('id', associationId)
      .maybeSingle(),
  ]);

  const activeMembers = activeRes.count ?? 0;
  const pendingMembers = pendingRes.count ?? 0;
  const overrideVal =
    !overrideRes.error &&
    typeof overrideRes.data?.max_members_override === 'number'
      ? overrideRes.data.max_members_override
      : null;

  let targetOwnerId = ownerUserId ?? null;
  if (!targetOwnerId) {
    const { data: adminRow } = await db
      .from('association_memberships')
      .select('user_id')
      .eq('association_id', associationId)
      .eq('is_active', true)
      .in('role', ['ADMIN', 'PRESIDENT'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    targetOwnerId = adminRow?.user_id ?? null;
  }

  let tier: AssocPlanTier = 'FREE';
  let planId: string | null = null;
  let planName = 'Free';
  let billingCycle: string | null = null;
  let validUntil: string | null = null;
  let planMaxMembers: number | null = FREE_MEMBER_LIMIT;

  if (targetOwnerId) {
    const { data: orgLinks, error: orgErr } = await supabase
      .from('organization_members')
      .select('org_id')
      .eq('profile_id', targetOwnerId);

    const orgIds =
      !orgErr && orgLinks
        ? orgLinks.map((o) => o.org_id).filter(Boolean)
        : [];

    if (orgIds.length > 0) {
      const { data: subRows, error: subErr } = await supabase
        .from('subscriptions')
        .select(
          [
            'id, org_id, status, valid_until,',
            'plans!inner (id, app_id, name, tier, billing_cycle, features)',
          ].join(' ')
        )
        .in('org_id', orgIds)
        .eq('plans.app_id', ASSOC_APP_ID);

      if (!subErr && subRows && subRows.length > 0) {
        const nowMs = Date.now();
        const validSubs = (subRows as unknown as RawSubscriptionRow[])
          .filter((row) => isSubscriptionActive(row, nowMs))
          .map((row) => ({ row, plan: unwrapPlan(row.plans) }))
          .filter(
            (entry): entry is { row: RawSubscriptionRow; plan: JoinedPlan } =>
              Boolean(entry.plan)
          )
          .sort((a, b) => {
            const rankDiff = getTierRank(b.plan.tier) - getTierRank(a.plan.tier);
            if (rankDiff !== 0) return rankDiff;
            const endA = a.row.valid_until
              ? new Date(a.row.valid_until).getTime()
              : Infinity;
            const endB = b.row.valid_until
              ? new Date(b.row.valid_until).getTime()
              : Infinity;
            return endB - endA;
          });

        const best = validSubs[0];
        if (best) {
          const rank = getTierRank(best.plan.tier);
          tier = rank >= 2 ? 'PRO' : 'FREE';
          planId = best.plan.id;
          planName = best.plan.name || (tier === 'PRO' ? 'Pro' : 'Free');
          billingCycle = best.plan.billing_cycle;
          validUntil = best.row.valid_until;

          const rawMax = best.plan.features?.max_members;
          if (typeof rawMax === 'number') {
            planMaxMembers = rawMax < 0 ? null : rawMax; // -1 = ไม่จำกัด
          } else {
            planMaxMembers = tier === 'PRO' ? null : FREE_MEMBER_LIMIT;
          }
        }
      }
    }
  }

  const maxMembers =
    tier === 'PRO'
      ? null
      : overrideVal !== null
      ? overrideVal
      : planMaxMembers;

  const remainingSlots =
    maxMembers === null ? null : Math.max(0, maxMembers - activeMembers);
  const isLimitReached = maxMembers !== null && activeMembers >= maxMembers;

  return {
    tier,
    planId,
    planName:
      overrideVal !== null && tier === 'FREE'
        ? `Free (ปลดล็อก ${overrideVal} คน)`
        : planName,
    billingCycle,
    validUntil,
    maxMembers,
    activeMembers,
    pendingMembers,
    remainingSlots,
    isLimitReached,
    isOverride: overrideVal !== null,
  };
}

export async function checkCanActivateMoreMembers(
  associationId: string,
  extraCount = 1,
  ownerUserId?: string | null
) {
  const status = await getAssociationPlanStatus(associationId, ownerUserId);
  if (status.maxMembers === null) {
    return { allowed: true as const, status };
  }
  if (status.activeMembers + extraCount > status.maxMembers) {
    return {
      allowed: false as const,
      status,
      error: [
        `แพ็กเกจปัจจุบัน (${status.planName}) จำกัดสมาชิกปกติไม่เกิน ${status.maxMembers} คน`,
        `(ขณะนี้มี ${status.activeMembers} คน)`,
        'กรุณาอัปเกรดเป็นแพ็กเกจ Pro ที่ /smartassociation/pricing เพื่อเพิ่มสมาชิกได้ไม่จำกัด',
      ].join(' '),
    };
  }
  return { allowed: true as const, status };
}