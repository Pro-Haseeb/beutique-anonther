import crypto from 'crypto';
import type {
  Appointment,
  AppointmentStatus,
  SalonSettings,
} from '../../shared/types';
import {
  karachiToUtcDate,
  minutesToTimeStr,
  normalizePakistaniPhone,
  timeStrToMinutes,
} from '../../shared/phone';
import {
  appendAuditLog,
  ConflictError,
  NotFoundError,
  runAtomic,
  ValidationError,
} from '../db/repository';
import { buildReservationBuckets, type DataSnapshot } from '../db/seedData';
import { resolveOrCreateCustomerForBooking } from './customerIdentity';
import {
  CAPACITY_HOLDING_STATUSES,
  isDateClosedForSalon,
  isStaffAvailableForInterval,
  resolveActiveServices,
  selectBestAvailableStaff,
} from './schedulingEngine';

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateBookingReference(existing: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(8);
    let code = 'BQ-';
    for (let i = 0; i < 8; i++) {
      code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
    }
    if (!existing.has(code)) return code;
  }
  return `BQ-${Date.now().toString(36).toUpperCase()}`;
}

export interface CreateAppointmentInput {
  serviceIds: string[];
  dateKarachi: string;
  startTimeKarachi: string;
  customerFullName: string;
  customerPhone: string;
  customerEmail?: string;
  specialRequests?: string;
  agreedToPolicies: boolean;
  source: 'customer' | 'admin';
  actor: string;
  preferredStaffId?: string; // Admin only! Public route must NEVER pass this.
  customerIdOverride?: string; // Admin only when booking from CRM profile.
  initialStatusOverride?: AppointmentStatus; // Admin only.
}

function assertPolicyWindowForGuest(
  settings: SalonSettings,
  appointment: Appointment,
  action: 'cancel' | 'reschedule'
): void {
  const startMs = new Date(appointment.startUtc).getTime();
  const hoursUntil = (startMs - Date.now()) / (1000 * 60 * 60);
  const requiredHours =
    action === 'cancel' ? settings.cancellationNoticeHours : settings.rescheduleNoticeHours;

  if (hoursUntil < requiredHours) {
    throw new ValidationError(
      `This appointment cannot be ${action === 'cancel' ? 'cancelled' : 'rescheduled'} online within ${requiredHours} hours of the scheduled start time. Please call the salon directly.`
    );
  }
}

export async function createAppointmentAtomic(input: CreateAppointmentInput): Promise<Appointment> {
  if (!input.agreedToPolicies && input.source === 'customer') {
    throw new ValidationError('Please agree to the booking and cancellation policies.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateKarachi)) {
    throw new ValidationError('Invalid appointment date format.');
  }
  if (!/^\d{2}:\d{2}$/.test(input.startTimeKarachi)) {
    throw new ValidationError('Invalid appointment time format.');
  }

  return runAtomic((snap) => {
    const services = resolveActiveServices(snap, input.serviceIds, input.source === 'admin');
    if (services.length === 0) {
      throw new ValidationError('Please select at least one active service.');
    }

    const closure = isDateClosedForSalon(snap, input.dateKarachi);
    if (closure.closed) {
      throw new ConflictError(closure.reason || 'Salon is closed on the selected date.');
    }

    const totalDurationMinutes = services.reduce((sum, s) => sum + s.durationMinutes, 0);
    const totalPricePkr = services.reduce((sum, s) => sum + s.pricePkr, 0);
    const bufferMinutes = Math.max(0, snap.settings.bufferMinutes || 0);

    const startUtcDate = karachiToUtcDate(input.dateKarachi, input.startTimeKarachi);
    const startMs = startUtcDate.getTime();
    const serviceEndMs = startMs + totalDurationMinutes * 60000;
    const bufferedEndMs = serviceEndMs + bufferMinutes * 60000;

    if (input.source === 'customer') {
      const minNoticeMs = Date.now() + (snap.settings.minAdvanceNoticeMinutes || 0) * 60000;
      if (startMs < minNoticeMs) {
        throw new ConflictError(
          `Appointments require at least ${snap.settings.minAdvanceNoticeMinutes} minutes advance notice. Please choose a later slot.`
        );
      }
    }

    // Resolve staff (customer bookings NEVER specify staffId)
    let assignedStaff = null;
    if (input.source === 'admin' && input.preferredStaffId) {
      const candidate = snap.staff.find((s) => s.id === input.preferredStaffId && s.isActive);
      if (!candidate) {
        throw new ValidationError('Selected staff member is not active.');
      }
      const qualifiedAll = services.every(
        (srv) => candidate.serviceIds.includes(srv.id) || srv.qualifiedStaffIds.includes(candidate.id)
      );
      if (!qualifiedAll) {
        throw new ValidationError(
          `${candidate.fullName} is not qualified for all selected services.`
        );
      }
      const check = isStaffAvailableForInterval(
        snap,
        candidate.id,
        input.dateKarachi,
        startMs,
        serviceEndMs,
        bufferedEndMs
      );
      if (!check.available) {
        throw new ConflictError(
          `${candidate.fullName} is unavailable for this slot (${check.reason || 'conflict'}).`
        );
      }
      assignedStaff = candidate;
    } else {
      assignedStaff = selectBestAvailableStaff(
        snap,
        services.map((s) => s.id),
        input.dateKarachi,
        startMs,
        serviceEndMs,
        bufferedEndMs
      );
    }

    if (!assignedStaff) {
      throw new ConflictError(
        'That appointment time was just reserved or is no longer available. Please select another time slot.'
      );
    }

    // Only create/resolve customer AFTER slot & staff availability succeed (no orphan customers!)
    let customer;
    if (input.source === 'admin' && input.customerIdOverride) {
      customer = snap.customers.find((c) => c.id === input.customerIdOverride);
      if (!customer) throw new NotFoundError('Customer profile not found.');
    } else {
      const resolved = resolveOrCreateCustomerForBooking(snap, {
        fullName: input.customerFullName,
        phoneRaw: input.customerPhone,
        email: input.customerEmail,
      });
      customer = resolved.customer;
    }

    const catMap = new Map(snap.categories.map((c) => [c.id, c.name]));
    const existingRefs = new Set(snap.appointments.map((a) => a.reference));
    const nowIso = new Date().toISOString();
    const id = `apt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const reference = generateBookingReference(existingRefs);
    const endTimeKarachi = minutesToTimeStr(
      timeStrToMinutes(input.startTimeKarachi) + totalDurationMinutes
    );

    const status: AppointmentStatus =
      input.source === 'admin' && input.initialStatusOverride
        ? input.initialStatusOverride
        : snap.settings.autoConfirmBookings
        ? 'confirmed'
        : 'pending';

    const startUtc = startUtcDate.toISOString();
    const endUtc = new Date(serviceEndMs).toISOString();
    const bufferedEndUtc = new Date(bufferedEndMs).toISOString();

    const appointment: Appointment = {
      id,
      reference,
      customerId: customer.id,
      customerNameSnapshot: input.source === 'customer' ? input.customerFullName.trim() : customer.fullName,
      customerPhoneSnapshot: normalizePakistaniPhone(input.customerPhone) || customer.phone,
      customerEmailSnapshot: input.customerEmail?.trim() || customer.email,
      staffId: assignedStaff.id,
      staffNameSnapshot: assignedStaff.fullName,
      services: services.map((s) => ({
        serviceId: s.id,
        serviceName: s.name,
        categoryName: catMap.get(s.categoryId) || 'Service',
        pricePkr: s.pricePkr,
        durationMinutes: s.durationMinutes,
      })),
      totalPricePkr,
      totalDurationMinutes,
      bufferMinutes,
      startUtc,
      endUtc,
      bufferedEndUtc,
      dateKarachi: input.dateKarachi,
      startTimeKarachi: input.startTimeKarachi,
      endTimeKarachi,
      specialRequests: input.specialRequests?.trim() || undefined,
      agreedToPolicies: true,
      status,
      source: input.source,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (CAPACITY_HOLDING_STATUSES.has(status)) {
      const buckets = buildReservationBuckets(
        assignedStaff.id,
        appointment.id,
        startUtc,
        bufferedEndUtc,
        nowIso
      );
      const existingKeys = new Set(snap.resourceReservations.map((r) => r.slotKey));
      for (const b of buckets) {
        if (existingKeys.has(b.slotKey)) {
          throw new ConflictError(
            'That appointment time was just reserved by another guest. Please select another slot.'
          );
        }
      }
      snap.resourceReservations.push(...buckets);
    }

    snap.appointments.push(appointment);
    snap.appointmentStatusHistory.push({
      id: `hst_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      appointmentId: appointment.id,
      fromStatus: null,
      toStatus: status,
      reason: input.source === 'admin' ? 'Created by administrator' : 'Created via online booking',
      changedBy: input.actor,
      changedAt: nowIso,
    });

    appendAuditLog(
      snap,
      input.actor,
      'APPOINTMENT_CREATED',
      'appointment',
      `Created ${reference} for ${appointment.dateKarachi} ${appointment.startTimeKarachi} (${status})`,
      appointment.id
    );

    return appointment;
  });
}

function releaseReservations(snap: DataSnapshot, appointmentId: string): void {
  snap.resourceReservations = snap.resourceReservations.filter(
    (r) => r.appointmentId !== appointmentId
  );
}

function reserveBucketsOrThrow(
  snap: DataSnapshot,
  staffId: string,
  appointmentId: string,
  startUtc: string,
  bufferedEndUtc: string,
  nowIso: string
): void {
  const buckets = buildReservationBuckets(staffId, appointmentId, startUtc, bufferedEndUtc, nowIso);
  const occupied = new Set(snap.resourceReservations.map((r) => r.slotKey));
  for (const b of buckets) {
    if (occupied.has(b.slotKey)) {
      throw new ConflictError(
        'That appointment slot conflicts with another reservation. Please select a different time.'
      );
    }
  }
  snap.resourceReservations.push(...buckets);
}

export async function cancelAppointmentAtomic(
  appointmentId: string,
  actor: string,
  isGuest: boolean,
  reason?: string
): Promise<Appointment> {
  return runAtomic((snap) => {
    const apt = snap.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new NotFoundError('Appointment not found.');
    if (apt.status === 'cancelled') {
      throw new ValidationError('This appointment is already cancelled.');
    }
    if (apt.status === 'completed' || apt.status === 'no_show') {
      throw new ValidationError('Past completed or no-show appointments cannot be cancelled.');
    }
    if (isGuest) {
      assertPolicyWindowForGuest(snap.settings, apt, 'cancel');
    }

    const fromStatus = apt.status;
    const nowIso = new Date().toISOString();
    apt.status = 'cancelled';
    apt.cancellationReason = reason?.trim() || (isGuest ? 'Cancelled by customer' : 'Cancelled by administrator');
    apt.updatedAt = nowIso;

    releaseReservations(snap, apt.id);

    snap.appointmentStatusHistory.push({
      id: `hst_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      appointmentId: apt.id,
      fromStatus,
      toStatus: 'cancelled',
      reason: apt.cancellationReason,
      changedBy: actor,
      changedAt: nowIso,
    });

    appendAuditLog(
      snap,
      actor,
      'APPOINTMENT_CANCELLED',
      'appointment',
      `Cancelled ${apt.reference} and released staff reservation`,
      apt.id
    );
    return apt;
  });
}

export async function rescheduleAppointmentAtomic(
  appointmentId: string,
  dateKarachi: string,
  startTimeKarachi: string,
  actor: string,
  isGuest: boolean,
  reason?: string
): Promise<Appointment> {
  return runAtomic((snap) => {
    const apt = snap.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new NotFoundError('Appointment not found.');
    if (!CAPACITY_HOLDING_STATUSES.has(apt.status)) {
      throw new ValidationError('Only pending, confirmed, or in-progress appointments can be rescheduled.');
    }
    if (isGuest) {
      assertPolicyWindowForGuest(snap.settings, apt, 'reschedule');
    }

    const closure = isDateClosedForSalon(snap, dateKarachi);
    if (closure.closed) {
      throw new ConflictError(closure.reason || 'Salon is closed on the selected date.');
    }

    const startUtcDate = karachiToUtcDate(dateKarachi, startTimeKarachi);
    const startMs = startUtcDate.getTime();
    const serviceEndMs = startMs + apt.totalDurationMinutes * 60000;
    const bufferedEndMs = serviceEndMs + apt.bufferMinutes * 60000;

    if (isGuest) {
      const minNoticeMs = Date.now() + (snap.settings.minAdvanceNoticeMinutes || 0) * 60000;
      if (startMs < minNoticeMs) {
        throw new ConflictError(
          `Rescheduled times require at least ${snap.settings.minAdvanceNoticeMinutes} minutes advance notice.`
        );
      }
    }

    const serviceIds = apt.services.map((s) => s.serviceId);
    // Keep same staff if available, otherwise auto-assign best qualified available staff
    let assignedStaff = snap.staff.find((s) => s.id === apt.staffId && s.isActive) || null;
    if (assignedStaff) {
      const check = isStaffAvailableForInterval(
        snap,
        assignedStaff.id,
        dateKarachi,
        startMs,
        serviceEndMs,
        bufferedEndMs,
        apt.id
      );
      if (!check.available) {
        assignedStaff = null;
      }
    }
    if (!assignedStaff) {
      assignedStaff = selectBestAvailableStaff(
        snap,
        serviceIds,
        dateKarachi,
        startMs,
        serviceEndMs,
        bufferedEndMs,
        apt.id
      );
    }
    if (!assignedStaff) {
      throw new ConflictError(
        'No qualified specialist is available at the requested date and time. Please select another slot.'
      );
    }

    const nowIso = new Date().toISOString();
    const oldWhen = `${apt.dateKarachi} ${apt.startTimeKarachi}`;
    const startUtc = startUtcDate.toISOString();
    const endUtc = new Date(serviceEndMs).toISOString();
    const bufferedEndUtc = new Date(bufferedEndMs).toISOString();
    const endTimeKarachi = minutesToTimeStr(
      timeStrToMinutes(startTimeKarachi) + apt.totalDurationMinutes
    );

    // Atomically release old reservation & acquire new one
    releaseReservations(snap, apt.id);
    reserveBucketsOrThrow(snap, assignedStaff.id, apt.id, startUtc, bufferedEndUtc, nowIso);

    apt.staffId = assignedStaff.id;
    apt.staffNameSnapshot = assignedStaff.fullName;
    apt.dateKarachi = dateKarachi;
    apt.startTimeKarachi = startTimeKarachi;
    apt.endTimeKarachi = endTimeKarachi;
    apt.startUtc = startUtc;
    apt.endUtc = endUtc;
    apt.bufferedEndUtc = bufferedEndUtc;
    apt.updatedAt = nowIso;

    snap.appointmentStatusHistory.push({
      id: `hst_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      appointmentId: apt.id,
      fromStatus: apt.status,
      toStatus: apt.status,
      reason: reason || `Rescheduled from ${oldWhen} to ${dateKarachi} ${startTimeKarachi}`,
      changedBy: actor,
      changedAt: nowIso,
    });

    appendAuditLog(
      snap,
      actor,
      'APPOINTMENT_RESCHEDULED',
      'appointment',
      `Rescheduled ${apt.reference} from ${oldWhen} to ${dateKarachi} ${startTimeKarachi}`,
      apt.id
    );
    return apt;
  });
}

export async function reassignAppointmentStaffAtomic(
  appointmentId: string,
  newStaffId: string,
  actor: string
): Promise<Appointment> {
  return runAtomic((snap) => {
    const apt = snap.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new NotFoundError('Appointment not found.');
    const stf = snap.staff.find((s) => s.id === newStaffId && s.isActive);
    if (!stf) throw new ValidationError('Selected staff member is not active.');

    // Validate expertise for ALL services in this appointment
    const qualified = apt.services.every((item) => {
      const srv = snap.services.find((s) => s.id === item.serviceId);
      return stf.serviceIds.includes(item.serviceId) || (srv ? srv.qualifiedStaffIds.includes(stf.id) : false);
    });
    if (!qualified) {
      throw new ValidationError(`${stf.fullName} is not qualified for all services in this appointment.`);
    }

    const startMs = new Date(apt.startUtc).getTime();
    const serviceEndMs = new Date(apt.endUtc).getTime();
    const bufferedEndMs = new Date(apt.bufferedEndUtc).getTime();

    if (CAPACITY_HOLDING_STATUSES.has(apt.status)) {
      const check = isStaffAvailableForInterval(
        snap,
        stf.id,
        apt.dateKarachi,
        startMs,
        serviceEndMs,
        bufferedEndMs,
        apt.id
      );
      if (!check.available) {
        throw new ConflictError(
          `${stf.fullName} cannot be assigned because they are unavailable (${check.reason || 'conflict'}).`
        );
      }
      releaseReservations(snap, apt.id);
      reserveBucketsOrThrow(snap, stf.id, apt.id, apt.startUtc, apt.bufferedEndUtc, new Date().toISOString());
    }

    const prevName = apt.staffNameSnapshot;
    const nowIso = new Date().toISOString();
    apt.staffId = stf.id;
    apt.staffNameSnapshot = stf.fullName;
    apt.updatedAt = nowIso;

    snap.appointmentStatusHistory.push({
      id: `hst_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      appointmentId: apt.id,
      fromStatus: apt.status,
      toStatus: apt.status,
      reason: `Staff reassigned from ${prevName} to ${stf.fullName}`,
      changedBy: actor,
      changedAt: nowIso,
    });

    appendAuditLog(
      snap,
      actor,
      'APPOINTMENT_REASSIGNED',
      'appointment',
      `Reassigned ${apt.reference} from ${prevName} to ${stf.fullName}`,
      apt.id
    );
    return apt;
  });
}

export async function updateAppointmentStatusAtomic(
  appointmentId: string,
  newStatus: AppointmentStatus,
  actor: string,
  reason?: string
): Promise<Appointment> {
  return runAtomic((snap) => {
    const apt = snap.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new NotFoundError('Appointment not found.');
    if (apt.status === newStatus) return apt;

    const fromStatus = apt.status;
    const nowIso = new Date().toISOString();
    const wasHolding = CAPACITY_HOLDING_STATUSES.has(fromStatus);
    const willHold = CAPACITY_HOLDING_STATUSES.has(newStatus);

    if (wasHolding && !willHold) {
      releaseReservations(snap, apt.id);
    } else if (!wasHolding && willHold) {
      const check = isStaffAvailableForInterval(
        snap,
        apt.staffId,
        apt.dateKarachi,
        new Date(apt.startUtc).getTime(),
        new Date(apt.endUtc).getTime(),
        new Date(apt.bufferedEndUtc).getTime(),
        apt.id
      );
      if (!check.available) {
        throw new ConflictError(
          `Cannot reactivate appointment because ${apt.staffNameSnapshot} is no longer available (${check.reason || 'conflict'}).`
        );
      }
      reserveBucketsOrThrow(snap, apt.staffId, apt.id, apt.startUtc, apt.bufferedEndUtc, nowIso);
    }

    apt.status = newStatus;
    if (newStatus === 'cancelled' && reason) {
      apt.cancellationReason = reason;
    }
    apt.updatedAt = nowIso;

    snap.appointmentStatusHistory.push({
      id: `hst_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      appointmentId: apt.id,
      fromStatus,
      toStatus: newStatus,
      reason: reason || `Status updated to ${newStatus}`,
      changedBy: actor,
      changedAt: nowIso,
    });

    appendAuditLog(
      snap,
      actor,
      'APPOINTMENT_STATUS_UPDATED',
      'appointment',
      `${apt.reference}: ${fromStatus} -> ${newStatus}`,
      apt.id
    );
    return apt;
  });
}
