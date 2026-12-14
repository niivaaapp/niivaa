'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'

export type BankAccountType = 'SAVINGS' | 'SAVINGS_WITH_CURRENT' | 'CURRENT'

const VALID_ACCOUNT_TYPES = new Set<BankAccountType>([
    'SAVINGS',
    'SAVINGS_WITH_CURRENT',
    'CURRENT'
])

function normalizeAccountType(val?: string | null): BankAccountType {
    const clean = String(val || '').trim().toUpperCase() as BankAccountType
    return VALID_ACCOUNT_TYPES.has(clean) ? clean : 'SAVINGS'
}

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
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

function revalidateFinanceAccountPaths() {
    revalidatePath('/smartschool/finance/accounts')
    revalidatePath('/smartschool/finance/daily-report')
    revalidatePath('/smartschool/finance/daily-report/opening')
    revalidatePath('/smartschool/finance/payment-memos')
    revalidatePath('/smartschool/finance/transactions')
}

export async function getBankAccounts() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [accRes, actRes, customFundsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('*')
                .eq('school_id', school.id)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('activities')
                .select('fund_type')
                .eq('school_id', school.id),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true })
                .order('fund_name', { ascending: true })
        ])

        if (accRes.error) throw accRes.error

        const fundSet = new Set<string>(SCHOOL_FUND_TYPES)
        ;(customFundsRes.data || []).forEach((c: any) => {
            if (c.fund_name?.trim()) fundSet.add(c.fund_name.trim())
        })
        ;(actRes.data || []).forEach((a: any) => {
            if (a.fund_type?.trim()) fundSet.add(a.fund_type.trim())
        })

        const accounts = (accRes.data || [])
            .filter((acc: any) => acc.is_active !== false)
            .map((acc: any) => ({
                ...acc,
                account_type: normalizeAccountType(acc.account_type),
                opening_balance: round2(acc.opening_balance)
            }))

        return {
            success: true,
            data: {
                school,
                accounts,
                fundTypes: Array.from(fundSet)
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function saveBankAccount(payload: {
    id?: string
    schoolId: string
    account_code: string
    alias_name: string
    bank_name: string
    fund_type: string
    account_type?: BankAccountType
    opening_balance: number
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const targetSchoolId = currentSchool.id
        const accountCode = payload.account_code.trim().toUpperCase()
        const aliasName = payload.alias_name.trim()
        if (!accountCode) return { success: false, error: 'กรุณาระบุรหัสบัญชี' }
        if (!aliasName) return { success: false, error: 'กรุณาระบุชื่อเรียกบัญชี' }

        // ตรวจสอบรหัสบัญชีซ้ำภายในโรงเรียนเดียวกัน
        let dupQuery = supabase
            .schema('core')
            .from('bank_accounts')
            .select('id, is_active')
            .eq('school_id', targetSchoolId)
            .eq('account_code', accountCode)

        if (payload.id) {
            dupQuery = dupQuery.neq('id', payload.id)
        }

        const { data: existingCode } = await dupQuery.limit(1).maybeSingle()
        if (existingCode) {
            return {
                success: false,
                error: existingCode.is_active === false
                    ? `รหัสบัญชี "${accountCode}" เคยถูกใช้งานและปิดใช้งานไปแล้ว กรุณาใช้รหัสบัญชีใหม่`
                    : `รหัสบัญชี "${accountCode}" มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่น`
            }
        }

        const record = {
            school_id: targetSchoolId,
            account_code: accountCode,
            alias_name: aliasName,
            bank_name: payload.bank_name.trim(),
            fund_type: payload.fund_type.trim(),
            account_type: normalizeAccountType(payload.account_type),
            opening_balance: round2(payload.opening_balance),
            is_active: true
        }

        if (payload.id) {
            const { error } = await supabase
                .schema('core')
                .from('bank_accounts')
                .update(record)
                .eq('id', payload.id)
                .eq('school_id', targetSchoolId)
            if (error) throw error
        } else {
            const { error } = await supabase
                .schema('core')
                .from('bank_accounts')
                .insert(record)
            if (error) throw error
        }

        revalidateFinanceAccountPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateBankAccountType(id: string, accountType: BankAccountType) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const normalized = normalizeAccountType(accountType)
        const { error } = await supabase
            .schema('core')
            .from('bank_accounts')
            .update({ account_type: normalized })
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error
        revalidateFinanceAccountPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteBankAccount(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        // ตรวจสอบว่าบัญชีนี้มีประวัติรายการเดินบัญชีใน financial_transactions หรือไม่
        const { count: txCount, error: txCheckErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('id', { count: 'exact', head: true })
            .eq('school_id', currentSchool.id)
            .eq('bank_account_id', id)

        if (txCheckErr) throw txCheckErr

        // ปลดการผูกบัญชีเริ่มต้นในผังประเภทเงิน (ถ้ามี)
        await supabase
            .schema('core')
            .from('school_fund_types')
            .update({ default_bank_account_id: null })
            .eq('school_id', currentSchool.id)
            .eq('default_bank_account_id', id)

        if ((txCount || 0) > 0) {
            // หากมีรายการเดินบัญชีแล้ว ให้ปิดการใช้งานแทนการลบถาวรเพื่อรักษาประวัติรายงานประจำวัน
            const { error: softErr } = await supabase
                .schema('core')
                .from('bank_accounts')
                .update({ is_active: false })
                .eq('id', id)
                .eq('school_id', currentSchool.id)
            if (softErr) throw softErr

            revalidateFinanceAccountPaths()
            return {
                success: true,
                softDeleted: true,
                message: 'ปิดการใช้งานบัญชีเรียบร้อยแล้ว (คงข้อมูลเดิมไว้เนื่องจากมีประวัติรายการเดินบัญชีในระบบ)'
            }
        }

        const { error } = await supabase
            .schema('core')
            .from('bank_accounts')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)
        if (error) throw error

        revalidateFinanceAccountPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}