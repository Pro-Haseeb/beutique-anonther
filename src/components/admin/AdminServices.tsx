import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import type { ServiceCategory, ServiceItem, StaffMember } from '../../../shared/types';
import { formatDuration, formatPkr } from '../../../shared/phone';
import { apiRequest } from '../../lib/api';
import { Modal } from '../ui/Modal';

interface AdminServicesProps {
  initialTab: 'services' | 'categories';
}

export const AdminServices: React.FC<AdminServicesProps> = ({ initialTab }) => {
  const [tab, setTab] = useState<'services' | 'categories'>(initialTab);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Service Modal
  const [srvOpen, setSrvOpen] = useState(false);
  const [editingSrv, setEditingSrv] = useState<ServiceItem | null>(null);
  const [sName, setSName] = useState('');
  const [sCatId, setSCatId] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sPrice, setSPrice] = useState(3000);
  const [sDuration, setSDuration] = useState(60);
  const [sImage, setSImage] = useState('');
  const [sFeatured, setSFeatured] = useState(false);
  const [sActive, setSActive] = useState(true);
  const [sStaffIds, setSStaffIds] = useState<string[]>([]);

  // Category Modal
  const [catOpen, setCatOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<ServiceCategory | null>(null);
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cOrder, setCOrder] = useState(1);
  const [cActive, setCActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        categories: ServiceCategory[];
        services: ServiceItem[];
        staff: StaffMember[];
      }>('/api/admin/services');
      setCategories(res.categories);
      setServices(res.services);
      setStaff(res.staff);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const openNewService = () => {
    setEditingSrv(null);
    setSName('');
    setSCatId(categories[0]?.id || '');
    setSDesc('');
    setSPrice(3000);
    setSDuration(60);
    setSImage('');
    setSFeatured(false);
    setSActive(true);
    setSStaffIds([]);
    setSrvOpen(true);
  };

  const openEditService = (srv: ServiceItem) => {
    setEditingSrv(srv);
    setSName(srv.name);
    setSCatId(srv.categoryId);
    setSDesc(srv.description);
    setSPrice(srv.pricePkr);
    setSDuration(srv.durationMinutes);
    setSImage(srv.image);
    setSFeatured(srv.isFeatured);
    setSActive(srv.isActive);
    setSStaffIds(srv.qualifiedStaffIds);
    setSrvOpen(true);
  };

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: sName,
      categoryId: sCatId,
      description: sDesc,
      pricePkr: Number(sPrice),
      durationMinutes: Number(sDuration),
      image: sImage,
      isFeatured: sFeatured,
      isActive: sActive,
      qualifiedStaffIds: sStaffIds,
    };
    if (editingSrv) {
      await apiRequest(`/api/admin/services/${editingSrv.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await apiRequest('/api/admin/services', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setSrvOpen(false);
    await load();
  };

  const openNewCat = () => {
    setEditingCat(null);
    setCName('');
    setCDesc('');
    setCOrder(categories.length + 1);
    setCActive(true);
    setCatOpen(true);
  };

  const openEditCat = (cat: ServiceCategory) => {
    setEditingCat(cat);
    setCName(cat.name);
    setCDesc(cat.description);
    setCOrder(cat.displayOrder);
    setCActive(cat.isActive);
    setCatOpen(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: cName,
      description: cDesc,
      displayOrder: Number(cOrder),
      isActive: cActive,
    };
    if (editingCat) {
      await apiRequest(`/api/admin/categories/${editingCat.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setCatOpen(false);
    await load();
  };

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            {tab === 'services' ? 'Service Management' : 'Service Categories'}
          </h1>
          <p className="text-xs text-[#595552] mt-1">
            Historical appointment price and duration snapshots are preserved whenever catalog items change.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E8DFD5] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setTab('services')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'services' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Services ({services.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('categories')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'categories' ? 'bg-[#292929] text-white' : 'text-[#595552]'
              }`}
            >
              Categories ({categories.length})
            </button>
          </div>
          <button
            type="button"
            onClick={tab === 'services' ? openNewService : openNewCat}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> {tab === 'services' ? 'Add Service' : 'Add Category'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#595552]">
          <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" /> Loading catalog...
        </div>
      ) : tab === 'services' ? (
        <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FFFCF7] border-b border-[#E8DFD5] text-xs font-semibold text-[#595552]">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-4 py-3 text-left">Service Name</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD5]">
              {services.map((s) => (
                <tr key={s.id} className={`hover:bg-[#FFFCF7] ${!s.isActive ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 font-mono text-xs text-[#595552]">{s.code}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#292929]">{s.name}</p>
                    <p className="text-[11px] text-[#595552] truncate max-w-[260px]">
                      {s.isFeatured ? 'Featured · ' : ''}
                      {s.qualifiedStaffIds.length} qualified staff
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#595552]">{catMap.get(s.categoryId) || '—'}</td>
                  <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums">{formatPkr(s.pricePkr)}</td>
                  <td className="px-4 py-3 text-right text-xs tabular-nums">{formatDuration(s.durationMinutes)}</td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={s.isActive ? 'text-[#215C44]' : 'text-[#8A2E2E]'}>
                      {s.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditService(s)}
                      className="text-xs font-medium text-[#B76E79] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E8DFD5] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FFFCF7] border-b border-[#E8DFD5] text-xs font-semibold text-[#595552]">
              <tr>
                <th className="px-4 py-3 text-left">Order</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Description</th>
                <th className="px-4 py-3 text-right">Services</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD5]">
              {categories.map((c) => (
                <tr key={c.id} className={`hover:bg-[#FFFCF7] ${!c.isActive ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">{c.displayOrder}</td>
                  <td className="px-4 py-3 font-medium text-[#292929]">{c.name}</td>
                  <td className="px-4 py-3 text-xs text-[#595552] max-w-[320px] truncate">{c.description}</td>
                  <td className="px-4 py-3 text-right text-xs tabular-nums">
                    {services.filter((s) => s.categoryId === c.id).length}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={c.isActive ? 'text-[#215C44]' : 'text-[#8A2E2E]'}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditCat(c)}
                      className="text-xs font-medium text-[#B76E79] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Service Form Modal */}
      <Modal
        open={srvOpen}
        onClose={() => setSrvOpen(false)}
        title={editingSrv ? 'Edit Service' : 'Add New Service'}
      >
        <form onSubmit={saveService} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Service Name *</label>
              <input type="text" required value={sName} onChange={(e) => setSName(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select value={sCatId} onChange={(e) => setSCatId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] bg-white">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea rows={2} value={sDesc} onChange={(e) => setSDesc(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Price (PKR) *</label>
              <input type="number" min={0} required value={sPrice} onChange={(e) => setSPrice(Number(e.target.value))} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Duration (minutes) *</label>
              <input type="number" min={10} step={5} required value={sDuration} onChange={(e) => setSDuration(Number(e.target.value))} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Image URL (optional)</label>
            <input type="text" value={sImage} onChange={(e) => setSImage(e.target.value)} placeholder="/src/assets/images/..." className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Qualified Staff Members</label>
            <div className="flex flex-wrap gap-2">
              {staff.map((st) => {
                const checked = sStaffIds.includes(st.id);
                return (
                  <label key={st.id} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E8DFD5] text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSStaffIds((prev) =>
                          checked ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                        )
                      }
                      className="accent-[#B76E79]"
                    />
                    {st.fullName}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={sFeatured} onChange={(e) => setSFeatured(e.target.checked)} className="accent-[#B76E79]" />
              Featured on Homepage
            </label>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={sActive} onChange={(e) => setSActive(e.target.checked)} className="accent-[#B76E79]" />
              Active (bookable)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E8DFD5]">
            <button type="button" onClick={() => setSrvOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-[#E8DFD5]">Cancel</button>
            <button type="submit" className="px-5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white">Save Service</button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title={editingCat ? 'Edit Category' : 'Add Service Category'}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveCategory} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">Category Name *</label>
            <input type="text" required value={cName} onChange={(e) => setCName(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea rows={2} value={cDesc} onChange={(e) => setCDesc(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#E8DFD5]" />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Display Order</label>
              <input type="number" min={0} value={cOrder} onChange={(e) => setCOrder(Number(e.target.value))} className="w-24 px-3 py-2 text-xs rounded-lg border border-[#E8DFD5] tabular-nums" />
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer pt-5">
              <input type="checkbox" checked={cActive} onChange={(e) => setCActive(e.target.checked)} className="accent-[#B76E79]" />
              Active Category
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E8DFD5]">
            <button type="button" onClick={() => setCatOpen(false)} className="px-4 py-2 text-xs rounded-lg border border-[#E8DFD5]">Cancel</button>
            <button type="submit" className="px-5 py-2 text-xs font-medium rounded-lg bg-[#B76E79] text-white">Save Category</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
