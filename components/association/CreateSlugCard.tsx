// components/association/CreateSlugCard.tsx
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Loader2,
  PlusCircle,
  SearchCheck,
} from 'lucide-react';
import { checkSlugAvailabilityAction } from '@/app/(association)/smartassociation/actions';
import {
  sanitizeSlugTyping,
  validateAssocSlug,
} from '@/lib/association/slug';

export function CreateSlugCard({ isLoggedIn }: { isLoggedIn: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [nameTh, setNameTh] = useState('');
  const [slug, setSlug] = useState('');
  const [status, setStatus] = useState<
    | { kind: 'idle' }
    | { kind: 'available'; slug: string }
    | { kind: 'taken'; slug: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  function handleSlugChange(value: string) {
    setSlug(sanitizeSlugTyping(value));
    if (status.kind !== 'idle') setStatus({ kind: 'idle' });
  }

  function handleCheckOnly() {
    const check = validateAssocSlug(slug);
    if (!check.valid) {
      setStatus({ kind: 'error', message: check.error });
      return;
    }

    startTransition(async () => {
      const res = await checkSlugAvailabilityAction(check.slug);
      if (!res.ok) {
        setStatus({ kind: 'error', message: res.error });
        return;
      }
      setStatus(
        res.available
          ? { kind: 'available', slug: res.slug }
          : { kind: 'taken', slug: res.slug }
      );
    });
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const check = validateAssocSlug(slug);
    if (!check.valid) {
      setStatus({ kind: 'error', message: check.error });
      return;
    }

    startTransition(async () => {
      const res = await checkSlugAvailabilityAction(check.slug);
      if (!res.ok) {
        setStatus({ kind: 'error', message: res.error });
        return;
      }
      if (!res.available) {
        setStatus({ kind: 'taken', slug: res.slug });
        return;
      }

      const qs = new URLSearchParams({ new: '1', slug: res.slug });
      if (nameTh.trim()) qs.set('name', nameTh.trim());
      const target = `/smartassociation/onboarding?${qs.toString()}`;

      if (!isLoggedIn) {
        router.push(
          `/login?app=association&next=${encodeURIComponent(target)}`
        );
        return;
      }
      router.push(target);
    });
  }

  const previewSlug = slug || 'your-club-slug';

  return (
    <section
      className={[
        'rounded-3xl border border-cyan-400/40',
        'bg-gradient-to-br from-[#002B49]/95 via-[#07203d]/95 to-[#0a1128]/95',
        'p-6 shadow-xl sm:p-7',
      ].join(' ')}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        {/* Left Copy */}
        <div className="space-y-3 lg:col-span-5">
          <div
            className={[
              'inline-flex items-center gap-1.5 rounded-full border',
              'border-[#98FB98]/50 bg-[#008080]/20 px-3 py-1',
              'text-[11px] font-bold text-[#98FB98]',
            ].join(' ')}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Multi-Tenant • สร้างได้หลายสมาคม/ชมรม
          </div>
          <h2 className="text-2xl font-black leading-tight text-white">
            สร้างเว็บไซต์สมาคมใหม่
            <span className="mt-0.5 block bg-gradient-to-r from-sky-300 via-cyan-300 to-[#98FB98] bg-clip-text text-transparent">
              จองชื่อ URL ([slug]) ของคุณ
            </span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            แต่ละสมาคมจะมีหน้าเว็บสาธารณะ ฟอร์มสมัครสมาชิก ทะเบียนผู้รับประโยชน์
            ธีม 4 สี และรายงานพิมพ์ A4 แยกขาดจากกันอย่างชัดเจน
          </p>
        </div>

        {/* Right Form */}
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-white/15 bg-[#020617]/65 p-5 lg:col-span-7"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-200">
                ชื่อสมาคม / ชมรม (กรอกไว้ล่วงหน้าได้)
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

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-200">
                ชื่อลิงก์ URL Slug (ภาษาอังกฤษตัวพิมพ์เล็ก ตัวเลข ขีดกลาง) *
              </label>
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-[210px] flex-1">
                  <Globe className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                  <input
                    required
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
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0a1128]/80 px-3.5 py-2.5 text-[11px] sm:grid-cols-2">
            <p className="truncate text-slate-300">
              หน้าสาธารณะ:{' '}
              <span className="font-mono text-cyan-300">
                /a/{previewSlug}
              </span>
            </p>
            <p className="truncate text-slate-300">
              หลังบ้านจัดการ:{' '}
              <span className="font-mono text-[#98FB98]">
                /smartassociation/{previewSlug}/dashboard
              </span>
            </p>
          </div>

          {/* Availability Feedback */}
          {status.kind === 'available' && (
            <div className="flex items-center gap-2 rounded-xl border border-[#98FB98]/60 bg-[#008080]/25 px-3 py-2 text-xs text-[#98FB98]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                ชื่อ <strong className="font-mono">{status.slug}</strong> ว่างพร้อมใช้งาน
              </span>
            </div>
          )}
          {status.kind === 'taken' && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                ชื่อ <strong className="font-mono">{status.slug}</strong> ถูกใช้งานแล้ว กรุณาเปลี่ยนชื่อใหม่
              </span>
            </div>
          )}
          {status.kind === 'error' && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{status.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-400">
              {isLoggedIn
                ? 'ระบบจะพาไปตั้งค่าข้อมูลและธีมสี 4 สีต่อทันที'
                : 'ระบบจะให้เข้าสู่ระบบก่อนเริ่มตั้งค่าสมาคม'}
            </span>
            <button
              type="submit"
              disabled={isPending}
              className={[
                'inline-flex items-center gap-2 rounded-xl bg-gradient-to-r',
                'from-sky-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-white',
                'shadow-lg transition hover:brightness-110 disabled:opacity-60',
              ].join(' ')}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              สร้างสมาคม / ชมรมใหม่
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}