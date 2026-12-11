'use server'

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

export async function getBankAccounts() {
    const supabase = await createClient()
    try {
        const { data: schools, error: schErr } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .limit(1)
        if (schErr) throw schErr

        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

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

        const accounts = (accRes.data || []).map((acc: any) => ({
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
        const accountCode = payload.account_code.trim().toUpperCase()
        const aliasName = payload.alias_name.trim()
        if (!accountCode) return { success: false, error: 'กรุณาระบุรหัสบัญชี' }
        if (!aliasName) return { success: false, error: 'กรุณาระบุชื่อเรียกบัญชี' }

        const record = {
            school_id: payload.schoolId,
            account_code: accountCode,
            alias_name: aliasName,
            bank_name: payload.bank_name.trim(),
            fund_type: payload.fund_type.trim(),
            account_type: normalizeAccountType(payload.account_type),
            opening_balance: round2(payload.opening_balance)
        }

        if (payload.id) {
            const { error } = await supabase
                .schema('core')
                .from('bank_accounts')
                .update(record)
                .eq('id', payload.id)
            if (error) throw error
        } else {
            const { error } = await supabase
                .schema('core')
                .from('bank_accounts')
                .insert(record)
            if (error) throw error
        }

        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateBankAccountType(id: string, accountType: BankAccountType) {
    const supabase = await createClient()
    try {
        const normalized = normalizeAccountType(accountType)
        const { error } = await supabase
            .schema('core')
            .from('bank_accounts')
            .update({ account_type: normalized })
            .eq('id', id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteBankAccount(id: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase
            .schema('core')
            .from('bank_accounts')
            .delete()
            .eq('id', id)
        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}