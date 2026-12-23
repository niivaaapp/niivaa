// components/association/CreateAssociationTrigger.tsx
'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Loader2,
  Plus,
  SearchCheck,
  ShieldAlert,
  X,
} from 'lucide-react';
import { checkSlugAvailabilityAction } from '@/app/(association)/smartassociation/actions';
import {
  sanitizeSlugTyping,
  validateAssocSlug,
} from '@/lib/association/slug';

export interface ExistingAssocSummary {
  id: string;
  name_th: string;
  slug: string;
}

interface CreateAssociationTriggerProps {
  isLoggedIn: boolean;
  existingAssociations: ExistingAssocSummary[];
  variant?: 'hero' | 'button' | 'outline';
  label?: string;
}

type ModalStep = 'closed' | 'confirm' | 'slug-form';

export function CreateAssociationTrigger({
  isLoggedIn,
  existingAssociations,
  variant = 'button',
  label = 'สร้างสมาคมของฉัน',
}: CreateAssociationTriggerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState<ModalStep>('closed');
  const [nameTh, setNameTh] = useState('');
  const [slug, setSlug] = useState('');
  const [slugStatus, setSlugStatus] = useState<
    | { kind: 'idle' }
    | { kind: 'available'; slug: string }
    | { kind: 'taken'; slug: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  const hasExisting = existingAssociations.length > 0;

  useEffect(() => {
    if (step === 'closed') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStep('closed');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [step]);

  function openModal() {
    setSlugStatus({ kind: 'idle' });
    setStep(hasExisting ? 'confirm' : 'slug-form');
  }

  function closeModal() {
    if (isPending) return;
    setStep('closed');
  }

  function handleSlugChange(value: string) {
    setSlug(sanitizeSlugTyping(value));
    if (slugStatus.kind !== 'idle') setSlugStatus({ kind: 'idle' });
  }

  function handleCheckOnly() {
    const check = validateAssocSlug(slug);
    if (!check.valid) {
      setSlugStatus({ kind: 'error', message: check.error });
      return;
    }

    startTransition(async () => {
      const res = await checkSlugAvailabilityAction(check.slug);
      if (!res.ok) {
        setSlugStatus({ kind: 'error', message: res.error });
        return;
      }
      setSlugStatus(
        res.available
          ? { kind: 'available', slug: res.slug }
          : { kind: 'taken', slug: res.slug }
      );
    });
  }

  function handleProceed(e: React.FormEvent) {
    e.preventDefault();
    const check = validateAssocSlug(slug);
    if (!check.valid) {
      setSlugStatus({ kind: 'error', message: check.error });
      return;
    }

    startTransition(async () => {
      const res = await checkSlugAvailabilityAction(check.slug);
      if (!res.ok) {
        setSlugStatus({ kind: 'error', message: res.error });
        return;
      }
      if (!res.available) {
        setSlugStatus({ kind: 'taken', slug: res.slug });
        return;
      }

      const qs = new URLSearchParams({ new: '1', slug: res.slug });
      if (nameTh.trim()) qs.set('name', nameTh.trim());
      const target = `/smartassociation/onboarding?${qs.toString()}`;

      setStep('closed');
      if (!isLoggedIn) {
        router.push(
          `/login?app=association&next=${encodeURIComponent(target)}`
        );
        return;
      }
      router.push(target);
    });
  }

  const triggerClasses =
    variant === 'hero'
      ? [
          'inline-flex items-center justify-center gap-2.5 rounded-2xl',
          'border border-[#98FB98]/75 bg-gradient-to-r from-[#0284c7] via-[#008080] to-[#0d9488]',
          'px-7 py-3.5 text-base font-black text-white',
          'shadow-[0_0_28px_rgba(20,184,166,0.45)] transition duration-200',
          'hover:scale-[1.02] hover:shadow-[0_0_38px_rgba(152,251,152,0.55)]',
        ].join(' ')
      : variant === 'outline'
      ? [
          'inline-flex items-center justify-center gap-2 rounded-xl',
          'border border-[#98FB98]/60 bg-[#008080]/20 px-4 py-2 text-xs font-bold',
          'text-[#98FB98] shadow-[0_0_16px_rgba(0,128,128,0.25)] transition',
          'hover:bg-[#008080]/40 hover:text-white',
        ].join(' ')
      : [
          'inline-flex items-center justify-center gap-2 rounded-xl',
          'border border-cyan-300/60 bg-gradient-to-r from-[#0284c7] to-[#008080]',
          'px-4 py-2.5 text-xs font-bold text-white sm:text-sm',
          'shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:brightness-110',
        ].join(' ');

  const existingNamesDisplay = existingAssociations
    .map((a) => `“${a.name_th}”`)
    .join(', ');
  const previewSlug = slug || 'your-club-slug';

  return (
    <>
      <button type="button" onClick={openModal} className={triggerClasses}>
        <Plus className={variant === 'hero' ? 'h-5 w-5 text-[#98FB98]' : 'h-4 w-4 text-[#98FB98]'} />
        <span>{label}</span>
      </button>

      {step !== 'closed' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="สร้างระบบบริหารสมาคมใหม่"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <div
            onClick={closeModal}
            className="fixed inset-0 bg-[#020617]/80 backdrop-blur-sm"
          />

          {/* Modal Box */}
          <div
            className={[
              'relative z-10 w-full max-w-lg overflow-hidden rounded-3xl',
              'border border-[#98FB98]/45 bg-gradient-to-b from-[#041933] to-[#061124]',
              'text-white shadow-[0_0_50px_rgba(20,184,166,0.25)]',
            ].join(' ')}
          >
            {/* Top Neon Accent Line */}
            <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-[#98FB98] to-teal-500" />

            <button
              type="button"
              onClick={closeModal}
              aria-label="ปิดหน้าต่าง"
              className="absolute right-4 top-4 rounded-xl border border-white/15 bg-[#0a1128]/80 p-1.5 text-slate-300 transition hover:border-cyan-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {step === 'confirm' ? (
              <div className="space-y-5 p-6 sm:p-7">
                <div className="flex items-start gap-3.5 pr-8">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
                    <ShieldAlert className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      ยืนยันการสร้างระบบเพิ่มเติม
                    </p>
                    <h3 className="mt-1 text-lg font-black text-white">
                      พบสมาคม / ชมรมในบัญชีของคุณแล้ว
                    </h3>
                  </div>
                </div>

                {/* Exact Requested Confirmation Message */}
                <div className="space-y-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-100">
                  <p>
                    คุณจะสร้างระบบบริหารสมาคมใหม่เพิ่มเติมจาก{' '}
                    <strong className="font-bold text-[#98FB98]">
                      {existingNamesDisplay}
                    </strong>{' '}
                    ที่มีอยู่แล้วใช่หรือไม่
                  </p>
                  <p className="text-xs text-slate-300">
                    สมาคมใหม่จะมีหน้าเว็บสาธารณะ <span className="font-mono text-cyan-300">/a/[slug]</span>{' '}
                    ทะเบียนสมาชิก ธีมสี และเอกสาร A4 แยกต่างหากจากสมาคมเดิมอย่างสมบูรณ์
                  </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-white/40 hover:text-white"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('slug-form')}
                    className={[
                      'inline-flex items-center gap-2 rounded-xl',
                      'border border-[#98FB98]/70 bg-gradient-to-r from-[#0284c7] to-[#008080]',
                      'px-5 py-2.5 text-xs font-bold text-white shadow-[0_0_20px_rgba(20,184,166,0.35)]',
                      'transition hover:brightness-110',
                    ].join(' ')}
                  >
                    ใช่, ยืนยันสร้างสมาคมใหม่
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleProceed} className="space-y-4 p-6 sm:p-7">
                <div className="pr-8">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#98FB98]">
                    {hasExisting ? 'ขั้นที่ 2 • จอง URL สมาคมใหม่' : 'เริ่มต้นสร้างสมาคม'}
                  </p>
                  <h3 className="mt-1 text-lg font-black text-white">
                    จองชื่อ URL ([slug]) สำหรับสมาคมของคุณ
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    ตั้งชื่อสมาคมและลิงก์ภาษาอังกฤษสั้น ๆ เพื่อนำไปใช้สร้างเว็บไซต์สาธารณะและหลังบ้าน
                  </p>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-200">
                      ชื่อสมาคม / ชมรม (กรอกล่วงหน้าได้)
                    </label>
                    <input
                      type="text"
                      value={nameTh}
                      onChange={(e) => setNameTh(e.target.value)}
                      placeholder="เช่น สมาคมศิษย์เก่าโรงเรียนโนนเทพ"
                      className={[
                        'h-10 w-full rounded-xl border border-white/20 bg-[#0a1128] px-3',
                        'text-sm text-white placeholder:text-slate-500',
                        'focus:border-[#98FB98] focus:outline-none',
                      ].join(' ')}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-200">
                      ชื่อลิงก์ URL Slug (a–z ตัวเล็ก, 0–9, ขีดกลาง) *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Globe className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                        <input
                          required
                          autoFocus
                          type="text"
                          value={slug}
                          onChange={(e) => handleSlugChange(e.target.value)}
                          placeholder="nonthep-alumni"
                          className={[
                            'h-10 w-full rounded-xl border border-white/20 bg-[#0a1128] pl-9 pr-3',
                            'font-mono text-sm text-cyan-200 placeholder:text-slate-500',
                            'focus:border-[#98FB98] focus:outline-none',
                          ].join(' ')}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isPending || !slug}
                        onClick={handleCheckOnly}
                        className={[
                          'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border',
                          'border-cyan-400/50 bg-cyan-500/10 px-3.5 text-xs font-semibold',
                          'text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50',
                        ].join(' ')}
                      >
                        {isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <SearchCheck className="h-3.5 w-3.5" />
                        )}
                        เช็กชื่อว่าง
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live URL Preview */}
                <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#020617]/75 px-3.5 py-2.5 text-[11px]">
                  <p className="truncate text-slate-300">
                    หน้าเว็บสาธารณะ:{' '}
                    <span className="font-mono text-cyan-300">/a/{previewSlug}</span>
                  </p>
                  <p className="truncate text-slate-300">
                    หน้าจัดการหลังบ้าน:{' '}
                    <span className="font-mono text-[#98FB98]">
                      /smartassociation/{previewSlug}/dashboard
                    </span>
                  </p>
                </div>

                {slugStatus.kind === 'available' && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#98FB98]/60 bg-[#008080]/25 px-3 py-2 text-xs text-[#98FB98]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      ชื่อ <strong className="font-mono">{slugStatus.slug}</strong> ว่างพร้อมใช้งาน
                    </span>
                  </div>
                )}
                {slugStatus.kind === 'taken' && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      ชื่อ <strong className="font-mono">{slugStatus.slug}</strong> ถูกใช้งานแล้ว กรุณาเลือกชื่ออื่น
                    </span>
                  </div>
                )}
                {slugStatus.kind === 'error' && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{slugStatus.message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {hasExisting ? (
                    <button
                      type="button"
                      onClick={() => setStep('confirm')}
                      className="text-xs text-slate-300 underline hover:text-white"
                    >
                      ย้อนกลับ
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {isLoggedIn
                        ? 'ไปตั้งค่าข้อมูลและธีมสีต่อทันที'
                        : 'ระบบจะพาล็อกอินก่อนเริ่มตั้งค่า'}
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-white/40"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-xl border border-[#98FB98]/70',
                        'bg-gradient-to-r from-[#0284c7] to-[#008080] px-5 py-2 text-xs font-bold',
                        'text-white shadow-[0_0_20px_rgba(20,184,166,0.35)] transition',
                        'hover:brightness-110 disabled:opacity-60',
                      ].join(' ')}
                    >
                      {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      ดำเนินการตั้งค่าต่อ
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}