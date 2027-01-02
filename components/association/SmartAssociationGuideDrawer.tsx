// components/association/SmartAssociationGuideDrawer.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

interface CopyLinkButtonProps {
  path: string;
  label?: string;
  compact?: boolean;
  fullOrigin?: boolean;
}

export function CopyLinkButton({
  path,
  label = 'คัดลอกลิงก์',
  compact = false,
  fullOrigin = true,
}: CopyLinkButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const text =
      fullOrigin && path.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${path}`
        : path;

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={[
        'inline-flex items-center gap-1 rounded-lg border transition',
        compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs',
        copied
          ? 'border-[#98FB98]/80 bg-[#008080]/35 text-[#98FB98]'
          : 'border-white/20 bg-[#0a1128]/70 text-slate-200 hover:border-cyan-400/70 hover:text-white',
      ].join(' ')}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? 'คัดลอกแล้ว' : label}</span>
    </button>
  );
}

interface GuideAccordionItem {
  id: string;
  stepTag: string;
  title: string;
  summary: string;
  keywords: string;
  bullets: string[];
  tip?: string;
  ctaLabel?: string;
  ctaHref?: string;
  ctaExternal?: boolean;
}

interface SmartAssociationGuideDrawerProps {
  assocSlug?: string | null;
  assocName?: string | null;
  isLoggedIn: boolean;
  hasCompletedAssoc: boolean;
  triggerVariant?: 'header' | 'inline';
}

export function SmartAssociationGuideDrawer({
  assocSlug,
  assocName,
  isLoggedIn,
  hasCompletedAssoc,
  triggerVariant = 'header',
}: SmartAssociationGuideDrawerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<string[]>(['step-onboarding', 'step-urls']);

  const guideItems = useMemo<GuideAccordionItem[]>(() => {
    const publicHomeHref = assocSlug ? `/a/${assocSlug}` : undefined;
    const publicRegHref = assocSlug ? `/a/${assocSlug}/register` : undefined;

    return [
      {
        id: 'step-onboarding',
        stepTag: 'ขั้นที่ 1',
        title: 'เริ่มต้นและสร้างสมาคมครั้งแรก (Onboarding)',
        summary: 'เตรียมข้อมูลพื้นฐานและเปิดหน้าเว็บแรกให้เสร็จในไม่กี่นาที',
        keywords: 'เริ่มต้น สร้าง สมาคม onboarding slug ตัวย่อ กองทุน',
        bullets: [
          'ล็อกอินผ่าน /login?app=association หรือคลิกการ์ดจากหน้าแรก niivaa.com ซึ่งจะพามาที่ /welcome?app=association เพื่อเปิดแผน Free อัตโนมัติ',
          'เข้า /smartassociation/onboarding กรอกชื่อสมาคมภาษาไทย, ภาษาอังกฤษ (ถ้ามี) และเลือกประเภทสมาคม/ชมรม',
          'กำหนด URL Slug เป็นภาษาอังกฤษตัวพิมพ์เล็ก ตัวเลข และขีดกลางเท่านั้น เช่น sisaket-retired-police (ไม่เกิน 60 ตัวอักษร)',
          'กดยืนยันสร้างสมาคม ระบบจะผูกกองทุนตั้งต้นและสร้างหน้าสาธารณะ /a/[slug] ให้อัตโนมัติ',
        ],
        ctaLabel: hasCompletedAssoc ? 'เปิดแดชบอร์ด' : 'ไปหน้าสร้างสมาคม (Onboarding)',
        ctaHref: !isLoggedIn
          ? '/login?app=association'
          : hasCompletedAssoc
          ? '/smartassociation/dashboard'
          : '/smartassociation/onboarding',
      },
      {
        id: 'step-brand',
        stepTag: 'ขั้นที่ 2',
        title: 'อัปโหลดโลโก้ ตราประทับ และตั้งธีมสี 4 สี',
        summary: 'ทำให้หน้าเว็บและเอกสาร A4 สื่ออัตลักษณ์ของสมาคมชัดเจน',
        keywords: 'โลโก้ logo ตราประทับ ธีม สี theme assoc-assets google drive upload',
        bullets: [
          'เข้า /smartassociation/settings/profile แล้วเปิดแท็บ "โลโก้ & ธีม 4 สี"',
          'ใช้ปุ่ม "เปลี่ยนโลโก้" เพื่ออัปโหลดไฟล์ PNG/WebP/JPG เข้า Supabase Storage bucket assoc-assets (ระบบย่อขนาดอัตโนมัติให้ไม่เกินขีดจำกัด 4 MB)',
          'เลือกกรอบรองพื้นโลโก้ให้เหมาะกับพื้นหลัง (โปร่งใส / วงกลมขาว / สี่เหลี่ยมมนขาว) และเลือกชุดสีแนะนำหรือปรับ 4 สีเองได้',
          'กรอกชื่อกรรมการลงนามในแท็บ "คณะกรรมการ & ลงนาม" เพื่อนำไปขึ้นท้ายรายงานพิมพ์ A4 อัตโนมัติ แล้วกดบันทึก',
        ],
        tip: 'หลีกเลี่ยงการวางลิงก์หน้าดูไฟล์ Google Drive (.../view?usp=sharing) ในช่อง URL โลโก้ เพราะคืนค่าเป็นหน้า HTML ทำให้รูปแตกบนเว็บและพิมพ์ A4 ไม่ได้',
        ctaLabel: hasCompletedAssoc ? 'เปิดหน้าตั้งค่า & ธีม 4 สี' : undefined,
        ctaHref: hasCompletedAssoc ? '/smartassociation/settings/profile' : undefined,
      },
      {
        id: 'step-banners',
        stepTag: 'ขั้นที่ 3',
        title: 'Banner Studio และหน้าเว็บสาธารณะ /a/[slug]',
        summary: 'สื่อสารข่าวสาร ประชุมใหญ่ (AGM) และกิจกรรมพิเศษตามช่วงเวลา',
        keywords: 'banner แบนเนอร์ studio agm ประชุมใหญ่ ทัศนศึกษา line สาธารณะ',
        bullets: [
          'เข้า /smartassociation/settings/banners เลือกใช้แม่แบบ "Banner Studio Template" หรือนำเข้าภาพสำเร็จรูป (แนะนำขนาด 1600×400 px หรือ 4:1)',
          'ตั้งเวลาเปิด–ปิดการแสดงผลตามเวลาประเทศไทย และกำหนดค่า priority (เลขน้อยแสดงก่อน)',
          'เลือกดึงข้อมูลจากกิจกรรมที่บันทึกไว้แล้วมาเติมหัวข้อ/คำโปรยได้ในคลิกเดียว',
          'คัดลอกลิงก์หน้า /a/[slug] ส่งเข้ากลุ่ม LINE สมาชิกเพื่อให้กดดูข่าวสารและสมัครออนไลน์ได้ทันที',
        ],
        ctaLabel: hasCompletedAssoc
          ? 'เปิด Banner Studio'
          : publicHomeHref
          ? 'ดูหน้าแรกสาธารณะ'
          : undefined,
        ctaHref: hasCompletedAssoc ? '/smartassociation/settings/banners' : publicHomeHref,
      },
      {
        id: 'step-members',
        stepTag: 'ขั้นที่ 4',
        title: 'รับสมัครออนไลน์ & ผู้รับประโยชน์ 2 ลำดับ (PDPA)',
        summary: 'ลดงานคีย์ใบสมัครกระดาษ และคุมสิทธิ์ข้อมูลส่วนบุคคลอย่างรัดกุม',
        keywords: 'สมัครสมาชิก register ผู้รับประโยชน์ beneficiary pdpa บัตร 13 หลัก อนุมัติ',
        bullets: [
          'แชร์ลิงก์ /a/[slug]/register ให้สมาชิกกรอกข้อมูลเอง ระบบจะตรวจสอบเลขบัตรประชาชน 13 หลักและบันทึกสถานะเป็น PENDING',
          'เลขบัตร 13 หลักฉบับเต็มถูกแยกเก็บในตารางจำกัดสิทธิ์ (member_sensitive_profiles) เปิดดูได้เฉพาะ ADMIN / PRESIDENT / REGISTRAR / TREASURER',
          'ผู้รับประโยชน์เก็บได้ 2 ลำดับ โดยรายที่ 2 เป็นผู้สำรองสิทธิ์ และจะเลื่อนขึ้นมาเป็นผู้มีสิทธิ์อัตโนมัติเฉพาะเมื่อรายที่ 1 ถูกติ๊กว่า "เสียชีวิตแล้ว" เท่านั้น',
          'นายทะเบียนเข้า /smartassociation/members เพื่อกด "อนุมัติ" ออกเลขที่สมาชิก และปรับปรุงข้อมูลผู้รับประโยชน์ได้ตลอดเวลา',
        ],
        tip: 'หากสมาชิกเปิดลิงก์สมัครหรือล็อกอินผ่านแอป LINE แล้วกด Google Login ไม่ผ่าน ให้กด "เปิดในเบราว์เซอร์ภายนอก (Chrome / Safari)"',
        ctaLabel: hasCompletedAssoc
          ? 'เปิดทะเบียนสมาชิก'
          : publicRegHref
          ? 'เปิดฟอร์มสมัครออนไลน์'
          : undefined,
        ctaHref: hasCompletedAssoc ? '/smartassociation/members' : publicRegHref,
      },
      {
        id: 'step-finance',
        stepTag: 'ขั้นที่ 5',
        title: 'ตั้งค่าชื่อเรียกเงิน และหมวดรายรับ–รายจ่าย',
        summary: 'ปรับชื่อเรียกให้ตรงข้อบังคับของแต่ละสมาคม/ชมรมได้อิสระ',
        keywords: 'การเงิน บัญชี รายรับ รายจ่าย เงินฝาก สวัสดิการ เยี่ยมไข้ เงินสงเคราะห์',
        bullets: [
          'เข้า /smartassociation/finance/categories เพื่อกำหนดชื่อเรียกเงินรายปี เช่น "เงินฝากเพื่อสงเคราะห์ล่วงหน้า" หรือ "ค่าบำรุงสมาคม"',
          'ระบุอัตราเงินฝากรายปี (บาท), ปี พ.ศ. หรือวันที่เริ่มเก็บข้อมูล และหมายเหตุข้อบังคับสวัสดิการเพื่อนำไปแสดงบนหัวและท้ายรายงาน A4',
          'เพิ่มชื่อเรียกเองได้ทั้งฝั่งรายรับ (ค่าแรกเข้า, เงินฝาก, บริจาค, กิจกรรม) และรายจ่ายตามข้อบังคับ (เงินสงเคราะห์, เงินช่วยเหลือ, ค่าเยี่ยมไข้, ค่าที่พัก, ค่าจัดเลี้ยง, พาหนะ)',
        ],
        ctaLabel: hasCompletedAssoc ? 'ตั้งค่าหมวดรับ–จ่าย & อัตราเงิน' : undefined,
        ctaHref: hasCompletedAssoc ? '/smartassociation/finance/categories' : undefined,
      },
      {
        id: 'step-print',
        stepTag: 'ขั้นที่ 6',
        title: 'ศูนย์พิมพ์รายงาน A4 (TH SarabunPSK / IT๙)',
        summary: 'พิมพ์เอกสารทางการได้ทั้งโหมดเลขอารบิกและเลขไทย',
        keywords: 'พิมพ์ print a4 pdf sarabun it๙ เลขไทย รายงาน รายบุคคล รายปี',
        bullets: [
          'รายงานที่ 1 (/smartassociation/print/dues-register): ทะเบียนการชำระเงินรายปี แสดงโลโก้ เลขสมาชิก ชื่อ-สกุล โทรศัพท์ อายุปีปัจจุบัน ยอดชำระ และวันที่',
          'รายงานที่ 2 (/smartassociation/print/member-welfare/[memberId]): กดปุ่ม "A4" ท้ายแถวสมาชิกในหน้า /smartassociation/members เพื่อดูเงินฝากแยกปี พ.ศ. และประวัติการรับสวัสดิการรายบุคคล',
          'สลับปุ่ม "อารบิก (123)" กับ "เลขไทย (IT๙)" บนแถบด้านบนได้ก่อนกดสั่งพิมพ์/บันทึกเป็น PDF',
        ],
        ctaLabel: hasCompletedAssoc ? 'เปิดรายงาน A4 ชำระรายปี' : undefined,
        ctaHref: hasCompletedAssoc ? '/smartassociation/print/dues-register' : undefined,
        ctaExternal: true,
      },
      {
        id: 'step-pricing',
        stepTag: 'แพ็กเกจ',
        title: 'เงื่อนไขแผน Free (20 คน) และ Pro (ไม่จำกัดสมาชิก)',
        summary: 'ฟีเจอร์ใช้ได้ครบเหมือนกันทุกแผน ต่างกันเฉพาะเพดานจำนวนสมาชิก',
        keywords: 'ราคา แพ็กเกจ pricing free pro 20 550 4950 slip2go อัปเกรด',
        bullets: [
          'แผน Free (0 บาท): ใช้งานครบทุกฟีเจอร์ จำกัดสมาชิกปกติ (ACTIVE) สูงสุด 20 คน',
          'แผน Pro รายเดือน (550 บาท/เดือน) หรือรายปี (4,950 บาท/ปี — เฉลี่ย 412.50 ฿/เดือน ประหยัด 25%): ไม่จำกัดจำนวนสมาชิก',
          'เมื่อครบ 20 คน ข้อมูลเดิมยังอยู่ครบและพิมพ์ A4 ได้ปกติ เพียงไม่สามารถอนุมัติสมาชิก ACTIVE เพิ่มได้จนกว่าจะอัปเกรดเป็น Pro',
        ],
        ctaLabel: 'ดูรายละเอียดแพ็กเกจ & ราคา',
        ctaHref: '/smartassociation/pricing',
      },
      {
        id: 'step-urls',
        stepTag: 'แก้ปัญหา',
        title: 'วิธีแก้ปัญหาที่พบบ่อย (404 / โลโก้แตก / ลิงก์ผิด)',
        summary: 'เช็กลิสต์ตรวจเร็วเมื่อเจอข้อความผิดพลาดระหว่างติดตั้งระบบ',
        keywords: '404 error json unexpected token smartmedia redirect cache npm run dev',
        bullets: [
          'หน้าขึ้น 404 หลังเพิ่งสร้างไฟล์ใหม่: เช็กพาธโฟลเดอร์ให้ตรง (เช่น app/(association)/smartassociation/...) แล้วหยุดเซิร์ฟเวอร์กด Ctrl+C และรัน npm run dev ใหม่',
          'อัปโหลดโลโก้ขึ้น Unexpected token "<": ตรวจว่ามีไฟล์ app/api/association/upload/route.ts และ Policy บน Supabase Storage bucket assoc-assets ตั้งไว้ครบแล้ว (อย่างน้อย 3 policies)',
          'กดการ์ด NiiVaa SmartAssociation จาก niivaa.com แล้วเด้งไป SmartMedia: ตรวจคีย์ association ใน APP_CONFIGS ของ app/welcome/page.tsx และ app/login/page.tsx จากนั้น git push deploy ใหม่',
          'Module not found ของคอมโพเนนต์: ตรวจว่าไฟล์ UI อย่าง PublicMemberRegisterForm.tsx อยู่ใน components/association/ (ไม่ใช่ lib/association/)',
        ],
        tip: 'หาก Next.js ยังจำค่า cache เก่าในโหมดพัฒนา ให้ลบโฟลเดอร์ .next แล้วรัน npm run dev ใหม่อีกครั้ง',
      },
    ];
  }, [assocSlug, hasCompletedAssoc, isLoggedIn]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return guideItems;
    return guideItems.filter((item) => {
      const hay = [
        item.title,
        item.summary,
        item.keywords,
        item.tip ?? '',
        ...item.bullets,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [guideItems, query]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function toggleItem(id: string) {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function expandAll() {
    setOpenIds(filteredItems.map((i) => i.id));
  }

  function collapseAll() {
    setOpenIds([]);
  }

  const allExpanded =
    filteredItems.length > 0 &&
    filteredItems.every((item) => openIds.includes(item.id));

  return (
    <>
      {/* Trigger Button */}
      {triggerVariant === 'header' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={[
            'inline-flex items-center gap-2 rounded-xl border border-[#98FB98]/60',
            'bg-[#008080]/30 px-4 py-2 text-xs font-bold text-[#98FB98]',
            'shadow-[0_0_16px_rgba(0,128,128,0.28)] transition hover:bg-[#008080]/50',
          ].join(' ')}
        >
          <BookOpen className="h-4 w-4" />
          คู่มือการใช้งาน
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={[
            'inline-flex items-center gap-2 rounded-xl border border-cyan-400/50',
            'bg-[#002B49] px-4 py-2.5 text-sm font-semibold text-cyan-200',
            'transition hover:border-[#98FB98] hover:text-white',
          ].join(' ')}
        >
          <BookOpen className="h-4 w-4" />
          เปิดคู่มือการสร้างสมาคม
        </button>
      )}

      {/* Floating Quick-Help Pill (Bottom Right) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="เปิดคู่มือการใช้งาน SmartAssociation"
        className={[
          'fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full border',
          'border-[#98FB98]/70 bg-[#002B49]/95 px-4 py-2.5 text-xs font-bold text-[#98FB98]',
          'shadow-[0_8px_30px_rgba(0,128,128,0.45)] backdrop-blur-md transition',
          'hover:scale-105 hover:bg-[#008080] hover:text-white',
        ].join(' ')}
      >
        <Sparkles className="h-4 w-4" />
        คู่มือ & ทางลัด
      </button>

      {/* Backdrop Overlay */}
      <div
        aria-hidden={!open}
        onClick={() => setOpen(false)}
        className={[
          'fixed inset-0 z-40 bg-[#020617]/75 backdrop-blur-sm transition-opacity duration-300',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        ].join(' ')}
      />

      {/* Slide-Over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="คู่มือการใช้งาน NiiVaa SmartAssociation"
        aria-hidden={!open}
        className={[
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l',
          'border-[#98FB98]/35 bg-[#0a1128] text-white shadow-2xl',
          'transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : 'translate-x-full',
        ].join(' ')}
      >
        {/* Drawer Header */}
        <div className="border-b border-white/10 bg-[#002B49]/90 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#98FB98]">
                <BookOpen className="h-3.5 w-3.5" />
                User Guide & Setup Manual
              </div>
              <h2 className="mt-1 text-lg font-black text-white">
                คู่มือการใช้งาน NiiVaa SmartAssociation
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                {assocName
                  ? `สำหรับผู้ดูแล: ${assocName}`
                  : 'ขั้นตอนเตรียมข้อมูล สร้างสมาคม และใช้งานทุก URL แบบเป็นลำดับ'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="ปิดคู่มือ"
              className={[
                'rounded-xl border border-white/15 bg-[#0a1128]/70 p-2',
                'text-slate-300 transition hover:border-cyan-400 hover:text-white',
              ].join(' ')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search & Expand Controls */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาคู่มือ เช่น โลโก้, A4, PDPA, 404..."
                className={[
                  'h-9 w-full rounded-xl border border-white/20 bg-[#0a1128] pl-9 pr-3',
                  'text-xs text-white placeholder:text-slate-400',
                  'focus:border-[#98FB98] focus:outline-none',
                ].join(' ')}
              />
            </div>
            <button
              type="button"
              onClick={allExpanded ? collapseAll : expandAll}
              className={[
                'h-9 shrink-0 rounded-xl border border-white/20 bg-[#0a1128]/70',
                'px-3 text-xs font-medium text-cyan-200 hover:border-cyan-400',
              ].join(' ')}
            >
              {allExpanded ? 'ย่อทั้งหมด' : 'ขยายทั้งหมด'}
            </button>
          </div>
        </div>

        {/* Drawer Body (Scrollable Accordion List) */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {/* Quick-Share Links Strip */}
          {assocSlug && (
            <div className="rounded-2xl border border-cyan-400/35 bg-[#002B49]/70 p-3.5">
              <p className="text-[11px] font-bold text-cyan-200">
                ลิงก์แชร์ด่วนสำหรับกลุ่ม LINE สมาชิก
              </p>
              <div className="mt-2 space-y-2">
                {[
                  { label: 'หน้าแรกสาธารณะ', path: `/a/${assocSlug}` },
                  { label: 'ฟอร์มสมัครออนไลน์', path: `/a/${assocSlug}/register` },
                ].map((link) => (
                  <div
                    key={link.path}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0a1128]/75 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">{link.label}</p>
                      <p className="truncate font-mono text-xs text-white">{link.path}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CopyLinkButton path={link.path} compact />
                      <Link
                        href={link.path}
                        target="_blank"
                        className={[
                          'inline-flex items-center rounded-lg border border-white/20 p-1.5',
                          'text-slate-300 hover:border-cyan-400 hover:text-white',
                        ].join(' ')}
                        title="เปิดลิงก์"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Accordion Items */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/20 p-8 text-center">
              <p className="text-sm text-slate-300">
                ไม่พบหัวข้อคู่มือที่ตรงกับคำว่า &ldquo;{query}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-3 text-xs text-cyan-300 underline hover:text-[#98FB98]"
              >
                ล้างคำค้นหา
              </button>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isSearching = query.trim().length > 0;
              const isExpanded = isSearching || openIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={[
                    'overflow-hidden rounded-2xl border transition-colors',
                    isExpanded
                      ? 'border-[#98FB98]/55 bg-[#002B49]/85'
                      : 'border-white/15 bg-[#002B49]/50 hover:border-cyan-400/50',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleItem(item.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={[
                            'rounded-full border border-cyan-400/40 bg-cyan-500/15',
                            'px-2 py-0.5 text-[10px] font-bold text-cyan-200',
                          ].join(' ')}
                        >
                          {item.stepTag}
                        </span>
                        <h3 className="text-sm font-bold text-white">{item.title}</h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{item.summary}</p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-cyan-300 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#98FB98]' : ''
                      }`}
                    />
                  </button>

                  {/* Smooth CSS Grid Accordion Content */}
                  <div
                    className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                      isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="space-y-3 border-t border-white/10 px-4 py-3.5 text-xs leading-relaxed text-slate-200">
                        <ul className="space-y-2">
                          {item.bullets.map((line) => (
                            <li key={line} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#98FB98]" />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>

                        {item.tip && (
                          <div
                            className={[
                              'flex items-start gap-2 rounded-xl border border-amber-400/45',
                              'bg-amber-500/10 p-3 text-amber-100',
                            ].join(' ')}
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                            <span>{item.tip}</span>
                          </div>
                        )}

                        {item.ctaHref && item.ctaLabel && (
                          <div className="pt-1">
                            <Link
                              href={item.ctaHref}
                              target={item.ctaExternal ? '_blank' : undefined}
                              onClick={() => {
                                if (!item.ctaExternal) setOpen(false);
                              }}
                              className={[
                                'inline-flex items-center gap-1.5 rounded-xl bg-[#008080]',
                                'px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110',
                              ].join(' ')}
                            >
                              {item.ctaLabel}
                              {item.ctaExternal ? (
                                <ExternalLink className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowRight className="h-3.5 w-3.5" />
                              )}
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Drawer Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#020617]/90 px-5 py-3 text-[11px] text-slate-400">
          <span>กด Esc หรือคลิกพื้นที่ด้านนอกเพื่อปิดคู่มือ</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-white/20 px-3 py-1 text-xs font-semibold text-white hover:border-cyan-400"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </aside>
    </>
  );
}
