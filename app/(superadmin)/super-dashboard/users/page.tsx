'use client';

import React, { useEffect, useState } from 'react';
import { deleteUserAccount, getAdminUsers } from '@/app/actions/super-admin';
import {
  Trash2,
  Loader2,
  User,
  Mail,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';

// ฟังก์ชันคำนวณสถานะวันคงเหลือจาก valid_until
function getExpiryMeta(validUntil?: string | null, status?: string | null) {
  if (!validUntil) {
    return {
      label: 'ยังไม่มีแพ็กเกจ',
      dateText: '-',
      badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
      icon: 'none' as const,
    };
  }

  const expiryDate = new Date(validUntil);
  const now = new Date();
  const diffDays = Math.ceil(
    (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );

  const dateText = expiryDate.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (diffDays < 0 || status === 'expired' || status === 'canceled') {
    return {
      label: diffDays < 0 ? `หมดอายุแล้ว ${Math.abs(diffDays)} วัน` : 'หมดอายุ / ยกเลิก',
      dateText,
      badgeClass: 'bg-red-500/15 text-red-300 border-red-500/40',
      icon: 'expired' as const,
    };
  }

  if (diffDays <= 7) {
    return {
      label: diffDays === 0 ? 'หมดอายุวันนี้' : `ใกล้หมดอายุ (เหลือ ${diffDays} วัน)`,
      dateText,
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/50',
      icon: 'warning' as const,
    };
  }

  return {
    label: `เหลืออีก ${diffDays} วัน`,
    dateText,
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
    icon: 'active' as const,
  };
}

export default function ManageUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    const result = await getAdminUsers();

    if (result.success && result.data) {
      setUsers(result.data);
    } else {
      console.error('ดึงข้อมูลไม่สำเร็จ:', result.message);
    }
    setLoading(false);
  };

  const handleDeleteUser = async (userId: string, name: string) => {
    if (
      !window.confirm(
        `⚠️ คำเตือนขั้นสูงสุด: ยืนยันการลบผู้ใช้ "${name}" หรือไม่?\nหากคุณตั้งค่า ON DELETE CASCADE ไว้ ข้อมูลโปรเจกต์และองค์กรทั้งหมดของผู้ใช้นี้จะถูกลบทิ้งอย่างถาวร!`
      )
    ) {
      return;
    }

    setDeletingId(userId);
    const result = await deleteUserAccount(userId);
    setDeletingId(null);

    if (result.success) {
      alert('✅ ลบบัญชีผู้ใช้สำเร็จ');
      fetchUsers();
    } else {
      alert('❌ ลบไม่สำเร็จ: ' + result.message);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-20 text-teal-400">
        <Loader2 className="w-8 h-8 animate-spin mx-auto" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-black text-white mb-2 flex items-center gap-3">
            <User className="w-8 h-8 text-teal-400" /> จัดการผู้ใช้งาน (Users)
          </h2>
          <p className="text-slate-300">
            รายชื่อบัญชีผู้ใช้ทั้งหมดและวันครบกำหนดอายุการใช้งานในระบบ NiiVaa
          </p>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-200">
            <thead className="bg-slate-800 text-slate-300 uppercase font-bold text-xs">
              <tr>
                <th className="px-6 py-4">Profile Name</th>
                <th className="px-6 py-4">Email</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Joined Date</th>
                <th className="px-6 py-4">
                  <span className="inline-flex items-center gap-1.5 text-teal-300">
                    <CalendarClock className="w-4 h-4" /> วันครบกำหนด (Valid Until)
                  </span>
                </th>
                <th className="px-6 py-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {users.map((user) => {
                const expiry = getExpiryMeta(
                  user.valid_until,
                  user.subscription_status
                );

                return (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-6 py-4 font-bold text-white whitespace-nowrap">
                      {user.display_name || user.email?.split('@')[0] || 'ไม่ระบุชื่อ'}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 text-slate-200">
                        <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{user.email || 'N/A'}</span>
                      </div>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="bg-slate-800 text-slate-200 px-3 py-1 rounded-full text-xs border border-slate-700 font-medium">
                        {user.system_role || user.role || 'Member'}
                      </span>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap text-slate-300">
                      {user.created_at
                        ? new Date(user.created_at).toLocaleDateString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                        : '-'}
                    </td>

                    {/* คอลัมน์วันครบกำหนดอายุการใช้งาน */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">
                            {expiry.dateText}
                          </span>
                          {user.plan_name && (
                            <span className="text-[11px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 font-semibold">
                              {user.plan_name}
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 w-fit px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${expiry.badgeClass}`}
                        >
                          {expiry.icon === 'active' && (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {expiry.icon === 'warning' && (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {expiry.icon === 'expired' && (
                            <XCircle className="w-3 h-3" />
                          )}
                          {expiry.label}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() =>
                          handleDeleteUser(
                            user.id,
                            user.display_name || user.email || 'ไม่ระบุชื่อ'
                          )
                        }
                        disabled={deletingId === user.id}
                        className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors border border-red-500/20 disabled:opacity-50"
                        title="ลบบัญชีถาวร"
                      >
                        {deletingId === user.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}