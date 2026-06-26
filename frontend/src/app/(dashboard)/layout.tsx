'use client';
// Dashboard layout — sidebar + topbar shell for all authenticated pages.
// Uses Next.js route groups: (dashboard) means this folder doesn't
// affect the URL path, it just applies this layout to child pages.

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, BookOpen, Users, GraduationCap,
  Monitor, Scan, ClipboardList, FileText, Receipt,
  BarChart2, Settings, Bell, Menu, X, LogOut,
  ShieldCheck
} from 'lucide-react';

// Navigation items — icon, label, and path
const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard',      path: '/dashboard' },
  { icon: BookOpen,        label: 'Books',           path: '/books' },
  { icon: GraduationCap,  label: 'Students',        path: '/students' },
  { icon: Users,           label: 'Teachers',        path: '/teachers' },
  { icon: Monitor,         label: 'Assets',          path: '/assets' },
  { icon: Scan,            label: 'Scanner',         path: '/scanner' },
  { icon: ClipboardList,   label: 'Audits',          path: '/audits' },
  { icon: Receipt,         label: 'Invoices',        path: '/invoices' },
  { icon: BarChart2,       label: 'Reports',         path: '/reports' },
  { icon: Settings,        label: 'Settings',        path: '/settings' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname  = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden">

      {/* ── SIDEBAR ──────────────────────────────────────── */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white
        flex flex-col transition-transform duration-300
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:relative lg:translate-x-0
      `}>
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-700">
          <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center">
            <ShieldCheck size={18} className="text-white" />
          </div>
          <div>
            <div className="font-black text-base tracking-tight">EduTrace ERP</div>
            <div className="text-[10px] text-teal-400 font-semibold uppercase tracking-wider">School Asset Platform</div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {navItems.map(({ icon: Icon, label, path }) => {
            const active = pathname.startsWith(path);
            return (
              <Link key={path} href={path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                  ${active
                    ? 'bg-teal-700/40 text-teal-300'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
              >
                <Icon size={16} />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* User / logout footer */}
        <div className="px-4 py-3 border-t border-slate-700">
          <button className="flex items-center gap-2 text-slate-400 hover:text-white text-sm w-full transition-colors">
            <LogOut size={15} />
            Sign Out
          </button>
          <div className="mt-2 text-[10px] text-slate-600">v1.0 · Rem0Beg Solutions</div>
        </div>
      </aside>

      {/* Sidebar overlay on mobile */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)} />
      )}

      {/* ── MAIN AREA ────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Topbar */}
        <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between">
          <button className="lg:hidden text-slate-500" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="text-sm text-slate-500 hidden lg:block">
            {new Date().toLocaleDateString('en-ZA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
          <div className="flex items-center gap-3">
            <button className="relative text-slate-400 hover:text-slate-700">
              <Bell size={18} />
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-[9px] flex items-center justify-center">3</span>
            </button>
            <div className="w-8 h-8 rounded-full bg-teal-600 flex items-center justify-center text-white text-xs font-bold">
              TF
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-5">
          {children}
        </main>
      </div>
    </div>
  );
}
