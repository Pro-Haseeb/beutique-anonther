import type {
  Appointment,
  AppointmentStatus,
  AvailabilitySlot,
  DayOfWeek,
  ServiceItem,
  StaffMember,
} from '../../shared/types';
import {
  addDaysToDateStr,
  getKarachiDayOfWeek,
  karachiToUtcDate,
  minutesToTimeStr,
  timeStrToMinutes,
  todayKarachiDateStr,
} from '../../shared/phone';
import type { DataSnapshot } from '../db/seedData';

export const CAPACITY_HOLDING_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  'pending',
  'confirmed',
  'in_progress',
]);

/**
 * Mandatory overlap rule:
 *   existingStart < requestedEnd AND existingEnd > requestedStart
 */
export function intervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number
): boolean {
  return aStartMs < bEndMs && aEndMs > bStartMs;
}

export function resolveActiveServices(
  snap: DataSnapshot,
  serviceIds: string[],
  allowInactiveForAdmin = false
): ServiceItem[] {
  const uniqueIds = Array.from(new Set(serviceIds.filter(Boolean)));
  const found: ServiceItem[] = [];
  for (const id of uniqueIds) {
    const srv = snap.services.find((s) => s.id === id);
    if (!srv) {
      throw new Error(`Service not found: ${id}`);
    }
    if (!allowInactiveForAdmin && !srv.isActive) {
      throw new Error(`Service "${srv.name}" is currently unavailable for booking.`);
    }
    const cat = snap.categories.find((c) => c.id === srv.categoryId);
    if (!allowInactiveForAdmin && cat && !cat.isActive) {
      throw new Error(`Category "${cat.name}" is currently inactive.`);
    }
    found.push(srv);
  }
  return found;
}

/**
 * Staff member must be active AND qualified to perform ALL selected services.
 */
export function getQualifiedStaff(snap: DataSnapshot, serviceIds: string[]): StaffMember[] {
  return snap.staff.filter((stf) => {
    if (!stf.isActive) return false;
    return serviceIds.every((sid) => {
      const inStaff = stf.serviceIds.includes(sid);
      const srv = snap.services.find((s) => s.id === sid);
      const inService = srv ? srv.qualifiedStaffIds.includes(stf.id) : false;
      return inStaff || inService;
    });
  });
}

export function isDateClosedForSalon(
  snap: DataSnapshot,
  dateStr: string
): { closed: boolean; reason?: string } {
  const holiday = snap.holidays.find((h) => h.date === dateStr);
  if (holiday) {
    return { closed: true, reason: `Holiday: ${holiday.name}` };
  }
  const dayOfWeek = getKarachiDayOfWeek(dateStr);
  const bh = snap.settings.businessHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (!bh || !bh.isOpen) {
    return { closed: true, reason: 'Salon is closed on this day' };
  }
  return { closed: false };
}

export function getStaffWorkingWindowForDate(
  snap: DataSnapshot,
  staffId: string,
  dateStr: string
): { isWorking: boolean; startMin: number; endMin: number; reason?: string } {
  const dayOfWeek = getKarachiDayOfWeek(dateStr);
  const bh = snap.settings.businessHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (!bh || !bh.isOpen) {
    return { isWorking: false, startMin: 0, endMin: 0, reason: 'Salon closed' };
  }

  // Prefer specialDate override over weekly template
  const override = snap.staffSchedules.find(
    (sc) => sc.staffId === staffId && sc.specialDate === dateStr
  );
  const sch =
    override ||
    snap.staffSchedules.find(
      (sc) => sc.staffId === staffId && !sc.specialDate && sc.dayOfWeek === dayOfWeek
    );

  if (!sch || !sch.isWorkingDay) {
    return { isWorking: false, startMin: 0, endMin: 0, reason: 'Staff day off' };
  }

  // Clamp staff hours inside salon business hours
  const startMin = Math.max(timeStrToMinutes(sch.startTime), timeStrToMinutes(bh.openTime));
  const endMin = Math.min(timeStrToMinutes(sch.endTime), timeStrToMinutes(bh.closeTime));
  if (endMin <= startMin) {
    return { isWorking: false, startMin: 0, endMin: 0, reason: 'Outside working hours' };
  }

  // Check full-day leave
  const fullLeave = snap.staffLeaves.find(
    (lv) => lv.staffId === staffId && lv.date === dateStr && lv.isFullDay
  );
  if (fullLeave) {
    return { isWorking: false, startMin: 0, endMin: 0, reason: 'Staff on leave' };
  }

  return { isWorking: true, startMin, endMin };
}

export function isStaffAvailableForInterval(
  snap: DataSnapshot,
  staffId: string,
  dateStr: string,
  reqStartUtcMs: number,
  reqServiceEndUtcMs: number,
  reqBufferedEndUtcMs: number,
  excludeAppointmentId?: string
): { available: boolean; reason?: string } {
  const win = getStaffWorkingWindowForDate(snap, staffId, dateStr);
  if (!win.isWorking) {
    return { available: false, reason: win.reason || 'Unavailable' };
  }

  const winStartMs = karachiToUtcDate(dateStr, minutesToTimeStr(win.startMin)).getTime();
  const winEndMs = karachiToUtcDate(dateStr, minutesToTimeStr(win.endMin)).getTime();

  // Requested service itself must fit within staff & salon working hours
  if (reqStartUtcMs < winStartMs || reqServiceEndUtcMs > winEndMs) {
    return { available: false, reason: 'Outside working hours' };
  }

  const dayOfWeek: DayOfWeek = getKarachiDayOfWeek(dateStr);

  // Check recurring & date-specific breaks
  for (const brk of snap.staffBreaks) {
    if (brk.staffId !== staffId) continue;
    const matchesDate = brk.specificDate
      ? brk.specificDate === dateStr
      : brk.dayOfWeek === undefined || brk.dayOfWeek === dayOfWeek;
    if (!matchesDate) continue;

    const brkStartMs = karachiToUtcDate(dateStr, brk.startTime).getTime();
    const brkEndMs = karachiToUtcDate(dateStr, brk.endTime).getTime();
    if (intervalsOverlap(brkStartMs, brkEndMs, reqStartUtcMs, reqServiceEndUtcMs)) {
      return { available: false, reason: 'Staff break' };
    }
  }

  // Check partial-day leave
  for (const lv of snap.staffLeaves) {
    if (lv.staffId !== staffId || lv.date !== dateStr) continue;
    if (lv.isFullDay) return { available: false, reason: 'Staff on leave' };
    if (lv.startTime && lv.endTime) {
      const lvStartMs = karachiToUtcDate(dateStr, lv.startTime).getTime();
      const lvEndMs = karachiToUtcDate(dateStr, lv.endTime).getTime();
      if (intervalsOverlap(lvStartMs, lvEndMs, reqStartUtcMs, reqServiceEndUtcMs)) {
        return { available: false, reason: 'Staff on leave' };
      }
    }
  }

  // Check overlapping active appointments (buffer-inclusive!)
  for (const apt of snap.appointments) {
    if (apt.staffId !== staffId) continue;
    if (excludeAppointmentId && apt.id === excludeAppointmentId) continue;
    if (!CAPACITY_HOLDING_STATUSES.has(apt.status)) continue;

    const exStartMs = new Date(apt.startUtc).getTime();
    const exBufferedEndMs = new Date(apt.bufferedEndUtc).getTime();
    if (intervalsOverlap(exStartMs, exBufferedEndMs, reqStartUtcMs, reqBufferedEndUtcMs)) {
      return { available: false, reason: 'Already booked' };
    }
  }

  return { available: true };
}

/**
 * Automatic staff assignment:
 * Selects eligible available staff member with the lowest booked workload for that day
 * (tie-broken by total booked minutes, then deterministic staff ID).
 */
export function selectBestAvailableStaff(
  snap: DataSnapshot,
  serviceIds: string[],
  dateStr: string,
  reqStartUtcMs: number,
  reqServiceEndUtcMs: number,
  reqBufferedEndUtcMs: number,
  excludeAppointmentId?: string
): StaffMember | null {
  const qualified = getQualifiedStaff(snap, serviceIds);
  const eligible: { staff: StaffMember; dayBookedMinutes: number; totalCompleted: number }[] = [];

  for (const stf of qualified) {
    const check = isStaffAvailableForInterval(
      snap,
      stf.id,
      dateStr,
      reqStartUtcMs,
      reqServiceEndUtcMs,
      reqBufferedEndUtcMs,
      excludeAppointmentId
    );
    if (!check.available) continue;

    let dayBookedMinutes = 0;
    let totalCompleted = 0;
    for (const apt of snap.appointments) {
      if (apt.staffId !== stf.id) continue;
      if (excludeAppointmentId && apt.id === excludeAppointmentId) continue;
      if (apt.status === 'completed') totalCompleted += 1;
      if (apt.dateKarachi === dateStr && CAPACITY_HOLDING_STATUSES.has(apt.status)) {
        dayBookedMinutes += apt.totalDurationMinutes;
      }
    }
    eligible.push({ staff: stf, dayBookedMinutes, totalCompleted });
  }

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    if (a.dayBookedMinutes !== b.dayBookedMinutes) {
      return a.dayBookedMinutes - b.dayBookedMinutes;
    }
    if (a.totalCompleted !== b.totalCompleted) {
      return a.totalCompleted - b.totalCompleted;
    }
    return a.staff.id.localeCompare(b.staff.id);
  });

  return eligible[0].staff;
}

export function calculateAvailableSlots(
  snap: DataSnapshot,
  dateStr: string,
  serviceIds: string[],
  options?: {
    excludeAppointmentId?: string;
    ignoreAdvanceNotice?: boolean;
    now?: Date;
  }
): {
  isClosed: boolean;
  closureReason?: string;
  totalDurationMinutes: number;
  totalPricePkr: number;
  slots: AvailabilitySlot[];
} {
  const services = resolveActiveServices(snap, serviceIds, Boolean(options?.ignoreAdvanceNotice));
  const totalDurationMinutes = services.reduce((sum, s) => sum + s.durationMinutes, 0);
  const totalPricePkr = services.reduce((sum, s) => sum + s.pricePkr, 0);

  if (services.length === 0) {
    return { isClosed: false, totalDurationMinutes: 0, totalPricePkr: 0, slots: [] };
  }

  const now = options?.now || new Date();
  const todayStr = todayKarachiDateStr(now);
  const maxDateStr = addDaysToDateStr(todayStr, snap.settings.maxAdvanceBookingDays);

  if (!options?.ignoreAdvanceNotice) {
    if (dateStr < todayStr) {
      return {
        isClosed: true,
        closureReason: 'Past dates cannot be booked.',
        totalDurationMinutes,
        totalPricePkr,
        slots: [],
      };
    }
    if (dateStr > maxDateStr) {
      return {
        isClosed: true,
        closureReason: `Bookings are accepted up to ${snap.settings.maxAdvanceBookingDays} days in advance.`,
        totalDurationMinutes,
        totalPricePkr,
        slots: [],
      };
    }
  }

  const closure = isDateClosedForSalon(snap, dateStr);
  if (closure.closed) {
    return {
      isClosed: true,
      closureReason: closure.reason,
      totalDurationMinutes,
      totalPricePkr,
      slots: [],
    };
  }

  const dayOfWeek = getKarachiDayOfWeek(dateStr);
  const bh = snap.settings.businessHours.find((h) => h.dayOfWeek === dayOfWeek)!;
  const openMin = timeStrToMinutes(bh.openTime);
  const closeMin = timeStrToMinutes(bh.closeTime);
  const interval = Math.max(5, snap.settings.slotIntervalMinutes || 15);
  const buffer = Math.max(0, snap.settings.bufferMinutes || 0);
  const minNoticeMs = options?.ignoreAdvanceNotice
    ? 0
    : now.getTime() + (snap.settings.minAdvanceNoticeMinutes || 0) * 60000;

  const qualified = getQualifiedStaff(snap, serviceIds);
  if (qualified.length === 0) {
    return {
      isClosed: true,
      closureReason: 'No single specialist is currently qualified for this exact combination of services. Please adjust your selection or call the salon.',
      totalDurationMinutes,
      totalPricePkr,
      slots: [],
    };
  }

  const slots: AvailabilitySlot[] = [];

  for (let startMin = openMin; startMin + totalDurationMinutes <= closeMin; startMin += interval) {
    const startTimeKarachi = minutesToTimeStr(startMin);
    const endTimeKarachi = minutesToTimeStr(startMin + totalDurationMinutes);
    const startUtcDate = karachiToUtcDate(dateStr, startTimeKarachi);
    const reqStartMs = startUtcDate.getTime();
    const reqServiceEndMs = reqStartMs + totalDurationMinutes * 60000;
    const reqBufferedEndMs = reqServiceEndMs + buffer * 60000;

    if (!options?.ignoreAdvanceNotice && reqStartMs < minNoticeMs) {
      slots.push({
        startTimeKarachi,
        endTimeKarachi,
        startUtc: startUtcDate.toISOString(),
        endUtc: new Date(reqServiceEndMs).toISOString(),
        available: false,
        availableStaffCount: 0,
        unavailableReason: 'Too soon for advance notice',
      });
      continue;
    }

    let availableCount = 0;
    for (const stf of qualified) {
      const check = isStaffAvailableForInterval(
        snap,
        stf.id,
        dateStr,
        reqStartMs,
        reqServiceEndMs,
        reqBufferedEndMs,
        options?.excludeAppointmentId
      );
      if (check.available) availableCount += 1;
    }

    slots.push({
      startTimeKarachi,
      endTimeKarachi,
      startUtc: startUtcDate.toISOString(),
      endUtc: new Date(reqServiceEndMs).toISOString(),
      available: availableCount > 0,
      availableStaffCount: availableCount,
      unavailableReason: availableCount === 0 ? 'All specialists booked or on break' : undefined,
    });
  }

  return {
    isClosed: false,
    totalDurationMinutes,
    totalPricePkr,
    slots,
  };
}

/**
 * Find future active appointments for a staff member that would be affected
 * by a leave or working-schedule modification.
 */
export function findAffectedAppointmentsForLeave(
  snap: DataSnapshot,
  staffId: string,
  dateStr: string,
  isFullDay: boolean,
  startTime?: string,
  endTime?: string
): Appointment[] {
  return snap.appointments.filter((apt) => {
    if (apt.staffId !== staffId || apt.dateKarachi !== dateStr) return false;
    if (!CAPACITY_HOLDING_STATUSES.has(apt.status)) return false;
    if (isFullDay) return true;
    if (!startTime || !endTime) return true;
    const lvStart = karachiToUtcDate(dateStr, startTime).getTime();
    const lvEnd = karachiToUtcDate(dateStr, endTime).getTime();
    return intervalsOverlap(
      lvStart,
      lvEnd,
      new Date(apt.startUtc).getTime(),
      new Date(apt.endUtc).getTime()
    );
  });
}

export function findAffectedAppointmentsForSchedule(
  snap: DataSnapshot,
  staffId: string,
  dayOfWeek: DayOfWeek,
  isWorkingDay: boolean,
  startTime: string,
  endTime: string
): Appointment[] {
  const today = todayKarachiDateStr();
  const winStartMin = timeStrToMinutes(startTime);
  const winEndMin = timeStrToMinutes(endTime);

  return snap.appointments.filter((apt) => {
    if (apt.staffId !== staffId) return false;
    if (apt.dateKarachi < today) return false;
    if (!CAPACITY_HOLDING_STATUSES.has(apt.status)) return false;
    if (getKarachiDayOfWeek(apt.dateKarachi) !== dayOfWeek) return false;
    if (!isWorkingDay) return true;
    const aStartMin = timeStrToMinutes(apt.startTimeKarachi);
    const aEndMin = timeStrToMinutes(apt.endTimeKarachi);
    return aStartMin < winStartMin || aEndMin > winEndMin;
  });
}
