'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Layers, CheckCircle2, ArrowRight, PackageCheck } from 'lucide-react'
import {
    getInventoryDashboard,
    syncProcurementToInventory,
    type InventoryItemCategory,
    type SyncItemOverride
} from './actions'

interface InventorySyncPanelProps {
    requestId: string
    procurementId: string
    materials: any[]
    employees: any[]
    hasInspection: boolean
    requisitionNo?: string | null
    defaultRequesterEmpCode?: string | null
    onSynced?: () => void
}

export default function InventorySyncPanel({
    requestId,
    procurementId,
    materials,
    employees,
    hasInspection,
    requisitionNo,
    defaultRequesterEmpCode,
    onSynced
}: InventorySyncPanelProps) {
    const [materialCards, setMaterialCards] = useState<any[]>([])
    const [rows, setRows] = useState<Record<string, SyncItemOverride>>({})
    const [issueOutImmediately, setIssueOutImmediately] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)
    const [lastResult, setLastResult] = useState<string | null>(null)

    useEffect(() => {
        getInventoryDashboard().then(res => {
            if (res.success && res.data?.materialItems) {
                setMaterialCards(res.data.materialItems)
            }
        })
    }, [])

    useEffect(() => {
        const init: Record<string, SyncItemOverride> = {}
        ;(materials || []).forEach((m: any) => {
            const cat = (m.item_category || 'CONSUMABLE') as InventoryItemCategory
            init[m.id] = {
                item_id: m.id,
                item_category: cat,
                track_material_stock: Boolean(m.material_item_id),
                material_item_id: m.material_item_id || '',
                create_new_material_card: false,
                material_group: 'วัสดุสำนักงาน',
                location: '',
                custodian_emp_code: defaultRequesterEmpCode || '',
                useful_life_years: cat === 'ASSET' ? 5 : 3
            }
        })
        setRows(init)
    }, [materials, defaultRequesterEmpCode])

    const updateRow = (itemId: string, patch: Partial<SyncItemOverride>) => {
        setRows(prev => ({
            ...prev,
            [itemId]: { ...prev[itemId], ...patch }
        }))
    }

    const handleSync = async () => {
        if (!hasInspection) {
            return alert('กรุณาบันทึกข้อมูลการตรวจรับพัสดุในหน้าดำเนินการก่อน จึงจะนำเข้าบัญชีวัสดุ/ทะเบียนทรัพย์สินได้')
        }
        setIsSyncing(true)
        setLastResult(null)
        try {
            const overrides = Object.values(rows)
            const res = await syncProcurementToInventory({
                requestId,
                procurementId,
                issueConsumableOutImmediately: issueOutImmediately,
                overrides
            })
            if (res.success) {
                const msg =
                    `ซิงก์สำเร็จ: ครุภัณฑ์ +${res.assetsCreated} ชิ้น • วัสดุคงทน +${res.durablesCreated} ชิ้น • ` +
                    `บัญชีวัสดุ รับเข้า ${res.stockInCount} / จ่ายออก ${res.stockOutCount} รายการ`
                setLastResult(msg)
                if (onSynced) onSynced()
            } else {
                alert('ซิงก์ไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSyncing(false)
        }
    }

    if (!materials || materials.length === 0) return null

    return (
        <div className="w-full max-w-[210mm] mb-6 bg-[#002B49] border border-teal-500/60 rounded-xl p-4 shadow-xl print:hidden text-xs text-white space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                    <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                        <Layers className="w-4 h-4" /> จำแนกประเภทพัสดุหลังตรวจรับ &amp; ซิงก์เข้าระบบควบคุมพัสดุ
                    </div>
                    <div className="text-[11px] text-gray-300">
                        แยกลงบัญชีวัสดุ (รายการใช้บ่อย), ทะเบียนวัสดุคงทนถาวร, หรือทะเบียนครุภัณฑ์ (พร้อมสะสมรายการใหม่เข้าแค็ตตาล็อกกลาง)
                    </div>
                </div>
                <Link
                    href="/smartschool/inventory"
                    className="px-3 py-1.5 bg-[#0B1528] hover:bg-teal-900 border border-teal-500/50 rounded-lg text-teal-300 font-bold flex items-center gap-1"
                >
                    เปิดดูคลังวัสดุ &amp; ครุภัณฑ์ <ArrowRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            <div className="space-y-2">
                {materials.map((m: any, idx: number) => {
                    const row = rows[m.id] || {
                        item_id: m.id,
                        item_category: 'CONSUMABLE',
                        track_material_stock: false
                    }
                    return (
                        <div key={m.id} className="bg-[#0B1528] border border-gray-700 rounded-lg p-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="font-bold text-white">
                                    {idx + 1}. {m.item_name}{' '}
                                    <span className="text-teal-300 font-normal">
                                        ({m.qty_a} {m.unit_a} • {Number(m.unit_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ./หน่วย)
                                    </span>
                                </div>
                                <select
                                    value={row.item_category}
                                    onChange={e =>
                                        updateRow(m.id, {
                                            item_category: e.target.value as InventoryItemCategory,
                                            useful_life_years: e.target.value === 'ASSET' ? 5 : 3
                                        })
                                    }
                                    className="bg-[#002B49] border border-amber-500/60 rounded px-2.5 py-1 text-amber-200 font-bold"
                                >
                                    <option value="CONSUMABLE">วัสดุสิ้นเปลือง</option>
                                    <option value="DURABLE">วัสดุคงทนถาวร (ลงทะเบียนคุม)</option>
                                    <option value="ASSET">ครุภัณฑ์ (แตกแถวรายชิ้น + ออกรหัส)</option>
                                    <option value="SERVICE">งานจ้าง/บริการ (ไม่เข้าคลัง)</option>
                                </select>
                            </div>

                            {row.item_category === 'CONSUMABLE' && (
                                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-800">
                                    <label className="flex items-center gap-1.5 cursor-pointer text-teal-200">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(row.track_material_stock)}
                                            onChange={e => updateRow(m.id, { track_material_stock: e.target.checked })}
                                            className="accent-teal-400"
                                        />
                                        <span>ลงบัญชีวัสดุ (รายการใช้บ่อย)</span>
                                    </label>
                                    {row.track_material_stock && (
                                        <>
                                            <select
                                                value={row.material_item_id || ''}
                                                onChange={e =>
                                                    updateRow(m.id, {
                                                        material_item_id: e.target.value,
                                                        create_new_material_card: !e.target.value
                                                    })
                                                }
                                                className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white max-w-xs"
                                            >
                                                <option value="">-- สร้างการ์ดบัญชีวัสดุใหม่จากชื่อนี้ --</option>
                                                {materialCards.map((mc: any) => (
                                                    <option key={mc.id} value={mc.id}>
                                                        [{mc.material_code}] {mc.material_name} ({mc.unit})
                                                    </option>
                                                ))}
                                            </select>
                                            {!row.material_item_id && (
                                                <label className="flex items-center gap-1 text-emerald-300 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(row.create_new_material_card)}
                                                        onChange={e => updateRow(m.id, { create_new_material_card: e.target.checked })}
                                                        className="accent-emerald-400"
                                                    />
                                                    <span>ยืนยันสร้างการ์ดใหม่</span>
                                                </label>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            {(row.item_category === 'ASSET' || row.item_category === 'DURABLE') && (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 border-t border-gray-800">
                                    <input
                                        type="text"
                                        value={row.location || ''}
                                        onChange={e => updateRow(m.id, { location: e.target.value })}
                                        placeholder="ห้อง / อาคารที่ติดตั้ง"
                                        className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                    />
                                    <select
                                        value={row.custodian_emp_code || ''}
                                        onChange={e => updateRow(m.id, { custodian_emp_code: e.target.value })}
                                        className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                    >
                                        <option value="">-- ผู้รับผิดชอบดูแล --</option>
                                        {employees.map((emp: any) => (
                                            <option key={emp.emp_code} value={emp.emp_code}>
                                                {emp.prefix}{emp.first_name} {emp.last_name}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-gray-400 whitespace-nowrap">อายุใช้งาน (ปี):</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={row.useful_life_years || 5}
                                            onChange={e => updateRow(m.id, { useful_life_years: Number(e.target.value) || 5 })}
                                            className="w-16 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-center text-white"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700">
                <div className="flex flex-wrap items-center gap-3">
                    {requisitionNo && (
                        <label className="flex items-center gap-1.5 cursor-pointer text-amber-200">
                            <input
                                type="checkbox"
                                checked={issueOutImmediately}
                                onChange={e => setIssueOutImmediately(e.target.checked)}
                                className="accent-amber-400"
                            />
                            <span>ตัดจ่ายออกในบัญชีวัสดุทันทีตามใบเบิก ({requisitionNo})</span>
                        </label>
                    )}
                    {lastResult && (
                        <span className="text-emerald-300 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> {lastResult}
                        </span>
                    )}
                </div>
                <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleSync}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1.5 shadow disabled:opacity-50"
                >
                    <PackageCheck className="w-4 h-4" />
                    {isSyncing ? 'กำลังซิงก์ข้อมูล...' : 'บันทึกจำแนก & ซิงก์เข้าคลัง/ทะเบียนทรัพย์สิน'}
                </button>
            </div>
        </div>
    )
}