import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import type { AuditLog, IntegrationStatus, SalonHoliday, SalonSettings } from '../../../shared/types';
import { DAY_NAMES } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';

interface AdminSettingsProps {
  onSettingsSaved?: () => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({ onSettingsSaved }) => {
  const [settings, setSettings] = useState<SalonSettings | null>(null);
  const [holidays, setHolidays] = useState<SalonHoliday[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [integration, setIntegration] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // New holiday
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');

  // New testimonial (only genuine testimonials entered by owner!)
  const [tAuthor, setTAuthor] = useState('');
  const [tService, setTService] = useState('');
  const [tQuote, setTQuote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, iRes] = await Promise.all([
        apiRequest<{ settings: SalonSettings; holidays: SalonHoliday[]; auditLogs: AuditLog[] }>('/api/admin/settings'),
        apiRequest<IntegrationStatus>('/api/admin/integration-status'),
      ]);
      setSettings(sRes.settings);
      setHolidays(sRes.holidays);
      setAuditLogs(sRes.auditLogs);
      setIntegration(iRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setMsg('Salon settings saved successfully.');
      onSettingsSaved?.();
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    try {
      await apiRequest('/api/admin/holidays', {
        method: 'POST',
        body: JSON.stringify({ date: holDate, name: holName.trim() }),
      });
      setHolDate('');
      setHolName('');
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not add closure date.');
    }
  };

  const removeHoliday = async (id: string) => {
    await apiRequest(`/api/admin/holidays/${id}`, { method: 'DELETE' });
    await load();
  };

  const addTestimonial = () => {
    if (!settings || !tAuthor.trim() || !tQuote.trim()) return;
    const entry = {
      id: `tst_${Date.now()}`,
      authorName: tAuthor.trim(),
      serviceLabel: tService.trim() || 'Salon Guest',
      quote: tQuote.trim(),
      verifiedDate: new Date().toISOString().slice(0, 10),
      isPublished: true,
    };
    setSettings({ ...settings, testimonials: [...settings.testimonials, entry] });
    setTAuthor('');
    setTService('');
    setTQuote('');
  };

  if (loading || !settings) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
        <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Salon Settings
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            All business info, booking rules, policies, and hours are persisted centrally and reflected live across the app.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {msg && <div className="p-3.5 rounded-lg bg-[#ECF6F1] border border-[#B8DEC9] text-xs text-[#1D543D]">{msg}</div>}
      {err && <div className="p-3.5 rounded-lg bg-[#FCEEEE] border border-[#EAC2C2] text-xs text-[#8A2E2E]">{err}</div>}

      {/* Honest Environment & Integration Configuration Status */}
      {integration && (
        <section className="rounded-xl bg-[#FFFCF7] border border-[#E8DFD5] p-5 space-y-2 text-xs">
          <h2 className="font-serif text-xl font-medium text-[#292929]">Environment & Integration Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#595552]">
            <p>
              <strong className="text-[#292929]">Database Mode:</strong>{' '}
              {integration.databaseMode === 'mongodb'
                ? 'MongoDB Atlas (Mongoose connected)'
                : 'Local Dev Store (./data/beautique-dev-store.json — set MONGODB_URI for MongoDB Atlas)'}
            </p>
            <p>
              <strong className="text-[#292929]">OpenRouter AI:</strong>{' '}
              {integration.openRouterConfigured
                ? `Configured (${integration.openRouterModel})`
                : 'Not configured (set OPENROUTER_API_KEY in server env)'}
            </p>
            <p className="sm:col-span-2">
              <strong className="text-[#292929]">Runtime Stack:</strong> {integration.runtimeStack}
            </p>
          </div>
        </section>
      )}

      {/* Business Information */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Business Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Salon Name</label>
            <input type="text" value={settings.salonName} onChange={(e) => setSettings({ ...settings, salonName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Tagline</label>
            <input type="text" value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Description</label>
            <textarea rows={2} value={settings.description} onChange={(e) => setSettings({ ...settings, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Address</label>
            <input type="text" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">City</label>
            <input type="text" value={settings.city} onChange={(e) => setSettings({ ...settings, city: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Phone Number</label>
            <input type="tel" value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">WhatsApp Number</label>
            <input type="tel" value={settings.whatsapp} onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Email</label>
            <input type="email" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Date Display Format</label>
            <select value={settings.dateFormat} onChange={(e) => setSettings({ ...settings, dateFormat: e.target.value as 'DD MMM YYYY' | 'YYYY-MM-DD' })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] bg-white">
              <option value="DD MMM YYYY">DD MMM YYYY (e.g., 26 Dec 2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>
        </div>
      </section>

      {/* Booking Rules & Policies */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Booking & Customer Rules</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Slot Interval (min)</label>
            <input type="number" min={5} step={5} value={settings.slotIntervalMinutes} onChange={(e) => setSettings({ ...settings, slotIntervalMinutes: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Buffer Duration (min)</label>
            <input type="number" min={0} step={5} value={settings.bufferMinutes} onChange={(e) => setSettings({ ...settings, bufferMinutes: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Min Notice (min)</label>
            <input type="number" min={0} value={settings.minAdvanceNoticeMinutes} onChange={(e) => setSettings({ ...settings, minAdvanceNoticeMinutes: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Advance (days)</label>
            <input type="number" min={1} value={settings.maxAdvanceBookingDays} onChange={(e) => setSettings({ ...settings, maxAdvanceBookingDays: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Cancel Notice (hrs)</label>
            <input type="number" min={0} value={settings.cancellationNoticeHours} onChange={(e) => setSettings({ ...settings, cancellationNoticeHours: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Reschedule Notice (hrs)</label>
            <input type="number" min={0} value={settings.rescheduleNoticeHours} onChange={(e) => setSettings({ ...settings, rescheduleNoticeHours: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">VIP Visits Threshold</label>
            <input type="number" min={1} value={settings.vipMinCompletedVisits} onChange={(e) => setSettings({ ...settings, vipMinCompletedVisits: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold mb-1">VIP Spend (PKR)</label>
            <input type="number" min={0} value={settings.vipMinSpendPkr} onChange={(e) => setSettings({ ...settings, vipMinSpendPkr: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={settings.autoConfirmBookings} onChange={(e) => setSettings({ ...settings, autoConfirmBookings: e.target.checked })} className="accent-[#B76E79]" />
          Automatically confirm new online bookings (when unchecked, bookings start as Pending Approval)
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Cancellation Policy Text</label>
            <textarea rows={2} value={settings.cancellationPolicyText} onChange={(e) => setSettings({ ...settings, cancellationPolicyText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Rescheduling Policy Text</label>
            <textarea rows={2} value={settings.reschedulePolicyText} onChange={(e) => setSettings({ ...settings, reschedulePolicyText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          </div>
        </div>

        <p className="text-xs text-[#595552]">
          Currency: <strong>PKR</strong> · Timezone: <strong>Asia/Karachi</strong>
        </p>
      </section>

      {/* Weekly Business Hours */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-3">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Opening Hours</h2>
        <div className="divide-y divide-[#E8DFD5] text-xs">
          {settings.businessHours.map((h, i) => (
            <div key={h.dayOfWeek} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
              <span className="font-semibold w-24">{DAY_NAMES[h.dayOfWeek]}</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={h.isOpen}
                  onChange={(e) => {
                    const next = [...settings.businessHours];
                    next[i] = { ...h, isOpen: e.target.checked };
                    setSettings({ ...settings, businessHours: next });
                  }}
                  className="accent-[#B76E79]"
                />
                {h.isOpen ? 'Open' : 'Closed'}
              </label>
              <div className="flex items-center gap-2 tabular-nums">
                <input
                  type="time"
                  disabled={!h.isOpen}
                  value={h.openTime}
                  onChange={(e) => {
                    const next = [...settings.businessHours];
                    next[i] = { ...h, openTime: e.target.value };
                    setSettings({ ...settings, businessHours: next });
                  }}
                  className="px-2 py-1 rounded border border-[#E8DFD5] disabled:opacity-40"
                />
                <span>to</span>
                <input
                  type="time"
                  disabled={!h.isOpen}
                  value={h.closeTime}
                  onChange={(e) => {
                    const next = [...settings.businessHours];
                    next[i] = { ...h, closeTime: e.target.value };
                    setSettings({ ...settings, businessHours: next });
                  }}
                  className="px-2 py-1 rounded border border-[#E8DFD5] disabled:opacity-40"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Special Closure Holidays */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Special Closure Dates & Holidays</h2>
        <form onSubmit={addHoliday} className="flex flex-wrap gap-2 text-xs">
          <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[#E8DFD5] tabular-nums" />
          <input type="text" required value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="Holiday / Closure name" className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#292929] text-white cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Closure
          </button>
        </form>
        <ul className="divide-y divide-[#E8DFD5] text-xs">
          {holidays.map((h) => (
            <li key={h.id} className="py-2 flex items-center justify-between">
              <span className="tabular-nums"><strong>{h.date}</strong> · {h.name}</span>
              <button type="button" onClick={() => removeHoliday(h.id)} aria-label="Delete holiday" className="p-1 text-[#8E8680] hover:text-[#8A2E2E] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Genuine Verified Testimonials */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Verified Customer Testimonials</h2>
        <p className="text-xs text-[#595552]">Only genuine testimonials should be added here. Leave empty to hide the section on the homepage. Click Save Settings after adding or removing.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <input type="text" value={tAuthor} onChange={(e) => setTAuthor(e.target.value)} placeholder="Client name" className="px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          <input type="text" value={tService} onChange={(e) => setTService(e.target.value)} placeholder="Service received" className="px-3 py-2 rounded-lg border border-[#E8DFD5]" />
          <button type="button" onClick={addTestimonial} className="px-3 py-2 rounded-lg border border-[#E8DFD5] hover:border-[#B76E79] cursor-pointer">Add Testimonial</button>
        </div>
        <textarea rows={2} value={tQuote} onChange={(e) => setTQuote(e.target.value)} placeholder="Genuine quote..." className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
        {settings.testimonials.length > 0 && (
          <ul className="divide-y divide-[#E8DFD5] text-xs">
            {settings.testimonials.map((t) => (
              <li key={t.id} className="py-2 flex justify-between gap-3">
                <span><strong>{t.authorName}</strong> ({t.serviceLabel}): “{t.quote}”</span>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, testimonials: settings.testimonials.filter((x) => x.id !== t.id) })}
                  className="text-[#8A2E2E] cursor-pointer"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recent Audit Log */}
      <section className="rounded-xl bg-white border border-[#E8DFD5] p-6 space-y-3">
        <h2 className="font-serif text-2xl font-medium text-[#292929]">Recent Audit Log</h2>
        <ul className="divide-y divide-[#E8DFD5] text-xs max-h-60 overflow-y-auto">
          {auditLogs.map((log) => (
            <li key={log.id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
              <span><strong className="text-[#292929]">{log.action}</strong> — {log.details}</span>
              <span className="text-[#8E8680] tabular-nums whitespace-nowrap">{log.actor} · {log.createdAt.slice(0, 16).replace('T', ' ')}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
