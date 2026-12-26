import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2, Plus } from 'lucide-react';
import type { DashboardSummary } from '../../../shared/types';
import { formatDateDisplay, formatPkr, formatTime12h } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { StatusText } from '../ui/StatusText';
import type { AdminSection } from './AdminLayout';

interface AdminOverviewProps {
  onNavigateSection: (section: AdminSection) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ onNavigateSection }) => {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<DashboardSummary>('/api/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center gap-2 text-sm text-[#595552]">
        <Loader2 className="w-5 h-5 animate-spin text-[#B76E79]" />
        Loading salon dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-sm text-[#8A2E2E]">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const { stats } = data;

  const kpis = [
    { label: "Today's Appointments", value: stats.todayAppointments },
    { label: 'Pending Approval', value: stats.pendingAppointments },
    { label: 'Confirmed', value: stats.confirmedAppointments },
    { label: 'Completed', value: stats.completedAppointments },
    { label: 'Cancelled', value: stats.cancelledAppointments },
    { label: 'Total Customers', value: stats.totalCustomers },
    { label: 'New / Returning', value: `${stats.newCustomers} / ${stats.returningCustomers}` },
    { label: 'Active Staff / Services', value: `${stats.activeStaff} / ${stats.activeServices}` },
  ];

  return (
    <div className="space-y-7">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Dashboard Overview
          </h1>
          <p className="text-xs text-[#595552] mt-1">{stats.noteAboutRevenue}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection('appointments')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Manage Bookings
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('calendar')}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] bg-white text-[#292929] hover:border-[#B76E79] cursor-pointer whitespace-nowrap"
          >
            Open Calendar
          </button>
        </div>
      </div>

      {/* Revenue Highlight + Core KPI Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-xl bg-[#292929] text-white p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-white/65">Total Recorded Revenue (Completed)</p>
            <p className="font-serif text-4xl font-medium mt-2 tabular-nums">
              {formatPkr(stats.totalRecordedRevenuePkr)}
            </p>
          </div>
          <p className="text-xs text-[#D4AF78] mt-4 tabular-nums">
            Avg. completed appointment: {formatPkr(stats.averageAppointmentValuePkr)}
          </p>
        </div>

        <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-xl bg-white border border-[#E8DFD5] p-4 flex flex-col justify-between">
              <p className="text-xs text-[#595552] leading-snug">{k.label}</p>
              <p className="text-2xl font-semibold text-[#292929] mt-2 tabular-nums">{k.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-[#E8DFD5] p-5">
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-1">
            Daily Appointments (Last 14 Days)
          </h2>
          <p className="text-xs text-[#595552] mb-4">Non-cancelled bookings vs completed visits</p>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DD" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#595552' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#595552' }} width={28} />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E8DFD5', fontSize: 12 }} />
                <Bar dataKey="appointments" name="Bookings" fill="#B76E79" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#D4AF78" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#E8DFD5] p-5">
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-1">
            Monthly Recorded Revenue (PKR)
          </h2>
          <p className="text-xs text-[#595552] mb-4">Completed appointments over the past 6 months</p>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DD" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#595552' }} />
                <YAxis tick={{ fontSize: 11, fill: '#595552' }} width={58} />
                <Tooltip
                  formatter={(value) => formatPkr(Number(value))}
                  contentStyle={{ borderRadius: 8, borderColor: '#E8DFD5', fontSize: 12 }}
                />
                <Line
                  type="monotone"
                  dataKey="revenuePkr"
                  name="Revenue"
                  stroke="#B76E79"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#B76E79' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weekly Trends + Popular Services + Staff Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-white border border-[#E8DFD5] p-5">
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-3">
            Weekly Booking Trends
          </h2>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weeklyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DD" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#595552' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#595552' }} width={24} />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E8DFD5', fontSize: 12 }} />
                <Bar dataKey="bookings" name="Bookings" fill="#292929" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelled" name="Cancelled" fill="#EAC2C2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white border border-[#E8DFD5] p-5">
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-3">
            Popular Services
          </h2>
          {data.popularServices.length === 0 ? (
            <p className="text-sm text-[#595552]">No bookings recorded yet.</p>
          ) : (
            <ul className="divide-y divide-[#E8DFD5] text-sm">
              {data.popularServices.map((s) => (
                <li key={s.serviceId} className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#292929] truncate">{s.name}</span>
                  <span className="text-xs text-[#595552] whitespace-nowrap tabular-nums">
                    {s.bookings} · {formatPkr(s.revenuePkr)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white border border-[#E8DFD5] p-5">
          <h2 className="font-serif text-2xl font-medium text-[#292929] mb-3">
            Staff Workload
          </h2>
          <ul className="divide-y divide-[#E8DFD5] text-sm">
            {data.staffWorkload.map((st) => (
              <li key={st.staffId} className="py-2.5 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[#292929] truncate">{st.name}</p>
                  <p className="text-xs text-[#595552] truncate">{st.designation}</p>
                </div>
                <div className="text-right text-xs tabular-nums shrink-0">
                  <p className="font-semibold text-[#292929]">{st.upcomingCount} upcoming</p>
                  <p className="text-[#595552]">{Math.round((st.bookedMinutesThisWeek / 60) * 10) / 10}h this wk</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Upcoming & Recent Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { title: 'Upcoming Appointments', list: data.upcomingAppointments },
          { title: 'Recent Appointments', list: data.recentAppointments },
        ].map((block) => (
          <div key={block.title} className="rounded-xl bg-white border border-[#E8DFD5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8DFD5] flex items-center justify-between">
              <h2 className="font-serif text-2xl font-medium text-[#292929]">{block.title}</h2>
              <button
                type="button"
                onClick={() => onNavigateSection('appointments')}
                className="text-xs font-medium text-[#B76E79] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            {block.list.length === 0 ? (
              <p className="p-6 text-sm text-[#595552]">No appointments to display.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-[#E8DFD5]">
                    {block.list.map((a) => (
                      <tr key={a.id} className="hover:bg-[#FFFCF7]">
                        <td className="px-5 py-3">
                          <p className="font-medium text-[#292929]">{a.customerNameSnapshot}</p>
                          <p className="text-xs text-[#595552] tabular-nums">
                            {formatDateDisplay(a.dateKarachi)} · {formatTime12h(a.startTimeKarachi)} · {a.staffNameSnapshot}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <p className="text-xs font-semibold text-[#292929] tabular-nums">
                            {formatPkr(a.totalPricePkr)}
                          </p>
                          <StatusText status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
