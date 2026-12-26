import React, { useEffect, useState } from 'react';
import { AlertCircle, Calendar, Clock, Loader2 } from 'lucide-react';
import type { AppointmentStatus, AvailabilitySlot } from '../../../shared/types';
import { formatDateDisplay, formatDuration, formatPhoneDisplay, formatPkr, formatTime12h, todayKarachiDateStr } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { StatusText } from '../ui/StatusText';
import { Modal } from '../ui/Modal';

interface LookupAppointment {
  id: string;
  reference: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  services: { serviceId: string; serviceName: string; categoryName: string; pricePkr: number; durationMinutes: number }[];
  totalPricePkr: number;
  totalDurationMinutes: number;
  dateKarachi: string;
  startTimeKarachi: string;
  endTimeKarachi: string;
  specialRequests?: string;
  status: AppointmentStatus;
}

interface MyAppointmentsPageProps {
  prefillRef?: string;
  prefillPhone?: string;
}

export const MyAppointmentsPage: React.FC<MyAppointmentsPageProps> = ({
  prefillRef = '',
  prefillPhone = '',
}) => {
  const [reference, setReference] = useState(prefillRef);
  const [phone, setPhone] = useState(prefillPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [appointment, setAppointment] = useState<LookupAppointment | null>(null);
  const [policies, setPolicies] = useState<{
    cancellationNoticeHours: number;
    rescheduleNoticeHours: number;
    cancellationPolicyText: string;
    reschedulePolicyText: string;
  } | null>(null);

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Reschedule modal
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [newDate, setNewDate] = useState(todayKarachiDateStr());
  const [newSlots, setNewSlots] = useState<AvailabilitySlot[]>([]);
  const [newTime, setNewTime] = useState('');
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsMessage, setSlotsMessage] = useState('');

  const handleLookup = async (refVal = reference, phoneVal = phone) => {
    if (!refVal.trim() || !phoneVal.trim()) {
      setError('Enter both your booking reference and registered phone number.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      const data = await apiRequest<{
        appointment: LookupAppointment;
        policies: typeof policies;
      }>('/api/appointments/lookup', {
        method: 'POST',
        body: JSON.stringify({ reference: refVal.trim(), phone: phoneVal.trim() }),
      });
      setAppointment(data.appointment);
      setPolicies(data.policies);
    } catch (err) {
      setAppointment(null);
      setError(err instanceof Error ? err.message : 'Unable to locate appointment.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (prefillRef && prefillPhone) {
      handleLookup(prefillRef, prefillPhone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillRef, prefillPhone]);

  useEffect(() => {
    if (!rescheduleOpen || !appointment) return;
    let active = true;
    setSlotsLoading(true);
    setSlotsMessage('');
    setNewTime('');
    const sids = appointment.services.map((s) => s.serviceId).join(',');
    apiRequest<{ isClosed: boolean; closureReason?: string; slots: AvailabilitySlot[] }>(
      `/api/availability?date=${encodeURIComponent(newDate)}&serviceIds=${encodeURIComponent(sids)}&excludeAppointmentId=${encodeURIComponent(appointment.id)}`
    )
      .then((res) => {
        if (!active) return;
        if (res.isClosed) {
          setSlotsMessage(res.closureReason || 'Closed on this date.');
          setNewSlots([]);
        } else {
          setNewSlots(res.slots);
        }
      })
      .catch((err) => {
        if (active) setSlotsMessage(err instanceof Error ? err.message : 'Failed to load slots.');
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rescheduleOpen, newDate, appointment]);

  const confirmCancel = async () => {
    if (!appointment) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ appointment: LookupAppointment }>('/api/appointments/lookup/cancel', {
        method: 'POST',
        body: JSON.stringify({
          reference: appointment.reference,
          phone: phone.trim() || appointment.customerPhoneSnapshot,
          reason: cancelReason,
        }),
      });
      setAppointment(res.appointment);
      setCancelOpen(false);
      setSuccessMsg('Your appointment has been cancelled and the reserved time slot has been released.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel appointment.');
      setCancelOpen(false);
    } finally {
      setActionBusy(false);
    }
  };

  const confirmReschedule = async () => {
    if (!appointment || !newTime) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ appointment: LookupAppointment }>('/api/appointments/lookup/reschedule', {
        method: 'POST',
        body: JSON.stringify({
          reference: appointment.reference,
          phone: phone.trim() || appointment.customerPhoneSnapshot,
          dateKarachi: newDate,
          startTimeKarachi: newTime,
        }),
      });
      setAppointment(res.appointment);
      setRescheduleOpen(false);
      setSuccessMsg('Your appointment has been rescheduled successfully.');
    } catch (err) {
      setSlotsMessage(err instanceof Error ? err.message : 'Could not reschedule appointment.');
    } finally {
      setActionBusy(false);
    }
  };

  const canModify =
    appointment &&
    (appointment.status === 'pending' || appointment.status === 'confirmed');

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-12">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
          Guest Portal
        </p>
        <h1 className="font-serif text-4xl font-medium text-[#292929] mb-2">
          My Appointments
        </h1>
        <p className="text-sm text-[#595552]">
          Enter your unique booking reference and registered Pakistani mobile number to view, reschedule, or cancel your visit.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleLookup();
        }}
        className="bg-white rounded-xl border border-[#E8DFD5] p-6 mb-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-5">
          <label htmlFor="lk-ref" className="block text-xs font-semibold text-[#292929] mb-1.5">
            Booking Reference
          </label>
          <input
            id="lk-ref"
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value.toUpperCase())}
            placeholder="BQ-XXXXXXXX"
            className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="lk-phone" className="block text-xs font-semibold text-[#292929] mb-1.5">
            Phone Number
          </label>
          <input
            id="lk-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="03001234567"
            className="w-full px-3.5 py-2.5 text-sm tabular-nums rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Find Booking
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-sm text-[#8A2E2E] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-6 p-4 rounded-xl bg-[#ECF6F1] border border-[#B8DEC9] text-sm text-[#1D543D]">
          {successMsg}
        </div>
      )}

      {appointment && (
        <div className="bg-white rounded-xl border border-[#E8DFD5] p-6 sm:p-8 space-y-6 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E8DFD5]">
            <div>
              <p className="font-mono text-xs text-[#595552]">{appointment.reference}</p>
              <h2 className="font-serif text-3xl font-medium text-[#292929] mt-0.5">
                {appointment.customerNameSnapshot}
              </h2>
              <p className="text-xs text-[#595552] tabular-nums mt-0.5">
                {formatPhoneDisplay(appointment.customerPhoneSnapshot)}
              </p>
            </div>
            <StatusText status={appointment.status} className="text-sm" />
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-[#292929] tabular-nums">
            <span className="inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#B76E79]" />
              {formatDateDisplay(appointment.dateKarachi)}
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#B76E79]" />
              {formatTime12h(appointment.startTimeKarachi)} – {formatTime12h(appointment.endTimeKarachi)} ({formatDuration(appointment.totalDurationMinutes)})
            </span>
          </div>

          <ul className="divide-y divide-[#E8DFD5] border-y border-[#E8DFD5]">
            {appointment.services.map((s) => (
              <li key={s.serviceId} className="py-3 flex justify-between text-sm">
                <span className="text-[#292929]">{s.serviceName}</span>
                <span className="font-medium text-[#292929] tabular-nums">{formatPkr(s.pricePkr)}</span>
              </li>
            ))}
          </ul>

          <div className="flex justify-between items-baseline">
            <span className="text-sm font-semibold text-[#292929]">Estimated Total</span>
            <span className="font-serif text-2xl font-semibold text-[#292929] tabular-nums">
              {formatPkr(appointment.totalPricePkr)}
            </span>
          </div>

          {policies && canModify && (
            <p className="text-xs text-[#595552] bg-[#FFFCF7] rounded-lg p-3.5 border border-[#E8DFD5]">
              {policies.cancellationPolicyText} {policies.reschedulePolicyText}
            </p>
          )}

          {canModify && (
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setNewDate(appointment.dateKarachi);
                  setRescheduleOpen(true);
                }}
                className="px-5 py-2.5 rounded-lg bg-[#292929] text-white text-sm font-medium hover:bg-[#B76E79] transition-smooth cursor-pointer"
              >
                Reschedule Appointment
              </button>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="px-5 py-2.5 rounded-lg border border-[#EAC2C2] text-[#8A2E2E] text-sm font-medium hover:bg-[#FCEEEE] transition-smooth cursor-pointer"
              >
                Cancel Appointment
              </button>
            </div>
          )}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel Appointment"
        subtitle="Your reserved time slot will be released immediately."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="cn-reason" className="block text-xs font-semibold text-[#292929] mb-1.5">
              Reason (optional)
            </label>
            <textarea
              id="cn-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Let us know if plans changed..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E8DFD5]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-[#E8DFD5] text-[#292929]"
            >
              Keep Booking
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={confirmCancel}
              className="px-4 py-2 text-sm rounded-lg bg-[#8A2E2E] text-white font-medium disabled:opacity-60"
            >
              {actionBusy ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        title="Reschedule Appointment"
        subtitle="Select a new date and an actually available time slot."
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="rs-date" className="block text-xs font-semibold text-[#292929] mb-1.5">
              New Date
            </label>
            <input
              id="rs-date"
              type="date"
              min={todayKarachiDateStr()}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E8DFD5] tabular-nums"
            />
          </div>

          {slotsLoading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm text-[#595552]">
              <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading live slots...
            </div>
          ) : slotsMessage ? (
            <p className="text-sm text-[#8A2E2E] bg-[#FCEEEE] p-3 rounded-lg">{slotsMessage}</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto">
              {newSlots.map((slot) => (
                <button
                  key={slot.startTimeKarachi}
                  type="button"
                  disabled={!slot.available}
                  onClick={() => setNewTime(slot.startTimeKarachi)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium tabular-nums ${
                    newTime === slot.startTimeKarachi
                      ? 'bg-[#292929] text-white'
                      : !slot.available
                      ? 'bg-[#F5F1EC] text-[#B0A7A0] line-through cursor-not-allowed'
                      : 'border border-[#E8DFD5] text-[#292929] hover:border-[#B76E79] cursor-pointer'
                  }`}
                >
                  {formatTime12h(slot.startTimeKarachi)}
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E8DFD5]">
            <button
              type="button"
              onClick={() => setRescheduleOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-[#E8DFD5]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!newTime || actionBusy}
              onClick={confirmReschedule}
              className="px-5 py-2 text-sm rounded-lg bg-[#B76E79] text-white font-medium disabled:opacity-50"
            >
              {actionBusy ? 'Updating...' : 'Save New Time'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
