'use server'

import { createClient } from '@/utils/supabase/server'

export async function getWor119SetupData(requestId: string) {
    const supabase = await createClient()
    try {
        const { data: req, error: reqError } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('id', requestId)
            .single()
        if (reqError) throw reqError

        const [
            activityRes,
            schoolRes,
            materialsRes,
            procRes,
            vendorsRes,
            employeesRes,
            deptsRes
        ] = await Promise.all([
            supabase.schema('core').from('activities').select('*').eq('id', req.activity_id).single(),
            supabase.schema('core').from('schools').select('*').eq('id', req.school_id).single(),
            supabase.schema('core').from('request_expense_items').select('*').eq('request_id', requestId).order('seq_no', { ascending: true }),
            supabase.schema('core').from('procurements').select('*').eq('request_id', requestId).limit(1),
            supabase.schema('core').from('vendors').select('*').eq('school_id', req.school_id).order('vendor_name', { ascending: true }),
            supabase.schema('core').from('employees').select('*').eq('school_id', req.school_id).order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', req.school_id)
        ])

        const activity = activityRes.data || null

        // ดึงข้อมูลโครงการ (เพื่อเอา project_code)
        let project: any = null
        if (activity?.project_id) {
            const { data: projData } = await supabase
                .schema('core')
                .from('projects')
                .select('*')
                .eq('id', activity.project_id)
                .maybeSingle()
            project = projData
        }

        // ถ้าดึง vendors ด้วย school_id แล้วได้ 0 แถว ให้ลองดึงทั้งหมดเผื่อข้อมูลทดสอบ school_id ต่างกัน
        let vendors = vendorsRes.data || []
        if (vendors.length === 0) {
            const { data: allVendors } = await supabase
                .schema('core')
                .from('vendors')
                .select('*')
                .order('vendor_name', { ascending: true })
            if (allVendors && allVendors.length > 0) vendors = allVendors
        }

       // แยกรายการจาก request_expense_items เป็น 2 กลุ่มที่เข้าเกณฑ์ ว 119
        const allReqItems = materialsRes.data || []

        // 1) รายการพัสดุ (MATERIAL)
        const materials = allReqItems.filter((it: any) =>
            (it.expense_type || '').toUpperCase() === 'MATERIAL'
        )

        // 2) รายการค่าใช้จ่ายอื่นที่จัดซื้อจัดจ้างตามระเบียบพัสดุ (งานจ้างเหมา CONTRACT + ค่าอาหาร/อาหารว่าง FOOD)
        const generalProcureItems = allReqItems.filter((it: any) => {
            if ((it.expense_type || '').toUpperCase() === 'MATERIAL') return false
            const cat = (it.expense_category || '').toUpperCase()
            const name = (it.item_name || '')
            if (cat === 'CONTRACT' || cat === 'FOOD') return true
            return /จ้างเหมา|ค่าจ้าง|ค่าเช่า|อาหารว่าง|ค่าอาหาร|ไวนิล|เครื่องเสียง|จัดสถานที่|ตัดหญ้า|แต่งหน้า/.test(name)
        })
        const allDepts = deptsRes.data || []
        const deptInfo = allDepts.find((d: any) =>
            String(d.subdepartment_id) === String(activity?.subdepartment_id) ||
            String(d.id) === String(req.department_id)
        ) || null

        // === คำนวณเลขที่บันทึกข้อความอัตโนมัติของงานย่อย "งานพัสดุ" ===
        const now = new Date()
        const fiscalYear = (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
        const supplyDept = allDepts.find((d: any) =>
            (d.subdepartment_name || d.department_name || '').includes('พัสดุ')
        )
        const supplyDeptId = supplyDept ? String(supplyDept.subdepartment_id || supplyDept.id) : 'SUPPLY'
        const supplyPrefix = supplyDept?.doc_prefix || supplyDept?.code || 'พด.'

        const { data: lastLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('running_no, doc_prefix')
            .eq('school_id', req.school_id)
            .eq('department_id', supplyDeptId)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextRunningNo = (lastLog?.running_no || 0) + 1
        const activePrefix = lastLog?.doc_prefix || supplyPrefix
        const autoDocNo = `${activePrefix} ${String(nextRunningNo).padStart(3, '0')}/${fiscalYear}`

        // === ดึงคลังพัสดุกลาง (สำรอง) ===
        let catalogMaterials: any[] = []
        const coreCatalogRes = await supabase.schema('core').from('material_catalog').select('*').range(0, 999)
        if (!coreCatalogRes.error && coreCatalogRes.data) {
            catalogMaterials = coreCatalogRes.data
        } else {
            const publicCatalogRes = await supabase.from('material_catalog').select('*').range(0, 999)
            if (!publicCatalogRes.error && publicCatalogRes.data) {
                catalogMaterials = publicCatalogRes.data
            }
        }

        const procurement = procRes.data?.[0] || null
        let receipts: any[] = []

        if (procurement) {
            const { data: recData } = await supabase
                .schema('core')
                .from('wor119_receipts')
                .select('*')
                .eq('procurement_id', procurement.id)
                .order('seq_no', { ascending: true })
            receipts = recData || []
        }

        return {
            success: true,
            data: {
                req,
                activity,
                project,
                school: schoolRes.data,
                deptInfo,
                departments: allDepts,
                materials,
                generalProcureItems,
                catalogMaterials,
                procurement,
                vendors,
                employees: employeesRes.data || [],
                receipts,
                autoDocInfo: {
                    department_id: supplyDeptId,
                    fiscal_year: fiscalYear,
                    doc_prefix: activePrefix,
                    running_no: nextRunningNo,
                    full_doc_no: autoDocNo
                }
            }
        }
    } catch (error: any) {
        console.error('getWor119SetupData Error:', error)
        return { success: false, error: error.message }
    }
}

export async function saveWor119Receipts(payload: {
    schoolId: string
    requestId: string
    procurementId?: string | null
    activityName?: string
    autoDocInfo?: {
        department_id: string
        fiscal_year: number
        doc_prefix: string
        running_no: number
        full_doc_no: string
    }
    procHeader: {
        report_no: string
        report_date: string
        delivery_due_date: string
        reason: string
        officer_emp_code: string
        head_officer_emp_code: string
    }
    receipts: any[]
}) {
    const supabase = await createClient()
    try {
        const { schoolId, requestId, procHeader, receipts, autoDocInfo, activityName } = payload
        let procurementId = payload.procurementId
        const grandTotal = receipts.reduce((sum, r) => sum + Number(r.total_amount || 0), 0)

        if (grandTotal > 10000) {
            return { success: false, error: 'วงเงินรวมเกิน 10,000 บาท ไม่สามารถบันทึกตามแนวทาง ว 119 ได้' }
        }

        const isNewProc = !procurementId

        if (!procurementId) {
            const { data: newProc, error: procInsErr } = await supabase
                .schema('core')
                .from('procurements')
                .insert({
                    school_id: schoolId,
                    request_id: requestId,
                    is_wor_119: true,
                    procurement_type: 'BUY',
                    procurement_method: 'SPECIFIC',
                    report_no: procHeader.report_no || '',
                    report_date: procHeader.report_date || null,
                    delivery_due_date: procHeader.delivery_due_date || null,
                    reason: procHeader.reason || '',
                    officer_emp_code: procHeader.officer_emp_code || null,
                    head_officer_emp_code: procHeader.head_officer_emp_code || null,
                    total_budget: grandTotal,
                    updated_at: new Date().toISOString()
                })
                .select('id')
                .single()

            if (procInsErr) throw procInsErr
            procurementId = newProc.id
        } else {
            const { error: procUpdErr } = await supabase
                .schema('core')
                .from('procurements')
                .update({
                    is_wor_119: true,
                    report_no: procHeader.report_no || '',
                    report_date: procHeader.report_date || null,
                    delivery_due_date: procHeader.delivery_due_date || null,
                    reason: procHeader.reason || '',
                    officer_emp_code: procHeader.officer_emp_code || null,
                    head_officer_emp_code: procHeader.head_officer_emp_code || null,
                    total_budget: grandTotal,
                    updated_at: new Date().toISOString()
                })
                .eq('id', procurementId)

            if (procUpdErr) throw procUpdErr
        }

        if (isNewProc && autoDocInfo && procHeader.report_no === autoDocInfo.full_doc_no) {
            await supabase
                .schema('core')
                .from('department_doc_logs')
                .insert({
                    school_id: schoolId,
                    department_id: autoDocInfo.department_id,
                    fiscal_year: autoDocInfo.fiscal_year,
                    doc_prefix: autoDocInfo.doc_prefix,
                    running_no: autoDocInfo.running_no,
                    full_doc_no: autoDocInfo.full_doc_no,
                    doc_date: procHeader.report_date || new Date().toISOString().split('T')[0],
                    subject: `ขอความเห็นชอบการจัดซื้อจัดจ้างพัสดุ (ว 119) กิจกรรม${activityName || ''}`
                })
        }

        const { error: delError } = await supabase
            .schema('core')
            .from('wor119_receipts')
            .delete()
            .eq('procurement_id', procurementId)
        if (delError) throw delError

        if (receipts.length > 0) {
            const rowsToInsert = receipts.map((r, idx) => ({
                school_id: schoolId,
                procurement_id: procurementId,
                seq_no: idx + 1,
                expense_category: r.expense_category || 'BUY',
                title_label: r.title_label || (r.expense_category === 'HIRE' ? 'ค่าจ้าง' : 'ค่าวัสดุ'),
                vendor_id: r.vendor_id || null,
                vendor_name: r.vendor_name || '',
                vendor_address: r.vendor_address || '',
                receipt_book_no: r.receipt_book_no || '',
                receipt_no: r.receipt_no || '',
                receipt_date: r.receipt_date || null,
                items: r.items || [],
                total_amount: Number(r.total_amount) || 0,
                updated_at: new Date().toISOString()
            }))

            const { error: insError } = await supabase
                .schema('core')
                .from('wor119_receipts')
                .insert(rowsToInsert)
            if (insError) throw insError
        }

        return { success: true, procurementId }
    } catch (error: any) {
        console.error('saveWor119Receipts Error:', error)
        return { success: false, error: error.message }
    }
}