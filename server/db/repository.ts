import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import type {
  AdminUser,
  Appointment,
  AppointmentStatusHistory,
  AuditLog,
  Customer,
  CustomerNote,
  LoginAttempt,
  ResourceReservation,
  SalonHoliday,
  SalonSettings,
  ServiceCategory,
  ServiceItem,
  StaffBreak,
  StaffLeave,
  StaffMember,
  StaffSchedule,
} from '../../shared/types';
import { isMongoConfigured } from '../config';
import { connectMongoIfConfigured, isMongoConnected } from './mongo';
import { MongoModels } from '../models/mongooseSchemas';
import { createDemoSnapshot, type DataSnapshot } from './seedData';

const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(STORE_DIR, 'beautique-dev-store.json');

export class ConflictError extends Error {
  public readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class NotFoundError extends Error {
  public readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends Error {
  public readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

// Serialized async mutex prevents concurrent race conditions in local-dev-store mode
class AsyncMutex {
  private chain: Promise<void> = Promise.resolve();
  async run<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.chain;
    this.chain = new Promise<void>((res) => {
      release = res;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

const mutex = new AsyncMutex();
let localCache: DataSnapshot | null = null;
let initialized = false;
let activeMode: 'mongodb' | 'local-dev-store' = 'local-dev-store';

function loadLocalStore(): DataSnapshot {
  if (localCache) return localCache;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DataSnapshot;
      if (parsed && Array.isArray(parsed.services) && parsed.settings) {
        localCache = parsed;
        return localCache;
      }
    }
  } catch (err) {
    console.warn('[Beautique DB] Could not parse existing local dev store, reinitializing:', err);
  }
  const fresh = createDemoSnapshot();
  saveLocalStore(fresh);
  localCache = fresh;
  return fresh;
}

function saveLocalStore(snapshot: DataSnapshot): void {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

function stripMongoMeta<T>(doc: Record<string, unknown> | null): T | null {
  if (!doc) return null;
  const copy = { ...doc };
  delete copy._id;
  delete copy.__v;
  if (copy.createdAt instanceof Date) copy.createdAt = copy.createdAt.toISOString();
  if (copy.updatedAt instanceof Date) copy.updatedAt = copy.updatedAt.toISOString();
  return copy as T;
}

async function readMongoSnapshot(): Promise<DataSnapshot> {
  const [
    admins,
    categories,
    services,
    staff,
    staffSchedules,
    staffBreaks,
    staffLeaves,
    customers,
    customerNotes,
    appointments,
    appointmentStatusHistory,
    resourceReservations,
    holidays,
    settingsDoc,
    auditLogs,
    loginAttempts,
  ] = await Promise.all([
    MongoModels.Admin.find().lean(),
    MongoModels.ServiceCategory.find().sort({ displayOrder: 1 }).lean(),
    MongoModels.Service.find().lean(),
    MongoModels.Staff.find().lean(),
    MongoModels.StaffSchedule.find().lean(),
    MongoModels.StaffBreak.find().lean(),
    MongoModels.StaffLeave.find().lean(),
    MongoModels.Customer.find().lean(),
    MongoModels.CustomerNote.find().lean(),
    MongoModels.Appointment.find().lean(),
    MongoModels.AppointmentStatusHistory.find().lean(),
    MongoModels.ResourceReservation.find().lean(),
    MongoModels.SalonHoliday.find().lean(),
    MongoModels.SalonSettings.findOne({ id: 'default' }).lean(),
    MongoModels.AuditLog.find().sort({ createdAt: -1 }).limit(300).lean(),
    MongoModels.LoginAttempt.find().lean(),
  ]);

  const fallback = createDemoSnapshot();
  const settings = (settingsDoc && (settingsDoc as { payload?: SalonSettings }).payload) || fallback.settings;

  return {
    admins: admins.map((d) => stripMongoMeta<AdminUser>(d as Record<string, unknown>)!),
    categories: categories.map((d) => stripMongoMeta<ServiceCategory>(d as Record<string, unknown>)!),
    services: services.map((d) => stripMongoMeta<ServiceItem>(d as Record<string, unknown>)!),
    staff: staff.map((d) => stripMongoMeta<StaffMember>(d as Record<string, unknown>)!),
    staffSchedules: staffSchedules.map((d) => stripMongoMeta<StaffSchedule>(d as Record<string, unknown>)!),
    staffBreaks: staffBreaks.map((d) => stripMongoMeta<StaffBreak>(d as Record<string, unknown>)!),
    staffLeaves: staffLeaves.map((d) => stripMongoMeta<StaffLeave>(d as Record<string, unknown>)!),
    customers: customers.map((d) => stripMongoMeta<Customer>(d as Record<string, unknown>)!),
    customerNotes: customerNotes.map((d) => stripMongoMeta<CustomerNote>(d as Record<string, unknown>)!),
    appointments: appointments.map((d) => stripMongoMeta<Appointment>(d as Record<string, unknown>)!),
    appointmentStatusHistory: appointmentStatusHistory.map((d) =>
      stripMongoMeta<AppointmentStatusHistory>(d as Record<string, unknown>)!
    ),
    resourceReservations: resourceReservations.map((d) =>
      stripMongoMeta<ResourceReservation>(d as Record<string, unknown>)!
    ),
    holidays: holidays.map((d) => stripMongoMeta<SalonHoliday>(d as Record<string, unknown>)!),
    settings,
    auditLogs: auditLogs.map((d) => stripMongoMeta<AuditLog>(d as Record<string, unknown>)!),
    loginAttempts: loginAttempts.map((d) => stripMongoMeta<LoginAttempt>(d as Record<string, unknown>)!),
  };
}

async function seedMongoIfEmpty(): Promise<void> {
  const existingSettings = await MongoModels.SalonSettings.findOne({ id: 'default' }).lean();
  if (existingSettings) return;

  const snap = createDemoSnapshot();
  if (snap.categories.length) await MongoModels.ServiceCategory.insertMany(snap.categories);
  if (snap.services.length) await MongoModels.Service.insertMany(snap.services);
  if (snap.staff.length) await MongoModels.Staff.insertMany(snap.staff);
  if (snap.staffSchedules.length) await MongoModels.StaffSchedule.insertMany(snap.staffSchedules);
  if (snap.staffBreaks.length) await MongoModels.StaffBreak.insertMany(snap.staffBreaks);
  if (snap.staffLeaves.length) await MongoModels.StaffLeave.insertMany(snap.staffLeaves);
  if (snap.customers.length) await MongoModels.Customer.insertMany(snap.customers);
  if (snap.customerNotes.length) await MongoModels.CustomerNote.insertMany(snap.customerNotes);
  if (snap.appointments.length) await MongoModels.Appointment.insertMany(snap.appointments);
  if (snap.appointmentStatusHistory.length) {
    await MongoModels.AppointmentStatusHistory.insertMany(snap.appointmentStatusHistory);
  }
  if (snap.resourceReservations.length) {
    await MongoModels.ResourceReservation.insertMany(snap.resourceReservations);
  }
  if (snap.holidays.length) await MongoModels.SalonHoliday.insertMany(snap.holidays);
  if (snap.settings.businessHours.length) {
    await MongoModels.BusinessHours.insertMany(snap.settings.businessHours);
  }
  await MongoModels.SalonSettings.create({ id: 'default', payload: snap.settings });
  if (snap.auditLogs.length) await MongoModels.AuditLog.insertMany(snap.auditLogs);
  console.log('[Beautique DB] Seeded initial demonstration data into MongoDB Atlas');
}

export async function initDatabase(): Promise<'mongodb' | 'local-dev-store'> {
  if (initialized) return activeMode;
  if (isMongoConfigured()) {
    const connected = await connectMongoIfConfigured();
    if (connected) {
      activeMode = 'mongodb';
      await seedMongoIfEmpty();
      initialized = true;
      return activeMode;
    }
  }
  activeMode = 'local-dev-store';
  loadLocalStore();
  initialized = true;
  console.log(
    '[Beautique DB] Running in transparent local-dev-store mode (./data/beautique-dev-store.json). Set MONGODB_URI to connect MongoDB Atlas.'
  );
  return activeMode;
}

export function getDatabaseMode(): 'mongodb' | 'local-dev-store' {
  return activeMode === 'mongodb' && isMongoConnected() ? 'mongodb' : 'local-dev-store';
}

export async function resetDemoDataInMongo(): Promise<void> {
  if (getDatabaseMode() !== 'mongodb') {
    const fresh = createDemoSnapshot();
    saveLocalStore(fresh);
    localCache = fresh;
    return;
  }
  await Promise.all([
    MongoModels.ServiceCategory.deleteMany({}),
    MongoModels.Service.deleteMany({}),
    MongoModels.Staff.deleteMany({}),
    MongoModels.StaffSchedule.deleteMany({}),
    MongoModels.StaffBreak.deleteMany({}),
    MongoModels.StaffLeave.deleteMany({}),
    MongoModels.Customer.deleteMany({}),
    MongoModels.CustomerNote.deleteMany({}),
    MongoModels.Appointment.deleteMany({}),
    MongoModels.AppointmentService.deleteMany({}),
    MongoModels.AppointmentStatusHistory.deleteMany({}),
    MongoModels.ResourceReservation.deleteMany({}),
    MongoModels.BusinessHours.deleteMany({}),
    MongoModels.SalonHoliday.deleteMany({}),
    MongoModels.SalonSettings.deleteMany({}),
  ]);
  await seedMongoIfEmpty();
}

export async function readSnapshot(): Promise<DataSnapshot> {
  await initDatabase();
  if (getDatabaseMode() === 'mongodb') {
    return readMongoSnapshot();
  }
  const snap = loadLocalStore();
  return structuredClone(snap);
}

/**
 * Execute an atomic state mutation.
 * - In local-dev-store mode: serialized under AsyncMutex with deep clone rollback on error.
 * - In MongoDB mode: executes a real Mongoose session transaction with unique-key checks on
 *   ResourceReservation so concurrent bookings across multiple app instances never collide.
 */
export async function runAtomic<T>(
  mutator: (snap: DataSnapshot) => Promise<T> | T
): Promise<T> {
  await initDatabase();
  return mutex.run(async () => {
    if (getDatabaseMode() === 'mongodb') {
      const session = await mongoose.startSession();
      try {
        let result!: T;
        await session.withTransaction(async () => {
          const before = await readMongoSnapshot();
          const draft = structuredClone(before);
          result = await mutator(draft);
          await syncDraftToMongo(before, draft, session);
        });
        return result;
      } catch (err: unknown) {
        const maybeMongo = err as { code?: number; message?: string };
        if (maybeMongo?.code === 11000) {
          throw new ConflictError('That appointment time was just reserved by another guest. Please choose another slot.');
        }
        throw err;
      } finally {
        await session.endSession();
      }
    } else {
      const current = loadLocalStore();
      const draft = structuredClone(current);
      const result = await mutator(draft);

      // Verify unique resource reservation slotKeys (mirrors MongoDB unique index)
      const seenSlots = new Set<string>();
      for (const res of draft.resourceReservations) {
        if (seenSlots.has(res.slotKey)) {
          throw new ConflictError('That appointment time was just reserved by another guest. Please choose another slot.');
        }
        seenSlots.add(res.slotKey);
      }

      saveLocalStore(draft);
      localCache = draft;
      return result;
    }
  });
}

async function syncCollection<T extends { id: string }>(
  model: mongoose.Model<Record<string, unknown>>,
  before: T[],
  after: T[],
  session: mongoose.ClientSession
): Promise<void> {
  const beforeMap = new Map(before.map((x) => [x.id, JSON.stringify(x)]));
  const afterIds = new Set(after.map((x) => x.id));

  const toDelete = before.filter((x) => !afterIds.has(x.id)).map((x) => x.id);
  if (toDelete.length) {
    await model.deleteMany({ id: { $in: toDelete } }, { session });
  }

  const ops = [];
  for (const item of after) {
    const prevStr = beforeMap.get(item.id);
    if (prevStr === JSON.stringify(item)) continue;
    ops.push({
      replaceOne: {
        filter: { id: item.id },
        replacement: item as unknown as Record<string, unknown>,
        upsert: true,
      },
    });
  }
  if (ops.length) {
    await model.bulkWrite(ops, { session });
  }
}

async function syncDraftToMongo(
  before: DataSnapshot,
  after: DataSnapshot,
  session: mongoose.ClientSession
): Promise<void> {
  await Promise.all([
    syncCollection(MongoModels.Admin, before.admins, after.admins, session),
    syncCollection(MongoModels.ServiceCategory, before.categories, after.categories, session),
    syncCollection(MongoModels.Service, before.services, after.services, session),
    syncCollection(MongoModels.Staff, before.staff, after.staff, session),
    syncCollection(MongoModels.StaffSchedule, before.staffSchedules, after.staffSchedules, session),
    syncCollection(MongoModels.StaffBreak, before.staffBreaks, after.staffBreaks, session),
    syncCollection(MongoModels.StaffLeave, before.staffLeaves, after.staffLeaves, session),
    syncCollection(MongoModels.Customer, before.customers, after.customers, session),
    syncCollection(MongoModels.CustomerNote, before.customerNotes, after.customerNotes, session),
    syncCollection(MongoModels.Appointment, before.appointments, after.appointments, session),
    syncCollection(
      MongoModels.AppointmentStatusHistory,
      before.appointmentStatusHistory,
      after.appointmentStatusHistory,
      session
    ),
    syncCollection(
      MongoModels.ResourceReservation,
      before.resourceReservations,
      after.resourceReservations,
      session
    ),
    syncCollection(MongoModels.SalonHoliday, before.holidays, after.holidays, session),
    syncCollection(MongoModels.AuditLog, before.auditLogs, after.auditLogs, session),
    syncCollection(MongoModels.LoginAttempt, before.loginAttempts, after.loginAttempts, session),
  ]);

  if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) {
    await MongoModels.SalonSettings.updateOne(
      { id: 'default' },
      { $set: { id: 'default', payload: after.settings } },
      { upsert: true, session }
    );
    await MongoModels.BusinessHours.deleteMany({}, { session });
    if (after.settings.businessHours.length) {
      await MongoModels.BusinessHours.insertMany(after.settings.businessHours, { session });
    }
  }
}

export function appendAuditLog(
  snap: DataSnapshot,
  actor: string,
  action: string,
  entityType: string,
  details: string,
  entityId?: string
): void {
  snap.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actor,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (snap.auditLogs.length > 500) {
    snap.auditLogs = snap.auditLogs.slice(0, 500);
  }
}
