// components/association/FinanceCategoriesManager.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,Wallet,
  X, Receipt
} from 'lucide-react';
import {
  deleteFinanceCategoryAction,
  saveFinanceCategoryAction,
  toggleFinanceCategoryAction,
  updateAssociationDuesConfigAction,
} from '@/app/(association)/smartassociation/[slug]/finance/categories/actions';
import {
  FINANCE_GROUP_OPTIONS,
  type FinanceCategoryGroup,
  type FinanceDirection,
} from '@/lib/association/member-welfare-utils';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import type { AssocRole, LogoBgMode } from '@/lib/association/theme-presets';
import { LogoAvatar } from './LogoAvatar';

export interface FinanceCategoryRow {
  id: string;
  direction: FinanceDirection;
  category_group: FinanceCategoryGroup;
  code: string;
  name_th: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  sort_order: number;
}

interface FinanceCategoriesManagerProps {
  association: {
    id: string;
    slug: string;
    name_th: string;
    logo_url: string | null;
    logo_bg_mode: LogoBgMode;
    entry_fee_label: string;
    dues_label: string;
    annual_dues_rate: number | string;
    tracking_start_year_be: number | null;
    tracking_start_date: string | null;
    welfare_terms_note: string | null;
  };
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
  categories: FinanceCategoryRow[];
  role: AssocRole;
}

const INPUT_CLS = [
  'h-10 w-full rounded-lg border border-white/20 px-3 text-sm text-white',
  'bg-[#0a1128] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';

export function FinanceCategoriesManager({
  association,
  theme,
  categories,
  role,
}: FinanceCategoriesManagerProps) {
  const router = useRouter();
  const btnText = getReadableTextColor(theme.btnPrimary);
  const [isPending, startTransition] = useTransition();

  const canEditCategories = ['ADMIN', 'TREASURER'].includes(role);
  const canEditDuesConfig = ['ADMIN', 'PRESIDENT'].includes(role);

  const [direction, setDirection] = useState<FinanceDirection>('EXPENSE');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [duesForm, setDuesForm] = useState({
    entryFeeLabel: association.entry_fee_label || 'ค่าธรรมเนียมแรกเข้า',
    duesLabel: association.dues_label || 'ค่าบำรุงสมาคม',
    annualDuesRate: String(Number(association.annual_dues_rate) || 0),
    trackingStartYearBe: association.tracking_start_year_be
      ? String(association.tracking_start_year_be)
      : '',
    trackingStartDate: association.tracking_start_date
      ? association.tracking_start_date.slice(0, 10)
      : '',
    welfareTermsNote: association.welfare_terms_note ?? '',
  });

  const [editing, setEditing] = useState<{
    categoryId: string;
    direction: FinanceDirection;
    categoryGroup: FinanceCategoryGroup;
    code: string;
    nameTh: string;
    description: string;
    sortOrder: number;
    isActive: boolean;
    isSystem: boolean;
  } | null>(null);

  const grouped = useMemo(() => {
    const groups = FINANCE_GROUP_OPTIONS[direction];
    return groups.map((g) => ({
      ...g,
      items: categories.filter(
        (c) => c.direction === direction && c.category_group === g.value
      ),
    }));
  }, [categories, direction]);

  function openAdd(group: FinanceCategoryGroup) {
    setEditing({
      categoryId: '',
      direction,
      categoryGroup: group,
      code: '',
      nameTh: '',
      description: '',
      sortOrder: 80,
      isActive: true,
      isSystem: false,
    });
    setMessage(null);
  }

  function openEdit(c: FinanceCategoryRow) {
    setEditing({
      categoryId: c.id,
      direction: c.direction,
      categoryGroup: c.category_group,
      code: c.code,
      nameTh: c.name_th,
      description: c.description ?? '',
      sortOrder: c.sort_order,
      isActive: c.is_active,
      isSystem: c.is_system,
    });
    setMessage(null);
  }

  function saveDuesConfig() {
    setMessage(null);
    const rate = Number(duesForm.annualDuesRate);
    const yearNum = duesForm.trackingStartYearBe.trim()
      ? Number(duesForm.trackingStartYearBe)
      : null;

    startTransition(async () => {
      const res = await updateAssociationDuesConfigAction({
        associationId: association.id,
        entryFeeLabel: duesForm.entryFeeLabel,
        duesLabel: duesForm.duesLabel,
        annualDuesRate: Number.isFinite(rate) ? rate : 0,
        trackingStartYearBe: yearNum,
        trackingStartDate: duesForm.trackingStartDate,
        welfareTermsNote: duesForm.welfareTermsNote,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({
        type: 'ok',
        text: 'บันทึกชื่อเรียกเงินและอัตราเงินฝากรายปีเรียบร้อยแล้ว',
      });
      router.refresh();
    });
  }

  function saveCategory() {
    if (!editing) return;
    setMessage(null);
    startTransition(async () => {
      const res = await saveFinanceCategoryAction({
        associationId: association.id,
        categoryId: editing.categoryId,
        direction: editing.direction,
        categoryGroup: editing.categoryGroup,
        code: editing.code,
        nameTh: editing.nameTh,
        description: editing.description,
        sortOrder: editing.sortOrder,
        isActive: editing.isActive,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setEditing(null);
      setMessage({ ok: true, type: 'ok', text: 'บันทึกหมวดรายการเรียบร้อยแล้ว' } as {
        type: 'ok';
        text: string;
      });
      router.refresh();
    });
  }

  function toggleCategory(c: FinanceCategoryRow) {
    setMessage(null);
    startTransition(async () => {
      const res = await toggleFinanceCategoryAction({
        associationId: association.id,
        categoryId: c.id,
        isActive: !c.is_active,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      router.refresh();
    });
  }

  function deleteCategory(categoryId: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await deleteFinanceCategoryAction({
        associationId: association.id,
        categoryId,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setConfirmDeleteId(null);
      setMessage({ type: 'ok', text: 'ลบหมวดรายการเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className={[
          'flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5',
          'border-[var(--assoc-border,#98FB98)]/40 bg-[var(--assoc-modal,#002B49)]',
        ].join(' ')}
      >
        <div className="flex items-center gap-3.5">
          <LogoAvatar
            src={association.logo_url}
            alt={association.name_th}
            mode={association.logo_bg_mode}
            sizeClass="h-12 w-12"
          />
          <div>
            <h1 className="text-xl font-bold text-white">
              ตั้งค่าหมวดรายรับ–รายจ่าย & สวัสดิการ
            </h1>
            <p className="text-xs text-slate-300">{association.name_th}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/smartassociation/${encodeURIComponent(association.slug)}/members`}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-white/20',
              'px-3 py-1.5 text-xs font-medium text-white hover:border-cyan-300',
            ].join(' ')}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ทะเบียนสมาชิก
          </Link>
          <Link
            href={`/smartassociation/${encodeURIComponent(association.slug)}/finance/dues`}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/70',
              'bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100',
              'transition hover:border-emerald-300 hover:bg-emerald-500/25',
            ].join(' ')}
          >
            <Receipt className="h-3.5 w-3.5" />
            บันทึกการชำระเงินค่าบำรุง
          </Link>
          <Link
            href={`/smartassociation/${encodeURIComponent(association.slug)}/finance/other`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#0a1128]/90 px-3 py-1.5 text-xs font-medium text-white transition hover:border-[#98FB98] hover:bg-[#0a1128]"
          >
            <Wallet className="h-3.5 w-3.5" />
            การเงินอื่นๆ
          </Link>
          <Link
            href={`/smartassociation/${encodeURIComponent(association.slug)}/print/dues-register`}
            target="_blank"
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60',
              'bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200',
            ].join(' ')}
          >
            <Printer className="h-3.5 w-3.5" />
            ดูตัวอย่างหัวรายงาน A4
          </Link>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${message.type === 'ok'
              ? 'border-[#98FB98]/70 bg-[#008080]/20 text-[#98FB98]'
              : 'border-amber-400/70 bg-amber-500/15 text-amber-200'
            }`}
        >
          {message.text}
        </div>
      )}

      {/* Association Dues Labels & Rate Card */}
      <section
        className={[
          'space-y-4 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">
              ชื่อเรียกเงิน & อัตรารายปี (แสดงบนหัวรายงาน A4)
            </h2>
            <p className="text-xs text-slate-300">
              ปรับให้ตรงตามข้อบังคับ เช่น &ldquo;เงินฝากเพื่อสงเคราะห์ล่วงหน้า&rdquo; หรือ &ldquo;ค่าบำรุงสมาคม&rdquo;
            </p>
          </div>
          {!canEditDuesConfig && (
            <span className="inline-flex items-center gap-1 text-xs text-amber-200">
              <Lock className="h-3.5 w-3.5" /> แก้ไขได้เฉพาะ ADMIN / PRESIDENT
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLS}>ชื่อเรียกค่าแรกเข้า</label>
            <input
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.entryFeeLabel}
              onChange={(e) =>
                setDuesForm({ ...duesForm, entryFeeLabel: e.target.value })
              }
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ชื่อเรียกเงินรายปี / เงินฝาก</label>
            <input
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.duesLabel}
              onChange={(e) =>
                setDuesForm({ ...duesForm, duesLabel: e.target.value })
              }
              placeholder="เงินฝากเพื่อสงเคราะห์ล่วงหน้า"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>อัตราเงินฝากรายปี (บาท)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.annualDuesRate}
              onChange={(e) =>
                setDuesForm({ ...duesForm, annualDuesRate: e.target.value })
              }
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ปี พ.ศ. เริ่มเก็บข้อมูล</label>
            <input
              type="number"
              min={2500}
              max={2650}
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.trackingStartYearBe}
              onChange={(e) =>
                setDuesForm({ ...duesForm, trackingStartYearBe: e.target.value })
              }
              placeholder="เช่น 2569"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>วันที่เริ่มเก็บข้อมูล (ถ้ามี)</label>
            <input
              type="date"
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.trackingStartDate}
              onChange={(e) =>
                setDuesForm({ ...duesForm, trackingStartDate: e.target.value })
              }
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className={LABEL_CLS}>หมายเหตุข้อบังคับสวัสดิการ (แสดงท้ายรายงานรายบุคคล)</label>
            <input
              disabled={!canEditDuesConfig}
              className={INPUT_CLS}
              value={duesForm.welfareTermsNote}
              onChange={(e) =>
                setDuesForm({ ...duesForm, welfareTermsNote: e.target.value })
              }
              placeholder="เช่น เยี่ยมให้กำลังใจกรณีเจ็บป่วยตามมติคณะกรรมการ / ผู้รับประโยชน์ลำดับที่ 2 สำรองสิทธิ์"
            />
          </div>
        </div>

        {canEditDuesConfig && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={isPending}
              onClick={saveDuesConfig}
              className={[
                'inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm',
                'font-semibold shadow hover:brightness-110 disabled:opacity-60',
              ].join(' ')}
              style={{ backgroundColor: theme.btnPrimary, color: btnText }}
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกชื่อเรียกเงิน & อัตรารายปี'}
            </button>
          </div>
        )}
      </section>

      {/* Direction Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setDirection('INCOME')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold ${direction === 'INCOME'
                ? 'border-[#98FB98] bg-[#008080]/40 text-white'
                : 'border-white/15 bg-[var(--assoc-modal,#002B49)]/70 text-slate-300'
              }`}
          >
            <ArrowDownCircle className="h-4 w-4 text-[#98FB98]" />
            ประเภทรายรับทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => setDirection('EXPENSE')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold ${direction === 'EXPENSE'
                ? 'border-amber-300 bg-amber-500/20 text-white'
                : 'border-white/15 bg-[var(--assoc-modal,#002B49)]/70 text-slate-300'
              }`}
          >
            <ArrowUpCircle className="h-4 w-4 text-amber-300" />
            ประเภทรายจ่ายทั้งหมด
          </button>
        </div>
        {!canEditCategories && (
          <span className="inline-flex items-center gap-1 text-xs text-amber-200">
            <Lock className="h-3.5 w-3.5" /> เพิ่ม/แก้ไขหมวดได้เฉพาะ ADMIN / TREASURER
          </span>
        )}
      </div>

      {/* Category Groups */}
      <div className="grid grid-cols-1 gap-5">
        {grouped.map((g) => (
          <section
            key={g.value}
            className={[
              'space-y-3 rounded-2xl border border-white/15 p-5',
              'bg-[var(--assoc-modal,#002B49)]/85',
            ].join(' ')}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">{g.label}</h3>
                <p className="text-xs text-slate-400">{g.hint}</p>
              </div>
              {canEditCategories && (
                <button
                  type="button"
                  onClick={() => openAdd(g.value)}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60',
                    'bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200',
                    'hover:bg-cyan-500/20',
                  ].join(' ')}
                >
                  <Plus className="h-3.5 w-3.5" />
                  เพิ่มชื่อเรียกอื่นๆ
                </button>
              )}
            </div>

            {g.items.length === 0 ? (
              <p className="py-3 text-xs text-slate-400">ยังไม่มีหมวดรายการในกลุ่มนี้</p>
            ) : (
              <div className="divide-y divide-white/10">
                {g.items.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-cyan-200">{c.code}</span>
                        <span
                          className={`text-sm font-semibold ${c.is_active ? 'text-white' : 'text-slate-400 line-through'
                            }`}
                        >
                          {c.name_th}
                        </span>
                        {c.is_system && (
                          <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] text-slate-300">
                            ค่าเริ่มต้น
                          </span>
                        )}
                      </div>
                      {c.description && (
                        <p className="mt-0.5 text-xs text-slate-400">{c.description}</p>
                      )}
                    </div>

                    {canEditCategories && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => toggleCategory(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-xs text-slate-200"
                        >
                          {c.is_active ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          {c.is_active ? 'ปิด' : 'เปิด'}
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => openEdit(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-xs text-white hover:border-cyan-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          แก้ไข
                        </button>
                        {!c.is_system &&
                          (confirmDeleteId === c.id ? (
                            <>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => deleteCategory(c.id)}
                                className="rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-200"
                              >
                                ยืนยันลบ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-white/20 px-2 py-1 text-xs text-slate-300"
                              >
                                ยกเลิก
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setConfirmDeleteId(c.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              ลบ
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Add/Edit Category Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            className={[
              'w-full max-w-md space-y-4 rounded-2xl border p-5 shadow-2xl',
              'border-[var(--assoc-border,#98FB98)]/60 bg-[var(--assoc-modal,#002B49)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editing.categoryId ? 'แก้ไขหมวดรายการ' : 'เพิ่มชื่อเรียกหมวดใหม่'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-white/15 p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className={LABEL_CLS}>
                รหัสหมวด (ภาษาอังกฤษตัวใหญ่ / ตัวเลข / _) *
              </label>
              <input
                disabled={editing.isSystem}
                className={`${INPUT_CLS} font-mono uppercase`}
                value={editing.code}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''),
                  })
                }
                placeholder="เช่น WEL_WREATH"
              />
            </div>

            <div>
              <label className={LABEL_CLS}>ชื่อเรียกภาษาไทยตามข้อบังคับ *</label>
              <input
                className={INPUT_CLS}
                value={editing.nameTh}
                onChange={(e) =>
                  setEditing({ ...editing, nameTh: e.target.value })
                }
                placeholder="เช่น ค่าพวงหรีด / เงินช่วยงานศพ"
              />
            </div>

            <div>
              <label className={LABEL_CLS}>คำอธิบายเพิ่มเติม</label>
              <input
                className={INPUT_CLS}
                value={editing.description}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
              />
            </div>

            <div>
              <label className={LABEL_CLS}>ลำดับการแสดงผล (เลขน้อยแสดงก่อน)</label>
              <input
                type="number"
                min={0}
                max={999}
                className={INPUT_CLS}
                value={editing.sortOrder}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    sortOrder: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-white/20 px-4 py-2 text-xs text-white"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={saveCategory}
                className="rounded-xl px-4 py-2 text-xs font-semibold shadow disabled:opacity-60"
                style={{ backgroundColor: theme.btnPrimary, color: btnText }}
              >
                {isPending ? 'กำลังบันทึก...' : 'บันทึกหมวด'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}