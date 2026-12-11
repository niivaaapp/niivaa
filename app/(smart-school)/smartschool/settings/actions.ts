'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

/** หา school_id ของผู้ใช้ที่ล็อกอินอยู่เท่านั้น (ไม่ใช้ .limit(1) แบบไม่กรอง) */
async function resolveCurrentUserSchoolId(supabase: any, user: { id: string; email?: string | null }) {
    // 1) ตรวจจากโรงเรียนที่ผู้ใช้นี้เป็นเจ้าของ (owner_id)
    const { data: ownedSchool } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (ownedSchool?.id) return ownedSchool

    // 2) ตรวจจากตารางบุคลากรของโรงเรียน (กรณี Admin หรือครูที่ถูกสร้างบัญชีให้)
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    let schoolId = empByUid?.school_id || null

    if (!schoolId && user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()
        schoolId = empByEmail?.school_id || null
    }

    if (!schoolId) return null

    const { data: empSchool } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('id', schoolId)
        .maybeSingle()

    return empSchool || null
}

// ดึงข้อมูลการตั้งค่าเดิม (เฉพาะโรงเรียนของผู้ใช้นี้)
export async function getSchoolSettings() {
    const supabase = await createClient()
    try {
        const { data: authData } = await supabase.auth.getUser()
        const user = authData?.user
        if (!user) return null

        const school = await resolveCurrentUserSchoolId(supabase, user)
        if (!school?.id) return null

        const { data: settings } = await supabase
            .schema('core')
            .from('school_settings')
            .select('*')
            .eq('school_id', school.id)
            .maybeSingle()

        return {
            school_name: school.name,
            affiliation_type: 'OBEC',
            ...settings
        }
    } catch (error) {
        console.error('Get Settings Error:', error)
        return null
    }
}

// บันทึกข้อมูลการตั้งค่า (สร้างโรงเรียนใหม่หากยังไม่เคยตั้งค่า หรืออัปเดตเฉพาะโรงเรียนตนเอง)
export async function saveSchoolSettings(formData: FormData) {
    const supabase = await createClient()

    try {
        const { data: authData } = await supabase.auth.getUser()
        const user = authData?.user
        if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูลสถานศึกษา')

        const affiliation_type = (formData.get('affiliation_type') as string)?.trim() || 'OBEC'
        const school_name = (formData.get('school_name') as string)?.trim()
        const school_code = (formData.get('school_code') as string)?.trim() || null
        const director_name = (formData.get('director_name') as string)?.trim() || null
        const official_doc_prefix = (formData.get('official_doc_prefix') as string)?.trim() || null
        const district = (formData.get('district') as string)?.trim() || null
        const province = (formData.get('province') as string)?.trim() || null
        const educational_service_area = (formData.get('educational_service_area') as string)?.trim() || null
        const current_academic_year = (formData.get('current_academic_year') as string)?.trim() || '2569'
        const current_term = (formData.get('current_term') as string)?.trim() || '1'

        if (!school_name) throw new Error('กรุณากรอกชื่อสถานศึกษา')

        // 1. เช็กเฉพาะโรงเรียนของผู้ใช้งานปัจจุบัน
        const existingSchool = await resolveCurrentUserSchoolId(supabase, user)
        let school_id = existingSchool?.id

        // 2. ถ้ายังไม่มีโรงเรียนของผู้ใช้นี้ ให้สร้างแถวใหม่พร้อมผูก owner_id
        if (!school_id) {
            const { data: newSchool, error: insertSchoolError } = await supabase
                .schema('core')
                .from('schools')
                .insert([{ name: school_name, owner_id: user.id, is_active: true }])
                .select('id')
                .single()

            if (insertSchoolError) throw insertSchoolError
            school_id = newSchool.id
        } else {
            const { error: updateSchoolError } = await supabase
                .schema('core')
                .from('schools')
                .update({ name: school_name })
                .eq('id', school_id)

            if (updateSchoolError) throw updateSchoolError
        }

        // 3. บันทึก/อัปเดต ข้อมูลตั้งค่าลง core.school_settings
        const settingsData = {
            school_id,
            affiliation_type,
            school_name,
            school_code,
            director_name,
            official_doc_prefix,
            district,
            province,
            educational_service_area,
            current_academic_year,
            current_term,
            updated_at: new Date().toISOString()
        }

        const { error: upsertError } = await supabase
            .schema('core')
            .from('school_settings')
            .upsert(settingsData, { onConflict: 'school_id' })

        if (upsertError) throw upsertError

        revalidatePath('/smartschool')
        revalidatePath('/smartschool/settings')

        return { success: true, message: 'บันทึกข้อมูลสถานศึกษาเรียบร้อยแล้ว' }
    } catch (error: any) {
        console.error('Save Settings Error:', error)
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' }
    }
}