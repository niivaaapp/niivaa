'use server'

import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';

// ดึงข้อมูลการตั้งค่าเดิม (ถ้ามี)
export async function getSchoolSettings() {
    const supabase = await createClient();
    try {
        const { data: schools } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .limit(1);

        if (!schools || schools.length === 0) return null;

        const school_id = schools[0].id;
        const { data: settings } = await supabase
            .schema('core')
            .from('school_settings')
            .select('*')
            .eq('school_id', school_id)
            .maybeSingle();

        return {
            school_name: schools[0].name,
            affiliation_type: 'OBEC',
            ...settings,
        };
    } catch (error) {
        console.error("Get Settings Error:", error);
        return null;
    }
}

// บันทึกข้อมูลการตั้งค่า
export async function saveSchoolSettings(formData: FormData) {
    const supabase = await createClient();

    try {
        const affiliation_type = (formData.get('affiliation_type') as string)?.trim() || 'OBEC';
        const school_name = (formData.get('school_name') as string)?.trim();
        const school_code = (formData.get('school_code') as string)?.trim() || null;
        const director_name = (formData.get('director_name') as string)?.trim() || null;
        const official_doc_prefix = (formData.get('official_doc_prefix') as string)?.trim() || null;
        const district = (formData.get('district') as string)?.trim() || null;
        const province = (formData.get('province') as string)?.trim() || null;
        const educational_service_area = (formData.get('educational_service_area') as string)?.trim() || null;
        const current_academic_year = (formData.get('current_academic_year') as string)?.trim() || '2569';
        const current_term = (formData.get('current_term') as string)?.trim() || '1';

        if (!school_name) throw new Error("กรุณากรอกชื่อสถานศึกษา");

        // 1. เช็คว่ามีโรงเรียนในระบบหรือยัง
        const { data: schools, error: fetchError } = await supabase
            .schema('core')
            .from('schools')
            .select('id')
            .limit(1);

        if (fetchError) throw fetchError;

        let school_id = schools?.[0]?.id;

        // 2. ถ้ายังไม่มี ให้สร้างใหม่ลงตาราง core.schools
        if (!school_id) {
            const { data: newSchool, error: insertSchoolError } = await supabase
                .schema('core')
                .from('schools')
                .insert([{ name: school_name, is_active: true }])
                .select('id')
                .single();

            if (insertSchoolError) throw insertSchoolError;
            school_id = newSchool.id;
        } else {
            // ถ้ามีแล้ว อัปเดตชื่อโรงเรียนให้ตรงกัน
            const { error: updateSchoolError } = await supabase
                .schema('core')
                .from('schools')
                .update({ name: school_name })
                .eq('id', school_id);

            if (updateSchoolError) throw updateSchoolError;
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
            updated_at: new Date().toISOString(),
        };

        const { error: upsertError } = await supabase
            .schema('core')
            .from('school_settings')
            .upsert(settingsData, { onConflict: 'school_id' });

        if (upsertError) throw upsertError;

        // 🌟 ล้าง Cache ให้หน้าแดชบอร์ดและหน้าตั้งค่าดึงข้อมูลล่าสุดทันที
        revalidatePath('/smartschool');
        revalidatePath('/smartschool/settings');

        return { success: true, message: "บันทึกข้อมูลสถานศึกษาเรียบร้อยแล้ว" };

    } catch (error: any) {
        console.error("Save Settings Error:", error);
        return { success: false, message: error.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล" };
    }
}