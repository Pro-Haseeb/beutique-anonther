import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentStatusHistory,
  AvailabilitySlot,
  ServiceItem,
  StaffMember,
} from '../../../shared/types';
import {
  formatDateDisplay,
  formatDuration,
  formatPhoneDisplay,
  formatPkr,
  formatTime12h,
  todayKarachiDateStr,
} from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { STATUS_LABELS, StatusText } from '../ui/StatusText';
import { Modal } from '../ui/Modal';

export const AdminAppointments: React.FC<{
  prefillCustomer?: { id: string; fullName: string; phone: string } | null;
  onClearPrefill?: () => void;
}> = ({ prefillCustomer, onClearPrefill }) => {
  const [items, setItems] = useState<Appointment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [staffFilter, setStaffFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailApt, setDetailApt] = useState<Appointment | null>(null);
  const [detailHistory, setDetailHistory] = useState<AppointmentStatusHistory[]>([]);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailMsg, setDetailMsg] = useState('');
  const [detailErr, setDetailErr] = useState('');
  const [reassignStaffId, setReassignStaffId] = useState('');
  const [reschDate, setReschDate] = useState('');
  const [reschTime, setReschTime] = useState('');
  const [reschSlots, setReschSlots] = useState<AvailabilitySlot[]>([]);

  // Manual Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cServiceIds, setCServiceIds] = useState<string[]>([]);
  const [cDate, setCDate] = useState(todayKarachiDateStr());
  const [cTime, setCTime] = useState('');
  const [cStaffId, setCStaffId] = useState('');
  const [cStatus, setCStatus] = useState<'confirmed' | 'pending'>('confirmed');
  const [cSlots, setCSlots] = useState<AvailabilitySlot[]>([]);
  const [createErr, setCreateErr] = useState('');
  const [creating, setCreating] = useState(false);

  const loadMeta = useCallback(async () => {
    const res = await apiRequest<{ staff: StaffMember[]; services: ServiceItem[] }>('/api/admin/services');
    setStaffList(res.staff);
    setServices(res.services);
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '15',
        search,
        status: statusFilter,
        staffId: staffFilter,
        serviceId: serviceFilter,
        date: dateFilter,
      });
      const res = await apiRequest<{
        items: Appointment[];
        total: number;
        totalPages: number;
      }>(`/api/admin/appointments?${qs.toString()}`);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, staffFilter, serviceFilter, dateFilter]);

  useEffect(() => {
    loadMeta().catch(() => {});
  }, [loadMeta]);

  useEffect(() => {
    loadAppointments().catch(() => {});
  }, [loadAppointments]);

  useEffect(() => {
    if (prefillCustomer) {
      setCName(prefillCustomer.fullName);
      setCPhone(prefillCustomer.phone);
      setCreateOpen(true);
    }
  }, [prefillCustomer]);

  // Load slots for manual create
  useEffect(() => {
    if (!createOpen || cServiceIds.length === 0 || !cDate) {
      setCSlots([]);
      return;
    }
    apiRequest<{ slots: AvailabilitySlot[] }>(
      `/api/availability?date=${encodeURIComponent(cDate)}&serviceIds=${encodeURIComponent(cServiceIds.join(','))}&admin=true`
    )
      .then((r) => setCSlots(r.slots))
      .catch(() => setCSlots([]));
  }, [createOpen, cDate, cServiceIds]);

  // Load slots for reschedule inside detail modal
  useEffect(() => {
    if (!detailOpen || !detailApt || !reschDate) return;
    const sids = detailApt.services.map((s) => s.serviceId).join(',');
    apiRequest<{ slots: AvailabilitySlot[] }>(
      `/api/availability?date=${encodeURIComponent(reschDate)}&serviceIds=${encodeURIComponent(sids)}&excludeAppointmentId=${encodeURIComponent(detailApt.id)}&admin=true`
    )
      .then((r) => setReschSlots(r.slots))
      .catch(() => setReschSlots([]));
  }, [detailOpen, detailApt, reschDate]);

  const openDetail = async (id: string) => {
    setDetailMsg('');
    setDetailErr('');
    const res = await apiRequest<{ appointment: Appointment; history: AppointmentStatusHistory[] }>(
      `/api/admin/appointments/${id}`
    );
    setDetailApt(res.appointment);
    setDetailHistory(res.history);
    setReassignStaffId(res.appointment.staffId);
    setReschDate(res.appointment.dateKarachi);
    setReschTime('');
    setDetailOpen(true);
  };

  const handleStatusChange = async (status: AppointmentStatus) => {
    if (!detailApt) return;
    setDetailBusy(true);
    setDetailErr('');
    setDetailMsg('');
    try {
      await apiRequest(`/api/admin/appointments/${detailApt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await openDetail(detailApt.id);
      await loadAppointments();
      setDetailMsg(`Status updated to ${STATUS_LABELS[status]}.`);
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setDetailBusy(false);
    }
  };

  const handleReassign = async () => {
    if (!detailApt || !reassignStaffId) return;
    setDetailBusy(true);
    setDetailErr('');
    setDetailMsg('');
    try {
      await apiRequest(`/api/admin/appointments/${detailApt.id}/reassign`, {
        method: 'PATCH',
        body: JSON.stringify({ staffId: reassignStaffId }),
      });
      await openDetail(detailApt.id);
      await loadAppointments();
      setDetailMsg('Staff member reassigned.');
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Reassignment failed.');
    } finally {
      setDetailBusy(false);
    }
  };

  const handleReschedule = async () => {
    if (!detailApt || !reschTime) return;
    setDetailBusy(true);
    setDetailErr('');
    setDetailMsg('');
    try {
      await apiRequest(`/api/admin/appointments/${detailApt.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({ dateKarachi: reschDate, startTimeKarachi: reschTime }),
      });
      await openDetail(detailApt.id);
      await loadAppointments();
      setDetailMsg('Appointment rescheduled.');
    } catch (err) {
      setDetailErr(err instanceof Error ? err.message : 'Reschedule failed.');
    } finally {
      setDetailBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cServiceIds.length === 0 || !cTime) {
      setCreateErr('Select at least one service and an available time slot.');
      return;
    }
    setCreating(true);
    setCreateErr('');
    try {
      await apiRequest('/api/admin/appointments', {
        method: 'POST',
        body: JSON.stringify({
          customerFullName: cName,
          customerPhone: cPhone,
          customerEmail: cEmail || undefined,
          customerIdOverride: prefillCustomer?.id,
          serviceIds: cServiceIds,
          dateKarachi: cDate,
          startTimeKarachi: cTime,
          preferredStaffId: cStaffId || undefined,
          status: cStatus,
        }),
      });
      setCreateOpen(false);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCServiceIds([]);
      setCTime('');
      setCStaffId('');
      onClearPrefill?.();
      await loadAppointments();
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Failed to create appointment.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Appointments
          </h1>
          <p className="text-xs text-[#595552] mt-1 tabular-nums">{total} total records</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> New Appointment
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-[#E8DFD5] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#595552] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Name, phone, reference..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E8DFD5]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending Approval</option>
          <option value="confirmed">Confirmed</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="no_show">No Show</option>
        </select>
        <select
          value={staffFilter}
          onChange={(e) => {
            setPage(1);
            setStaffFilter(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
        >
          <option value="all">All Specialists</option>
          {staffList.map((s) => (
            <option key={s.id} value={s.id}>{s.fullName}</option>
          ))}
        </select>
        <select
          value={serviceFilter}
          onChange={(e) => {
            setPage(1);
            setServiceFilter(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
        >
          <option value="all">All Services</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setPage(1);
            setDateFilter(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums"
        />
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
            <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading appointments...
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#595552]">
            No appointments match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FFFCF7] border-b border-[#E8DFD5] text-xs font-semibold text-[#595552]">
                <tr>
                  <th className="px-4 py-3 text-left">Ref</th>
                  <th className="px-4 py-3 text-left">Guest</th>
                  <th className="px-4 py-3 text-left">Date & Time</th>
                  <th className="px-4 py-3 text-left">Services</th>
                  <th className="px-4 py-3 text-left">Specialist</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD5]">
                {items.map((a) => (
                  <tr key={a.id} className="hover:bg-[#FFFCF7]">
                    <td className="px-4 py-3 font-mono text-xs text-[#595552] whitespace-nowrap">
                      {a.reference}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#292929]">{a.customerNameSnapshot}</p>
                      <p className="text-xs text-[#595552] tabular-nums">
                        {formatPhoneDisplay(a.customerPhoneSnapshot)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                      <p className="font-medium text-[#292929]">{formatDateDisplay(a.dateKarachi)}</p>
                      <p className="text-[#595552]">
                        {formatTime12h(a.startTimeKarachi)} – {formatTime12h(a.endTimeKarachi)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#292929] max-w-[220px] truncate">
                      {a.services.map((s) => s.serviceName).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#292929] whitespace-nowrap">
                      {a.staffNameSnapshot}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-semibold text-[#292929] tabular-nums whitespace-nowrap">
                      {formatPkr(a.totalPricePkr)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={a.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(a.id)}
                        className="text-xs font-medium text-[#B76E79] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#E8DFD5] flex items-center justify-between text-xs text-[#595552]">
            <span className="tabular-nums">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-[#E8DFD5] disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-[#E8DFD5] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Appointment Details & Actions Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailApt ? `Appointment ${detailApt.reference}` : 'Appointment Details'}
        subtitle={detailApt ? `${detailApt.customerNameSnapshot} · ${formatPhoneDisplay(detailApt.customerPhoneSnapshot)}` : undefined}
        maxWidth="max-w-2xl"
      >
        {detailApt && (
          <div className="space-y-6 text-sm">
            {detailMsg && <div className="p-3 rounded-lg bg-[#ECF6F1] text-xs text-[#1D543D]">{detailMsg}</div>}
            {detailErr && <div className="p-3 rounded-lg bg-[#FCEEEE] text-xs text-[#8A2E2E]">{detailErr}</div>}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[#E8DFD5]">
              <div>
                <p className="text-xs text-[#595552]">Status</p>
                <StatusText status={detailApt.status} />
              </div>
              <div>
                <p className="text-xs text-[#595552]">Date</p>
                <p className="font-medium tabular-nums">{formatDateDisplay(detailApt.dateKarachi)}</p>
              </div>
              <div>
                <p className="text-xs text-[#595552]">Time</p>
                <p className="font-medium tabular-nums">
                  {formatTime12h(detailApt.startTimeKarachi)} – {formatTime12h(detailApt.endTimeKarachi)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#595552]">Total</p>
                <p className="font-semibold tabular-nums">{formatPkr(detailApt.totalPricePkr)}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#595552] mb-2">Booked Services (Historical Snapshot)</p>
              <ul className="divide-y divide-[#E8DFD5]">
                {detailApt.services.map((s) => (
                  <li key={s.serviceId} className="py-1.5 flex justify-between text-xs">
                    <span>{s.serviceName} ({formatDuration(s.durationMinutes)})</span>
                    <span className="tabular-nums font-medium">{formatPkr(s.pricePkr)}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Status Actions */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#595552]">Update Status</p>
              <div className="flex flex-wrap gap-2">
                {(['confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'] as AppointmentStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={detailBusy || detailApt.status === st}
                    onClick={() => handleStatusChange(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-smooth cursor-pointer disabled:opacity-40 ${
                      st === 'cancelled'
                        ? 'border-[#EAC2C2] text-[#8A2E2E] hover:bg-[#FCEEEE]'
                        : 'border-[#E8DFD5] text-[#292929] hover:border-[#B76E79]'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            {/* Reassign Staff */}
            <div className="pt-4 border-t border-[#E8DFD5] flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-[#595552] mb-1">
                  Assigned Specialist (validated for expertise & availability)
                </label>
                <select
                  value={reassignStaffId}
                  onChange={(e) => setReassignStaffId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
                >
                  {staffList.filter((s) => s.isActive).map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} — {s.designation}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={detailBusy || reassignStaffId === detailApt.staffId}
                onClick={handleReassign}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#292929] text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                Reassign
              </button>
            </div>

            {/* Reschedule */}
            <div className="pt-4 border-t border-[#E8DFD5] space-y-3">
              <p className="text-xs font-semibold text-[#595552]">Reschedule (collision-protected)</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="date"
                  value={reschDate}
                  onChange={(e) => setReschDate(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums"
                />
                <select
                  value={reschTime}
                  onChange={(e) => setReschTime(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white tabular-nums"
                >
                  <option value="">Choose available slot...</option>
                  {reschSlots.filter((s) => s.available).map((s) => (
                    <option key={s.startTimeKarachi} value={s.startTimeKarachi}>
                      {formatTime12h(s.startTimeKarachi)} – {formatTime12h(s.endTimeKarachi)} ({s.availableStaffCount} open)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={detailBusy || !reschTime}
                  onClick={handleReschedule}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  Save New Time
                </button>
              </div>
            </div>

            {/* Status History */}
            <div className="pt-4 border-t border-[#E8DFD5]">
              <p className="text-xs font-semibold text-[#595552] mb-2">Status History</p>
              <ul className="space-y-1.5 text-xs text-[#595552] max-h-40 overflow-y-auto">
                {detailHistory.map((h) => (
                  <li key={h.id} className="flex justify-between gap-3">
                    <span>
                      <strong className="text-[#292929]">{h.fromStatus ? `${h.fromStatus} → ` : ''}{h.toStatus}</strong>
                      {h.reason ? ` · ${h.reason}` : ''}
                    </span>
                    <span className="tabular-nums whitespace-nowrap">{h.changedBy}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Create Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          onClearPrefill?.();
        }}
        title="Create Manual Appointment"
        subtitle="Uses the same overlap prevention and automatic staff assignment engine."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-sm">
          {createErr && <div className="p-3 rounded-lg bg-[#FCEEEE] text-xs text-[#8A2E2E]">{createErr}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Guest Name *</label>
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Number *</label>
              <input
                type="tel"
                required
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="03001234567"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Select Services *</label>
            <div className="max-h-40 overflow-y-auto border border-[#E8DFD5] rounded-lg divide-y divide-[#E8DFD5]">
              {services.filter((s) => s.isActive).map((s) => {
                const checked = cServiceIds.includes(s.id);
                return (
                  <label key={s.id} className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-[#FFFCF7]">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                        className="accent-[#B76E79]"
                      />
                      <span>{s.name}</span>
                    </span>
                    <span className="tabular-nums text-[#595552]">
                      {formatPkr(s.pricePkr)} · {s.durationMinutes}m
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Date *</label>
              <input
                type="date"
                required
                value={cDate}
                onChange={(e) => {
                  setCDate(e.target.value);
                  setCTime('');
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Available Slot *</label>
              <select
                required
                value={cTime}
                onChange={(e) => setCTime(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white tabular-nums"
              >
                <option value="">Select slot...</option>
                {cSlots.filter((s) => s.available).map((s) => (
                  <option key={s.startTimeKarachi} value={s.startTimeKarachi}>
                    {formatTime12h(s.startTimeKarachi)} – {formatTime12h(s.endTimeKarachi)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Specialist (optional)</label>
              <select
                value={cStaffId}
                onChange={(e) => setCStaffId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
              >
                <option value="">Auto-assign best available</option>
                {staffList.filter((s) => s.isActive).map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#E8DFD5]">
            <select
              value={cStatus}
              onChange={(e) => setCStatus(e.target.value as 'confirmed' | 'pending')}
              className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
            >
              <option value="confirmed">Create as Confirmed</option>
              <option value="pending">Create as Pending</option>
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-[#E8DFD5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white disabled:opacity-50"
              >
                {creating ? 'Saving...' : 'Create Appointment'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
