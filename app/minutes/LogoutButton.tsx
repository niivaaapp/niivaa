'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { LogOut, Loader2 } from 'lucide-react';

export default function LogoutButton() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="px-4 py-2.5 border border-red-500/30 bg-red-950/30 hover:bg-red-500/20 hover:border-red-400 text-red-300 rounded-xl text-sm font-semibold flex items-center gap-2 transition disabled:opacity-50"
      title="ออกจากระบบ"
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
      <span>ออกจากระบบ</span>
    </button>
  );
}