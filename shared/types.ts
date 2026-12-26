export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type CustomerSegment = 'new' | 'returning' | 'vip' | 'inactive' | 'no_show_history';

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sunday ... 6=Saturday

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'admin';
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceItem {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  description: string;
  image: string;
  pricePkr: number; // Stored in whole PKR integer units (minor unit = PKR 1)
  durationMinutes: number;
  isFeatured: boolean;
  isActive: boolean;
  qualifiedStaffIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  code: string;
  fullName: string;
  image: string;
  designation: string;
  phone: string;
  email?: string;
  expertise: string[];
  serviceIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaffSchedule {
  id: string;
  staffId: string;
  dayOfWeek: DayOfWeek;
  isWorkingDay: boolean;
  startTime: string; // "HH:mm" in Asia/Karachi
  endTime: string;   // "HH:mm" in Asia/Karachi
  specialDate?: string; // Optional "YYYY-MM-DD" override
}

export interface StaffBreak {
  id: string;
  staffId: string;
  dayOfWeek?: DayOfWeek; // Weekly recurring if no specificDate
  specificDate?: string; // "YYYY-MM-DD"
  label: string;
  startTime: string; // "HH:mm"
  endTime: string;   // "HH:mm"
}

export interface StaffLeave {
  id: string;
  staffId: string;
  date: string; // "YYYY-MM-DD"
  isFullDay: boolean;
  startTime?: string; // "HH:mm" if partial day
  endTime?: string;   // "HH:mm" if partial day
  reason: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  customerCode: string; // e.g., BQ-C1001
  fullName: string;
  normalizedName: string;
  phone: string; // Normalized +92XXXXXXXXXX
  sharedPhoneGroup?: string;
  email?: string;
  preferences?: string;
  preferredTiming?: string;
  tags: string[];
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerNote {
  id: string;
  customerId: string;
  content: string;
  authorEmail: string;
  createdAt: string;
}

export interface CustomerComputedStats {
  totalAppointments: number;
  completedVisits: number;
  cancelledCount: number;
  noShowCount: number;
  upcomingCount: number;
  totalRecordedSpendingPkr: number;
  lastVisitAt?: string;
  frequentServices: { serviceId: string; serviceName: string; count: number }[];
  segments: CustomerSegment[];
  primarySegment: CustomerSegment;
}

export interface CustomerWithStats extends Customer {
  stats: CustomerComputedStats;
}

export interface AppointmentServiceSnapshot {
  serviceId: string;
  serviceName: string;
  categoryName: string;
  pricePkr: number;
  durationMinutes: number;
}

export interface AppointmentStatusHistory {
  id: string;
  appointmentId: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus;
  reason?: string;
  changedBy: string; // 'customer' | admin email | 'system'
  changedAt: string;
}

export interface Appointment {
  id: string;
  reference: string; // Unpredictable human-typeable code e.g. BQ-7K4M9P2X
  customerId: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerEmailSnapshot?: string;
  staffId: string;
  staffNameSnapshot: string;
  services: AppointmentServiceSnapshot[];
  totalPricePkr: number;
  totalDurationMinutes: number;
  bufferMinutes: number;
  startUtc: string; // ISO UTC
  endUtc: string;   // ISO UTC (service end)
  bufferedEndUtc: string; // ISO UTC (end + buffer for conflict checks)
  dateKarachi: string; // "YYYY-MM-DD" in Asia/Karachi
  startTimeKarachi: string; // "HH:mm"
  endTimeKarachi: string;   // "HH:mm"
  specialRequests?: string;
  agreedToPolicies: boolean;
  status: AppointmentStatus;
  source: 'customer' | 'admin';
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceReservation {
  id: string;
  appointmentId: string;
  staffId: string;
  slotKey: string; // e.g., `${staffId}:${utcMinuteBucket}` unique constraint in MongoDB
  startUtc: string;
  bufferedEndUtc: string;
  createdAt: string;
}

export interface BusinessHoursEntry {
  dayOfWeek: DayOfWeek;
  isOpen: boolean;
  openTime: string;  // "HH:mm"
  closeTime: string; // "HH:mm"
}

export interface SalonHoliday {
  id: string;
  date: string; // "YYYY-MM-DD"
  name: string;
  createdAt: string;
}

export interface SalonTestimonial {
  id: string;
  authorName: string;
  serviceLabel: string;
  quote: string;
  verifiedDate: string;
  isPublished: boolean;
}

export interface SalonFaq {
  id: string;
  question: string;
  answer: string;
  displayOrder: number;
}

export interface SalonSettings {
  id: string;
  salonName: string;
  tagline: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  instagramUrl: string;
  facebookUrl: string;
  logoText: string;
  openingTime: string;
  closingTime: string;
  businessHours: BusinessHoursEntry[];
  slotIntervalMinutes: number; // default 15
  bufferMinutes: number;       // default 15
  minAdvanceNoticeMinutes: number; // default 60
  maxAdvanceBookingDays: number;   // default 60
  autoConfirmBookings: boolean;    // true = confirmed, false = pending
  cancellationNoticeHours: number; // default 6
  rescheduleNoticeHours: number;   // default 4
  cancellationPolicyText: string;
  reschedulePolicyText: string;
  vipMinCompletedVisits: number;   // default 4
  vipMinSpendPkr: number;          // default 25000
  inactivityDays: number;          // default 90
  currency: 'PKR';
  timezone: 'Asia/Karachi';
  dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD';
  faqs: SalonFaq[];
  testimonials: SalonTestimonial[]; // Empty by default unless genuine ones are added
  isDemoDataLoaded: boolean;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
  createdAt: string;
}

export interface LoginAttempt {
  id: string;
  key: string; // email or ip
  failedCount: number;
  lockedUntil?: string;
  lastAttemptAt: string;
}

export interface AvailabilitySlot {
  startTimeKarachi: string; // "HH:mm"
  endTimeKarachi: string;   // "HH:mm"
  startUtc: string;
  endUtc: string;
  available: boolean;
  availableStaffCount: number;
  unavailableReason?: string;
}

export interface CalendarData {
  date: string;
  endDate: string;
  isClosed: boolean;
  closureReason?: string;
  staff: StaffMember[];
  schedules: StaffSchedule[];
  breaks: StaffBreak[];
  leaves: StaffLeave[];
  appointments: Appointment[];
  businessHours: BusinessHoursEntry[];
  holidays: SalonHoliday[];
}

export interface IntegrationStatus {
  databaseMode: 'mongodb' | 'local-dev-store';
  mongoConfigured: boolean;
  mongoConnected: boolean;
  openRouterConfigured: boolean;
  openRouterModel: string;
  adminSetupRequired: boolean;
  adminEnvConfigured: boolean;
  runtimeStack: string;
}

export interface DashboardSummary {
  stats: {
    todayAppointments: number;
    pendingAppointments: number;
    confirmedAppointments: number;
    inProgressAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    noShowAppointments: number;
    totalCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    activeStaff: number;
    activeServices: number;
    totalRecordedRevenuePkr: number;
    averageAppointmentValuePkr: number;
    noteAboutRevenue: string;
  };
  dailyChart: { date: string; label: string; appointments: number; completed: number; revenuePkr: number }[];
  weeklyTrends: { week: string; bookings: number; cancelled: number; completed: number }[];
  monthlyRevenue: { month: string; revenuePkr: number; appointments: number }[];
  popularServices: { serviceId: string; name: string; bookings: number; revenuePkr: number }[];
  staffWorkload: { staffId: string; name: string; designation: string; upcomingCount: number; completedCount: number; bookedMinutesThisWeek: number }[];
  recentAppointments: Appointment[];
  upcomingAppointments: Appointment[];
}

export interface AIRecommendedService {
  serviceId: string;
  name: string;
  categoryName: string;
  pricePkr: number;
  durationMinutes: number;
  reason: string;
  image: string;
}

export interface AIChatResponse {
  reply: string;
  language: 'en' | 'ur' | 'roman-ur';
  recommendedServices: AIRecommendedService[];
  calculatedTotalPkr: number;
  calculatedTotalMinutes: number;
  source: 'openrouter' | 'unavailable';
  disclaimer?: string;
}

export interface AIBusinessInsightItem {
  title: string;
  category: string;
  observation: string;
  suggestion: string;
  priority: 'high' | 'medium' | 'low';
}

export interface AIBusinessInsightsResponse {
  source: 'openrouter' | 'deterministic-only';
  generatedAt: string;
  disclaimer: string;
  metricsSnapshot: {
    totalAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    cancellationRatePercent: number;
    noShowRatePercent: number;
    recordedRevenuePkr: number;
    avgTicketPkr: number;
    returningCustomerRatePercent: number;
    peakHours: { hour: string; count: number }[];
    topServices: { name: string; bookings: number; revenuePkr: number }[];
    lowDemandServices: { name: string; bookings: number }[];
    staffWorkload: { name: string; totalAppointments: number; bookedHours: number }[];
  };
  insights: AIBusinessInsightItem[];
}
