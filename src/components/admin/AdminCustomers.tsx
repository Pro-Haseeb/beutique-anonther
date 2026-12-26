import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Download, Loader2, MessageCircle, Phone, Plus, Search } from 'lucide-react';
import type { Appointment, CustomerNote, CustomerWithStats } from '../../../shared/types';
import { formatDateDisplay, formatPhoneDisplay, formatPkr, formatTime12h, whatsappUrl } from '../../../shared/phone';
import { apiRequest, downloadAuthenticatedCsv } from '../../lib/api';
import { SegmentText, StatusText } from '../ui/StatusText';
import { Modal } from '../ui/Modal';

interface AdminCustomersProps {
  onBookForCustomer: (cust: { id: string; fullName: string; phone: string }) => void;
}

export const AdminCustomers: React.FC<AdminCustomersProps> = ({ onBookForCustomer }) => {
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    newCustomers: 0,
    returningCustomers: 0,
    vipCustomers: 0,
    inactiveCustomers: 0,
  });
  const [items, setItems] = useState<CustomerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('all');
  const [sort, setSort] = useState('recent');
  const [showArchived, setShowArchived] = useState(false);

  // Add Customer modal
  const [addOpen, setAddOpen] = useState(false);
  const [aName, setAName] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aPrefs, setAPrefs] = useState('');
  const [aTags, setATags] = useState('');
  const [addErr, setAddErr] = useState('');

  // Profile modal
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileCust, setProfileCust] = useState<CustomerWithStats | null>(null);
  const [profileApts, setProfileApts] = useState<Appointment[]>([]);
  const [profileNotes, setProfileNotes] = useState<CustomerNote[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [tagInput, setTagInput] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        segment,
        sort,
        archived: String(showArchived),
        pageSize: '50',
      });
      const res = await apiRequest<{
        summary: typeof summary;
        items: CustomerWithStats[];
      }>(`/api/admin/customers?${qs.toString()}`);
      setSummary(res.summary);
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, [search, segment, sort, showArchived]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openProfile = async (id: string) => {
    const res = await apiRequest<{
      customer: CustomerWithStats;
      appointments: Appointment[];
      notes: CustomerNote[];
    }>(`/api/admin/customers/${id}`);
    setProfileCust(res.customer);
    setProfileApts(res.appointments);
    setProfileNotes(res.notes);
    setTagInput(res.customer.tags.join(', '));
    setProfileOpen(true);
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddErr('');
    try {
      await apiRequest('/api/admin/customers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: aName,
          phone: aPhone,
          email: aEmail || undefined,
          preferences: aPrefs,
          tags: aTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      setAddOpen(false);
      setAName('');
      setAPhone('');
      setAEmail('');
      setAPrefs('');
      setATags('');
      await load();
    } catch (err) {
      setAddErr(err instanceof Error ? err.message : 'Could not create customer.');
    }
  };

  const handleAddNote = async () => {
    if (!profileCust || !noteInput.trim()) return;
    await apiRequest(`/api/admin/customers/${profileCust.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ content: noteInput.trim() }),
    });
    setNoteInput('');
    await openProfile(profileCust.id);
  };

  const handleSaveTags = async () => {
    if (!profileCust) return;
    const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean);
    await apiRequest(`/api/admin/customers/${profileCust.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ tags }),
    });
    await openProfile(profileCust.id);
    await load();
  };

  const handleToggleArchive = async (cust: CustomerWithStats) => {
    await apiRequest(`/api/admin/customers/${cust.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isArchived: !cust.isArchived }),
    });
    setProfileOpen(false);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            Customers — Mini CRM
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            Normalized Pakistani phone identities, shared-family safeguards, and actual appointment history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadAuthenticatedCsv('/api/admin/customers/export', 'beautique-customers.csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] bg-white hover:border-[#B76E79] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Customer
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Customers', value: summary.totalCustomers },
          { label: 'New', value: summary.newCustomers },
          { label: 'Returning', value: summary.returningCustomers },
          { label: 'VIP', value: summary.vipCustomers },
          { label: 'Inactive', value: summary.inactiveCustomers },
        ].map((k) => (
          <div key={k.label} className="rounded-xl bg-white border border-[#E8DFD5] p-4">
            <p className="text-xs text-[#595552]">{k.label}</p>
            <p className="text-2xl font-semibold text-[#292929] mt-1 tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-[#E8DFD5] p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#595552] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, or customer ID..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E8DFD5]"
          />
        </div>
        <select
          value={segment}
          onChange={(e) => setSegment(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
        >
          <option value="all">All Segments</option>
          <option value="new">New</option>
          <option value="returning">Returning</option>
          <option value="vip">VIP</option>
          <option value="inactive">Inactive</option>
          <option value="no_show_history">No-Show History</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white"
        >
          <option value="recent">Newest First</option>
          <option value="spending">Highest Spend</option>
          <option value="visits">Most Visits</option>
          <option value="name">Name (A–Z)</option>
        </select>
        <label className="inline-flex items-center gap-2 text-xs text-[#595552] whitespace-nowrap cursor-pointer px-1">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="accent-[#B76E79]"
          />
          Show Archived
        </label>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
            <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading customers...
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#595552]">No customers found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FFFCF7] border-b border-[#E8DFD5] text-xs font-semibold text-[#595552]">
                <tr>
                  <th className="px-4 py-3 text-left">Customer ID</th>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Phone</th>
                  <th className="px-4 py-3 text-left">Segment</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                  <th className="px-4 py-3 text-right">Recorded Spend</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD5]">
                {items.map((c) => (
                  <tr key={c.id} className={`hover:bg-[#FFFCF7] ${c.isArchived ? 'opacity-60' : ''}`}>
                    <td className="px-4 py-3 font-mono text-xs text-[#595552]">{c.customerCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#292929]">{c.fullName}</p>
                      {c.tags.length > 0 && (
                        <p className="text-[11px] text-[#595552]">{c.tags.join(' · ')}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                      {formatPhoneDisplay(c.phone)}
                      {c.sharedPhoneGroup && (
                        <span className="block text-[10px] text-[#8C5B18]">Shared household phone</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <SegmentText segment={c.stats.primarySegment} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums">
                      {c.stats.completedVisits}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums">
                      {formatPkr(c.stats.totalRecordedSpendingPkr)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openProfile(c.id)}
                        className="text-xs font-medium text-[#B76E79] hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Customer" maxWidth="max-w-lg">
        <form onSubmit={handleAddCustomer} className="space-y-4 text-sm">
          {addErr && <div className="p-3 rounded-lg bg-[#FCEEEE] text-xs text-[#8A2E2E]">{addErr}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input type="text" required value={aName} onChange={(e) => setAName(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Pakistani Phone *</label>
              <input type="tel" required value={aPhone} onChange={(e) => setAPhone(e.target.value)} placeholder="03001234567" className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email (optional)</label>
              <input type="email" value={aEmail} onChange={(e) => setAEmail(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Preferences</label>
            <input type="text" value={aPrefs} onChange={(e) => setAPrefs(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tags (comma-separated)</label>
            <input type="text" value={aTags} onChange={(e) => setATags(e.target.value)} placeholder="Bridal, Sensitive Skin" className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-[#E8DFD5]">Cancel</button>
            <button type="submit" className="px-5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white">Save Customer</button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={profileCust?.fullName || 'Customer Profile'}
        subtitle={profileCust ? `${profileCust.customerCode} · ${formatPhoneDisplay(profileCust.phone)}` : undefined}
        maxWidth="max-w-3xl"
      >
        {profileCust && (
          <div className="space-y-6 text-sm">
            {/* Quick Communication & Booking Actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onBookForCustomer({
                    id: profileCust.id,
                    fullName: profileCust.fullName,
                    phone: profileCust.phone,
                  });
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer"
              >
                Book Appointment
              </button>
              <a
                href={`tel:${profileCust.phone}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] hover:border-[#B76E79]"
              >
                <Phone className="w-3.5 h-3.5" /> Call
              </a>
              <a
                href={whatsappUrl(profileCust.phone, `Hello ${profileCust.fullName}, greeting from Beautique Salon.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] hover:border-[#B76E79]"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Chat
              </a>
              <button
                type="button"
                onClick={() => handleToggleArchive(profileCust)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E8DFD5] text-[#595552] hover:text-[#8A2E2E] cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" /> {profileCust.isArchived ? 'Restore' : 'Archive'}
              </button>
            </div>

            {/* Real Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5]">
                <p className="text-[11px] text-[#595552]">Segment</p>
                <SegmentText segment={profileCust.stats.primarySegment} />
              </div>
              <div className="p-3 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5]">
                <p className="text-[11px] text-[#595552]">Completed</p>
                <p className="font-semibold tabular-nums">{profileCust.stats.completedVisits}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5]">
                <p className="text-[11px] text-[#595552]">Upcoming</p>
                <p className="font-semibold tabular-nums">{profileCust.stats.upcomingCount}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5]">
                <p className="text-[11px] text-[#595552]">No-Shows / Canc.</p>
                <p className="font-semibold tabular-nums">
                  {profileCust.stats.noShowCount} / {profileCust.stats.cancelledCount}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5]">
                <p className="text-[11px] text-[#595552]">Recorded Spend</p>
                <p className="font-semibold tabular-nums">{formatPkr(profileCust.stats.totalRecordedSpendingPkr)}</p>
              </div>
            </div>

            {profileCust.stats.frequentServices.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#595552] mb-1.5">Frequently Booked Services</p>
                <p className="text-xs text-[#292929]">
                  {profileCust.stats.frequentServices.map((s) => `${s.serviceName} (${s.count})`).join(' · ')}
                </p>
              </div>
            )}

            {/* Tags editor */}
            <div className="flex gap-2 items-end pt-2 border-t border-[#E8DFD5]">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-[#595552] mb-1">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#E8DFD5]"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveTags}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#E8DFD5] hover:border-[#B76E79] cursor-pointer"
              >
                Save Tags
              </button>
            </div>

            {/* Internal Admin Notes */}
            <div className="pt-2 border-t border-[#E8DFD5] space-y-2.5">
              <p className="text-xs font-semibold text-[#595552]">Internal Administrator Notes</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add private note (never shown to customer or sent to AI)..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]"
                />
                <button
                  type="button"
                  onClick={handleAddNote}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#292929] text-white cursor-pointer"
                >
                  Add Note
                </button>
              </div>
              {profileNotes.length === 0 ? (
                <p className="text-xs text-[#8E8680]">No internal notes recorded.</p>
              ) : (
                <ul className="space-y-1.5 max-h-36 overflow-y-auto">
                  {profileNotes.map((n) => (
                    <li key={n.id} className="p-2.5 rounded-lg bg-[#FFFCF7] border border-[#E8DFD5] text-xs">
                      <p className="text-[#292929]">{n.content}</p>
                      <p className="text-[10px] text-[#8E8680] mt-1">{n.authorEmail} · {n.createdAt.slice(0, 10)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Appointment History */}
            <div className="pt-2 border-t border-[#E8DFD5]">
              <p className="text-xs font-semibold text-[#595552] mb-2">
                Complete Appointment History ({profileApts.length})
              </p>
              {profileApts.length === 0 ? (
                <p className="text-xs text-[#8E8680]">No appointments yet.</p>
              ) : (
                <ul className="divide-y divide-[#E8DFD5] max-h-48 overflow-y-auto text-xs">
                  {profileApts.map((a) => (
                    <li key={a.id} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#292929]">
                          {a.services.map((s) => s.serviceName).join(', ')}
                        </p>
                        <p className="text-[#595552] tabular-nums">
                          {formatDateDisplay(a.dateKarachi)} · {formatTime12h(a.startTimeKarachi)} · {a.reference}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold tabular-nums">{formatPkr(a.totalPricePkr)}</p>
                        <StatusText status={a.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
