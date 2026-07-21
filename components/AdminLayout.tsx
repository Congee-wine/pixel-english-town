'use client';

import { Award, FileText, LayoutDashboard, LogOut, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import '@/app/admin/admin.css';
import { useAuth } from '@/features/auth';

const navItems = [
  { href: '/admin', label: '仪表板', icon: LayoutDashboard },
  { href: '/admin/articles', label: '文章管理', icon: FileText },
  { href: '/admin/users', label: '用户管理', icon: Users },
  { href: '/admin/badges', label: '徽章管理', icon: Award },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, status, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'loading' && user?.role !== 'admin') router.push('/');
  }, [router, status, user?.role]);

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center text-gray-600">加载中…</div>;
  if (user?.role !== 'admin') return null;

  return (
    <div className="admin-pixel min-h-screen bg-gray-100">
      <aside className="fixed left-0 top-0 h-full w-64 bg-white shadow-lg">
        <div className="p-6"><h1 className="text-2xl font-bold text-gray-800">管理后台</h1><p className="mt-1 text-sm text-gray-500">{user.email}</p></div>
        <nav className="mt-6">
          {navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="flex items-center px-6 py-3 text-gray-700 transition-colors hover:bg-gray-100 hover:text-blue-600"><Icon className="mr-3 h-5 w-5" />{label}</Link>)}
          <button onClick={() => { logout(); router.push('/'); }} className="mt-4 flex w-full items-center px-6 py-3 text-gray-700 hover:text-red-600"><LogOut className="mr-3 h-5 w-5" />退出登录</button>
        </nav>
      </aside>
      <main className="ml-64 p-8">{children}</main>
    </div>
  );
}
