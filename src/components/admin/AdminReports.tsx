import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Loader2 } from 'lucide-react';
import { addDaysToDateStr, formatPkr, todayKarachiDateStr } from '../../../shared/phone';
import { apiRequest, downloadAuthenticatedCsv } from '../../lib/api';

interface ReportPayload {
  range: { startDate: string; endDate: string };
  summary: {
    totalAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    noShowAppointments: number;
    recordedRevenuePkr: number;
    averageAppointmentValuePkr: number;
    newCustomers: number;
    returningCustomers: number;
    retentionRatePercent: number;
  };
  popularServices: { name: string; bookings: number; revenuePkr: number }[];
  peakHours: { hour: string; bookings: number }[];
  dailyTrend: { date: string; appointments: number; revenuePkr: number }[];
  staffPerformance: {
    staffId: string;
    name: string;
    designation: string;
    totalAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    recordedRevenuePkr: number;
    bookedHours: number;
  }[];
}

export const AdminReports: React.FC = () => {
  const today = todayKarachiDateStr();
  const [preset, setPreset] = useState<'today' | 'week' | 'month' | 'lastMonth' | 'custom'>('month');
  const [startDate, setStartDate] = useState(addDaysToDateStr(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (p: typeof preset) => {
    setPreset(p);
    if (p === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (p === 'week') {
      setStartDate(addDaysToDateStr(today, -6));
      setEndDate(today);
    } else if (p === 'month') {
      setStartDate(addDaysToDateStr(today, -30));
      setEndDate(today);
    } else if (p === 'lastMonth') {
      setStartDate(addDaysToDateStr(today, -60));
      setEndDate(addDaysToDateStr(today, -31));
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ReportPayload>(
        `/api/admin/reports?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
      );
      setReport(res);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Reports & Analytics
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            All metrics are calculated directly from stored appointment records. Recorded revenue represents completed appointment totals.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadAuthenticatedCsv(
              `/api/admin/reports/export?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
              `beautique-report-${startDate}-to-${endDate}.csv`
            )
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] bg-white hover:border-[#B76E79] cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* Date Range Filters */}
      <div className="bg-white rounded-xl border border-[#E8DFD5] p-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'today', label: 'Today' },
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'Last 30 Days' },
            { id: 'lastMonth', label: 'Prior 30 Days' },
            { id: 'custom', label: 'Custom Range' },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => applyPreset(b.id as typeof preset)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                preset === b.id ? 'bg-[#292929] text-white' : 'bg-[#FFFCF7] border border-[#E8DFD5] text-[#595552]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto text-xs tabular-nums">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset('custom');
              setStartDate(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded border border-[#E8DFD5]"
          />
          <span>to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset('custom');
              setEndDate(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded border border-[#E8DFD5]"
          />
        </div>
      </div>

      {loading || !report ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
          <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Generating report...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Appointments', value: report.summary.totalAppointments },
              { label: 'Completed / Cancelled / No-Show', value: `${report.summary.completedAppointments} / ${report.summary.cancelledAppointments} / ${report.summary.noShowAppointments}` },
              { label: 'Recorded Revenue', value: formatPkr(report.summary.recordedRevenuePkr) },
              { label: 'Avg. Appointment Value', value: formatPkr(report.summary.averageAppointmentValuePkr) },
              { label: 'New Customers', value: report.summary.newCustomers },
              { label: 'Returning Customers', value: report.summary.returningCustomers },
              { label: 'Retention Rate', value: `${report.summary.retentionRatePercent}%` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-white border border-[#E8DFD5] p-4">
                <p className="text-xs text-[#595552]">{k.label}</p>
                <p className="text-xl font-semibold text-[#292929] mt-1 tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white border border-[#E8DFD5] p-5">
              <h2 className="font-serif text-2xl font-medium text-[#292929] mb-3">Peak Booking Hours</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.peakHours}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE7DD" vertical={false} />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#595552' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#595552' }} width={28} />
                    <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#E8DFD5', fontSize: 12 }} />
                    <Bar dataKey="bookings" fill="#B76E79" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#E8DFD5] p-5">
              <h2 className="font-serif text-2xl font-medium text-[#292929] mb-3">Popular Services</h2>
              <ul className="divide-y divide-[#E8DFD5] text-xs max-h-[240px] overflow-y-auto">
                {report.popularServices.map((s) => (
                  <li key={s.name} className="py-2.5 flex justify-between">
                    <span className="text-[#292929] font-medium">{s.name}</span>
                    <span className="tabular-nums text-[#595552]">
                      {s.bookings} bookings · {formatPkr(s.revenuePkr)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#E8DFD5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8DFD5]">
              <h2 className="font-serif text-2xl font-medium text-[#292929]">Staff Performance & Workload</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FFFCF7] border-b border-[#E8DFD5] text-xs font-semibold text-[#595552]">
                  <tr>
                    <th className="px-4 py-3 text-left">Specialist</th>
                    <th className="px-4 py-3 text-right">Appointments</th>
                    <th className="px-4 py-3 text-right">Completed</th>
                    <th className="px-4 py-3 text-right">Cancelled</th>
                    <th className="px-4 py-3 text-right">Booked Hours</th>
                    <th className="px-4 py-3 text-right">Recorded Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFD5]">
                  {report.staffPerformance.map((st) => (
                    <tr key={st.staffId}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#292929]">{st.name}</p>
                        <p className="text-[11px] text-[#595552]">{st.designation}</p>
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{st.totalAppointments}</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{st.completedAppointments}</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{st.cancelledAppointments}</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{st.bookedHours}h</td>
                      <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums">{formatPkr(st.recordedRevenuePkr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
