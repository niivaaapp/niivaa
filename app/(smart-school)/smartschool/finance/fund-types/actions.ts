'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

function getDefaultLedgerInfo(fundName: string, reportGroup: string) {
    const clean = fundName.trim()
    if (clean === 'เงินอุดหนุนรายหัว') {
        return {
            ledger_key: 'SUBSIDY_PER_HEAD',
            ledger_title: 'เงินอุดหนุนค่าใช้จ่ายการศึกษาขั้นพื้นฐาน (อุดหนุนรายหัว)'
        }
    }
    if (reportGroup === 'REV_DONATION' && !clean.includes('กองทุนพัฒนา')) {
        return {
            ledger_key: 'DONATION_MAIN',
            ledger_title: 'เงินบริจาค'
        }
    }
    return {
        ledger_key: clean,
        ledger_title: clean
    }
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any): Promise<{ id: string; name: string } | null> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null

    // 1) ค้นหาจากตารางบุคลากรด้วย user_id
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
    }

    // 2) ค้นหาจากอีเมลในตารางบุคลากร
    if (!schoolId && user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()

        if (empByEmail?.school_id) {
            schoolId = empByEmail.school_id
        }
    }

    // 3) ค้นหาจากผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool?.id ? { id: ownedSchool.id, name: ownedSchool.name } : null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('id', schoolId)
        .maybeSingle()

    return school?.id ? { id: school.id, name: school.name } : null
}

function revalidateFundTypePaths() {
    revalidatePath('/smartschool/finance/fund-types')
    revalidatePath('/smartschool/finance/accounts')
    revalidatePath('/smartschool/finance/daily-report')
    revalidatePath('/smartschool/finance/daily-report/opening')
    revalidatePath('/smartschool/finance/ledgers')
    revalidatePath('/smartschool/finance/monthly-balance')
    revalidatePath('/smartschool/finance/revenue-report')
    revalidatePath('/smartschool/finance/payment-memos')
    revalidatePath('/smartschool/finance/transactions')
}

export async function getFundTypesSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [fundRes, bankRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('*')
                .eq('school_id', school.id)
                .order('sort_order', { ascending: true })
                .order('fund_name', { ascending: true }),
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, account_code, alias_name, bank_name, fund_type')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('account_code', { ascending: true })
        ])

        if (fundRes.error) throw fundRes.error
        if (bankRes.error) throw bankRes.error

        return {
            success: true,
            data: {
                school,
                fundTypes: fundRes.data || [],
                bankAccounts: bankRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function createSchoolFundType(input: {
    school_id: string
    fund_name: string
    short_name?: string | null
    report_group: string
    default_bank_account_id?: string | null
    ledger_key?: string | null
    ledger_title?: string | null
    sort_order?: number
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const targetSchoolId = currentSchool.id
        const cleanName = input.fund_name.trim()
        if (!cleanName) return { success: false, error: 'กรุณาระบุชื่อประเภทเงิน' }

        // ตรวจสอบชื่อประเภทเงินซ้ำภายในโรงเรียนเดียวกัน
        const { data: existingFund } = await supabase
            .schema('core')
            .from('school_fund_types')
            .select('id, is_active')
            .eq('school_id', targetSchoolId)
            .eq('fund_name', cleanName)
            .limit(1)
            .maybeSingle()

        if (existingFund) {
            return {
                success: false,
                error: existingFund.is_active === false
                    ? `ประเภทเงิน "${cleanName}" มีอยู่ในระบบแล้ว (สถานะปิดใช้งาน สามารถเปิดใช้งานได้จากรายการด้านล่าง)`
                    : `ประเภทเงิน "${cleanName}" มีอยู่ในผังประเภทเงินแล้ว`
            }
        }

        const defaults = getDefaultLedgerInfo(cleanName, input.report_group)

        const { data, error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .insert({
                school_id: targetSchoolId,
                fund_name: cleanName,
                short_name: input.short_name?.trim() || null,
                report_group: input.report_group,
                default_bank_account_id: input.default_bank_account_id || null,
                ledger_key: input.ledger_key?.trim() || defaults.ledger_key,
                ledger_title: input.ledger_title?.trim() || defaults.ledger_title,
                sort_order: Number(input.sort_order ?? 100),
                is_active: true
            })
            .select('*')
            .single()

        if (error) throw error
        revalidateFundTypePaths()
        return { success: true, data }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateSchoolFundType(
    id: string,
    patch: {
        fund_name?: string
        short_name?: string | null
        report_group?: string
        default_bank_account_id?: string | null
        ledger_key?: string | null
        ledger_title?: string | null
        sort_order?: number
        is_active?: boolean
    }
) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const payload: Record<string, any> = {}
        if (patch.fund_name !== undefined) {
            const cleanName = patch.fund_name.trim()
            if (!cleanName) return { success: false, error: 'ชื่อประเภทเงินต้องไม่เป็นค่าว่าง' }

            const { data: dupFund } = await supabase
                .schema('core')
                .from('school_fund_types')
                .select('id')
                .eq('school_id', currentSchool.id)
                .eq('fund_name', cleanName)
                .neq('id', id)
                .limit(1)
                .maybeSingle()

            if (dupFund) {
                return { success: false, error: `ประเภทเงิน "${cleanName}" มีอยู่ในผังประเภทเงินแล้ว` }
            }
            payload.fund_name = cleanName
        }

        if (patch.short_name !== undefined) payload.short_name = patch.short_name?.trim() || null
        if (patch.report_group !== undefined) payload.report_group = patch.report_group
        if (patch.default_bank_account_id !== undefined) {
            payload.default_bank_account_id = patch.default_bank_account_id || null
        }
        if (patch.ledger_key !== undefined) payload.ledger_key = patch.ledger_key?.trim() || null
        if (patch.ledger_title !== undefined) payload.ledger_title = patch.ledger_title?.trim() || null
        if (patch.sort_order !== undefined) payload.sort_order = Number(patch.sort_order || 0)
        if (patch.is_active !== undefined) payload.is_active = patch.is_active

        const { error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .update(payload)
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error
        revalidateFundTypePaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function importStandardFundTypes(
    schoolId: string,
    items: Array<{ fund_name: string; report_group: string; sort_order: number }>
) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const targetSchoolId = currentSchool.id

        const [existingRes, bankRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name')
                .eq('school_id', targetSchoolId),
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, alias_name, fund_type')
                .eq('school_id', targetSchoolId)
                .eq('is_active', true)
        ])

        if (existingRes.error) throw existingRes.error
        if (bankRes.error) throw bankRes.error

        const existingSet = new Set((existingRes.data || []).map((r: any) => String(r.fund_name || '').trim()))
        const banks = bankRes.data || []

        const subsidyBank = banks.find(
            (b: any) => b.fund_type?.includes('อุดหนุน') || b.alias_name?.includes('อุดหนุน')
        )
        const revenueBank = banks.find(
            (b: any) => b.fund_type === 'เงินรายได้สถานศึกษา' || b.alias_name?.includes('รายได้สถานศึกษา')
        )

        const toInsert: any[] = []
        for (const item of items || []) {
            const cleanName = String(item.fund_name || '').trim()
            if (!cleanName || existingSet.has(cleanName)) continue
            existingSet.add(cleanName)

            const defaults = getDefaultLedgerInfo(cleanName, item.report_group)
            let bankId: string | null = null
            const exactBank = banks.find((b: any) => b.fund_type === cleanName)
            if (exactBank) {
                bankId = exactBank.id
            } else if (item.report_group === 'SUBSIDY' && subsidyBank) {
                bankId = subsidyBank.id
            } else if (
                ['REV_TUITION', 'REV_DONATION', 'REV_OTHER'].includes(item.report_group) &&
                revenueBank &&
                !cleanName.includes('กองทุนพัฒนา')
            ) {
                bankId = revenueBank.id
            }

            toInsert.push({
                school_id: targetSchoolId,
                fund_name: cleanName,
                short_name: null,
                report_group: item.report_group,
                default_bank_account_id: bankId,
                ledger_key: defaults.ledger_key,
                ledger_title: defaults.ledger_title,
                sort_order: Number(item.sort_order ?? 100),
                is_active: true
            })
        }

        if (toInsert.length === 0) {
            return { success: true, insertedCount: 0 }
        }

        const { error } = await supabase.schema('core').from('school_fund_types').insert(toInsert)
        if (error) throw error

        revalidateFundTypePaths()
        return { success: true, insertedCount: toInsert.length }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteSchoolFundType(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: targetFund, error: fetchErr } = await supabase
            .schema('core')
            .from('school_fund_types')
            .select('id, fund_name')
            .eq('id', id)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (fetchErr) throw fetchErr
        if (!targetFund) return { success: false, error: 'ไม่พบรายการประเภทเงินที่ต้องการลบ' }

        // ตรวจสอบว่าประเภทเงินนี้ถูกใช้งานในสมุดบัญชีหรือกิจกรรมไปแล้วหรือไม่
        const [txCheckRes, actCheckRes] = await Promise.all([
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('id', { count: 'exact', head: true })
                .eq('school_id', currentSchool.id)
                .eq('fund_type', targetFund.fund_name),
            supabase
                .schema('core')
                .from('activities')
                .select('id', { count: 'exact', head: true })
                .eq('school_id', currentSchool.id)
                .eq('fund_type', targetFund.fund_name)
        ])

        if (txCheckRes.error) throw txCheckRes.error
        if (actCheckRes.error) throw actCheckRes.error

        const inUseCount = (txCheckRes.count || 0) + (actCheckRes.count || 0)

        if (inUseCount > 0) {
            // หากมีการใช้งานแล้ว ให้ปิดการใช้งานแทนการลบถาวรเพื่อรักษาความถูกต้องของรายงานย้อนหลัง
            const { error: softErr } = await supabase
                .schema('core')
                .from('school_fund_types')
                .update({ is_active: false })
                .eq('id', id)
                .eq('school_id', currentSchool.id)

            if (softErr) throw softErr

            revalidateFundTypePaths()
            return {
                success: true,
                softDeleted: true,
                message: 'ปิดการใช้งานประเภทเงินเรียบร้อยแล้ว (คงข้อมูลไว้เนื่องจากมีการใช้งานในรายการบัญชีหรือกิจกรรม)'
            }
        }

        const { error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error

        revalidateFundTypePaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}