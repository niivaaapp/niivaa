'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

export interface PendingDisbursementItem {
    request_id: string
    activity_id: string
    project_name: string
    activity_name: string
    fund_type: string
    source_module: 'PROCUREMENT' | 'TRAVEL' | 'ACTIVITY_REQUEST'
    doc_no: string
    title: string
    requester_name: string
    requested_budget: number
    activity_remaining: number
}

/** 1. ดึงรายการขออนุญาตโครงการ / จัดซื้อจัดจ้าง / ไปราชการ ที่รอเบิกจ่ายเงินของโรงเรียน */
export async function getPendingActivityDisbursements(schoolId: string): Promise<PendingDisbursementItem[]> {
    const supabase = await createClient()

    const { data: requests, error } = await supabase
        .schema('core')
        .from('activity_requests')
        .select('*')
        .eq('school_id', schoolId)
        .not('status', 'in', '("PAID","CANCELLED","CANCELED","REJECTED")')
        .order('created_at', { ascending: false })

    if (error || !requests || requests.length === 0) return []

    const activityIds = Array.from(new Set(requests.map((r: any) => r.activity_id).filter(Boolean)))
    const { data: activities } = await supabase
        .schema('core')
        .from('activities')
        .select('id, activity_name, fund_type, budget_allocated, used_budget, project_id')
        .eq('school_id', schoolId)
        .in('id', activityIds)

    const actMap = new Map<string, any>()
    ;(activities || []).forEach((a: any) => actMap.set(a.id, a))

    const projectIds = Array.from(new Set((activities || []).map((a: any) => a.project_id).filter(Boolean)))
    const { data: projects } = projectIds.length
        ? await supabase
              .schema('core')
              .from('projects')
              .select('id, project_name')
              .in('id', projectIds)
        : { data: [] }

    const projMap = new Map<string, string>()
    ;(projects || []).forEach((p: any) => projMap.set(p.id, p.project_name))

    return requests
        .filter((r: any) => r.activity_id && actMap.has(r.activity_id))
        .map((r: any) => {
            const act = actMap.get(r.activity_id)
            const rawType = String(r.request_type || r.module_type || r.doc_type || '').toUpperCase()
            const source_module: PendingDisbursementItem['source_module'] =
                rawType.includes('TRAVEL') || String(r.title || r.subject || '').includes('ไปราชการ')
                    ? 'TRAVEL'
                    : rawType.includes('PROCURE') || rawType.includes('119') || rawType.includes('804')
                      ? 'PROCUREMENT'
                      : 'ACTIVITY_REQUEST'

            const alloc = Number(act?.budget_allocated) || 0
            const used = Number(act?.used_budget) || 0

            return {
                request_id: r.id,
                activity_id: r.activity_id,
                project_name: projMap.get(act?.project_id) || '',
                activity_name: act?.activity_name || '',
                fund_type: act?.fund_type || 'เงินอุดหนุนทั่วไป',
                source_module,
                doc_no: r.doc_no || r.request_no || '',
                title: r.subject || r.title || act?.activity_name || 'ขออนุมัติใช้งบประมาณ',
                requester_name: r.requester_name || r.proposer_name || '',
                requested_budget: Number(r.requested_budget) || 0,
                activity_remaining: Math.max(0, alloc - used)
            }
        })
}

/** 2. อัปเดตตัดยอดกิจกรรมและปิดสถานะคำขอต้นเรื่องหลังกด "ยืนยันอนุมัติ" จ่ายเงิน */
export async function syncActivityBudgetAfterPayment(params: {
    schoolId: string
    voucherId: string
    voucherNo?: string
    activityId?: string | null
    activityRequestId?: string | null
    sourceModule?: 'PROCUREMENT' | 'TRAVEL' | 'ACTIVITY_REQUEST' | 'GENERAL'
    sourceRefId?: string | null
    paidAmount: number
}) {
    const supabase = await createClient()
    const {
        schoolId,
        voucherId,
        voucherNo,
        activityId,
        activityRequestId,
        sourceModule = 'GENERAL',
        sourceRefId,
        paidAmount
    } = params

    // 1) บันทึกข้อมูลเชื่อมกิจกรรมลงในตาราง core.payment_vouchers (Trigger จะคำนวณ used_budget ทันที)
    if (voucherId) {
        await supabase
            .schema('core')
            .from('payment_vouchers')
            .update({
                activity_id: activityId || null,
                activity_request_id: activityRequestId || null,
                source_module: sourceModule,
                source_ref_id: sourceRefId || activityRequestId || null
            })
            .eq('id', voucherId)
            .eq('school_id', schoolId)
    }

    // 2) อัปเดตสถานะรายการขออนุมัติ (ทั้งงานพัสดุและงานไปราชการ) เป็น PAID เพื่อปลดยอดกันเงิน
    if (activityRequestId) {
        await supabase
            .schema('core')
            .from('activity_requests')
            .update({
                status: 'PAID',
                paid_amount: Number(paidAmount) || 0,
                paid_at: new Date().toISOString(),
                voucher_no: voucherNo || null
            })
            .eq('id', activityRequestId)
            .eq('school_id', schoolId)
    }

    // 3) คำนวณยอดตัดจ่ายจริงของกิจกรรมซ้ำอีกครั้งเพื่อความชัวร์ 100%
    if (activityId) {
        const { data: paidVouchers } = await supabase
            .schema('core')
            .from('payment_vouchers')
            .select('amount, total_amount, status')
            .eq('school_id', schoolId)
            .eq('activity_id', activityId)

        const totalPaidForActivity = (paidVouchers || [])
            .filter((v: any) => ['APPROVED', 'PAID', 'POSTED'].includes(String(v.status || '').toUpperCase()))
            .reduce((sum: number, v: any) => sum + (Number(v.total_amount ?? v.amount) || 0), 0)

        await supabase
            .schema('core')
            .from('activities')
            .update({
                used_budget: totalPaidForActivity,
                updated_at: new Date().toISOString()
            })
            .eq('id', activityId)
            .eq('school_id', schoolId)
    }

    revalidatePath('/smartschool/planning')
    revalidatePath('/smartschool/planning/tracking')
    revalidatePath('/smartschool/planning/revenue')
    revalidatePath('/smartschool/finance/daily-report')
}