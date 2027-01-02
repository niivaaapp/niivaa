// components/association/FinanceSubNav.tsx
import Link from 'next/link';
import {
  BookOpen,
  CalendarCheck,
  Coins,
  FilePlus2,
  FileText,
  List,
  Receipt,
  Scale,
  Settings,
  Wallet,
} from 'lucide-react';

export type FinanceNavKey =
  | 'transactions-new'
  | 'transactions'
  | 'receipts'
  | 'vouchers'
  | 'cashbook'
  | 'daily-report'
  | 'dues'
  | 'other'
  | 'categories'
  | 'settings';

interface FinanceSubNavProps {
  slug: string;
  active: FinanceNavKey;
  role: string;
}

const CORE_FINANCE_ROLES = [
  'ADMIN',
  'PRESIDENT',
  'TREASURER',
  'SECRETARY',
  'AUDITOR',
] as const;

const WITH_REGISTRAR_ROLES = [...CORE_FINANCE_ROLES, 'REGISTRAR'] as const;

const NAV_ITEMS: Array<{
  key: FinanceNavKey;
  label: string;
  path: string;
  icon: typeof BookOpen;
  roles: readonly string[];
  accent?: 'primary';
}> = [
  {
    key: 'transactions-new',
    label: 'บันทึกรับ–จ่าย',
    path: '/finance/transactions/new',
    icon: FilePlus2,
    roles: CORE_FINANCE_ROLES,
    accent: 'primary',
  },
  {
    key: 'transactions',
    label: 'ทะเบียนรับ–จ่าย',
    path: '/finance/transactions',
    icon: List,
    roles: CORE_FINANCE_ROLES,
  },
  {
    key: 'receipts',
    label: 'ใบเสร็จ (RC)',
    path: '/finance/receipts',
    icon: Receipt,
    roles: WITH_REGISTRAR_ROLES,
  },
  {
    key: 'vouchers',
    label: 'ใบสำคัญจ่าย (PV)',
    path: '/finance/vouchers',
    icon: FileText,
    roles: CORE_FINANCE_ROLES,
  },
  {
    key: 'cashbook',
    label: 'สมุดรับ–จ่าย',
    path: '/finance/cashbook',
    icon: BookOpen,
    roles: CORE_FINANCE_ROLES,
  },
  {
    key: 'daily-report',
    label: 'เงินคงเหลือประจำวัน',
    path: '/finance/daily-report',
    icon: Scale,
    roles: CORE_FINANCE_ROLES,
  },
  {
    key: 'dues',
    label: 'ค่าบำรุงรายปี',
    path: '/finance/dues',
    icon: CalendarCheck,
    roles: WITH_REGISTRAR_ROLES,
  },
  {
    key: 'other',
    label: 'รายรับอื่น ๆ / ตรวจสลิป',
    path: '/finance/other',
    icon: Wallet,
    roles: WITH_REGISTRAR_ROLES,
  },
  {
    key: 'categories',
    label: 'กองทุน & หมวดหมู่',
    path: '/finance/categories',
    icon: Coins,
    roles: CORE_FINANCE_ROLES,
  },
  {
    key: 'settings',
    label: 'ตั้งค่าการเงิน & Day-0',
    path: '/finance/settings',
    icon: Settings,
    roles: CORE_FINANCE_ROLES,
  },
];

export function FinanceSubNav({ slug, active, role }: FinanceSubNavProps) {
  const visible = NAV_ITEMS.filter((item) => item.roles.includes(role));
  if (visible.length === 0) return null;

  const base = `/smartassociation/${encodeURIComponent(slug)}`;

  return (
    <nav
      aria-label="เมนูระบบบัญชีการเงิน"
      className="flex flex-wrap gap-1.5 rounded-2xl border border-[#38bdf8]/35 bg-[#002B49] p-2.5 shadow-lg print:hidden"
    >
      {visible.map((item) => {
        const Icon = item.icon;
        const isActive = item.key === active;
        const cls = isActive
          ? 'border-[#facc15] bg-[#facc15] text-[#0a1128] shadow'
          : item.accent === 'primary'
          ? 'border-emerald-400/60 bg-[#0d3b43] text-emerald-100 hover:bg-[#114c56]'
          : 'border-white/20 bg-[#0a1128] text-slate-100 hover:border-cyan-300';

        return (
          <Link
            key={item.key}
            href={`${base}${item.path}`}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${cls}`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}