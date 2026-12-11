'use server'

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

export async function getFundTypesSetup() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id, name').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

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
        const cleanName = input.fund_name.trim()
        if (!cleanName) return { success: false, error: 'กรุณาระบุชื่อประเภทเงิน' }

        const defaults = getDefaultLedgerInfo(cleanName, input.report_group)

        const { data, error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .insert({
                school_id: input.school_id,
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
        const payload: Record<string, any> = {}
        if (patch.fund_name !== undefined) payload.fund_name = patch.fund_name.trim()
        if (patch.short_name !== undefined) payload.short_name = patch.short_name?.trim() || null
        if (patch.report_group !== undefined) payload.report_group = patch.report_group
        if (patch.default_bank_account_id !== undefined) payload.default_bank_account_id = patch.default_bank_account_id || null
        if (patch.ledger_key !== undefined) payload.ledger_key = patch.ledger_key?.trim() || null
        if (patch.ledger_title !== undefined) payload.ledger_title = patch.ledger_title?.trim() || null
        if (patch.sort_order !== undefined) payload.sort_order = Number(patch.sort_order || 0)
        if (patch.is_active !== undefined) payload.is_active = patch.is_active

        const { error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .update(payload)
            .eq('id', id)

        if (error) throw error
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
        const [existingRes, bankRes] = await Promise.all([
            supabase.schema('core').from('school_fund_types').select('fund_name').eq('school_id', schoolId),
            supabase.schema('core').from('bank_accounts').select('id, alias_name, fund_type').eq('school_id', schoolId).eq('is_active', true)
        ])

        const existingSet = new Set((existingRes.data || []).map((r: any) => r.fund_name.trim()))
        const banks = bankRes.data || []

        const subsidyBank = banks.find((b: any) => b.fund_type?.includes('อุดหนุน') || b.alias_name?.includes('อุดหนุน'))
        const revenueBank = banks.find((b: any) => b.fund_type === 'เงินรายได้สถานศึกษา' || b.alias_name?.includes('รายได้สถานศึกษา'))

        const toInsert = items
            .filter(item => !existingSet.has(item.fund_name.trim()))
            .map(item => {
                const defaults = getDefaultLedgerInfo(item.fund_name, item.report_group)
                let bankId: string | null = null
                const exactBank = banks.find((b: any) => b.fund_type === item.fund_name)
                if (exactBank) {
                    bankId = exactBank.id
                } else if (item.report_group === 'SUBSIDY' && subsidyBank) {
                    bankId = subsidyBank.id
                } else if (['REV_TUITION', 'REV_DONATION', 'REV_OTHER'].includes(item.report_group) && revenueBank && !item.fund_name.includes('กองทุนพัฒนา')) {
                    bankId = revenueBank.id
                }

                return {
                    school_id: schoolId,
                    fund_name: item.fund_name.trim(),
                    short_name: null,
                    report_group: item.report_group,
                    default_bank_account_id: bankId,
                    ledger_key: defaults.ledger_key,
                    ledger_title: defaults.ledger_title,
                    sort_order: item.sort_order,
                    is_active: true
                }
            })

        if (toInsert.length === 0) {
            return { success: true, insertedCount: 0 }
        }

        const { error } = await supabase.schema('core').from('school_fund_types').insert(toInsert)
        if (error) throw error
        return { success: true, insertedCount: toInsert.length }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteSchoolFundType(id: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase.schema('core').from('school_fund_types').delete().eq('id', id)
        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}