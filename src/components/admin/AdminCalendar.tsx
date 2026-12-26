import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import type { Appointment, CalendarData } from '../../../shared/types';
import {
  addDaysToDateStr,
  DAY_SHORT_NAMES,
  formatDateDisplay,
  formatPkr,
  formatTime12h,
  getKarachiDayOfWeek,
  todayKarachiDateStr,
} from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { getCalendarStatusClass, STATUS_LABELS, StatusText } from '../ui/StatusText';
import { Modal } from '../ui/Modal';

export const AdminCalendar: React.FC = () => {
  const [date, setDate] = useState(todayKarachiDateStr());
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [data, setData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedApt, setSelectedApt] = useState<Appointment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CalendarData>(
        `/api/admin/calendar?date=${encodeURIComponent(date)}&mode=${mode}`
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [date, mode]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysToDateStr(date, i));
  }, [date]);

  const activeStaff = data?.staff.filter((s) => s.isActive) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Appointment Calendar
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            Staff-wise daily and weekly schedule with breaks, leave, and closure visibility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E8DFD5] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMode('day')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'day' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'week' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Weekly
            </button>
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDate(addDaysToDateStr(date, mode === 'week' ? -7 : -1))}
              className="p-2 rounded-lg border border-[#E8DFD5] bg-white hover:border-[#B76E79] cursor-pointer"
              aria-label="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E8DFD5] bg-white tabular-nums"
            />
            <button
              type="button"
              onClick={() => setDate(addDaysToDateStr(date, mode === 'week' ? 7 : 1))}
              className="p-2 rounded-lg border border-[#E8DFD5] bg-white hover:border-[#B76E79] cursor-pointer"
              aria-label="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Status Color Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-[#595552]">
        {(['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'] as const).map((st) => (
          <span key={st} className={`px-2.5 py-1 rounded border ${getCalendarStatusClass(st)}`}>
            {STATUS_LABELS[st]}
          </span>
        ))}
      </div>

      {loading || !data ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
          <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading calendar...
        </div>
      ) : mode === 'day' ? (
        <div className="space-y-4">
          {data.isClosed && (
            <div className="p-4 rounded-xl bg-[#FDF4E7] border border-[#E8C996] text-sm text-[#7A4D10]">
              Salon Closed: {data.closureReason}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeStaff.map((stf) => {
              const dow = getKarachiDayOfWeek(date);
              const sch = data.schedules.find((s) => s.staffId === stf.id && s.dayOfWeek === dow && !s.specialDate);
              const breaks = data.breaks.filter(
                (b) => b.staffId === stf.id && (b.specificDate === date || (!b.specificDate && (b.dayOfWeek === undefined || b.dayOfWeek === dow)))
              );
              const leaves = data.leaves.filter((l) => l.staffId === stf.id && l.date === date);
              const apts = data.appointments
                .filter((a) => a.staffId === stf.id && a.dateKarachi === date)
                .sort((a, b) => a.startTimeKarachi.localeCompare(b.startTimeKarachi));

              return (
                <div key={stf.id} className="rounded-xl bg-white border border-[#E8DFD5] p-4 flex flex-col gap-3">
                  <div className="pb-2.5 border-b border-[#E8DFD5]">
                    <p className="font-serif text-xl font-medium text-[#292929]">{stf.fullName}</p>
                    <p className="text-xs text-[#595552]">{stf.designation}</p>
                    <p className="text-[11px] text-[#595552] tabular-nums mt-1">
                      {sch?.isWorkingDay
                        ? `${formatTime12h(sch.startTime)} – ${formatTime12h(sch.endTime)}`
                        : 'Day Off'}
                    </p>
                  </div>

                  {leaves.map((lv) => (
                    <div key={lv.id} className="p-2.5 rounded-lg bg-[#FCEEEE] border border-[#EAC2C2] text-xs text-[#8A2E2E]">
                      Leave: {lv.isFullDay ? 'Full day' : `${formatTime12h(lv.startTime!)} – ${formatTime12h(lv.endTime!)}`} · {lv.reason}
                    </div>
                  ))}

                  {breaks.map((br) => (
                    <div key={br.id} className="p-2 rounded-lg bg-[#F7F3EE] border border-[#E8DFD5] text-xs text-[#595552] tabular-nums">
                      Break ({br.label}): {formatTime12h(br.startTime)} – {formatTime12h(br.endTime)}
                    </div>
                  ))}

                  {apts.length === 0 ? (
                    <p className="text-xs text-[#8E8680] py-4 text-center">No appointments scheduled</p>
                  ) : (
                    <div className="space-y-2">
                      {apts.map((apt) => (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => setSelectedApt(apt)}
                          className={`w-full text-left p-3 rounded-lg border transition-smooth cursor-pointer hover:opacity-90 ${getCalendarStatusClass(apt.status)}`}
                        >
                          <p className="text-xs font-semibold tabular-nums">
                            {formatTime12h(apt.startTimeKarachi)} – {formatTime12h(apt.endTimeKarachi)}
                          </p>
                          <p className="text-xs font-medium mt-0.5">{apt.customerNameSnapshot}</p>
                          <p className="text-[11px] opacity-85 truncate">
                            {apt.services.map((s) => s.serviceName).join(', ')}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs border-collapse">
            <thead>
              <tr className="bg-[#FFFCF7] border-b border-[#E8DFD5]">
                <th className="p-3 text-left font-semibold text-[#595552] w-40">Specialist</th>
                {weekDates.map((d) => {
                  const hol = data.holidays.find((h) => h.date === d);
                  return (
                    <th key={d} className="p-3 text-left font-semibold text-[#292929] border-l border-[#E8DFD5]">
                      <div>{DAY_SHORT_NAMES[getKarachiDayOfWeek(d)]}</div>
                      <div className="text-[11px] font-normal text-[#595552] tabular-nums">{formatDateDisplay(d)}</div>
                      {hol && <div className="text-[10px] text-[#8A2E2E] font-medium">Closed: {hol.name}</div>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD5]">
              {activeStaff.map((stf) => (
                <tr key={stf.id} className="align-top">
                  <td className="p-3 font-medium text-[#292929]">
                    {stf.fullName}
                    <div className="text-[11px] font-normal text-[#595552]">{stf.designation}</div>
                  </td>
                  {weekDates.map((d) => {
                    const apts = data.appointments
                      .filter((a) => a.staffId === stf.id && a.dateKarachi === d)
                      .sort((a, b) => a.startTimeKarachi.localeCompare(b.startTimeKarachi));
                    const lv = data.leaves.find((l) => l.staffId === stf.id && l.date === d);
                    return (
                      <td key={d} className="p-2 border-l border-[#E8DFD5] space-y-1.5 min-w-[115px]">
                        {lv && (
                          <div className="px-2 py-1 rounded bg-[#FCEEEE] text-[#8A2E2E] text-[10px]">
                            Leave: {lv.isFullDay ? 'All day' : lv.startTime}
                          </div>
                        )}
                        {apts.map((apt) => (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={() => setSelectedApt(apt)}
                            className={`w-full text-left p-1.5 rounded border cursor-pointer ${getCalendarStatusClass(apt.status)}`}
                          >
                            <div className="font-semibold tabular-nums">{formatTime12h(apt.startTimeKarachi)}</div>
                            <div className="truncate">{apt.customerNameSnapshot}</div>
                          </button>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(selectedApt)}
        onClose={() => setSelectedApt(null)}
        title={selectedApt ? `Booking ${selectedApt.reference}` : ''}
        maxWidth="max-w-md"
      >
        {selectedApt && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between items-center">
              <span className="font-medium">{selectedApt.customerNameSnapshot}</span>
              <StatusText status={selectedApt.status} />
            </div>
            <p className="text-xs text-[#595552] tabular-nums">
              {formatDateDisplay(selectedApt.dateKarachi)} · {formatTime12h(selectedApt.startTimeKarachi)} – {formatTime12h(selectedApt.endTimeKarachi)}
            </p>
            <p className="text-xs text-[#595552]">Specialist: {selectedApt.staffNameSnapshot}</p>
            <ul className="divide-y divide-[#E8DFD5] border-y border-[#E8DFD5] text-xs">
              {selectedApt.services.map((s) => (
                <li key={s.serviceId} className="py-2 flex justify-between">
                  <span>{s.serviceName}</span>
                  <span className="tabular-nums">{formatPkr(s.pricePkr)}</span>
                </li>
              ))}
            </ul>
            <p className="text-right font-semibold tabular-nums">{formatPkr(selectedApt.totalPricePkr)}</p>
          </div>
        )}
      </Modal>
    </div>
  );
};
