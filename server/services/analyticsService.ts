import type { DashboardSummary } from '../../shared/types';
import { addDaysToDateStr, todayKarachiDateStr } from '../../shared/phone';
import type { DataSnapshot } from '../db/seedData';
import { computeCustomerStats } from './customerIdentity';

export function buildDashboardSummary(snap: DataSnapshot): DashboardSummary {
  const today = todayKarachiDateStr();
  const weekStart = addDaysToDateStr(today, -6);

  let todayAppointments = 0;
  let pendingAppointments = 0;
  let confirmedAppointments = 0;
  let inProgressAppointments = 0;
  let completedAppointments = 0;
  let cancelledAppointments = 0;
  let noShowAppointments = 0;
  let totalRecordedRevenuePkr = 0;

  const serviceAgg = new Map<string, { serviceId: string; name: string; bookings: number; revenuePkr: number }>();

  for (const apt of snap.appointments) {
    if (apt.dateKarachi === today && apt.status !== 'cancelled') todayAppointments += 1;
    if (apt.status === 'pending') pendingAppointments += 1;
    if (apt.status === 'confirmed') confirmedAppointments += 1;
    if (apt.status === 'in_progress') inProgressAppointments += 1;
    if (apt.status === 'completed') {
      completedAppointments += 1;
      totalRecordedRevenuePkr += apt.totalPricePkr;
    }
    if (apt.status === 'cancelled') cancelledAppointments += 1;
    if (apt.status === 'no_show') noShowAppointments += 1;

    for (const s of apt.services) {
      const rec = serviceAgg.get(s.serviceId) || {
        serviceId: s.serviceId,
        name: s.serviceName,
        bookings: 0,
        revenuePkr: 0,
      };
      if (apt.status !== 'cancelled') rec.bookings += 1;
      if (apt.status === 'completed') rec.revenuePkr += s.pricePkr;
      serviceAgg.set(s.serviceId, rec);
    }
  }

  let newCustomers = 0;
  let returningCustomers = 0;
  const activeCustomers = snap.customers.filter((c) => !c.isArchived);
  for (const c of activeCustomers) {
    const st = computeCustomerStats(snap, c);
    if (st.completedVisits >= 2) returningCustomers += 1;
    else newCustomers += 1;
  }

  // Daily chart: last 14 days
  const dailyChart: DashboardSummary['dailyChart'] = [];
  for (let i = -13; i <= 0; i++) {
    const d = addDaysToDateStr(today, i);
    const dayApts = snap.appointments.filter((a) => a.dateKarachi === d);
    const comp = dayApts.filter((a) => a.status === 'completed');
    const [, mo, da] = d.split('-');
    dailyChart.push({
      date: d,
      label: `${da}/${mo}`,
      appointments: dayApts.filter((a) => a.status !== 'cancelled').length,
      completed: comp.length,
      revenuePkr: comp.reduce((s, a) => s + a.totalPricePkr, 0),
    });
  }

  // Weekly trends: last 6 weeks
  const weeklyTrends: DashboardSummary['weeklyTrends'] = [];
  for (let w = 5; w >= 0; w--) {
    const wEnd = addDaysToDateStr(today, -w * 7);
    const wStart = addDaysToDateStr(wEnd, -6);
    const wApts = snap.appointments.filter(
      (a) => a.dateKarachi >= wStart && a.dateKarachi <= wEnd
    );
    weeklyTrends.push({
      week: w === 0 ? 'This Wk' : `${w}w ago`,
      bookings: wApts.filter((a) => a.status !== 'cancelled').length,
      completed: wApts.filter((a) => a.status === 'completed').length,
      cancelled: wApts.filter((a) => a.status === 'cancelled').length,
    });
  }

  // Monthly revenue: last 6 months
  const monthlyNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [curYear, curMonth] = today.split('-').map(Number);
  const monthlyRevenue: DashboardSummary['monthlyRevenue'] = [];
  for (let m = 5; m >= 0; m--) {
    const dt = new Date(Date.UTC(curYear, curMonth - 1 - m, 1));
    const yStr = String(dt.getUTCFullYear());
    const mStr = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const prefix = `${yStr}-${mStr}`;
    const mApts = snap.appointments.filter((a) => a.dateKarachi.startsWith(prefix));
    const comp = mApts.filter((a) => a.status === 'completed');
    monthlyRevenue.push({
      month: `${monthlyNames[dt.getUTCMonth()]} ${yStr.slice(2)}`,
      revenuePkr: comp.reduce((s, a) => s + a.totalPricePkr, 0),
      appointments: mApts.filter((a) => a.status !== 'cancelled').length,
    });
  }

  const popularServices = Array.from(serviceAgg.values())
    .sort((a, b) => b.bookings - a.bookings)
    .slice(0, 6);

  const staffWorkload = snap.staff
    .filter((s) => s.isActive)
    .map((s) => {
      const stApts = snap.appointments.filter((a) => a.staffId === s.id);
      const upcomingCount = stApts.filter(
        (a) =>
          a.dateKarachi >= today &&
          (a.status === 'pending' || a.status === 'confirmed' || a.status === 'in_progress')
      ).length;
      const completedCount = stApts.filter((a) => a.status === 'completed').length;
      const bookedMinutesThisWeek = stApts
        .filter(
          (a) =>
            a.dateKarachi >= weekStart &&
            a.dateKarachi <= addDaysToDateStr(today, 6) &&
            a.status !== 'cancelled'
        )
        .reduce((sum, a) => sum + a.totalDurationMinutes, 0);
      return {
        staffId: s.id,
        name: s.fullName,
        designation: s.designation,
        upcomingCount,
        completedCount,
        bookedMinutesThisWeek,
      };
    });

  const recentAppointments = [...snap.appointments]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const upcomingAppointments = snap.appointments
    .filter(
      (a) =>
        a.dateKarachi >= today &&
        (a.status === 'pending' || a.status === 'confirmed' || a.status === 'in_progress')
    )
    .sort((a, b) => new Date(a.startUtc).getTime() - new Date(b.startUtc).getTime())
    .slice(0, 6);

  return {
    stats: {
      todayAppointments,
      pendingAppointments,
      confirmedAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      totalCustomers: activeCustomers.length,
      newCustomers,
      returningCustomers,
      activeStaff: snap.staff.filter((s) => s.isActive).length,
      activeServices: snap.services.filter((s) => s.isActive).length,
      totalRecordedRevenuePkr,
      averageAppointmentValuePkr: completedAppointments
        ? Math.round(totalRecordedRevenuePkr / completedAppointments)
        : 0,
      noteAboutRevenue:
        'Recorded revenue reflects estimated PKR totals from completed appointments. Online payment processing is not integrated.',
    },
    dailyChart,
    weeklyTrends,
    monthlyRevenue,
    popularServices,
    staffWorkload,
    recentAppointments,
    upcomingAppointments,
  };
}

export function buildReportData(
  snap: DataSnapshot,
  startDate: string,
  endDate: string
) {
  const filtered = snap.appointments.filter(
    (a) => a.dateKarachi >= startDate && a.dateKarachi <= endDate
  );
  const completed = filtered.filter((a) => a.status === 'completed');
  const cancelled = filtered.filter((a) => a.status === 'cancelled');
  const noShow = filtered.filter((a) => a.status === 'no_show');
  const recordedRevenuePkr = completed.reduce((s, a) => s + a.totalPricePkr, 0);

  const seenCust = new Set<string>();
  let newCustCount = 0;
  let returningCustCount = 0;
  for (const a of filtered) {
    if (seenCust.has(a.customerId)) continue;
    seenCust.add(a.customerId);
    const prior = snap.appointments.some(
      (x) => x.customerId === a.customerId && x.dateKarachi < startDate && x.status === 'completed'
    );
    if (prior) returningCustCount += 1;
    else newCustCount += 1;
  }

  const serviceAgg = new Map<string, { name: string; bookings: number; revenuePkr: number }>();
  const hourAgg = new Map<string, number>();
  const dayAgg = new Map<string, { date: string; appointments: number; revenuePkr: number }>();

  for (const a of filtered) {
    const dayEntry = dayAgg.get(a.dateKarachi) || { date: a.dateKarachi, appointments: 0, revenuePkr: 0 };
    if (a.status !== 'cancelled') dayEntry.appointments += 1;
    if (a.status === 'completed') dayEntry.revenuePkr += a.totalPricePkr;
    dayAgg.set(a.dateKarachi, dayEntry);

    if (a.status !== 'cancelled') {
      const hr = `${a.startTimeKarachi.slice(0, 2)}:00`;
      hourAgg.set(hr, (hourAgg.get(hr) || 0) + 1);
    }

    for (const item of a.services) {
      const rec = serviceAgg.get(item.serviceId) || { name: item.serviceName, bookings: 0, revenuePkr: 0 };
      if (a.status !== 'cancelled') rec.bookings += 1;
      if (a.status === 'completed') rec.revenuePkr += item.pricePkr;
      serviceAgg.set(item.serviceId, rec);
    }
  }

  const staffPerformance = snap.staff.map((s) => {
    const stApts = filtered.filter((a) => a.staffId === s.id);
    const stComp = stApts.filter((a) => a.status === 'completed');
    return {
      staffId: s.id,
      name: s.fullName,
      designation: s.designation,
      totalAppointments: stApts.filter((a) => a.status !== 'cancelled').length,
      completedAppointments: stComp.length,
      cancelledAppointments: stApts.filter((a) => a.status === 'cancelled').length,
      recordedRevenuePkr: stComp.reduce((sum, a) => sum + a.totalPricePkr, 0),
      bookedHours:
        Math.round(
          (stApts
            .filter((a) => a.status !== 'cancelled')
            .reduce((sum, a) => sum + a.totalDurationMinutes, 0) /
            60) *
            10
        ) / 10,
    };
  });

  const uniqueCustomers = seenCust.size;
  return {
    range: { startDate, endDate },
    summary: {
      totalAppointments: filtered.length,
      completedAppointments: completed.length,
      cancelledAppointments: cancelled.length,
      noShowAppointments: noShow.length,
      recordedRevenuePkr,
      averageAppointmentValuePkr: completed.length
        ? Math.round(recordedRevenuePkr / completed.length)
        : 0,
      newCustomers: newCustCount,
      returningCustomers: returningCustCount,
      retentionRatePercent: uniqueCustomers
        ? Math.round((returningCustCount / uniqueCustomers) * 100)
        : 0,
    },
    popularServices: Array.from(serviceAgg.values()).sort((a, b) => b.bookings - a.bookings),
    peakHours: Array.from(hourAgg.entries())
      .map(([hour, bookings]) => ({ hour, bookings }))
      .sort((a, b) => a.hour.localeCompare(b.hour)),
    dailyTrend: Array.from(dayAgg.values()).sort((a, b) => a.date.localeCompare(b.date)),
    staffPerformance: staffPerformance.sort((a, b) => b.recordedRevenuePkr - a.recordedRevenuePkr),
  };
}
