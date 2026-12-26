import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

import {
  envConfig,
  isAdminEnvConfigured,
  isMongoConfigured,
  isOpenRouterConfigured,
} from './server/config';
import {
  appendAuditLog,
  ConflictError,
  getDatabaseMode,
  initDatabase,
  NotFoundError,
  readSnapshot,
  runAtomic,
  ValidationError,
} from './server/db/repository';
import { isMongoConnected } from './server/db/mongo';
import {
  authenticateAdmin,
  claimInitialAdmin,
  getAdminSetupStatus,
  verifyAdminToken,
  type AdminTokenPayload,
} from './server/services/authService';
import {
  calculateAvailableSlots,
  findAffectedAppointmentsForLeave,
  findAffectedAppointmentsForSchedule,
} from './server/services/schedulingEngine';
import {
  cancelAppointmentAtomic,
  createAppointmentAtomic,
  reassignAppointmentStaffAtomic,
  rescheduleAppointmentAtomic,
  updateAppointmentStatusAtomic,
} from './server/services/bookingService';
import {
  attachCustomerStats,
  nextCustomerCode,
} from './server/services/customerIdentity';
import { buildDashboardSummary, buildReportData } from './server/services/analyticsService';
import {
  generateBusinessInsights,
  runBeautyAssistant,
} from './server/services/aiService';
import {
  addDaysToDateStr,
  normalizeName,
  normalizePakistaniPhone,
  todayKarachiDateStr,
} from './shared/phone';
import type { AppointmentStatus, DayOfWeek } from './shared/types';

declare global {
  namespace Express {
    interface Request {
      admin?: AdminTokenPayload;
    }
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Simple in-memory IP rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'local';
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = typeof req.cookies?.bq_admin === 'string' ? req.cookies.bq_admin : null;
  const token = bearer || cookieToken;
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required. Please sign in as administrator.' });
    return;
  }
  req.admin = payload;
  next();
}

function csvEscape(value: string | number | undefined | null): string {
  const s = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function sendError(res: Response, err: unknown): void {
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    res.status(400).json({ error: first?.message || 'Invalid request data.', issues: err.issues });
    return;
  }
  const msg = err instanceof Error ? err.message : 'An unexpected server error occurred.';
  console.error('[Beautique API Error]', msg);
  res.status(500).json({ error: msg });
}

// ==========================================
// 1. HEALTH & PUBLIC CATALOG / SETTINGS
// ==========================================

app.get('/api/health', async (_req, res) => {
  try {
    await initDatabase();
    const setup = await getAdminSetupStatus();
    res.json({
      ok: true,
      databaseMode: getDatabaseMode(),
      mongoConfigured: isMongoConfigured(),
      mongoConnected: isMongoConnected(),
      openRouterConfigured: isOpenRouterConfigured(),
      openRouterModel: envConfig.openRouterModel,
      adminSetupRequired: setup.setupRequired,
      adminEnvConfigured: setup.envConfigured,
      runtimeStack: 'Vite + React 19 + Express + TypeScript (exportable Mongoose schemas included)',
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/public/salon', async (_req, res) => {
  try {
    const snap = await readSnapshot();
    const activeCategories = snap.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const activeCatIds = new Set(activeCategories.map((c) => c.id));
    const activeServices = snap.services.filter((s) => s.isActive && activeCatIds.has(s.categoryId));

    // Only return public-safe salon settings & published testimonials
    const {
      faqs,
      testimonials,
      ...restSettings
    } = snap.settings;

    res.json({
      settings: {
        ...restSettings,
        faqs: [...faqs].sort((a, b) => a.displayOrder - b.displayOrder),
        testimonials: testimonials.filter((t) => t.isPublished),
      },
      categories: activeCategories,
      services: activeServices,
      holidays: snap.holidays,
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/availability', async (req, res) => {
  try {
    const dateStr = String(req.query.date || '');
    const serviceIdsRaw = String(req.query.serviceIds || '');
    const excludeAppointmentId = req.query.excludeAppointmentId
      ? String(req.query.excludeAppointmentId)
      : undefined;
    const isAdminPreview = req.query.admin === 'true' && Boolean(verifyAdminToken(
      req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null
    ));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
      return;
    }
    const serviceIds = serviceIdsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (serviceIds.length === 0) {
      res.json({ isClosed: false, totalDurationMinutes: 0, totalPricePkr: 0, slots: [] });
      return;
    }

    const snap = await readSnapshot();
    const result = calculateAvailableSlots(snap, dateStr, serviceIds, {
      excludeAppointmentId,
      ignoreAdvanceNotice: isAdminPreview,
    });
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ==========================================
// 2. PUBLIC BOOKING & GUEST APPOINTMENT LOOKUP
// ==========================================

const PublicBookingSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1, 'Select at least one service'),
  dateKarachi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid date'),
  startTimeKarachi: z.string().regex(/^\d{2}:\d{2}$/, 'Select a valid time slot'),
  customerFullName: z.string().trim().min(2, 'Enter your full name').max(100),
  customerPhone: z.string().trim().min(7, 'Enter a valid Pakistani phone number').max(25),
  customerEmail: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  specialRequests: z.string().trim().max(500).optional(),
  agreedToPolicies: z.boolean().refine((v) => v === true, 'You must agree to the booking policies'),
});

app.post('/api/appointments', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`book:${ip}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many booking requests. Please try again shortly.' });
      return;
    }

    const parsed = PublicBookingSchema.parse(req.body);
    if (!normalizePakistaniPhone(parsed.customerPhone)) {
      res.status(400).json({ error: 'Please enter a valid Pakistani phone number (e.g., 03001234567).' });
      return;
    }

    const appointment = await createAppointmentAtomic({
      serviceIds: parsed.serviceIds,
      dateKarachi: parsed.dateKarachi,
      startTimeKarachi: parsed.startTimeKarachi,
      customerFullName: parsed.customerFullName,
      customerPhone: parsed.customerPhone,
      customerEmail: parsed.customerEmail || undefined,
      specialRequests: parsed.specialRequests,
      agreedToPolicies: parsed.agreedToPolicies,
      source: 'customer',
      actor: 'customer',
    });

    const snap = await readSnapshot();
    // Return guest-safe confirmation (omit internal staff IDs/notes)
    res.status(201).json({
      appointment: {
        id: appointment.id,
        reference: appointment.reference,
        customerNameSnapshot: appointment.customerNameSnapshot,
        customerPhoneSnapshot: appointment.customerPhoneSnapshot,
        services: appointment.services,
        totalPricePkr: appointment.totalPricePkr,
        totalDurationMinutes: appointment.totalDurationMinutes,
        dateKarachi: appointment.dateKarachi,
        startTimeKarachi: appointment.startTimeKarachi,
        endTimeKarachi: appointment.endTimeKarachi,
        specialRequests: appointment.specialRequests,
        status: appointment.status,
      },
      salonContact: {
        salonName: snap.settings.salonName,
        phone: snap.settings.phone,
        whatsapp: snap.settings.whatsapp,
        address: snap.settings.address,
        city: snap.settings.city,
        cancellationPolicyText: snap.settings.cancellationPolicyText,
        reschedulePolicyText: snap.settings.reschedulePolicyText,
      },
    });
  } catch (err) {
    sendError(res, err);
  }
});

const LookupSchema = z.object({
  reference: z.string().trim().min(5, 'Enter your booking reference').max(30),
  phone: z.string().trim().min(7, 'Enter your registered phone number').max(25),
});

app.post('/api/appointments/lookup', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`lookup:${ip}`, 15, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many lookup attempts. Please wait a few minutes.' });
      return;
    }

    const parsed = LookupSchema.parse(req.body);
    const normPhone = normalizePakistaniPhone(parsed.phone);
    if (!normPhone) {
      res.status(400).json({ error: 'Invalid Pakistani phone number format.' });
      return;
    }

    const snap = await readSnapshot();
    const refUpper = parsed.reference.trim().toUpperCase();
    const apt = snap.appointments.find(
      (a) => a.reference.toUpperCase() === refUpper && a.customerPhoneSnapshot === normPhone
    );
    if (!apt) {
      // Generic message prevents reference enumeration
      res.status(404).json({ error: 'No appointment matched that booking reference and phone number.' });
      return;
    }

    res.json({
      appointment: {
        id: apt.id,
        reference: apt.reference,
        customerNameSnapshot: apt.customerNameSnapshot,
        customerPhoneSnapshot: apt.customerPhoneSnapshot,
        services: apt.services,
        totalPricePkr: apt.totalPricePkr,
        totalDurationMinutes: apt.totalDurationMinutes,
        dateKarachi: apt.dateKarachi,
        startTimeKarachi: apt.startTimeKarachi,
        endTimeKarachi: apt.endTimeKarachi,
        specialRequests: apt.specialRequests,
        status: apt.status,
      },
      policies: {
        cancellationNoticeHours: snap.settings.cancellationNoticeHours,
        rescheduleNoticeHours: snap.settings.rescheduleNoticeHours,
        cancellationPolicyText: snap.settings.cancellationPolicyText,
        reschedulePolicyText: snap.settings.reschedulePolicyText,
      },
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/appointments/lookup/cancel', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`lookup-mod:${ip}`, 12, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
      return;
    }

    const parsed = LookupSchema.extend({ reason: z.string().trim().max(300).optional() }).parse(req.body);
    const normPhone = normalizePakistaniPhone(parsed.phone);
    if (!normPhone) {
      res.status(400).json({ error: 'Invalid phone number.' });
      return;
    }

    const snap = await readSnapshot();
    const apt = snap.appointments.find(
      (a) =>
        a.reference.toUpperCase() === parsed.reference.trim().toUpperCase() &&
        a.customerPhoneSnapshot === normPhone
    );
    if (!apt) {
      res.status(404).json({ error: 'No appointment matched that booking reference and phone number.' });
      return;
    }

    const updated = await cancelAppointmentAtomic(apt.id, 'customer', true, parsed.reason);
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/appointments/lookup/reschedule', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`lookup-mod:${ip}`, 12, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
      return;
    }

    const parsed = LookupSchema.extend({
      dateKarachi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTimeKarachi: z.string().regex(/^\d{2}:\d{2}$/),
    }).parse(req.body);

    const normPhone = normalizePakistaniPhone(parsed.phone);
    if (!normPhone) {
      res.status(400).json({ error: 'Invalid phone number.' });
      return;
    }

    const snap = await readSnapshot();
    const apt = snap.appointments.find(
      (a) =>
        a.reference.toUpperCase() === parsed.reference.trim().toUpperCase() &&
        a.customerPhoneSnapshot === normPhone
    );
    if (!apt) {
      res.status(404).json({ error: 'No appointment matched that booking reference and phone number.' });
      return;
    }

    const updated = await rescheduleAppointmentAtomic(
      apt.id,
      parsed.dateKarachi,
      parsed.startTimeKarachi,
      'customer',
      true
    );
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, err);
  }
});

// ==========================================
// 3. PUBLIC AI BEAUTY ASSISTANT (OpenRouter)
// ==========================================

const AIChatInputSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1500),
      })
    )
    .max(10)
    .optional(),
});

app.post('/api/ai/assistant', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ai:${ip}`, 20, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many AI assistant messages. Please wait a moment.' });
      return;
    }
    const parsed = AIChatInputSchema.parse(req.body);
    const snap = await readSnapshot();
    const result = await runBeautyAssistant(snap, parsed.message, parsed.history || []);
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ==========================================
// 4. ADMIN AUTHENTICATION
// ==========================================

app.get('/api/auth/status', async (req, res) => {
  try {
    const setup = await getAdminSetupStatus();
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const payload = verifyAdminToken(bearer || req.cookies?.bq_admin);
    res.json({
      setupRequired: setup.setupRequired,
      envConfigured: setup.envConfigured,
      authenticated: Boolean(payload),
      admin: payload
        ? { id: payload.sub, email: payload.email, name: payload.name, role: payload.role }
        : null,
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/auth/setup', async (req, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().email(),
        password: z.string().min(8, 'Password must be at least 8 characters long.').max(100),
      })
      .parse(req.body);

    const result = await claimInitialAdmin(parsed.name, parsed.email, parsed.password);
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const parsed = z
      .object({
        email: z.string().trim().email(),
        password: z.string().min(1),
      })
      .parse(req.body);
    const result = await authenticateAdmin(parsed.email, parsed.password, getClientIp(req));
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Login failed.';
    res.status(401).json({ error: msg });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('bq_admin');
  res.json({ ok: true });
});

// ==========================================
// 5. PROTECTED ADMIN APIs
// ==========================================

app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    res.json(buildDashboardSummary(snap));
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/integration-status', requireAdmin, async (_req, res) => {
  try {
    const setup = await getAdminSetupStatus();
    res.json({
      databaseMode: getDatabaseMode(),
      mongoConfigured: isMongoConfigured(),
      mongoConnected: isMongoConnected(),
      openRouterConfigured: isOpenRouterConfigured(),
      openRouterModel: envConfig.openRouterModel,
      adminSetupRequired: setup.setupRequired,
      adminEnvConfigured: isAdminEnvConfigured(),
      runtimeStack: 'Vite + React 19 + Express + TypeScript (with Mongoose Atlas schema layer)',
    });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Appointments ---
app.get('/api/admin/appointments', requireAdmin, async (req, res) => {
  try {
    const snap = await readSnapshot();
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim();
    const staffId = String(req.query.staffId || '').trim();
    const serviceId = String(req.query.serviceId || '').trim();
    const date = String(req.query.date || '').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 15)));

    let items = [...snap.appointments];
    if (search) {
      items = items.filter(
        (a) =>
          a.reference.toLowerCase().includes(search) ||
          a.customerNameSnapshot.toLowerCase().includes(search) ||
          a.customerPhoneSnapshot.toLowerCase().includes(search)
      );
    }
    if (status && status !== 'all') items = items.filter((a) => a.status === status);
    if (staffId && staffId !== 'all') items = items.filter((a) => a.staffId === staffId);
    if (serviceId && serviceId !== 'all') {
      items = items.filter((a) => a.services.some((s) => s.serviceId === serviceId));
    }
    if (date) items = items.filter((a) => a.dateKarachi === date);

    items.sort((a, b) => new Date(b.startUtc).getTime() - new Date(a.startUtc).getTime());

    const total = items.length;
    const start = (page - 1) * pageSize;
    const paginated = items.slice(start, start + pageSize);

    res.json({
      items: paginated,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/appointments/:id', requireAdmin, async (req, res) => {
  try {
    const snap = await readSnapshot();
    const apt = snap.appointments.find((a) => a.id === req.params.id);
    if (!apt) throw new NotFoundError('Appointment not found.');
    const history = snap.appointmentStatusHistory
      .filter((h) => h.appointmentId === apt.id)
      .sort((a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime());
    const customer = snap.customers.find((c) => c.id === apt.customerId) || null;
    res.json({ appointment: apt, history, customer });
  } catch (err) {
    sendError(res, err);
  }
});

const AdminCreateAppointmentSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1),
  dateKarachi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTimeKarachi: z.string().regex(/^\d{2}:\d{2}$/),
  customerFullName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(7).max(25),
  customerEmail: z.string().trim().email().optional().or(z.literal('')),
  customerIdOverride: z.string().optional(),
  preferredStaffId: z.string().optional(),
  specialRequests: z.string().trim().max(500).optional(),
  status: z.enum(['pending', 'confirmed']).optional(),
});

app.post('/api/admin/appointments', requireAdmin, async (req, res) => {
  try {
    const parsed = AdminCreateAppointmentSchema.parse(req.body);
    const appointment = await createAppointmentAtomic({
      serviceIds: parsed.serviceIds,
      dateKarachi: parsed.dateKarachi,
      startTimeKarachi: parsed.startTimeKarachi,
      customerFullName: parsed.customerFullName,
      customerPhone: parsed.customerPhone,
      customerEmail: parsed.customerEmail || undefined,
      customerIdOverride: parsed.customerIdOverride,
      preferredStaffId: parsed.preferredStaffId || undefined,
      specialRequests: parsed.specialRequests,
      agreedToPolicies: true,
      source: 'admin',
      actor: req.admin!.email,
      initialStatusOverride: parsed.status || 'confirmed',
    });
    res.status(201).json({ appointment });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/appointments/:id/status', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        status: z.enum(['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show']),
        reason: z.string().trim().max(300).optional(),
      })
      .parse(req.body);
    const updated =
      parsed.status === 'cancelled'
        ? await cancelAppointmentAtomic(req.params.id, req.admin!.email, false, parsed.reason)
        : await updateAppointmentStatusAtomic(
            req.params.id,
            parsed.status as AppointmentStatus,
            req.admin!.email,
            parsed.reason
          );
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/appointments/:id/reschedule', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        dateKarachi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startTimeKarachi: z.string().regex(/^\d{2}:\d{2}$/),
        reason: z.string().trim().max(300).optional(),
      })
      .parse(req.body);
    const updated = await rescheduleAppointmentAtomic(
      req.params.id,
      parsed.dateKarachi,
      parsed.startTimeKarachi,
      req.admin!.email,
      false,
      parsed.reason
    );
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/appointments/:id/reassign', requireAdmin, async (req, res) => {
  try {
    const parsed = z.object({ staffId: z.string().min(1) }).parse(req.body);
    const updated = await reassignAppointmentStaffAtomic(
      req.params.id,
      parsed.staffId,
      req.admin!.email
    );
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Calendar ---
app.get('/api/admin/calendar', requireAdmin, async (req, res) => {
  try {
    const date = String(req.query.date || todayKarachiDateStr());
    const mode = req.query.mode === 'week' ? 'week' : 'day';
    const endDate = mode === 'week' ? addDaysToDateStr(date, 6) : date;
    const snap = await readSnapshot();
    const holiday = snap.holidays.find((h) => h.date === date);
    const appointments = snap.appointments.filter(
      (a) => a.dateKarachi >= date && a.dateKarachi <= endDate
    );
    res.json({
      date,
      endDate,
      isClosed: Boolean(holiday),
      closureReason: holiday?.name,
      staff: snap.staff,
      schedules: snap.staffSchedules,
      breaks: snap.staffBreaks,
      leaves: snap.staffLeaves.filter((l) => l.date >= date && l.date <= endDate),
      appointments,
      businessHours: snap.settings.businessHours,
      holidays: snap.holidays,
    });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Customers (Mini CRM) ---
app.get('/api/admin/customers', requireAdmin, async (req, res) => {
  try {
    const snap = await readSnapshot();
    const search = String(req.query.search || '').trim().toLowerCase();
    const segment = String(req.query.segment || 'all');
    const includeArchived = req.query.archived === 'true';
    const sortBy = String(req.query.sort || 'recent');
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));

    const allWithStats = snap.customers.map((c) => attachCustomerStats(snap, c));

    const summary = {
      totalCustomers: allWithStats.filter((c) => !c.isArchived).length,
      newCustomers: allWithStats.filter((c) => !c.isArchived && c.stats.segments.includes('new')).length,
      returningCustomers: allWithStats.filter((c) => !c.isArchived && c.stats.segments.includes('returning')).length,
      vipCustomers: allWithStats.filter((c) => !c.isArchived && c.stats.segments.includes('vip')).length,
      inactiveCustomers: allWithStats.filter((c) => !c.isArchived && c.stats.segments.includes('inactive')).length,
    };

    let filtered = includeArchived
      ? allWithStats
      : allWithStats.filter((c) => !c.isArchived);

    if (search) {
      filtered = filtered.filter(
        (c) =>
          c.fullName.toLowerCase().includes(search) ||
          c.phone.toLowerCase().includes(search) ||
          c.customerCode.toLowerCase().includes(search)
      );
    }
    if (segment !== 'all') {
      filtered = filtered.filter((c) =>
        c.stats.segments.includes(segment as 'new' | 'returning' | 'vip' | 'inactive' | 'no_show_history')
      );
    }

    if (sortBy === 'spending') {
      filtered.sort((a, b) => b.stats.totalRecordedSpendingPkr - a.stats.totalRecordedSpendingPkr);
    } else if (sortBy === 'visits') {
      filtered.sort((a, b) => b.stats.completedVisits - a.stats.completedVisits);
    } else if (sortBy === 'name') {
      filtered.sort((a, b) => a.fullName.localeCompare(b.fullName));
    } else {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const total = filtered.length;
    const start = (page - 1) * pageSize;

    res.json({
      summary,
      items: filtered.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/customers/export', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    const rows = [
      ['Customer ID', 'Full Name', 'Phone', 'Email', 'Segment', 'Completed Visits', 'Recorded Spend (PKR)', 'Archived', 'Tags'].join(','),
      ...snap.customers.map((c) => {
        const st = attachCustomerStats(snap, c).stats;
        return [
          csvEscape(c.customerCode),
          csvEscape(c.fullName),
          csvEscape(c.phone),
          csvEscape(c.email || ''),
          csvEscape(st.primarySegment),
          csvEscape(st.completedVisits),
          csvEscape(st.totalRecordedSpendingPkr),
          csvEscape(c.isArchived ? 'Yes' : 'No'),
          csvEscape(c.tags.join('; ')),
        ].join(',');
      }),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="beautique-customers.csv"');
    res.send(rows.join('\n'));
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/customers/:id', requireAdmin, async (req, res) => {
  try {
    const snap = await readSnapshot();
    const cust = snap.customers.find((c) => c.id === req.params.id);
    if (!cust) throw new NotFoundError('Customer not found.');
    const appointments = snap.appointments
      .filter((a) => a.customerId === cust.id)
      .sort((a, b) => new Date(b.startUtc).getTime() - new Date(a.startUtc).getTime());
    const notes = snap.customerNotes
      .filter((n) => n.customerId === cust.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({
      customer: attachCustomerStats(snap, cust),
      appointments,
      notes,
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/customers', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(7).max(25),
        email: z.string().trim().email().optional().or(z.literal('')),
        preferences: z.string().trim().max(400).optional(),
        preferredTiming: z.string().trim().max(100).optional(),
        tags: z.array(z.string().trim().max(40)).optional(),
      })
      .parse(req.body);

    const normPhone = normalizePakistaniPhone(parsed.phone);
    if (!normPhone) throw new ValidationError('Enter a valid Pakistani phone number.');

    const created = await runAtomic((snap) => {
      const normName = normalizeName(parsed.fullName);
      const dup = snap.customers.find((c) => c.phone === normPhone && c.normalizedName === normName);
      if (dup) {
        throw new ConflictError('A customer with this exact name and phone number already exists.');
      }
      const nowIso = new Date().toISOString();
      const cust = {
        id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        customerCode: nextCustomerCode(snap),
        fullName: parsed.fullName,
        normalizedName: normName,
        phone: normPhone,
        email: parsed.email || undefined,
        preferences: parsed.preferences || '',
        preferredTiming: parsed.preferredTiming || '',
        tags: parsed.tags || [],
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      snap.customers.push(cust);
      appendAuditLog(snap, req.admin!.email, 'CUSTOMER_CREATED', 'customer', `Added ${cust.customerCode}`, cust.id);
      return cust;
    });

    res.status(201).json({ customer: created });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/customers/:id', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(100).optional(),
        phone: z.string().trim().min(7).max(25).optional(),
        email: z.string().trim().email().optional().or(z.literal('')),
        preferences: z.string().trim().max(400).optional(),
        preferredTiming: z.string().trim().max(100).optional(),
        tags: z.array(z.string().trim().max(40)).optional(),
        isArchived: z.boolean().optional(),
      })
      .parse(req.body);

    const updated = await runAtomic((snap) => {
      const cust = snap.customers.find((c) => c.id === req.params.id);
      if (!cust) throw new NotFoundError('Customer not found.');
      if (parsed.fullName !== undefined) {
        cust.fullName = parsed.fullName;
        cust.normalizedName = normalizeName(parsed.fullName);
      }
      if (parsed.phone !== undefined) {
        const np = normalizePakistaniPhone(parsed.phone);
        if (!np) throw new ValidationError('Invalid Pakistani phone number.');
        cust.phone = np;
      }
      if (parsed.email !== undefined) cust.email = parsed.email || undefined;
      if (parsed.preferences !== undefined) cust.preferences = parsed.preferences;
      if (parsed.preferredTiming !== undefined) cust.preferredTiming = parsed.preferredTiming;
      if (parsed.tags !== undefined) cust.tags = parsed.tags;
      if (parsed.isArchived !== undefined) cust.isArchived = parsed.isArchived;
      cust.updatedAt = new Date().toISOString();
      appendAuditLog(snap, req.admin!.email, 'CUSTOMER_UPDATED', 'customer', `Updated ${cust.customerCode}`, cust.id);
      return cust;
    });
    res.json({ customer: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/customers/:id/notes', requireAdmin, async (req, res) => {
  try {
    const parsed = z.object({ content: z.string().trim().min(1).max(1000) }).parse(req.body);
    const note = await runAtomic((snap) => {
      const cust = snap.customers.find((c) => c.id === req.params.id);
      if (!cust) throw new NotFoundError('Customer not found.');
      const entry = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        customerId: cust.id,
        content: parsed.content,
        authorEmail: req.admin!.email,
        createdAt: new Date().toISOString(),
      };
      snap.customerNotes.push(entry);
      appendAuditLog(snap, req.admin!.email, 'CUSTOMER_NOTE_ADDED', 'customer_note', `Note added for ${cust.customerCode}`, cust.id);
      return entry;
    });
    res.status(201).json({ note });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Services & Categories ---
app.get('/api/admin/services', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    res.json({
      categories: [...snap.categories].sort((a, b) => a.displayOrder - b.displayOrder),
      services: snap.services,
      staff: snap.staff,
    });
  } catch (err) {
    sendError(res, err);
  }
});

const ServiceBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: z.string().min(1),
  description: z.string().trim().max(500).default(''),
  image: z.string().trim().max(400).default(''),
  pricePkr: z.number().int().min(0).max(500000),
  durationMinutes: z.number().int().min(10).max(600),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  qualifiedStaffIds: z.array(z.string()).default([]),
});

app.post('/api/admin/services', requireAdmin, async (req, res) => {
  try {
    const parsed = ServiceBodySchema.parse(req.body);
    const service = await runAtomic((snap) => {
      const cat = snap.categories.find((c) => c.id === parsed.categoryId);
      if (!cat) throw new ValidationError('Selected category does not exist.');
      const nowIso = new Date().toISOString();
      const id = `srv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const code = `BQ-S${String(snap.services.length + 1).padStart(2, '0')}`;
      const item = { id, code, ...parsed, createdAt: nowIso, updatedAt: nowIso };
      snap.services.push(item);
      for (const stf of snap.staff) {
        if (parsed.qualifiedStaffIds.includes(stf.id) && !stf.serviceIds.includes(id)) {
          stf.serviceIds.push(id);
        }
      }
      appendAuditLog(snap, req.admin!.email, 'SERVICE_CREATED', 'service', `Created ${item.name}`, id);
      return item;
    });
    res.status(201).json({ service });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/services/:id', requireAdmin, async (req, res) => {
  try {
    const parsed = ServiceBodySchema.partial().parse(req.body);
    const service = await runAtomic((snap) => {
      const item = snap.services.find((s) => s.id === req.params.id);
      if (!item) throw new NotFoundError('Service not found.');
      if (parsed.categoryId && !snap.categories.some((c) => c.id === parsed.categoryId)) {
        throw new ValidationError('Category does not exist.');
      }
      Object.assign(item, parsed, { updatedAt: new Date().toISOString() });
      if (parsed.qualifiedStaffIds) {
        for (const stf of snap.staff) {
          const shouldHave = parsed.qualifiedStaffIds.includes(stf.id);
          const hasIt = stf.serviceIds.includes(item.id);
          if (shouldHave && !hasIt) stf.serviceIds.push(item.id);
          if (!shouldHave && hasIt) stf.serviceIds = stf.serviceIds.filter((x) => x !== item.id);
        }
      }
      appendAuditLog(snap, req.admin!.email, 'SERVICE_UPDATED', 'service', `Updated ${item.name}`, item.id);
      return item;
    });
    res.json({ service });
  } catch (err) {
    sendError(res, err);
  }
});

const CategoryBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).default(''),
  image: z.string().trim().max(400).default(''),
  displayOrder: z.number().int().min(0).max(100).default(10),
  isActive: z.boolean().default(true),
});

app.post('/api/admin/categories', requireAdmin, async (req, res) => {
  try {
    const parsed = CategoryBodySchema.parse(req.body);
    const category = await runAtomic((snap) => {
      const slug = parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const nowIso = new Date().toISOString();
      const cat = {
        id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        slug,
        ...parsed,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      snap.categories.push(cat);
      appendAuditLog(snap, req.admin!.email, 'CATEGORY_CREATED', 'category', `Created ${cat.name}`, cat.id);
      return cat;
    });
    res.status(201).json({ category });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/categories/:id', requireAdmin, async (req, res) => {
  try {
    const parsed = CategoryBodySchema.partial().parse(req.body);
    const category = await runAtomic((snap) => {
      const cat = snap.categories.find((c) => c.id === req.params.id);
      if (!cat) throw new NotFoundError('Category not found.');
      Object.assign(cat, parsed, { updatedAt: new Date().toISOString() });
      if (parsed.name) {
        cat.slug = parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      }
      appendAuditLog(snap, req.admin!.email, 'CATEGORY_UPDATED', 'category', `Updated ${cat.name}`, cat.id);
      return cat;
    });
    res.json({ category });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Staff & Scheduling ---
app.get('/api/admin/staff', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    const today = todayKarachiDateStr();
    const staffWithStats = snap.staff.map((st) => {
      const apts = snap.appointments.filter((a) => a.staffId === st.id);
      return {
        ...st,
        completedCount: apts.filter((a) => a.status === 'completed').length,
        upcomingCount: apts.filter(
          (a) =>
            a.dateKarachi >= today &&
            (a.status === 'pending' || a.status === 'confirmed' || a.status === 'in_progress')
        ).length,
      };
    });
    res.json({
      staff: staffWithStats,
      schedules: snap.staffSchedules,
      breaks: snap.staffBreaks,
      leaves: snap.staffLeaves,
      services: snap.services,
    });
  } catch (err) {
    sendError(res, err);
  }
});

const StaffBodySchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  designation: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(25),
  email: z.string().trim().email().optional().or(z.literal('')),
  image: z.string().trim().max(400).optional(),
  expertise: z.array(z.string().trim()).default([]),
  serviceIds: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

app.post('/api/admin/staff', requireAdmin, async (req, res) => {
  try {
    const parsed = StaffBodySchema.parse(req.body);
    const normPhone = normalizePakistaniPhone(parsed.phone);
    if (!normPhone) throw new ValidationError('Enter a valid Pakistani phone number.');

    const staff = await runAtomic((snap) => {
      const nowIso = new Date().toISOString();
      const id = `stf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const code = `BQ-ST${String(snap.staff.length + 1).padStart(2, '0')}`;
      const member = {
        id,
        code,
        fullName: parsed.fullName,
        image: parsed.image || '',
        designation: parsed.designation,
        phone: normPhone,
        email: parsed.email || undefined,
        expertise: parsed.expertise,
        serviceIds: parsed.serviceIds,
        isActive: parsed.isActive,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      snap.staff.push(member);
      // Sync qualifiedStaffIds on services
      for (const srv of snap.services) {
        if (parsed.serviceIds.includes(srv.id) && !srv.qualifiedStaffIds.includes(id)) {
          srv.qualifiedStaffIds.push(id);
        }
      }
      // Initialize default schedule mirroring salon hours
      for (const bh of snap.settings.businessHours) {
        snap.staffSchedules.push({
          id: `sch_${id}_${bh.dayOfWeek}`,
          staffId: id,
          dayOfWeek: bh.dayOfWeek,
          isWorkingDay: bh.isOpen,
          startTime: bh.openTime,
          endTime: bh.closeTime,
        });
      }
      appendAuditLog(snap, req.admin!.email, 'STAFF_CREATED', 'staff', `Added ${member.fullName}`, id);
      return member;
    });
    res.status(201).json({ staff });
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/admin/staff/:id', requireAdmin, async (req, res) => {
  try {
    const parsed = StaffBodySchema.partial().parse(req.body);
    const staff = await runAtomic((snap) => {
      const st = snap.staff.find((s) => s.id === req.params.id);
      if (!st) throw new NotFoundError('Staff member not found.');
      if (parsed.phone) {
        const np = normalizePakistaniPhone(parsed.phone);
        if (!np) throw new ValidationError('Invalid Pakistani phone number.');
        st.phone = np;
      }
      if (parsed.fullName !== undefined) st.fullName = parsed.fullName;
      if (parsed.designation !== undefined) st.designation = parsed.designation;
      if (parsed.email !== undefined) st.email = parsed.email || undefined;
      if (parsed.expertise !== undefined) st.expertise = parsed.expertise;
      if (parsed.isActive !== undefined) st.isActive = parsed.isActive;
      if (parsed.serviceIds !== undefined) {
        st.serviceIds = parsed.serviceIds;
        for (const srv of snap.services) {
          const shouldHave = parsed.serviceIds.includes(srv.id);
          const hasIt = srv.qualifiedStaffIds.includes(st.id);
          if (shouldHave && !hasIt) srv.qualifiedStaffIds.push(st.id);
          if (!shouldHave && hasIt) srv.qualifiedStaffIds = srv.qualifiedStaffIds.filter((x) => x !== st.id);
        }
      }
      st.updatedAt = new Date().toISOString();
      appendAuditLog(snap, req.admin!.email, 'STAFF_UPDATED', 'staff', `Updated ${st.fullName}`, st.id);
      return st;
    });
    res.json({ staff });
  } catch (err) {
    sendError(res, err);
  }
});

app.put('/api/admin/staff/:id/schedule', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        dayOfWeek: z.number().int().min(0).max(6),
        isWorkingDay: z.boolean(),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        acknowledgeConflicts: z.boolean().optional(),
      })
      .parse(req.body);

    const snapCheck = await readSnapshot();
    const conflicts = findAffectedAppointmentsForSchedule(
      snapCheck,
      req.params.id,
      parsed.dayOfWeek as DayOfWeek,
      parsed.isWorkingDay,
      parsed.startTime,
      parsed.endTime
    );
    if (conflicts.length > 0 && !parsed.acknowledgeConflicts) {
      res.status(409).json({
        error: `${conflicts.length} upcoming appointment(s) fall outside this new schedule. Please reassign or cancel them, or confirm to update with warning.`,
        conflicts: conflicts.map((c) => ({
          id: c.id,
          reference: c.reference,
          dateKarachi: c.dateKarachi,
          startTimeKarachi: c.startTimeKarachi,
          endTimeKarachi: c.endTimeKarachi,
          customerName: c.customerNameSnapshot,
        })),
      });
      return;
    }

    const updated = await runAtomic((snap) => {
      let sch = snap.staffSchedules.find(
        (s) => s.staffId === req.params.id && !s.specialDate && s.dayOfWeek === parsed.dayOfWeek
      );
      if (!sch) {
        sch = {
          id: `sch_${req.params.id}_${parsed.dayOfWeek}`,
          staffId: req.params.id,
          dayOfWeek: parsed.dayOfWeek as DayOfWeek,
          isWorkingDay: parsed.isWorkingDay,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
        };
        snap.staffSchedules.push(sch);
      } else {
        sch.isWorkingDay = parsed.isWorkingDay;
        sch.startTime = parsed.startTime;
        sch.endTime = parsed.endTime;
      }
      appendAuditLog(snap, req.admin!.email, 'STAFF_SCHEDULE_UPDATED', 'staff_schedule', `Updated day ${parsed.dayOfWeek}`, req.params.id);
      return sch;
    });
    res.json({ schedule: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/staff/:id/breaks', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        label: z.string().trim().min(1).max(60),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        dayOfWeek: z.number().int().min(0).max(6).optional(),
        specificDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(req.body);
    const brk = await runAtomic((snap) => {
      const entry = {
        id: `brk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        staffId: req.params.id,
        label: parsed.label,
        startTime: parsed.startTime,
        endTime: parsed.endTime,
        dayOfWeek: parsed.dayOfWeek as DayOfWeek | undefined,
        specificDate: parsed.specificDate,
      };
      snap.staffBreaks.push(entry);
      appendAuditLog(snap, req.admin!.email, 'STAFF_BREAK_ADDED', 'staff_break', `${parsed.label} ${parsed.startTime}-${parsed.endTime}`, req.params.id);
      return entry;
    });
    res.status(201).json({ break: brk });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete('/api/admin/breaks/:breakId', requireAdmin, async (req, res) => {
  try {
    await runAtomic((snap) => {
      snap.staffBreaks = snap.staffBreaks.filter((b) => b.id !== req.params.breakId);
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/staff/:id/leaves', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        isFullDay: z.boolean().default(true),
        startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        reason: z.string().trim().max(200).default('Leave'),
        acknowledgeConflicts: z.boolean().optional(),
      })
      .parse(req.body);

    const snapCheck = await readSnapshot();
    const conflicts = findAffectedAppointmentsForLeave(
      snapCheck,
      req.params.id,
      parsed.date,
      parsed.isFullDay,
      parsed.startTime,
      parsed.endTime
    );
    if (conflicts.length > 0 && !parsed.acknowledgeConflicts) {
      res.status(409).json({
        error: `${conflicts.length} existing appointment(s) overlap with this leave request.`,
        conflicts: conflicts.map((c) => ({
          id: c.id,
          reference: c.reference,
          dateKarachi: c.dateKarachi,
          startTimeKarachi: c.startTimeKarachi,
          endTimeKarachi: c.endTimeKarachi,
          customerName: c.customerNameSnapshot,
        })),
      });
      return;
    }

    const leave = await runAtomic((snap) => {
      const entry = {
        id: `lv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        staffId: req.params.id,
        date: parsed.date,
        isFullDay: parsed.isFullDay,
        startTime: parsed.isFullDay ? undefined : parsed.startTime,
        endTime: parsed.isFullDay ? undefined : parsed.endTime,
        reason: parsed.reason,
        createdAt: new Date().toISOString(),
      };
      snap.staffLeaves.push(entry);
      appendAuditLog(snap, req.admin!.email, 'STAFF_LEAVE_RECORDED', 'staff_leave', `${parsed.date} (${parsed.reason})`, req.params.id);
      return entry;
    });
    res.status(201).json({ leave });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete('/api/admin/leaves/:leaveId', requireAdmin, async (req, res) => {
  try {
    await runAtomic((snap) => {
      snap.staffLeaves = snap.staffLeaves.filter((l) => l.id !== req.params.leaveId);
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Reports & Analytics ---
app.get('/api/admin/reports', requireAdmin, async (req, res) => {
  try {
    const today = todayKarachiDateStr();
    const startDate = String(req.query.startDate || addDaysToDateStr(today, -30));
    const endDate = String(req.query.endDate || today);
    const snap = await readSnapshot();
    res.json(buildReportData(snap, startDate, endDate));
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/admin/reports/export', requireAdmin, async (req, res) => {
  try {
    const today = todayKarachiDateStr();
    const startDate = String(req.query.startDate || addDaysToDateStr(today, -30));
    const endDate = String(req.query.endDate || today);
    const snap = await readSnapshot();
    const filtered = snap.appointments.filter(
      (a) => a.dateKarachi >= startDate && a.dateKarachi <= endDate
    );
    const rows = [
      ['Reference', 'Date', 'Start', 'End', 'Customer', 'Phone', 'Specialist', 'Services', 'Duration (min)', 'Total (PKR)', 'Status'].join(','),
      ...filtered.map((a) =>
        [
          csvEscape(a.reference),
          csvEscape(a.dateKarachi),
          csvEscape(a.startTimeKarachi),
          csvEscape(a.endTimeKarachi),
          csvEscape(a.customerNameSnapshot),
          csvEscape(a.customerPhoneSnapshot),
          csvEscape(a.staffNameSnapshot),
          csvEscape(a.services.map((s) => s.serviceName).join(' + ')),
          csvEscape(a.totalDurationMinutes),
          csvEscape(a.totalPricePkr),
          csvEscape(a.status),
        ].join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="beautique-report-${startDate}-to-${endDate}.csv"`);
    res.send(rows.join('\n'));
  } catch (err) {
    sendError(res, err);
  }
});

// --- AI Business Insights (Anonymized Aggregates Only) ---
app.post('/api/admin/ai-insights', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    const insights = await generateBusinessInsights(snap);
    res.json(insights);
  } catch (err) {
    sendError(res, err);
  }
});

// --- Settings & Holidays ---
app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
  try {
    const snap = await readSnapshot();
    res.json({
      settings: snap.settings,
      holidays: snap.holidays,
      auditLogs: snap.auditLogs.slice(0, 50),
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const updated = await runAtomic((snap) => {
      const s = snap.settings;
      if (typeof body.salonName === 'string' && body.salonName.trim()) s.salonName = body.salonName.trim();
      if (typeof body.tagline === 'string') s.tagline = body.tagline.trim();
      if (typeof body.description === 'string') s.description = body.description.trim();
      if (typeof body.address === 'string') s.address = body.address.trim();
      if (typeof body.city === 'string') s.city = body.city.trim();
      if (typeof body.phone === 'string') s.phone = normalizePakistaniPhone(body.phone) || body.phone.trim();
      if (typeof body.whatsapp === 'string') s.whatsapp = normalizePakistaniPhone(body.whatsapp) || body.whatsapp.trim();
      if (typeof body.email === 'string') s.email = body.email.trim();
      if (typeof body.instagramUrl === 'string') s.instagramUrl = body.instagramUrl.trim();
      if (typeof body.facebookUrl === 'string') s.facebookUrl = body.facebookUrl.trim();
      if (Array.isArray(body.businessHours)) s.businessHours = body.businessHours as typeof s.businessHours;
      if (typeof body.slotIntervalMinutes === 'number') s.slotIntervalMinutes = Math.min(60, Math.max(5, Math.round(body.slotIntervalMinutes)));
      if (typeof body.bufferMinutes === 'number') s.bufferMinutes = Math.min(60, Math.max(0, Math.round(body.bufferMinutes)));
      if (typeof body.minAdvanceNoticeMinutes === 'number') s.minAdvanceNoticeMinutes = Math.max(0, Math.round(body.minAdvanceNoticeMinutes));
      if (typeof body.maxAdvanceBookingDays === 'number') s.maxAdvanceBookingDays = Math.min(365, Math.max(1, Math.round(body.maxAdvanceBookingDays)));
      if (typeof body.autoConfirmBookings === 'boolean') s.autoConfirmBookings = body.autoConfirmBookings;
      if (typeof body.cancellationNoticeHours === 'number') s.cancellationNoticeHours = Math.max(0, body.cancellationNoticeHours);
      if (typeof body.rescheduleNoticeHours === 'number') s.rescheduleNoticeHours = Math.max(0, body.rescheduleNoticeHours);
      if (typeof body.cancellationPolicyText === 'string') s.cancellationPolicyText = body.cancellationPolicyText.trim();
      if (typeof body.reschedulePolicyText === 'string') s.reschedulePolicyText = body.reschedulePolicyText.trim();
      if (typeof body.vipMinCompletedVisits === 'number') s.vipMinCompletedVisits = Math.max(1, Math.round(body.vipMinCompletedVisits));
      if (typeof body.vipMinSpendPkr === 'number') s.vipMinSpendPkr = Math.max(0, Math.round(body.vipMinSpendPkr));
      if (typeof body.inactivityDays === 'number') s.inactivityDays = Math.max(14, Math.round(body.inactivityDays));
      if (body.dateFormat === 'DD MMM YYYY' || body.dateFormat === 'YYYY-MM-DD') s.dateFormat = body.dateFormat;
      if (Array.isArray(body.faqs)) s.faqs = body.faqs as typeof s.faqs;
      if (Array.isArray(body.testimonials)) s.testimonials = body.testimonials as typeof s.testimonials;
      s.updatedAt = new Date().toISOString();
      appendAuditLog(snap, req.admin!.email, 'SETTINGS_UPDATED', 'settings', 'Updated salon configuration settings.');
      return s;
    });
    res.json({ settings: updated });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/admin/holidays', requireAdmin, async (req, res) => {
  try {
    const parsed = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        name: z.string().trim().min(2).max(120),
      })
      .parse(req.body);
    const holiday = await runAtomic((snap) => {
      if (snap.holidays.some((h) => h.date === parsed.date)) {
        throw new ConflictError('A closure holiday already exists for this date.');
      }
      const entry = {
        id: `hol_${Date.now()}`,
        date: parsed.date,
        name: parsed.name,
        createdAt: new Date().toISOString(),
      };
      snap.holidays.push(entry);
      appendAuditLog(snap, req.admin!.email, 'HOLIDAY_ADDED', 'holiday', `${parsed.date}: ${parsed.name}`);
      return entry;
    });
    res.status(201).json({ holiday });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete('/api/admin/holidays/:id', requireAdmin, async (req, res) => {
  try {
    await runAtomic((snap) => {
      snap.holidays = snap.holidays.filter((h) => h.id !== req.params.id);
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

// ==========================================
// 6. FRONTEND STATIC / VITE MIDDLEWARE
// ==========================================

async function startServer() {
  await initDatabase();

  if (envConfig.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API endpoint not found.' });
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(envConfig.port, '0.0.0.0', () => {
    console.log(`[Beautique] Server running on http://localhost:${envConfig.port}`);
  });
}

startServer().catch((err) => {
  console.error('[Beautique] Failed to start server:', err);
  process.exit(1);
});
