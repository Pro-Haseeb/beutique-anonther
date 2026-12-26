import type {
  Customer,
  CustomerComputedStats,
  CustomerSegment,
  CustomerWithStats,
} from '../../shared/types';
import { normalizeName, normalizePakistaniPhone, todayKarachiDateStr } from '../../shared/phone';
import type { DataSnapshot } from '../db/seedData';

export function nextCustomerCode(snap: DataSnapshot): string {
  const nums = snap.customers
    .map((c) => {
      const m = c.customerCode.match(/(\d+)$/);
      return m ? Number(m[1]) : 1000;
    })
    .filter((n) => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 1000;
  return `BQ-C${max + 1}`;
}

/**
 * Resolve customer identity for a guest booking.
 * Identity Policy:
 * - Normalize phone into E.164 (+923XXXXXXXXX).
 * - Match by normalized phone AND normalized full name (prevents merging different
 *   family members who share a household mobile number).
 * - Never overwrite an existing customer's profile (email/name/notes) from an
 *   unverified public booking request.
 */
export function resolveOrCreateCustomerForBooking(
  snap: DataSnapshot,
  input: { fullName: string; phoneRaw: string; email?: string }
): { customer: Customer; created: boolean } {
  const normalizedPhone = normalizePakistaniPhone(input.phoneRaw);
  if (!normalizedPhone) {
    throw new Error('Please enter a valid Pakistani phone number (e.g., 03001234567).');
  }

  const trimmedName = input.fullName.trim().replace(/\s+/g, ' ');
  const normName = normalizeName(trimmedName);

  // Exact identity match: same phone + same normalized name
  const exact = snap.customers.find(
    (c) => c.phone === normalizedPhone && c.normalizedName === normName
  );
  if (exact) {
    // Public request must NOT overwrite existing customer profile fields
    return { customer: exact, created: false };
  }

  // Check if another person shares this family phone number
  const samePhoneMatches = snap.customers.filter((c) => c.phone === normalizedPhone);
  const sharedPhoneGroup =
    samePhoneMatches.length > 0
      ? samePhoneMatches[0].sharedPhoneGroup || `fam_${normalizedPhone.replace(/\D/g, '')}`
      : undefined;

  if (sharedPhoneGroup && samePhoneMatches.length > 0 && !samePhoneMatches[0].sharedPhoneGroup) {
    samePhoneMatches[0].sharedPhoneGroup = sharedPhoneGroup;
  }

  const nowIso = new Date().toISOString();
  const newCustomer: Customer = {
    id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    customerCode: nextCustomerCode(snap),
    fullName: trimmedName,
    normalizedName: normName,
    phone: normalizedPhone,
    sharedPhoneGroup,
    email: input.email?.trim() || undefined,
    tags: [],
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  snap.customers.push(newCustomer);
  return { customer: newCustomer, created: true };
}

export function computeCustomerStats(
  snap: DataSnapshot,
  customer: Customer
): CustomerComputedStats {
  const apts = snap.appointments.filter((a) => a.customerId === customer.id);
  const nowMs = Date.now();
  const todayStr = todayKarachiDateStr();
  const inactivityCutoffMs = nowMs - snap.settings.inactivityDays * 24 * 60 * 60 * 1000;

  let completedVisits = 0;
  let cancelledCount = 0;
  let noShowCount = 0;
  let upcomingCount = 0;
  let totalRecordedSpendingPkr = 0;
  let lastVisitMs = 0;
  const serviceCounts = new Map<string, { serviceId: string; serviceName: string; count: number }>();

  for (const a of apts) {
    if (a.status === 'completed') {
      completedVisits += 1;
      totalRecordedSpendingPkr += a.totalPricePkr;
      const ms = new Date(a.startUtc).getTime();
      if (ms > lastVisitMs) lastVisitMs = ms;
    } else if (a.status === 'cancelled') {
      cancelledCount += 1;
    } else if (a.status === 'no_show') {
      noShowCount += 1;
    } else if (
      (a.status === 'pending' || a.status === 'confirmed' || a.status === 'in_progress') &&
      a.dateKarachi >= todayStr
    ) {
      upcomingCount += 1;
    }

    if (a.status !== 'cancelled') {
      for (const s of a.services) {
        const existing = serviceCounts.get(s.serviceId);
        if (existing) existing.count += 1;
        else serviceCounts.set(s.serviceId, { serviceId: s.serviceId, serviceName: s.serviceName, count: 1 });
      }
    }
  }

  const frequentServices = Array.from(serviceCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const segments: CustomerSegment[] = [];
  if (
    completedVisits >= snap.settings.vipMinCompletedVisits ||
    totalRecordedSpendingPkr >= snap.settings.vipMinSpendPkr
  ) {
    segments.push('vip');
  }
  if (completedVisits >= 2) {
    segments.push('returning');
  }
  if (completedVisits <= 1 && upcomingCount >= 0 && !segments.includes('returning')) {
    segments.push('new');
  }
  if (noShowCount > 0) {
    segments.push('no_show_history');
  }
  const latestActivityMs = lastVisitMs || new Date(customer.createdAt).getTime();
  if (upcomingCount === 0 && latestActivityMs < inactivityCutoffMs) {
    segments.push('inactive');
  }

  let primarySegment: CustomerSegment = 'new';
  if (segments.includes('vip')) primarySegment = 'vip';
  else if (segments.includes('inactive')) primarySegment = 'inactive';
  else if (segments.includes('no_show_history')) primarySegment = 'no_show_history';
  else if (segments.includes('returning')) primarySegment = 'returning';

  return {
    totalAppointments: apts.length,
    completedVisits,
    cancelledCount,
    noShowCount,
    upcomingCount,
    totalRecordedSpendingPkr,
    lastVisitAt: lastVisitMs > 0 ? new Date(lastVisitMs).toISOString() : undefined,
    frequentServices,
    segments,
    primarySegment,
  };
}

export function attachCustomerStats(snap: DataSnapshot, customer: Customer): CustomerWithStats {
  return {
    ...customer,
    stats: computeCustomerStats(snap, customer),
  };
}
