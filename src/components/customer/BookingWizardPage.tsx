import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Loader2,
  Trash2,
} from 'lucide-react';
import type {
  AppointmentStatus,
  AvailabilitySlot,
  SalonHoliday,
  SalonSettings,
  ServiceCategory,
  ServiceItem,
} from '../../../shared/types';
import {
  addDaysToDateStr,
  DAY_SHORT_NAMES,
  formatDateDisplay,
  formatDuration,
  formatPkr,
  formatTime12h,
  getKarachiDayOfWeek,
  normalizePakistaniPhone,
  timeStrToMinutes,
  minutesToTimeStr,
  todayKarachiDateStr,
} from '../../../shared/phone';
import { apiRequest, ApiError } from '../../lib/api';

export interface BookingConfirmationData {
  appointment: {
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
  };
  salonContact: {
    salonName: string;
    phone: string;
    whatsapp: string;
    address: string;
    city: string;
    cancellationPolicyText: string;
    reschedulePolicyText: string;
  };
}

interface BookingWizardPageProps {
  settings: SalonSettings | null;
  categories: ServiceCategory[];
  services: ServiceItem[];
  holidays: SalonHoliday[];
  selectedServiceIds: string[];
  onToggleService: (serviceId: string) => void;
  onConfirmed: (data: BookingConfirmationData) => void;
}

const STEPS = [
  { id: 1, title: 'Select Services' },
  { id: 2, title: 'Date & Time' },
  { id: 3, title: 'Your Details' },
  { id: 4, title: 'Review & Confirm' },
] as const;

export const BookingWizardPage: React.FC<BookingWizardPageProps> = ({
  settings,
  categories,
  services,
  holidays,
  selectedServiceIds,
  onToggleService,
  onConfirmed,
}) => {
  const [step, setStep] = useState<number>(selectedServiceIds.length > 0 ? 2 : 1);
  const [serviceFilterCat, setServiceFilterCat] = useState<string>('all');

  const todayStr = useMemo(() => todayKarachiDateStr(), []);
  const maxDays = settings?.maxAdvanceBookingDays || 60;
  const holidaySet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const isDateDisabled = useCallback(
    (dateStr: string): { disabled: boolean; reason?: string } => {
      if (dateStr < todayStr) return { disabled: true, reason: 'Past date' };
      if (dateStr > addDaysToDateStr(todayStr, maxDays)) {
        return { disabled: true, reason: 'Beyond booking window' };
      }
      const hol = holidays.find((h) => h.date === dateStr);
      if (hol) return { disabled: true, reason: hol.name };
      const dow = getKarachiDayOfWeek(dateStr);
      const bh = settings?.businessHours.find((h) => h.dayOfWeek === dow);
      if (!bh || !bh.isOpen) return { disabled: true, reason: 'Closed' };
      return { disabled: false };
    },
    [todayStr, maxDays, holidays, settings]
  );

  // Pick first open day as default
  const initialOpenDate = useMemo(() => {
    for (let i = 0; i < 14; i++) {
      const candidate = addDaysToDateStr(todayStr, i);
      if (!isDateDisabled(candidate).disabled) return candidate;
    }
    return todayStr;
  }, [todayStr, isDateDisabled]);

  const [selectedDate, setSelectedDate] = useState<string>(initialOpenDate);
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [closureReason, setClosureReason] = useState('');

  // Customer details (guest — no account required)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter(Boolean) as ServiceItem[],
    [selectedServiceIds, services]
  );
  const totalPricePkr = selectedServices.reduce((s, x) => s + x.pricePkr, 0);
  const totalDurationMinutes = selectedServices.reduce((s, x) => s + x.durationMinutes, 0);

  const fetchAvailability = useCallback(async () => {
    if (selectedServiceIds.length === 0 || !selectedDate) {
      setSlots([]);
      setClosureReason('');
      return;
    }
    setSlotsLoading(true);
    setSlotsError('');
    setClosureReason('');
    try {
      const data = await apiRequest<{
        isClosed: boolean;
        closureReason?: string;
        slots: AvailabilitySlot[];
      }>(
        `/api/availability?date=${encodeURIComponent(selectedDate)}&serviceIds=${encodeURIComponent(
          selectedServiceIds.join(',')
        )}`
      );
      if (data.isClosed) {
        setClosureReason(data.closureReason || 'No availability on this date.');
        setSlots([]);
        setSelectedTime('');
      } else {
        setSlots(data.slots);
        if (selectedTime && !data.slots.some((s) => s.startTimeKarachi === selectedTime && s.available)) {
          setSelectedTime('');
        }
      }
    } catch (err) {
      setSlotsError(err instanceof Error ? err.message : 'Unable to load available times.');
    } finally {
      setSlotsLoading(false);
    }
  }, [selectedDate, selectedServiceIds, selectedTime]);

  useEffect(() => {
    fetchAvailability();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, selectedServiceIds.join(',')]);

  // Calendar grid generation for current viewed month
  const calendarGrid = useMemo(() => {
    const [ty, tm] = todayStr.split('-').map(Number);
    const firstOfMonth = new Date(Date.UTC(ty, tm - 1 + calendarMonthOffset, 1));
    const year = firstOfMonth.getUTCFullYear();
    const month = firstOfMonth.getUTCMonth();
    const startWeekday = firstOfMonth.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const monthLabel = firstOfMonth.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

    const cells: ({ dateStr: string; day: number } | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, day: d });
    }
    return { monthLabel, cells };
  }, [todayStr, calendarMonthOffset]);

  const validateDetails = (): boolean => {
    if (fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return false;
    }
    if (!normalizePakistaniPhone(phone)) {
      setFormError('Please enter a valid Pakistani phone number (e.g., 03001234567 or +923001234567).');
      return false;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address or leave it blank.');
      return false;
    }
    if (!agreedToPolicies) {
      setFormError('Please agree to the booking and cancellation policies to continue.');
      return false;
    }
    setFormError('');
    return true;
  };

  const handleConfirm = async () => {
    if (submitting) return; // Prevent duplicate submissions
    setSubmitError('');
    setSubmitting(true);
    try {
      const result = await apiRequest<BookingConfirmationData>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          serviceIds: selectedServiceIds,
          dateKarachi: selectedDate,
          startTimeKarachi: selectedTime,
          customerFullName: fullName.trim(),
          customerPhone: phone.trim(),
          customerEmail: email.trim() || undefined,
          specialRequests: specialRequests.trim() || undefined,
          agreedToPolicies,
        }),
      });
      onConfirmed(result);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSubmitError(
          'That time slot was just reserved by another guest. Available times have been refreshed — please select a new time.'
        );
        setSelectedTime('');
        await fetchAvailability();
        setStep(2);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Unable to complete booking. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const visibleServices = serviceFilterCat === 'all'
    ? services
    : services.filter((s) => s.categoryId === serviceFilterCat);

  const selectedEndTime = selectedTime
    ? minutesToTimeStr(timeStrToMinutes(selectedTime) + totalDurationMinutes)
    : '';

  const availableSlotCount = slots.filter((s) => s.available).length;

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
          Online Booking
        </p>
        <h1 className="font-serif text-4xl font-medium text-[#292929]">
          Book Your Appointment
        </h1>
        <p className="text-sm text-[#595552] mt-1.5">
          No account required · Automatic specialist assignment · Pay at the salon
        </p>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10 pb-6 border-b border-[#E8DFD5]">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={s.id > step && !(s.id === 2 && selectedServiceIds.length > 0)}
                onClick={() => {
                  if (s.id === 1 || (s.id === 2 && selectedServiceIds.length > 0) || s.id < step) {
                    setStep(s.id);
                  }
                }}
                className={`w-full text-left pb-2 border-b-2 transition-smooth cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'border-[#B76E79] text-[#292929]'
                    : done
                    ? 'border-[#D4AF78] text-[#595552]'
                    : 'border-[#E8DFD5] text-[#9A928B]'
                }`}
              >
                <span className="font-mono text-xs tabular-nums block mb-0.5">
                  {done ? '✓' : `0${s.id}`}
                </span>
                <span className="text-sm font-medium whitespace-nowrap">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Main Step Area */}
        <div className="lg:col-span-8">
          {submitError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-sm text-[#8A2E2E] flex items-start gap-3"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* STEP 1: Select Services */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setServiceFilterCat('all')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    serviceFilterCat === 'all'
                      ? 'bg-[#292929] text-white'
                      : 'bg-white border border-[#E8DFD5] text-[#595552]'
                  }`}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setServiceFilterCat(cat.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      serviceFilterCat === cat.id
                        ? 'bg-[#292929] text-white'
                        : 'bg-white border border-[#E8DFD5] text-[#595552]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-[#E8DFD5] border-y border-[#E8DFD5] bg-white rounded-xl overflow-hidden">
                {visibleServices.map((srv) => {
                  const selected = selectedServiceIds.includes(srv.id);
                  const cat = catMap.get(srv.categoryId);
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => onToggleService(srv.id)}
                      className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-smooth cursor-pointer ${
                        selected ? 'bg-[#F5E1E6]/40' : 'hover:bg-[#FFFCF7]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#595552] mb-0.5">
                          {cat?.name || 'Service'} · <span className="tabular-nums">{formatDuration(srv.durationMinutes)}</span>
                        </p>
                        <p className="font-serif text-xl font-medium text-[#292929]">{srv.name}</p>
                        <p className="text-xs text-[#595552] line-clamp-1 mt-0.5">{srv.description}</p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <span className="text-sm font-semibold text-[#292929] tabular-nums">
                          {formatPkr(srv.pricePkr)}
                        </span>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center border transition-smooth ${
                            selected
                              ? 'bg-[#B76E79] border-[#B76E79] text-white'
                              : 'border-[#D4CFC9] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={selectedServiceIds.length === 0}
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] disabled:opacity-45 disabled:cursor-not-allowed transition-smooth cursor-pointer"
                >
                  Continue to Date & Time
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Calendar & Dynamic Available Time Slots (NO staff selector!) */}
          {step === 2 && (
            <div className="space-y-8">
              <div className="bg-white rounded-xl border border-[#E8DFD5] p-6">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-serif text-2xl font-medium text-[#292929]">
                    Choose a Date
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={calendarMonthOffset <= 0}
                      onClick={() => setCalendarMonthOffset((m) => Math.max(0, m - 1))}
                      className="p-2 rounded-lg border border-[#E8DFD5] text-[#292929] hover:border-[#B76E79] disabled:opacity-35 cursor-pointer"
                      aria-label="Previous month"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-medium min-w-[130px] text-center">
                      {calendarGrid.monthLabel}
                    </span>
                    <button
                      type="button"
                      disabled={calendarMonthOffset >= 3}
                      onClick={() => setCalendarMonthOffset((m) => m + 1)}
                      className="p-2 rounded-lg border border-[#E8DFD5] text-[#292929] hover:border-[#B76E79] disabled:opacity-35 cursor-pointer"
                      aria-label="Next month"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 mb-2 text-center">
                  {DAY_SHORT_NAMES.map((dn) => (
                    <div key={dn} className="text-xs font-medium text-[#595552] py-1">
                      {dn}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {calendarGrid.cells.map((cell, i) => {
                    if (!cell) return <div key={`e_${i}`} />;
                    const status = isDateDisabled(cell.dateStr);
                    const isSelected = cell.dateStr === selectedDate;
                    const isHoliday = holidaySet.has(cell.dateStr);
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={status.disabled}
                        title={status.reason}
                        onClick={() => {
                          setSelectedDate(cell.dateStr);
                          setSelectedTime('');
                        }}
                        className={`h-11 rounded-lg text-sm tabular-nums transition-smooth flex flex-col items-center justify-center ${
                          isSelected
                            ? 'bg-[#B76E79] text-white font-semibold'
                            : status.disabled
                            ? 'bg-[#F7F3EE] text-[#B3AAA2] cursor-not-allowed line-through'
                            : 'bg-white border border-[#E8DFD5] text-[#292929] hover:border-[#B76E79] cursor-pointer'
                        }`}
                      >
                        <span>{cell.day}</span>
                        {isHoliday && (
                          <span className="text-[9px] leading-none no-underline">Hol</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#595552] mt-4">
                  Past dates, closed salon days, and holidays are disabled automatically.
                </p>
              </div>

              {/* Dynamic Available Slots */}
              <div className="bg-white rounded-xl border border-[#E8DFD5] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="font-serif text-2xl font-medium text-[#292929]">
                      Available Times
                    </h2>
                    <p className="text-xs text-[#595552] mt-0.5 tabular-nums">
                      {formatDateDisplay(selectedDate, settings?.dateFormat)} · {formatDuration(totalDurationMinutes)} needed · Asia/Karachi
                    </p>
                  </div>
                  {!slotsLoading && !closureReason && (
                    <span className="text-xs font-medium text-[#215C44] tabular-nums">
                      {availableSlotCount} open {availableSlotCount === 1 ? 'slot' : 'slots'}
                    </span>
                  )}
                </div>

                {slotsLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#595552]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" />
                    Checking live specialist schedules...
                  </div>
                ) : slotsError ? (
                  <div className="py-6 text-sm text-[#8A2E2E]">{slotsError}</div>
                ) : closureReason ? (
                  <div className="py-8 text-center text-sm text-[#595552] bg-[#FFFCF7] rounded-lg border border-[#E8DFD5]">
                    {closureReason}
                  </div>
                ) : slots.length === 0 ? (
                  <div className="py-8 text-center text-sm text-[#595552] bg-[#FFFCF7] rounded-lg border border-[#E8DFD5]">
                    No slots fit this duration on the selected day. Please try another date.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                    {slots.map((slot) => {
                      const active = selectedTime === slot.startTimeKarachi;
                      return (
                        <button
                          key={slot.startTimeKarachi}
                          type="button"
                          disabled={!slot.available}
                          title={slot.unavailableReason || `Ends ${formatTime12h(slot.endTimeKarachi)}`}
                          onClick={() => setSelectedTime(slot.startTimeKarachi)}
                          className={`py-2.5 px-2 rounded-lg text-xs font-medium tabular-nums transition-smooth ${
                            active
                              ? 'bg-[#292929] text-white border border-[#292929]'
                              : !slot.available
                              ? 'bg-[#F5F1EC] text-[#B0A7A0] line-through cursor-not-allowed border border-transparent'
                              : 'bg-white text-[#292929] border border-[#E8DFD5] hover:border-[#B76E79] hover:text-[#B76E79] cursor-pointer'
                          }`}
                        >
                          {formatTime12h(slot.startTimeKarachi)}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedTime && (
                  <div className="mt-5 pt-4 border-t border-[#E8DFD5] flex flex-wrap items-center gap-4 text-sm">
                    <span className="inline-flex items-center gap-1.5 text-[#292929] font-medium tabular-nums">
                      <Calendar className="w-4 h-4 text-[#B76E79]" />
                      {formatDateDisplay(selectedDate, settings?.dateFormat)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#292929] font-medium tabular-nums">
                      <Clock className="w-4 h-4 text-[#B76E79]" />
                      {formatTime12h(selectedTime)} – {formatTime12h(selectedEndTime)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E8DFD5] bg-white text-sm font-medium text-[#292929] hover:border-[#B76E79] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  disabled={!selectedTime}
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  Continue to Details
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Customer Details */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-[#E8DFD5] p-6 space-y-5">
                <div>
                  <h2 className="font-serif text-2xl font-medium text-[#292929]">
                    Guest Details
                  </h2>
                  <p className="text-xs text-[#595552] mt-1">
                    No account or password needed. We use your phone number solely to confirm and let you look up your appointment.
                  </p>
                </div>

                {formError && (
                  <div role="alert" className="p-3.5 rounded-lg bg-[#FCEEEE] border border-[#EAC2C2] text-xs text-[#8A2E2E]">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bk-name" className="block text-xs font-semibold text-[#292929] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      id="bk-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Ayesha Khan"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-phone" className="block text-xs font-semibold text-[#292929] mb-1.5">
                      Pakistani Mobile Number *
                    </label>
                    <input
                      id="bk-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03001234567"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white tabular-nums focus:border-[#B76E79]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bk-email" className="block text-xs font-semibold text-[#292929] mb-1.5">
                    Email Address (optional)
                  </label>
                  <input
                    id="bk-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
                  />
                </div>

                <div>
                  <label htmlFor="bk-notes" className="block text-xs font-semibold text-[#292929] mb-1.5">
                    Special Requests (optional)
                  </label>
                  <textarea
                    id="bk-notes"
                    rows={3}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Allergies, preferred makeup finish, or timing notes..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white focus:border-[#B76E79]"
                  />
                </div>

                <div className="pt-2 border-t border-[#E8DFD5]">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreedToPolicies}
                      onChange={(e) => setAgreedToPolicies(e.target.checked)}
                      className="mt-1 accent-[#B76E79] w-4 h-4 rounded"
                    />
                    <span className="text-xs text-[#595552] leading-relaxed">
                      I agree to the booking and cancellation policies. {settings?.cancellationPolicyText} {settings?.reschedulePolicyText}
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E8DFD5] bg-white text-sm font-medium text-[#292929] hover:border-[#B76E79] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateDetails()) setStep(4);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] cursor-pointer"
                >
                  Review Appointment
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Review & Confirm */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-[#E8DFD5] p-6 space-y-6">
                <h2 className="font-serif text-2xl font-medium text-[#292929]">
                  Review Your Appointment
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-5 border-b border-[#E8DFD5] text-sm">
                  <div>
                    <p className="text-xs font-semibold text-[#595552] mb-1">Date & Time</p>
                    <p className="font-medium text-[#292929] tabular-nums">
                      {formatDateDisplay(selectedDate, settings?.dateFormat)}
                    </p>
                    <p className="text-[#595552] tabular-nums">
                      {formatTime12h(selectedTime)} – {formatTime12h(selectedEndTime)} ({formatDuration(totalDurationMinutes)})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#595552] mb-1">Guest Details</p>
                    <p className="font-medium text-[#292929]">{fullName}</p>
                    <p className="text-[#595552] tabular-nums">
                      {normalizePakistaniPhone(phone) || phone}
                    </p>
                    {email && <p className="text-[#595552]">{email}</p>}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#595552] mb-3">Selected Services</p>
                  <ul className="divide-y divide-[#E8DFD5]">
                    {selectedServices.map((srv) => (
                      <li key={srv.id} className="py-2.5 flex justify-between text-sm gap-4">
                        <div>
                          <span className="font-medium text-[#292929]">{srv.name}</span>
                          <span className="text-xs text-[#595552] ml-2 tabular-nums">
                            {formatDuration(srv.durationMinutes)}
                          </span>
                        </div>
                        <span className="font-medium text-[#292929] tabular-nums">
                          {formatPkr(srv.pricePkr)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-4 mt-2 border-t border-[#292929]/15 flex justify-between items-baseline">
                    <span className="text-sm font-semibold text-[#292929]">Estimated Total (Pay at Salon)</span>
                    <span className="font-serif text-2xl font-semibold text-[#292929] tabular-nums">
                      {formatPkr(totalPricePkr)}
                    </span>
                  </div>
                </div>

                {specialRequests && (
                  <div className="pt-4 border-t border-[#E8DFD5] text-sm">
                    <p className="text-xs font-semibold text-[#595552] mb-1">Special Requests</p>
                    <p className="text-[#292929]">{specialRequests}</p>
                  </div>
                )}

                <p className="text-xs text-[#595552] bg-[#FFFCF7] p-3.5 rounded-lg border border-[#E8DFD5]">
                  No online payment is taken. Our system will automatically assign an eligible available specialist and confirm your reservation immediately upon availability verification.
                  {settings && !settings.autoConfirmBookings
                    ? ' Your request will be submitted with status Pending Approval.'
                    : ''}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E8DFD5] bg-white text-sm font-medium text-[#292929] hover:border-[#B76E79] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirm}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-semibold hover:bg-[#9B5661] disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? 'Confirming...' : 'Confirm Appointment'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Sidebar Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white rounded-xl border border-[#E8DFD5] p-6 space-y-5">
          <h3 className="font-serif text-2xl font-medium text-[#292929]">
            Booking Summary
          </h3>

          {selectedServices.length === 0 ? (
            <p className="text-sm text-[#595552]">
              No services selected yet. Choose one or more treatments to see live timing and pricing.
            </p>
          ) : (
            <ul className="divide-y divide-[#E8DFD5]">
              {selectedServices.map((srv) => (
                <li key={srv.id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#292929] leading-snug">{srv.name}</p>
                    <p className="text-xs text-[#595552] tabular-nums">
                      {formatDuration(srv.durationMinutes)} · {formatPkr(srv.pricePkr)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleService(srv.id)}
                    aria-label={`Remove ${srv.name}`}
                    className="p-1 text-[#8E8680] hover:text-[#8A2E2E] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedServices.length > 0 && (
            <div className="pt-4 border-t border-[#E8DFD5] space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-[#595552]">
                <span>Estimated duration</span>
                <span className="font-medium text-[#292929]">{formatDuration(totalDurationMinutes)}</span>
              </div>
              {selectedTime && (
                <div className="flex justify-between text-[#595552]">
                  <span>Timing</span>
                  <span className="font-medium text-[#292929]">
                    {formatTime12h(selectedTime)} – {formatTime12h(selectedEndTime)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-[#E8DFD5]">
                <span className="font-semibold text-[#292929]">Total</span>
                <span className="font-serif text-2xl font-semibold text-[#292929]">
                  {formatPkr(totalPricePkr)}
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
