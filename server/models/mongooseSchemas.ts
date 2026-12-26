import mongoose, { Schema, type Model } from 'mongoose';

/**
 * Mongoose Schemas for Beautique — MongoDB Atlas Architecture
 * Covers all requested collections with references, validation rules,
 * indexes, and compound uniqueness constraints for concurrency safety.
 */

const AdminSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ['admin'], default: 'admin' },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true, collection: 'admins' }
);

const ServiceCategorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    displayOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'service_categories' }
);

const ServiceSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    categoryId: { type: String, required: true, index: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    pricePkr: { type: Number, required: true, min: 0 },
    durationMinutes: { type: Number, required: true, min: 5, max: 600 },
    isFeatured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    qualifiedStaffIds: { type: [String], default: [] },
  },
  { timestamps: true, collection: 'services' }
);

const StaffSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    image: { type: String, default: '' },
    designation: { type: String, required: true, trim: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    expertise: { type: [String], default: [] },
    serviceIds: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'staff' }
);

const StaffServiceSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    staffId: { type: String, required: true, index: true },
    serviceId: { type: String, required: true, index: true },
  },
  { timestamps: true, collection: 'staff_services' }
);
StaffServiceSchema.index({ staffId: 1, serviceId: 1 }, { unique: true });

const StaffScheduleSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    staffId: { type: String, required: true, index: true },
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    isWorkingDay: { type: Boolean, default: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    specialDate: { type: String, default: undefined },
  },
  { timestamps: true, collection: 'staff_schedules' }
);
StaffScheduleSchema.index({ staffId: 1, dayOfWeek: 1, specialDate: 1 }, { unique: true });

const StaffBreakSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    staffId: { type: String, required: true, index: true },
    dayOfWeek: { type: Number, min: 0, max: 6, default: undefined },
    specificDate: { type: String, default: undefined },
    label: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
  },
  { timestamps: true, collection: 'staff_breaks' }
);

const StaffLeaveSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    staffId: { type: String, required: true, index: true },
    date: { type: String, required: true, index: true },
    isFullDay: { type: Boolean, default: true },
    startTime: { type: String, default: undefined },
    endTime: { type: String, default: undefined },
    reason: { type: String, default: '' },
  },
  { timestamps: true, collection: 'staff_leaves' }
);

const CustomerSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    customerCode: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, index: true },
    phone: { type: String, required: true, index: true },
    sharedPhoneGroup: { type: String, default: undefined },
    email: { type: String, default: undefined },
    preferences: { type: String, default: '' },
    preferredTiming: { type: String, default: '' },
    tags: { type: [String], default: [] },
    isArchived: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'customers' }
);
CustomerSchema.index({ phone: 1, normalizedName: 1 }, { unique: true });

const CustomerNoteSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    content: { type: String, required: true },
    authorEmail: { type: String, required: true },
  },
  { timestamps: true, collection: 'customer_notes' }
);

const AppointmentServiceSnapshotSchema = new Schema(
  {
    serviceId: { type: String, required: true },
    serviceName: { type: String, required: true },
    categoryName: { type: String, required: true },
    pricePkr: { type: Number, required: true },
    durationMinutes: { type: Number, required: true },
  },
  { _id: false }
);

const AppointmentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    reference: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true, index: true },
    customerNameSnapshot: { type: String, required: true },
    customerPhoneSnapshot: { type: String, required: true, index: true },
    customerEmailSnapshot: { type: String, default: undefined },
    staffId: { type: String, required: true, index: true },
    staffNameSnapshot: { type: String, required: true },
    services: { type: [AppointmentServiceSnapshotSchema], default: [] },
    totalPricePkr: { type: Number, required: true, min: 0 },
    totalDurationMinutes: { type: Number, required: true, min: 5 },
    bufferMinutes: { type: Number, required: true, min: 0 },
    startUtc: { type: String, required: true, index: true },
    endUtc: { type: String, required: true },
    bufferedEndUtc: { type: String, required: true },
    dateKarachi: { type: String, required: true, index: true },
    startTimeKarachi: { type: String, required: true },
    endTimeKarachi: { type: String, required: true },
    specialRequests: { type: String, default: undefined },
    agreedToPolicies: { type: Boolean, required: true },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'],
      default: 'confirmed',
      index: true,
    },
    source: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    cancellationReason: { type: String, default: undefined },
  },
  { timestamps: true, collection: 'appointments' }
);
AppointmentSchema.index({ staffId: 1, startUtc: 1, bufferedEndUtc: 1 });

const AppointmentServiceJoinSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    appointmentId: { type: String, required: true, index: true },
    serviceId: { type: String, required: true, index: true },
    serviceNameSnapshot: { type: String, required: true },
    pricePkrSnapshot: { type: Number, required: true },
    durationMinutesSnapshot: { type: Number, required: true },
  },
  { timestamps: true, collection: 'appointment_services' }
);

const AppointmentStatusHistorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    appointmentId: { type: String, required: true, index: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    reason: { type: String, default: undefined },
    changedBy: { type: String, required: true },
    changedAt: { type: String, required: true },
  },
  { collection: 'appointment_status_history' }
);

/**
 * Concurrency-safe unique staff-time reservation buckets (5-minute atomic slots).
 * MongoDB's unique index on `slotKey` guarantees at the database engine level
 * that two simultaneous transactions can never reserve overlapping periods
 * for the same staff member.
 */
const ResourceReservationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    appointmentId: { type: String, required: true, index: true },
    staffId: { type: String, required: true, index: true },
    slotKey: { type: String, required: true, unique: true },
    startUtc: { type: String, required: true },
    bufferedEndUtc: { type: String, required: true },
  },
  { timestamps: true, collection: 'resource_reservations' }
);

const BusinessHoursSchema = new Schema(
  {
    dayOfWeek: { type: Number, required: true, unique: true, min: 0, max: 6 },
    isOpen: { type: Boolean, default: true },
    openTime: { type: String, required: true },
    closeTime: { type: String, required: true },
  },
  { collection: 'business_hours' }
);

const SalonHolidaySchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    date: { type: String, required: true, unique: true },
    name: { type: String, required: true },
  },
  { timestamps: true, collection: 'salon_holidays' }
);

const SalonSettingsSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true, collection: 'salon_settings' }
);

const AuditLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    actor: { type: String, required: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: String, default: undefined },
    details: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
  },
  { collection: 'audit_logs' }
);

const LoginAttemptSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    key: { type: String, required: true, unique: true },
    failedCount: { type: Number, default: 0 },
    lockedUntil: { type: String, default: undefined },
    lastAttemptAt: { type: String, required: true },
  },
  { collection: 'login_attempts' }
);

function getModel<T = Record<string, unknown>>(name: string, schema: Schema): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

export const MongoModels = {
  Admin: getModel('Admin', AdminSchema),
  ServiceCategory: getModel('ServiceCategory', ServiceCategorySchema),
  Service: getModel('Service', ServiceSchema),
  Staff: getModel('Staff', StaffSchema),
  StaffService: getModel('StaffService', StaffServiceSchema),
  StaffSchedule: getModel('StaffSchedule', StaffScheduleSchema),
  StaffBreak: getModel('StaffBreak', StaffBreakSchema),
  StaffLeave: getModel('StaffLeave', StaffLeaveSchema),
  Customer: getModel('Customer', CustomerSchema),
  CustomerNote: getModel('CustomerNote', CustomerNoteSchema),
  Appointment: getModel('Appointment', AppointmentSchema),
  AppointmentService: getModel('AppointmentService', AppointmentServiceJoinSchema),
  AppointmentStatusHistory: getModel('AppointmentStatusHistory', AppointmentStatusHistorySchema),
  ResourceReservation: getModel('ResourceReservation', ResourceReservationSchema),
  BusinessHours: getModel('BusinessHours', BusinessHoursSchema),
  SalonHoliday: getModel('SalonHoliday', SalonHolidaySchema),
  SalonSettings: getModel('SalonSettings', SalonSettingsSchema),
  AuditLog: getModel('AuditLog', AuditLogSchema),
  LoginAttempt: getModel('LoginAttempt', LoginAttemptSchema),
};
