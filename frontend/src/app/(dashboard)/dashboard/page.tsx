'use client';
// Dashboard page — shows KPI cards, activity feed, and status charts.
// All data comes from GET /api/dashboard via React Query.

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  BookOpen, Users, AlertTriangle, CheckCircle,
  TrendingUp, Receipt, Monitor, RefreshCw
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

// ─── KPI Card component ───────────────────────────────────────
function KpiCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
      <div className={`w-11 h-11 rounded-xl ${color} flex items-center justify-center mb-3`}>
        <Icon size={20} className="text-white" />
      </div>
      <div className="text-2xl font-black text-slate-900">{value}</div>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mt-0.5">{label}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard').then(r => r.data),
  });

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <RefreshCw size={24} className="animate-spin text-teal-600" />
    </div>
  );

  if (error) return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">
      Failed to load dashboard. Check your connection.
    </div>
  );

  const kpis = data?.kpis || {};

  // Chart data for the book status breakdown
  const statusChart = [
    { name: 'Available', value: kpis.availableBooks || 0,  color: '#0f766e' },
    { name: 'Issued',    value: kpis.issuedBooks    || 0,  color: '#2563eb' },
    { name: 'Damaged',   value: kpis.damagedBooks   || 0,  color: '#d97706' },
    { name: 'Lost',      value: kpis.lostBooks      || 0,  color: '#dc2626' },
  ];

  return (
    <div className="space-y-6">

      {/* Page header */}
      <div>
        <h1 className="text-2xl font-black text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Live inventory and resource snapshot</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard icon={BookOpen}      label="Total Books"   value={kpis.totalBooks || 0}    color="bg-teal-600"   sub={`${kpis.availableBooks} available`} />
        <KpiCard icon={AlertTriangle} label="Lost Books"    value={kpis.lostBooks  || 0}    color="bg-red-500"    sub={`R${(kpis.totalLostValue || 0).toLocaleString()} value`} />
        <KpiCard icon={Users}         label="Students"      value={kpis.totalStudents || 0} color="bg-blue-600"   />
        <KpiCard icon={Monitor}       label="Assets"        value={kpis.totalAssets   || 0} color="bg-purple-600" />
        <KpiCard icon={TrendingUp}    label="Return Rate"   value={`${kpis.returnRate || 0}%`} color="bg-emerald-500" sub="Books returned on time" />
        <KpiCard icon={CheckCircle}   label="Issued"        value={kpis.issuedBooks || 0}   color="bg-indigo-500" sub="Currently out" />
        <KpiCard icon={Receipt}       label="Outstanding Invoices" value={kpis.outstandingInvoicesCount || 0} color="bg-amber-500" sub={`R${(kpis.outstandingInvoicesValue || 0).toLocaleString()}`} />
        <KpiCard icon={Users}         label="Teachers"      value={kpis.totalTeachers || 0} color="bg-slate-600"  />
      </div>

      {/* Charts + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Book Status Chart */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
          <h2 className="font-bold text-slate-800 mb-4">Book Status</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={statusChart} barSize={32}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {statusChart.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Activity Feed */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
          <h2 className="font-bold text-slate-800 mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {(data?.recentActivity || []).slice(0, 8).map((txn: any) => (
              <div key={txn.id} className="flex items-center gap-3 py-2 border-b border-slate-50 last:border-0">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  txn.type === 'ISSUE'  ? 'bg-blue-500'  :
                  txn.type === 'RETURN' ? 'bg-green-500' :
                  txn.type === 'LOST'   ? 'bg-red-500'   : 'bg-slate-400'
                }`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800 truncate">
                    {txn.bookCopy?.book?.title || txn.asset?.name || 'Item'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {txn.type} · {txn.student
                      ? `${txn.student.firstName} ${txn.student.lastName}`
                      : txn.teacher
                      ? `${txn.teacher.firstName} ${txn.teacher.lastName}`
                      : '—'}
                  </div>
                </div>
                <div className="text-xs text-slate-400 flex-shrink-0">
                  {new Date(txn.createdAt).toLocaleDateString('en-ZA')}
                </div>
              </div>
            ))}
            {(!data?.recentActivity || data.recentActivity.length === 0) && (
              <p className="text-sm text-slate-400 text-center py-8">No recent activity</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
