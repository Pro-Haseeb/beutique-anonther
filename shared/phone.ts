import type { DayOfWeek } from './types';

/**
 * Normalize Pakistani phone numbers into E.164 format (+923XXXXXXXXX).
 * Supports inputs such as:
 *   03001234567 -> +923001234567
 *   0300-1234567 -> +923001234567
 *   +92 300 1234567 -> +923001234567
 *   00923001234567 -> +923001234567
 *   3001234567 -> +923001234567
 */
export function normalizePakistaniPhone(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\s\-().]/g, '');

  if (/^03\d{9}$/.test(cleaned)) {
    return `+92${cleaned.slice(1)}`;
  }
  if (/^\+923\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^923\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^00923\d{9}$/.test(cleaned)) {
    return `+92${cleaned.slice(4)}`;
  }
  if (/^3\d{9}$/.test(cleaned)) {
    return `+92${cleaned}`;
  }
  // Allow Pakistani landline numbers if needed (e.g., 04235761234 or +924235761234)
  if (/^0[2-9]\d{8,10}$/.test(cleaned)) {
    return `+92${cleaned.slice(1)}`;
  }
  if (/^\+92[2-9]\d{8,10}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function formatPhoneDisplay(normalized: string): string {
  const m = normalized.match(/^\+92(\d{3})(\d{7})$/);
  if (m) {
    return `+92 ${m[1]} ${m[2]}`;
  }
  return normalized;
}

export function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function formatPkr(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return h === 1 ? '1 hr' : `${h} hrs`;
  return `${h} hr ${m} min`;
}

export function whatsappUrl(phoneNormalized: string, message?: string): string {
  const digits = phoneNormalized.replace(/\D/g, '');
  const base = `https://wa.me/${digits}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

// Asia/Karachi is fixed UTC+05:00 (no daylight saving time)
export const KARACHI_OFFSET_MINUTES = 5 * 60;
const KARACHI_OFFSET_MS = KARACHI_OFFSET_MINUTES * 60 * 1000;

export function karachiToUtcDate(dateStr: string, timeStr: string): Date {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = timeStr.split(':').map(Number);
  const utcMs = Date.UTC(y, mo - 1, d, h, mi, 0, 0) - KARACHI_OFFSET_MS;
  return new Date(utcMs);
}

export function karachiToUtcIso(dateStr: string, timeStr: string): string {
  return karachiToUtcDate(dateStr, timeStr).toISOString();
}

export function utcToKarachiParts(utcIso: string | Date): {
  dateStr: string;
  timeStr: string;
  dayOfWeek: DayOfWeek;
  minutesSinceMidnight: number;
} {
  const d = typeof utcIso === 'string' ? new Date(utcIso) : utcIso;
  const k = new Date(d.getTime() + KARACHI_OFFSET_MS);
  const year = k.getUTCFullYear();
  const month = String(k.getUTCMonth() + 1).padStart(2, '0');
  const day = String(k.getUTCDate()).padStart(2, '0');
  const hour = String(k.getUTCHours()).padStart(2, '0');
  const min = String(k.getUTCMinutes()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hour}:${min}`,
    dayOfWeek: k.getUTCDay() as DayOfWeek,
    minutesSinceMidnight: k.getUTCHours() * 60 + k.getUTCMinutes(),
  };
}

export function getKarachiDayOfWeek(dateStr: string): DayOfWeek {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, 12, 0, 0)).getUTCDay() as DayOfWeek;
}

export function todayKarachiDateStr(now: Date = new Date()): string {
  return utcToKarachiParts(now).dateStr;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d + days, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function timeStrToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTimeStr(minutes: number): string {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(time24: string): string {
  const [hRaw, m] = time24.split(':').map(Number);
  const suffix = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDateDisplay(
  dateStr: string,
  format: 'DD MMM YYYY' | 'YYYY-MM-DD' = 'DD MMM YYYY'
): string {
  if (format === 'YYYY-MM-DD') return dateStr;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[(mo - 1) % 12]} ${y}`;
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
