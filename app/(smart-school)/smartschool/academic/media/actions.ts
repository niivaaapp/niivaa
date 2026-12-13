'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { DomainType, MediaFormatCode, parseSmartMediaUrl } from './mediaConfig'

async function resolveCurrentUserContext(supabase: any) {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null
    let empCode: string | null = null
    let fullName = user.email || 'ครูผู้สอน'
    let systemRole = 'User'

    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id, emp_code, prefix, first_name, last_name, system_role')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
        empCode = empByUid.emp_code
        fullName = `${empByUid.prefix || ''}${empByUid.first_name || ''} ${empByUid.last_name || ''}`.trim()
        systemRole = empByUid.system_role || 'User'
    } else if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id, emp_code, prefix, first_name, last_name, system_role')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()

        if (empByEmail?.school_id) {
            schoolId = empByEmail.school_id
            empCode = empByEmail.emp_code
            fullName = `${empByEmail.prefix || ''}${empByEmail.first_name || ''} ${empByEmail.last_name || ''}`.trim()
            systemRole = empByEmail.system_role || 'User'
        }
    }

    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (ownedSchool?.id) {
            schoolId = ownedSchool.id
            systemRole = 'Admin'
        }
    }

    if (!schoolId) return null

    const { data: settings } = await supabase
        .schema('core')
        .from('school_settings')
        .select('school_name')
        .eq('school_id', schoolId)
        .maybeSingle()

    return {
        schoolId,
        schoolName: settings?.school_name || 'สถานศึกษา',
        empCode,
        fullName,
        systemRole
    }
}

export async function getAcademicMediaHubData() {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserContext(supabase)
        if (!ctx) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const [mediaRes, usageRes, evalRes, employeesRes] = await Promise.all([
            supabase
                .schema('core')
                .from('academic_media')
                .select('*')
                .eq('school_id', ctx.schoolId)
                .eq('is_active', true)
                .order('created_at', { ascending: false }),
            supabase
                .schema('core')
                .from('academic_media_usage_logs')
                .select('*')
                .eq('school_id', ctx.schoolId)
                .order('used_date', { ascending: false })
                .limit(50),
            supabase
                .schema('core')
                .from('academic_media_evaluations')
                .select('*')
                .eq('school_id', ctx.schoolId)
                .order('created_at', { ascending: false })
                .limit(100),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name')
                .eq('school_id', ctx.schoolId)
                .order('emp_code', { ascending: true })
        ])

        return {
            success: true,
            data: {
                context: ctx,
                mediaList: mediaRes.data || [],
                recentUsageLogs: usageRes.data || [],
                recentEvaluations: evalRes.data || [],
                employees: employeesRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message || 'โหลดข้อมูลทะเบียนสื่อไม่สำเร็จ' }
    }
}

export async function createAcademicMedia(payload: {
    owner_emp_code?: string
    owner_name?: string
    domain_type: DomainType
    learning_area: string
    grade_level: string
    subject_code?: string
    subject_name?: string
    topic_title: string
    description?: string
    media_format: MediaFormatCode
    media_url: string
    storage_provider?: string
}) {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserContext(supabase)
        if (!ctx) return { success: false, error: 'ไม่พบสิทธิ์สถานศึกษา' }

        const parsed = parseSmartMediaUrl(payload.media_url)

        const { error } = await supabase
            .schema('core')
            .from('academic_media')
            .insert({
                school_id: ctx.schoolId,
                owner_emp_code: payload.owner_emp_code || ctx.empCode || null,
                owner_name: payload.owner_name?.trim() || ctx.fullName,
                domain_type: payload.domain_type,
                learning_area: payload.learning_area,
                grade_level: payload.grade_level,
                subject_code: payload.subject_code?.trim() || null,
                subject_name: payload.subject_name?.trim() || null,
                topic_title: payload.topic_title.trim(),
                description: payload.description?.trim() || null,
                media_format: payload.media_format,
                storage_provider: payload.storage_provider || parsed.provider,
                media_url: parsed.cleanUrl,
                embed_url: parsed.embedUrl
            })

        if (error) throw error
        revalidatePath('/smartschool/academic/media')
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'บันทึกทะเบียนสื่อไม่สำเร็จ' }
    }
}

export async function logMediaUsage(payload: {
    media_id: string
    used_date: string
    period_label?: string
    class_room: string
    subject_name?: string
    student_count?: number
    teaching_note?: string
}) {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserContext(supabase)
        if (!ctx) return { success: false, error: 'ไม่พบสิทธิ์สถานศึกษา' }

        const { error: logErr } = await supabase
            .schema('core')
            .from('academic_media_usage_logs')
            .insert({
                school_id: ctx.schoolId,
                media_id: payload.media_id,
                teacher_emp_code: ctx.empCode || null,
                teacher_name: ctx.fullName,
                used_date: payload.used_date,
                period_label: payload.period_label?.trim() || null,
                class_room: payload.class_room.trim(),
                subject_name: payload.subject_name?.trim() || null,
                student_count: Number(payload.student_count) || 0,
                teaching_note: payload.teaching_note?.trim() || null
            })

        if (logErr) throw logErr

        // อัปเดตจำนวนครั้งที่ใช้สื่อในตารางหลัก
        const { count } = await supabase
            .schema('core')
            .from('academic_media_usage_logs')
            .select('*', { count: 'exact', head: true })
            .eq('media_id', payload.media_id)

        await supabase
            .schema('core')
            .from('academic_media')
            .update({ usage_count: count || 1, updated_at: new Date().toISOString() })
            .eq('id', payload.media_id)
            .eq('school_id', ctx.schoolId)

        revalidatePath('/smartschool/academic/media')
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'บันทึกสถิติการใช้สื่อไม่สำเร็จ' }
    }
}