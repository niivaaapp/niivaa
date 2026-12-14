'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

export type InventoryItemCategory = 'CONSUMABLE' | 'DURABLE' | 'ASSET' | 'SERVICE'

export interface SyncItemOverride {
    item_id: string
    item_category: InventoryItemCategory
    track_material_stock: boolean       // สำหรับ CONSUMABLE: true = ลงบัญชีวัสดุ (รายการใช้บ่อย)
    material_item_id?: string | null    // จับคู่กับบัญชีวัสดุที่มีอยู่แล้ว
    create_new_material_card?: boolean  // true = สร้างการ์ดบัญชีวัสดุใหม่อัตโนมัติ (ถ้ายังไม่ซ้ำ)
    material_group?: string
    location?: string
    custodian_emp_code?: string
    useful_life_years?: number
}

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (m) {
            const y = Number(m[1])
            const mo = Number(m[2])
            return (mo >= 10 ? y + 1 : y) + 543
        }
    }
    const d = new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function extractTrailingNumber(code?: string | null): number {
    const m = String(code || '').match(/(\d+)$/)
    return m ? Number(m[1]) : 0
}

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any) {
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
            .select('*')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool || null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('*')
        .eq('id', schoolId)
        .maybeSingle()

    return school || null
}

function revalidateInventoryPaths() {
    revalidatePath('/smartschool/inventory')
    revalidatePath('/smartschool/procurement')
}

// ============================================================================
// 1. ระบบ Catalog กลาง + สะสมรายการใหม่ที่ไม่ซ้ำเข้า core.material_catalog
// ============================================================================

/**
 * ดึงรายการจาก core.material_catalog (รวมรายการกลาง school_id IS NULL + รายการสะสมของโรงเรียนนั้น)
 */
export async function getSchoolMaterialCatalog(schoolId: string) {
    const supabase = await createClient()
    const currentSchool = await resolveCurrentSchool(supabase)
    const targetSchoolId = currentSchool?.id || schoolId
    if (!targetSchoolId) return { success: false, data: [], error: 'ไม่พบข้อมูลโรงเรียน' }

    const { data, error } = await supabase
        .schema('core')
        .from('material_catalog')
        .select('*')
        .or(`school_id.is.null,school_id.eq.${targetSchoolId}`)
        .order('item_name', { ascending: true })

    if (error) return { success: false, data: [], error: error.message }
    return { success: true, data: data || [] }
}

/**
 * สะสมรายการใหม่เข้า core.material_catalog เฉพาะกรณีที่ไม่ซ้ำกับของกลางและของโรงเรียนนี้
 */
export async function accumulateCatalogItemIfNotExists(params: {
    schoolId: string
    item_name: string
    unit_name: string
    category?: string | null
    brand?: string | null
    default_price?: number
    default_category?: InventoryItemCategory
    is_frequent_stock?: boolean
}) {
    const supabase = await createClient()
    const currentSchool = await resolveCurrentSchool(supabase)
    const targetSchoolId = currentSchool?.id || params.schoolId

    const cleanName = String(params.item_name || '').trim().slice(0, 255)
    const cleanUnit = String(params.unit_name || 'ชิ้น').trim().slice(0, 50)
    if (!cleanName || !targetSchoolId) return null

    const { data: existingList } = await supabase
        .schema('core')
        .from('material_catalog')
        .select('id, school_id, item_name, unit_name')
        .or(`school_id.is.null,school_id.eq.${targetSchoolId}`)
        .ilike('item_name', escapeIlikePattern(cleanName))

    const matched = (existingList || []).find(
        (row: any) =>
            String(row.item_name || '').trim().toLowerCase() === cleanName.toLowerCase() &&
            String(row.unit_name || '').trim().toLowerCase() === cleanUnit.toLowerCase()
    )
    if (matched) return matched.id as string

    const { data: inserted } = await supabase
        .schema('core')
        .from('material_catalog')
        .insert({
            school_id: targetSchoolId,
            item_name: cleanName,
            unit_name: cleanUnit,
            category: params.category ? String(params.category).trim().slice(0, 100) : null,
            brand: params.brand ? String(params.brand).trim().slice(0, 100) : null,
            default_price: round2(params.default_price || 0),
            default_category: params.default_category || 'CONSUMABLE',
            is_frequent_stock: Boolean(params.is_frequent_stock)
        })
        .select('id')
        .single()

    return (inserted?.id as string) || null
}

// ============================================================================
// 2. คำนวณยอดคงเหลือบัญชีวัสดุ (balance_qty) เรียงตามวันเวลาใหม่ทั้งหมด
// ============================================================================

export async function recalculateMaterialBalance(supabase: any, materialItemId: string) {
    const { data: logs, error } = await supabase
        .schema('core')
        .from('material_stock_logs')
        .select('id, movement_type, qty_in, qty_out, balance_qty')
        .eq('material_item_id', materialItemId)
        .order('movement_date', { ascending: true })
        .order('movement_type', { ascending: true }) // 'IN' มาก่อน 'OUT' ในวันเดียวกัน
        .order('created_at', { ascending: true })

    if (error) throw error

    let running = 0
    for (const row of logs || []) {
        running = round2(running + round2(row.qty_in) - round2(row.qty_out))
        if (round2(row.balance_qty) !== running) {
            await supabase
                .schema('core')
                .from('material_stock_logs')
                .update({ balance_qty: running })
                .eq('id', row.id)
        }
    }

    await supabase
        .schema('core')
        .from('material_items')
        .update({ current_balance: running, updated_at: new Date().toISOString() })
        .eq('id', materialItemId)

    return running
}

// ============================================================================
// 3. ซิงก์ผลการตรวจรับพัสดุ -> ทะเบียนทรัพย์สิน (ครุภัณฑ์/วัสดุคงทน) & บัญชีวัสดุ
// ============================================================================

export async function syncProcurementToInventory(params: {
    requestId: string
    procurementId: string
    issueConsumableOutImmediately: boolean
    overrides?: SyncItemOverride[]
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const [procRes, execRes, itemsRes, reqRes] = await Promise.all([
            supabase
                .schema('core')
                .from('procurements')
                .select('*')
                .eq('id', params.procurementId)
                .eq('school_id', currentSchool.id)
                .single(),
            supabase
                .schema('core')
                .from('procurement_executions')
                .select('*')
                .eq('procurement_id', params.procurementId)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('request_expense_items')
                .select('*')
                .eq('request_id', params.requestId)
                .eq('expense_type', 'MATERIAL')
                .order('seq_no', { ascending: true }),
            supabase
                .schema('core')
                .from('activity_requests')
                .select('activity_id')
                .eq('id', params.requestId)
                .eq('school_id', currentSchool.id)
                .single()
        ])

        if (procRes.error || !procRes.data) return { success: false, error: 'ไม่พบข้อมูลการจัดซื้อจัดจ้าง' }
        if (!execRes.data) return { success: false, error: 'กรุณาบันทึกข้อมูลการตรวจรับพัสดุ (หน้าดำเนินการ 6 เอกสาร) ก่อน' }

        const proc = procRes.data
        const exec = execRes.data
        const schoolId: string = currentSchool.id
        const acquiredDate: string = exec.inspection_date || exec.delivery_date || new Date().toISOString().split('T')[0]
        const fiscalYear = getThaiFiscalYear(acquiredDate)

        const [actRes, vendorRes, empRes, existingAssetsRes, existingMatsRes] = await Promise.all([
            reqRes.data?.activity_id
                ? supabase
                      .schema('core')
                      .from('activities')
                      .select('fund_type')
                      .eq('id', reqRes.data.activity_id)
                      .eq('school_id', schoolId)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            exec.vendor_id
                ? supabase.schema('core').from('vendors').select('vendor_name').eq('id', exec.vendor_id).maybeSingle()
                : Promise.resolve({ data: null }),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name')
                .eq('school_id', schoolId),
            supabase
                .schema('core')
                .from('fixed_assets')
                .select('asset_class, asset_code')
                .eq('school_id', schoolId)
                .eq('fiscal_year', fiscalYear),
            supabase
                .schema('core')
                .from('material_items')
                .select('id, catalog_id, material_code, material_name, unit')
                .eq('school_id', schoolId)
        ])

        const fundType = actRes.data?.fund_type || 'เงินอุดหนุนรายหัว'
        const vendorName = vendorRes.data?.vendor_name || '-'
        const empMap = new Map<string, string>()
        ;(empRes.data || []).forEach((e: any) => {
            empMap.set(e.emp_code, `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim())
        })

        const overrideMap = new Map<string, SyncItemOverride>()
        ;(params.overrides || []).forEach(o => overrideMap.set(o.item_id, o))

        let maxAssetSeq = 0
        let maxDurableSeq = 0
        ;(existingAssetsRes.data || []).forEach((a: any) => {
            const n = extractTrailingNumber(a.asset_code)
            if (a.asset_class === 'DURABLE') maxDurableSeq = Math.max(maxDurableSeq, n)
            else maxAssetSeq = Math.max(maxAssetSeq, n)
        })

        const schoolMatList: any[] = existingMatsRes.data || []
        let maxMatSeq = 0
        schoolMatList.forEach(mRow => {
            maxMatSeq = Math.max(maxMatSeq, extractTrailingNumber(mRow.material_code))
        })

        let assetsCreated = 0
        let durablesCreated = 0
        let stockInCount = 0
        let stockOutCount = 0
        const touchedMaterialIds = new Set<string>()

        for (const item of itemsRes.data || []) {
            const ov = overrideMap.get(item.id)
            const category = (ov?.item_category || item.item_category || 'CONSUMABLE') as InventoryItemCategory
            let materialItemId = ov?.material_item_id !== undefined ? ov.material_item_id : item.material_item_id

            // ตรวจสอบว่า materialItemId ที่เลือกอยู่ในโรงเรียนนี้จริง
            if (materialItemId && !schoolMatList.some(m => m.id === materialItemId)) {
                materialItemId = null
            }

            // สะสมรายการใหม่ที่ไม่ซ้ำเข้า core.material_catalog และผูก catalog_id
            let catalogId: string | null = item.catalog_id || null
            if (!catalogId) {
                catalogId = await accumulateCatalogItemIfNotExists({
                    schoolId,
                    item_name: item.item_name,
                    unit_name: item.unit_a || 'ชิ้น',
                    brand: item.brand || null,
                    default_price: Number(item.unit_price || 0),
                    default_category: category,
                    is_frequent_stock:
                        category === 'CONSUMABLE' && Boolean(ov?.track_material_stock || ov?.create_new_material_card)
                })
            }

            // อัปเดตประเภทและจุดเชื่อมกลับลง core.request_expense_items
            await supabase
                .schema('core')
                .from('request_expense_items')
                .update({
                    procurement_id: proc.id,
                    item_category: category,
                    catalog_id: catalogId,
                    material_item_id: materialItemId || null
                })
                .eq('id', item.id)

            if (category === 'SERVICE') continue

            // --- กรณี 1: ครุภัณฑ์ (ASSET) หรือ วัสดุคงทนถาวร (DURABLE) ---
            if (category === 'ASSET' || category === 'DURABLE') {
                const qtyCount = Math.max(1, Math.round(Number(item.qty_a) || 1))
                const unitPrice = round2(item.unit_price || Number(item.total_price || 0) / qtyCount)

                const { data: existingUnits } = await supabase
                    .schema('core')
                    .from('fixed_assets')
                    .select('item_unit_index')
                    .eq('school_id', schoolId)
                    .eq('source_item_id', item.id)

                const existingIdxSet = new Set((existingUnits || []).map((u: any) => Number(u.item_unit_index)))
                const custodianCode = ov?.custodian_emp_code || exec.requester_emp_code || null
                const custodianName = custodianCode ? empMap.get(custodianCode) || null : null

                const rowsToInsert: any[] = []
                for (let uIdx = 1; uIdx <= qtyCount; uIdx++) {
                    if (existingIdxSet.has(uIdx)) continue

                    let assetCode = ''
                    if (category === 'DURABLE') {
                        maxDurableSeq++
                        assetCode = `ท-${fiscalYear}-${String(maxDurableSeq).padStart(4, '0')}`
                    } else {
                        maxAssetSeq++
                        assetCode = `ค-${fiscalYear}-${String(maxAssetSeq).padStart(4, '0')}`
                    }

                    rowsToInsert.push({
                        school_id: schoolId,
                        fiscal_year: fiscalYear,
                        catalog_id: catalogId,
                        asset_class: category,
                        asset_code: assetCode,
                        asset_name: item.item_name,
                        brand_model: item.brand || null,
                        unit: item.unit_a || 'เครื่อง',
                        acquired_date: acquiredDate,
                        unit_price: unitPrice,
                        useful_life_years: ov?.useful_life_years || (category === 'ASSET' ? 5 : 3),
                        fund_type: fundType,
                        vendor_name: vendorName,
                        doc_ref_no: exec.inspection_no || exec.po_no || null,
                        location: ov?.location || null,
                        custodian_emp_code: custodianCode,
                        custodian_name: custodianName,
                        status: 'IN_USE',
                        procurement_id: proc.id,
                        source_item_id: item.id,
                        item_unit_index: uIdx
                    })
                }

                if (rowsToInsert.length > 0) {
                    const { error: assetErr } = await supabase.schema('core').from('fixed_assets').insert(rowsToInsert)
                    if (assetErr) throw assetErr
                    if (category === 'DURABLE') durablesCreated += rowsToInsert.length
                    else assetsCreated += rowsToInsert.length
                }
                continue
            }

            // --- กรณี 2: วัสดุสิ้นเปลือง (CONSUMABLE) -> ลงบัญชีวัสดุเฉพาะรายการที่ใช้บ่อย ---
            const shouldTrackStock = ov ? ov.track_material_stock : Boolean(materialItemId)
            if (!shouldTrackStock) continue

            if (!materialItemId && ov?.create_new_material_card) {
                const cleanItemName = String(item.item_name || '').trim().toLowerCase()
                const cleanUnit = String(item.unit_a || 'ชิ้น').trim().toLowerCase()
                const existingCard = schoolMatList.find(
                    mRow =>
                        (catalogId && mRow.catalog_id === catalogId) ||
                        (String(mRow.material_name || '').trim().toLowerCase() === cleanItemName &&
                            String(mRow.unit || '').trim().toLowerCase() === cleanUnit)
                )

                if (existingCard) {
                    materialItemId = existingCard.id
                } else {
                    maxMatSeq++
                    const matCode = `ว-${String(maxMatSeq).padStart(4, '0')}`
                    const { data: newMat, error: matErr } = await supabase
                        .schema('core')
                        .from('material_items')
                        .insert({
                            school_id: schoolId,
                            catalog_id: catalogId,
                            material_code: matCode,
                            material_name: String(item.item_name || '').trim(),
                            unit: String(item.unit_a || 'ชิ้น').trim(),
                            category_group: ov.material_group || 'วัสดุสำนักงาน'
                        })
                        .select('*')
                        .single()
                    if (matErr) throw matErr
                    materialItemId = newMat.id
                    schoolMatList.push(newMat)
                }

                await supabase
                    .schema('core')
                    .from('request_expense_items')
                    .update({ material_item_id: materialItemId })
                    .eq('id', item.id)
            }

            if (!materialItemId) continue

            const qtyVal = round2(item.qty_a || 1)
            const unitPriceVal = round2(item.unit_price)
            const totalPriceVal = round2(item.total_price || qtyVal * unitPriceVal)

            // 2.1 บันทึก "รับเข้า (IN)" ตามใบตรวจรับพัสดุ (ป้องกันซ้ำ)
            const { data: existingIn } = await supabase
                .schema('core')
                .from('material_stock_logs')
                .select('id')
                .eq('school_id', schoolId)
                .eq('source_item_id', item.id)
                .eq('movement_type', 'IN')
                .limit(1)
                .maybeSingle()

            if (!existingIn) {
                const { error: inErr } = await supabase.schema('core').from('material_stock_logs').insert({
                    school_id: schoolId,
                    fiscal_year: fiscalYear,
                    material_item_id: materialItemId,
                    movement_date: acquiredDate,
                    movement_type: 'IN',
                    doc_no: exec.inspection_no || exec.po_no || null,
                    counterparty: `รับจาก ${vendorName}`,
                    qty_in: qtyVal,
                    qty_out: 0,
                    unit_price: unitPriceVal,
                    total_price: totalPriceVal,
                    procurement_id: proc.id,
                    source_item_id: item.id
                })
                if (inErr) throw inErr
                stockInCount++
                touchedMaterialIds.add(materialItemId)
            }

            // 2.2 หากมีใบเบิกพัสดุ (บ ...) และเลือกเบิกจ่ายใช้งานทันที -> ลง "จ่ายออก (OUT)" คู่กัน
            if (params.issueConsumableOutImmediately && exec.requisition_no) {
                const { data: existingOut } = await supabase
                    .schema('core')
                    .from('material_stock_logs')
                    .select('id')
                    .eq('school_id', schoolId)
                    .eq('source_item_id', item.id)
                    .eq('movement_type', 'OUT')
                    .limit(1)
                    .maybeSingle()

                if (!existingOut) {
                    const reqEmpCode = exec.requester_emp_code || null
                    const reqEmpName = reqEmpCode ? empMap.get(reqEmpCode) || 'ผู้ขอเบิก' : 'ผู้ขอเบิกตามโครงการ'
                    const { error: outErr } = await supabase.schema('core').from('material_stock_logs').insert({
                        school_id: schoolId,
                        fiscal_year: fiscalYear,
                        material_item_id: materialItemId,
                        movement_date: exec.requisition_date || acquiredDate,
                        movement_type: 'OUT',
                        doc_no: exec.requisition_no,
                        counterparty: `จ่ายให้ ${reqEmpName}`,
                        qty_in: 0,
                        qty_out: qtyVal,
                        unit_price: unitPriceVal,
                        total_price: totalPriceVal,
                        procurement_id: proc.id,
                        source_item_id: item.id,
                        requester_emp_code: reqEmpCode
                    })
                    if (outErr) throw outErr
                    stockOutCount++
                    touchedMaterialIds.add(materialItemId)
                }
            }
        }

        for (const matId of touchedMaterialIds) {
            await recalculateMaterialBalance(supabase, matId)
        }

        revalidateInventoryPaths()
        return {
            success: true,
            assetsCreated,
            durablesCreated,
            stockInCount,
            stockOutCount
        }
    } catch (error: any) {
        console.error('syncProcurementToInventory Error:', error)
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. โหลดข้อมูลหน้าควบคุมพัสดุ (บัญชีวัสดุ + ทะเบียนทรัพย์สิน)
// ============================================================================

export async function getInventoryDashboard() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [matItemsRes, stockLogsRes, assetsRes, empRes, settingsRes, catalogRes] = await Promise.all([
            supabase
                .schema('core')
                .from('material_items')
                .select('*')
                .eq('school_id', school.id)
                .order('material_code', { ascending: true }),
            supabase
                .schema('core')
                .from('material_stock_logs')
                .select('*')
                .eq('school_id', school.id)
                .order('movement_date', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(500),
            supabase
                .schema('core')
                .from('fixed_assets')
                .select('*')
                .eq('school_id', school.id)
                .order('acquired_date', { ascending: false })
                .order('asset_code', { ascending: true }),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name, position_title')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('material_catalog')
                .select('*')
                .or(`school_id.is.null,school_id.eq.${school.id}`)
                .order('item_name', { ascending: true })
        ])

        if (matItemsRes.error) throw matItemsRes.error
        if (stockLogsRes.error) throw stockLogsRes.error
        if (assetsRes.error) throw assetsRes.error

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || ''
                },
                materialItems: matItemsRes.data || [],
                stockLogs: stockLogsRes.data || [],
                fixedAssets: assetsRes.data || [],
                employees: empRes.data || [],
                catalogItems: catalogRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. จัดการบัญชีวัสดุ (เพิ่มการ์ดวัสดุ / รับ-เบิกเพิ่มเติม / ลบรายการ)
// ============================================================================

export async function saveMaterialItem(input: {
    id?: string
    schoolId: string
    catalog_id?: string | null
    material_code?: string
    material_name: string
    unit: string
    category_group?: string
    min_stock?: number
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || input.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        if (!input.material_name?.trim()) return { success: false, error: 'กรุณาระบุชื่อวัสดุ' }

        let code = input.material_code?.trim() || ''

        if (input.id) {
            // กรณีแก้ไข: คงรหัสเดิมไว้หากไม่ได้ระบุรหัสใหม่
            const { data: existingItem, error: exErr } = await supabase
                .schema('core')
                .from('material_items')
                .select('material_code')
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .single()

            if (exErr || !existingItem) {
                return { success: false, error: 'ไม่พบรายการวัสดุที่ต้องการแก้ไข' }
            }
            if (!code) code = existingItem.material_code
        } else if (!code) {
            const { data: existingCodes } = await supabase
                .schema('core')
                .from('material_items')
                .select('material_code')
                .eq('school_id', targetSchoolId)
            const maxSeq = (existingCodes || []).reduce(
                (mx: number, r: any) => Math.max(mx, extractTrailingNumber(r.material_code)),
                0
            )
            code = `ว-${String(maxSeq + 1).padStart(4, '0')}`
        }

        // ตรวจสอบรหัสวัสดุซ้ำภายในโรงเรียนเดียวกัน
        if (code) {
            let dupQuery = supabase
                .schema('core')
                .from('material_items')
                .select('id')
                .eq('school_id', targetSchoolId)
                .eq('material_code', code)

            if (input.id) dupQuery = dupQuery.neq('id', input.id)

            const { data: dupCode } = await dupQuery.limit(1).maybeSingle()
            if (dupCode) {
                return { success: false, error: `รหัสวัสดุ "${code}" มีอยู่ในบัญชีวัสดุแล้ว กรุณาใช้รหัสอื่น` }
            }
        }

        let catalogId = input.catalog_id || null
        if (!catalogId) {
            catalogId = await accumulateCatalogItemIfNotExists({
                schoolId: targetSchoolId,
                item_name: input.material_name,
                unit_name: input.unit,
                category: input.category_group || null,
                default_category: 'CONSUMABLE',
                is_frequent_stock: true
            })
        }

        const payload = {
            school_id: targetSchoolId,
            catalog_id: catalogId,
            material_code: code,
            material_name: input.material_name.trim(),
            unit: input.unit.trim() || 'ชิ้น',
            category_group: input.category_group?.trim() || 'วัสดุสำนักงาน',
            min_stock: Math.max(0, Number(input.min_stock) || 0),
            updated_at: new Date().toISOString()
        }

        if (input.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('material_items')
                .update(payload)
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .select('*')
                .single()
            if (error) throw error
            revalidateInventoryPaths()
            return { success: true, item: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('material_items')
                .insert(payload)
                .select('*')
                .single()
            if (error) throw error
            revalidateInventoryPaths()
            return { success: true, item: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function addMaterialStockMovement(input: {
    schoolId: string
    material_item_id: string
    movement_date: string
    movement_type: 'IN' | 'OUT'
    doc_no?: string
    counterparty: string
    qty: number
    unit_price?: number
    note?: string
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || input.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const qty = round2(input.qty)
        if (qty <= 0) return { success: false, error: 'จำนวนต้องมากกว่า 0' }

        // ตรวจสอบการ์ดวัสดุและยอดคงเหลือปัจจุบัน
        const { data: matItem, error: matErr } = await supabase
            .schema('core')
            .from('material_items')
            .select('id, material_name, unit, current_balance')
            .eq('id', input.material_item_id)
            .eq('school_id', targetSchoolId)
            .maybeSingle()

        if (matErr) throw matErr
        if (!matItem) return { success: false, error: 'ไม่พบรายการวัสดุในบัญชีของสถานศึกษา' }

        if (input.movement_type === 'OUT') {
            const available = round2(matItem.current_balance)
            if (qty > available + 0.0001) {
                return {
                    success: false,
                    error: `ยอดวัสดุ "${matItem.material_name}" คงเหลือ ${available} ${matItem.unit} ไม่เพียงพอสำหรับการเบิกจ่าย ${qty} ${matItem.unit}`
                }
            }
        }

        const unitPrice = round2(input.unit_price || 0)
        const { error } = await supabase.schema('core').from('material_stock_logs').insert({
            school_id: targetSchoolId,
            fiscal_year: getThaiFiscalYear(input.movement_date),
            material_item_id: input.material_item_id,
            movement_date: input.movement_date,
            movement_type: input.movement_type,
            doc_no: input.doc_no?.trim() || null,
            counterparty: input.counterparty.trim() || (input.movement_type === 'IN' ? 'รับเข้าคลัง' : 'เบิกใช้งาน'),
            qty_in: input.movement_type === 'IN' ? qty : 0,
            qty_out: input.movement_type === 'OUT' ? qty : 0,
            unit_price: unitPrice,
            total_price: round2(qty * unitPrice),
            note: input.note?.trim() || null
        })
        if (error) throw error

        const newBalance = await recalculateMaterialBalance(supabase, input.material_item_id)
        revalidateInventoryPaths()
        return { success: true, newBalance }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteMaterialStockLog(logId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: log, error: fetchErr } = await supabase
            .schema('core')
            .from('material_stock_logs')
            .select('id, material_item_id')
            .eq('id', logId)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (fetchErr) throw fetchErr
        if (!log) return { success: false, error: 'ไม่พบรายการเคลื่อนไหววัสดุที่ต้องการลบ' }

        const { error } = await supabase
            .schema('core')
            .from('material_stock_logs')
            .delete()
            .eq('id', logId)
            .eq('school_id', currentSchool.id)
        if (error) throw error

        if (log.material_item_id) {
            await recalculateMaterialBalance(supabase, log.material_item_id)
        }

        revalidateInventoryPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 6. จัดการทะเบียนทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทนถาวร)
// ============================================================================

export async function saveFixedAsset(input: {
    id?: string
    schoolId: string
    catalog_id?: string | null
    asset_class: 'ASSET' | 'DURABLE'
    asset_type_code?: string
    asset_code?: string
    asset_name: string
    brand_model?: string
    serial_no?: string
    unit?: string
    acquired_date: string
    unit_price: number
    useful_life_years?: number
    fund_type?: string
    vendor_name?: string
    doc_ref_no?: string
    location?: string
    custodian_emp_code?: string
    custodian_name?: string
    status?: 'IN_USE' | 'DAMAGED' | 'PENDING_DISPOSAL' | 'DISPOSED'
    disposal_date?: string | null
    disposal_note?: string | null
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || input.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        if (!input.asset_name?.trim()) return { success: false, error: 'กรุณาระบุชื่อครุภัณฑ์/วัสดุคงทน' }

        const fy = getThaiFiscalYear(input.acquired_date)
        let code = input.asset_code?.trim() || ''

        if (input.id) {
            // กรณีแก้ไข: คงรหัสเดิมไว้หากไม่ได้ระบุรหัสใหม่
            const { data: existingAsset, error: exErr } = await supabase
                .schema('core')
                .from('fixed_assets')
                .select('asset_code')
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .single()

            if (exErr || !existingAsset) {
                return { success: false, error: 'ไม่พบรายการครุภัณฑ์/วัสดุคงทนที่ต้องการแก้ไข' }
            }
            if (!code) code = existingAsset.asset_code
        } else if (!code) {
            const { data: existingCodes } = await supabase
                .schema('core')
                .from('fixed_assets')
                .select('asset_code')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fy)
                .eq('asset_class', input.asset_class)
            const maxSeq = (existingCodes || []).reduce(
                (mx: number, r: any) => Math.max(mx, extractTrailingNumber(r.asset_code)),
                0
            )
            const prefix = input.asset_class === 'DURABLE' ? 'ท' : 'ค'
            code = `${prefix}-${fy}-${String(maxSeq + 1).padStart(4, '0')}`
        }

        // ตรวจสอบรหัสทรัพย์สินซ้ำภายในโรงเรียนเดียวกัน
        if (code) {
            let dupQuery = supabase
                .schema('core')
                .from('fixed_assets')
                .select('id')
                .eq('school_id', targetSchoolId)
                .eq('asset_code', code)

            if (input.id) dupQuery = dupQuery.neq('id', input.id)

            const { data: dupCode } = await dupQuery.limit(1).maybeSingle()
            if (dupCode) {
                return { success: false, error: `รหัสทะเบียน "${code}" มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่น` }
            }
        }

        let catalogId = input.catalog_id || null
        if (!catalogId) {
            catalogId = await accumulateCatalogItemIfNotExists({
                schoolId: targetSchoolId,
                item_name: input.asset_name,
                unit_name: input.unit || 'เครื่อง',
                category: input.asset_type_code || null,
                brand: input.brand_model || null,
                default_price: input.unit_price,
                default_category: input.asset_class,
                is_frequent_stock: false
            })
        }

        const payload = {
            school_id: targetSchoolId,
            fiscal_year: fy,
            catalog_id: catalogId,
            asset_class: input.asset_class,
            asset_type_code: input.asset_type_code?.trim() || null,
            asset_code: code,
            asset_name: input.asset_name.trim(),
            brand_model: input.brand_model?.trim() || null,
            serial_no: input.serial_no?.trim() || null,
            unit: input.unit?.trim() || 'เครื่อง',
            acquired_date: input.acquired_date,
            unit_price: round2(input.unit_price),
            useful_life_years: Number(input.useful_life_years) || (input.asset_class === 'ASSET' ? 5 : 3),
            fund_type: input.fund_type?.trim() || null,
            vendor_name: input.vendor_name?.trim() || null,
            doc_ref_no: input.doc_ref_no?.trim() || null,
            location: input.location?.trim() || null,
            custodian_emp_code: input.custodian_emp_code || null,
            custodian_name: input.custodian_name?.trim() || null,
            status: input.status || 'IN_USE',
            disposal_date: input.disposal_date || null,
            disposal_note: input.disposal_note?.trim() || null,
            updated_at: new Date().toISOString()
        }

        if (input.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('fixed_assets')
                .update(payload)
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .select('*')
                .single()
            if (error) throw error
            revalidateInventoryPaths()
            return { success: true, asset: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('fixed_assets')
                .insert(payload)
                .select('*')
                .single()
            if (error) throw error
            revalidateInventoryPaths()
            return { success: true, asset: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteFixedAsset(assetId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { error } = await supabase
            .schema('core')
            .from('fixed_assets')
            .delete()
            .eq('id', assetId)
            .eq('school_id', currentSchool.id)
        if (error) throw error

        revalidateInventoryPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}