import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus, Trash2 } from 'lucide-react';
import type {
  ServiceItem,
  StaffBreak,
  StaffLeave,
  StaffMember,
  StaffSchedule,
} from '../../../shared/types';
import { DAY_NAMES, formatPhoneDisplay, formatTime12h, todayKarachiDateStr } from '../../../shared/phone';
import { apiRequest, ApiError } from '../../lib/api';
import { Modal } from '../ui/Modal';

interface StaffWithCounts extends StaffMember {
  completedCount: number;
  upcomingCount: number;
}

interface AdminStaffProps {
  initialTab: 'staff' | 'schedules';
}

export const AdminStaff: React.FC<AdminStaffProps> = ({ initialTab }) => {
  const [tab, setTab] = useState<'staff' | 'schedules'>(initialTab);
  const [staff, setStaff] = useState<StaffWithCounts[]>([]);
  const [schedules, setSchedules] = useState<StaffSchedule[]>([]);
  const [breaks, setBreaks] = useState<StaffBreak[]>([]);
  const [leaves, setLeaves] = useState<StaffLeave[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStaffId, setSelectedStaffId] = useState('');

  // Add/Edit staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [fName, setFName] = useState('');
  const [fRole, setFRole] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fServiceIds, setFServiceIds] = useState<string[]>([]);
  const [fActive, setFActive] = useState(true);
  const [staffErr, setStaffErr] = useState('');

  // Schedule feedback / conflict warning
  const [conflictMsg, setConflictMsg] = useState('');
  const [scheduleMsg, setScheduleMsg] = useState('');

  // Break form
  const [bLabel, setBLabel] = useState('Lunch Break');
  const [bStart, setBStart] = useState('14:00');
  const [bEnd, setBEnd] = useState('14:45');

  // Leave form
  const [lDate, setLDate] = useState(todayKarachiDateStr());
  const [lFullDay, setLFullDay] = useState(true);
  const [lStart, setLStart] = useState('14:00');
  const [lEnd, setLEnd] = useState('18:00');
  const [lReason, setLReason] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        staff: StaffWithCounts[];
        schedules: StaffSchedule[];
        breaks: StaffBreak[];
        leaves: StaffLeave[];
        services: ServiceItem[];
      }>('/api/admin/staff');
      setStaff(res.staff);
      setSchedules(res.schedules);
      setBreaks(res.breaks);
      setLeaves(res.leaves);
      setServices(res.services);
      if (!selectedStaffId && res.staff[0]) setSelectedStaffId(res.staff[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedStaffId]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openNewStaff = () => {
    setEditing(null);
    setFName('');
    setFRole('');
    setFPhone('');
    setFEmail('');
    setFServiceIds([]);
    setFActive(true);
    setStaffErr('');
    setStaffModalOpen(true);
  };

  const openEditStaff = (st: StaffMember) => {
    setEditing(st);
    setFName(st.fullName);
    setFRole(st.designation);
    setFPhone(st.phone);
    setFEmail(st.email || '');
    setFServiceIds(st.serviceIds);
    setFActive(st.isActive);
    setStaffErr('');
    setStaffModalOpen(true);
  };

  const saveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffErr('');
    try {
      const payload = {
        fullName: fName,
        designation: fRole,
        phone: fPhone,
        email: fEmail || undefined,
        serviceIds: fServiceIds,
        isActive: fActive,
      };
      if (editing) {
        await apiRequest(`/api/admin/staff/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setStaffModalOpen(false);
      await load();
    } catch (err) {
      setStaffErr(err instanceof Error ? err.message : 'Could not save staff member.');
    }
  };

  const updateScheduleDay = async (dayOfWeek: number, isWorkingDay: boolean, startTime: string, endTime: string, acknowledge = false) => {
    setConflictMsg('');
    setScheduleMsg('');
    try {
      await apiRequest(`/api/admin/staff/${selectedStaffId}/schedule`, {
        method: 'PUT',
        body: JSON.stringify({
          dayOfWeek,
          isWorkingDay,
          startTime,
          endTime,
          acknowledgeConflicts: acknowledge,
        }),
      });
      setScheduleMsg(`${DAY_NAMES[dayOfWeek]} schedule updated.`);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
      } else {
        setConflictMsg(err instanceof Error ? err.message : 'Failed to update schedule.');
      }
    }
  };

  const addBreak = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) return;
    await apiRequest(`/api/admin/staff/${selectedStaffId}/breaks`, {
      method: 'POST',
      body: JSON.stringify({ label: bLabel, startTime: bStart, endTime: bEnd }),
    });
    await load();
  };

  const deleteBreak = async (id: string) => {
    await apiRequest(`/api/admin/breaks/${id}`, { method: 'DELETE' });
    await load();
  };

  const addLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) return;
    setConflictMsg('');
    setScheduleMsg('');
    try {
      await apiRequest(`/api/admin/staff/${selectedStaffId}/leaves`, {
        method: 'POST',
        body: JSON.stringify({
          date: lDate,
          isFullDay: lFullDay,
          startTime: lFullDay ? undefined : lStart,
          endTime: lFullDay ? undefined : lEnd,
          reason: lReason || 'Leave',
        }),
      });
      setLReason('');
      setScheduleMsg('Leave recorded.');
      await load();
    } catch (err) {
      setConflictMsg(err instanceof Error ? err.message : 'Could not add leave.');
    }
  };

  const deleteLeave = async (id: string) => {
    await apiRequest(`/api/admin/leaves/${id}`, { method: 'DELETE' });
    await load();
  };

  const selBreaks = breaks.filter((b) => b.staffId === selectedStaffId);
  const selLeaves = leaves.filter((l) => l.staffId === selectedStaffId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            {tab === 'staff' ? 'Staff Management' : 'Staff Schedules & Leave'}
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            Availability automatically respects staff expertise, weekly hours, breaks, and leave records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E8DFD5] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setTab('staff')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'staff' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Staff Roster
            </button>
            <button
              type="button"
              onClick={() => setTab('schedules')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'schedules' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Schedules & Leave
            </button>
          </div>
          {tab === 'staff' && (
            <button
              type="button"
              onClick={openNewStaff}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Staff
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
          <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading staff...
        </div>
      ) : tab === 'staff' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {staff.map((st) => (
            <div key={st.id} className={`rounded-xl bg-white border border-[#E8DFD5] p-5 space-y-3 ${!st.isActive ? 'opacity-65' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] text-[#595552]">{st.code}</p>
                  <h2 className="font-serif text-2xl font-medium text-[#292929]">{st.fullName}</h2>
                  <p className="text-xs text-[#595552]">{st.designation}</p>
                </div>
                <span className={`text-xs font-semibold ${st.isActive ? 'text-[#215C44]' : 'text-[#8A2E2E]'}`}>
                  {st.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-[#595552] tabular-nums">
                {formatPhoneDisplay(st.phone)} {st.email ? `· ${st.email}` : ''}
              </p>
              <div className="text-xs text-[#292929] tabular-nums pt-2 border-t border-[#E8DFD5] flex justify-between">
                <span>{st.serviceIds.length} assigned services</span>
                <span>{st.completedCount} completed · {st.upcomingCount} upcoming</span>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openEditStaff(st)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#E8DFD5] hover:border-[#B76E79] cursor-pointer"
                >
                  Edit Profile & Services
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStaffId(st.id);
                    setTab('schedules');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#FFFCF7] border border-[#E8DFD5] hover:border-[#B76E79] cursor-pointer"
                >
                  Manage Schedule
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {staff.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedStaffId(st.id);
                  setConflictMsg('');
                  setScheduleMsg('');
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg cursor-pointer ${
                  selectedStaffId === st.id
                    ? 'bg-[#292929] text-white'
                    : 'bg-white border border-[#E8DFD5] text-[#595552]'
                }`}
              >
                {st.fullName}
              </button>
            ))}
          </div>

          {conflictMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-xs text-[#8A2E2E] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{conflictMsg}</span>
            </div>
          )}
          {scheduleMsg && (
            <div className="p-3.5 rounded-xl bg-[#ECF6F1] border border-[#B8DEC9] text-xs text-[#1D543D]">
              {scheduleMsg}
            </div>
          )}

          {/* Weekly Schedule Grid */}
          <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8DFD5]">
              <h2 className="font-serif text-2xl font-medium text-[#292929]">Weekly Working Hours</h2>
            </div>
            <div className="divide-y divide-[#E8DFD5]">
              {DAY_NAMES.map((dayName, idx) => {
                const sch = schedules.find((s) => s.staffId === selectedStaffId && s.dayOfWeek === idx && !s.specialDate) || {
                  isWorkingDay: false,
                  startTime: '10:00',
                  endTime: '20:00',
                };
                return (
                  <div key={dayName} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-[#292929] w-28">{dayName}</span>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sch.isWorkingDay}
                        onChange={(e) => updateScheduleDay(idx, e.target.checked, sch.startTime, sch.endTime)}
                        className="accent-[#B76E79]"
                      />
                      <span>{sch.isWorkingDay ? 'Working' : 'Day Off'}</span>
                    </label>
                    <div className="flex items-center gap-2 tabular-nums">
                      <input
                        type="time"
                        disabled={!sch.isWorkingDay}
                        value={sch.startTime}
                        onChange={(e) => updateScheduleDay(idx, sch.isWorkingDay, e.target.value, sch.endTime)}
                        className="px-2 py-1 rounded border border-[#E8DFD5] disabled:opacity-40"
                      />
                      <span>to</span>
                      <input
                        type="time"
                        disabled={!sch.isWorkingDay}
                        value={sch.endTime}
                        onChange={(e) => updateScheduleDay(idx, sch.isWorkingDay, sch.startTime, e.target.value)}
                        className="px-2 py-1 rounded border border-[#E8DFD5] disabled:opacity-40"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Breaks */}
            <div className="bg-white rounded-xl border border-[#E8DFD5] p-5 space-y-4">
              <h2 className="font-serif text-2xl font-medium text-[#292929]">Daily Breaks</h2>
              <form onSubmit={addBreak} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input type="text" required value={bLabel} onChange={(e) => setBLabel(e.target.value)} placeholder="Label" className="px-2.5 py-1.5 text-xs rounded border border-[#E8DFD5]" />
                <input type="time" required value={bStart} onChange={(e) => setBStart(e.target.value)} className="px-2.5 py-1.5 text-xs rounded border border-[#E8DFD5] tabular-nums" />
                <input type="time" required value={bEnd} onChange={(e) => setBEnd(e.target.value)} className="px-2.5 py-1.5 text-xs rounded border border-[#E8DFD5] tabular-nums" />
                <button type="submit" className="px-3 py-1.5 text-xs font-medium rounded bg-[#292929] text-white cursor-pointer">Add Break</button>
              </form>
              <ul className="divide-y divide-[#E8DFD5] text-xs">
                {selBreaks.length === 0 ? (
                  <li className="py-3 text-[#8E8680]">No break periods configured.</li>
                ) : (
                  selBreaks.map((b) => (
                    <li key={b.id} className="py-2 flex items-center justify-between">
                      <span className="tabular-nums">
                        <strong className="text-[#292929]">{b.label}</strong> · {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}
                      </span>
                      <button type="button" onClick={() => deleteBreak(b.id)} aria-label="Remove break" className="p-1 text-[#8E8680] hover:text-[#8A2E2E] cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>

            {/* Leave Records */}
            <div className="bg-white rounded-xl border border-[#E8DFD5] p-5 space-y-4">
              <h2 className="font-serif text-2xl font-medium text-[#292929]">Leave Records</h2>
              <form onSubmit={addLeave} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" required value={lDate} onChange={(e) => setLDate(e.target.value)} className="px-2.5 py-1.5 rounded border border-[#E8DFD5] tabular-nums" />
                  <input type="text" value={lReason} onChange={(e) => setLReason(e.target.value)} placeholder="Reason" className="px-2.5 py-1.5 rounded border border-[#E8DFD5]" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={lFullDay} onChange={(e) => setLFullDay(e.target.checked)} className="accent-[#B76E79]" />
                    Full day
                  </label>
                  {!lFullDay && (
                    <>
                      <input type="time" value={lStart} onChange={(e) => setLStart(e.target.value)} className="px-2 py-1 rounded border border-[#E8DFD5] tabular-nums" />
                      <span>to</span>
                      <input type="time" value={lEnd} onChange={(e) => setLEnd(e.target.value)} className="px-2 py-1 rounded border border-[#E8DFD5] tabular-nums" />
                    </>
                  )}
                  <button type="submit" className="ml-auto px-3 py-1.5 rounded bg-[#B76E79] text-white font-medium cursor-pointer">Record Leave</button>
                </div>
              </form>
              <ul className="divide-y divide-[#E8DFD5] text-xs">
                {selLeaves.length === 0 ? (
                  <li className="py-3 text-[#8E8680]">No leave recorded.</li>
                ) : (
                  selLeaves.map((lv) => (
                    <li key={lv.id} className="py-2 flex items-center justify-between">
                      <span className="tabular-nums">
                        <strong className="text-[#292929]">{lv.date}</strong> · {lv.isFullDay ? 'Full day' : `${lv.startTime}–${lv.endTime}`} · {lv.reason}
                      </span>
                      <button type="button" onClick={() => deleteLeave(lv.id)} aria-label="Remove leave" className="p-1 text-[#8E8680] hover:text-[#8A2E2E] cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Staff Add/Edit Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editing ? 'Edit Staff Member' : 'Add Staff Member'}
      >
        <form onSubmit={saveStaff} className="space-y-4 text-sm">
          {staffErr && <div className="p-3 rounded-lg bg-[#FCEEEE] text-xs text-[#8A2E2E]">{staffErr}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name *</label>
              <input type="text" required value={fName} onChange={(e) => setFName(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Designation *</label>
              <input type="text" required value={fRole} onChange={(e) => setFRole(e.target.value)} placeholder="Senior Hair Stylist" className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone *</label>
              <input type="tel" required value={fPhone} onChange={(e) => setFPhone(e.target.value)} placeholder="03001234567" className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email (optional)</label>
              <input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Assigned Services / Expertise</label>
            <div className="max-h-44 overflow-y-auto border border-[#E8DFD5] rounded-lg divide-y divide-[#E8DFD5]">
              {services.map((s) => {
                const checked = fServiceIds.includes(s.id);
                return (
                  <label key={s.id} className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-[#FFFCF7]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setFServiceIds((prev) =>
                          checked ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                        )
                      }
                      className="accent-[#B76E79]"
                    />
                    <span>{s.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={fActive} onChange={(e) => setFActive(e.target.checked)} className="accent-[#B76E79]" />
            Active Staff Member
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E8DFD5]">
            <button type="button" onClick={() => setStaffModalOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-[#E8DFD5]">Cancel</button>
            <button type="submit" className="px-5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white">Save Staff</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
