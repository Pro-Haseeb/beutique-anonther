import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Plus, Search, X } from 'lucide-react';
import type { ServiceCategory, ServiceItem } from '../../../shared/types';
import { formatDuration, formatPkr } from '../../../shared/phone';
import { SalonImage } from '../ui/SalonImage';

interface ServicesPageProps {
  categories: ServiceCategory[];
  services: ServiceItem[];
  selectedServiceIds: string[];
  initialCategoryId?: string;
  onToggleService: (serviceId: string) => void;
  onClearSelection: () => void;
  onProceedToBook: () => void;
}

export const ServicesPage: React.FC<ServicesPageProps> = ({
  categories,
  services,
  selectedServiceIds,
  initialCategoryId = 'all',
  onToggleService,
  onClearSelection,
  onProceedToBook,
}) => {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [priceRange, setPriceRange] = useState<'all' | 'under3k' | '3kto7k' | '7kto15k' | 'over15k'>('all');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((srv) => {
      if (categoryId !== 'all' && srv.categoryId !== categoryId) return false;
      if (priceRange === 'under3k' && srv.pricePkr >= 3000) return false;
      if (priceRange === '3kto7k' && (srv.pricePkr < 3000 || srv.pricePkr > 7000)) return false;
      if (priceRange === '7kto15k' && (srv.pricePkr < 7000 || srv.pricePkr > 15000)) return false;
      if (priceRange === 'over15k' && srv.pricePkr <= 15000) return false;
      if (q) {
        const catName = catMap.get(srv.categoryId)?.name || '';
        return (
          srv.name.toLowerCase().includes(q) ||
          srv.description.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [services, categoryId, priceRange, search, catMap]);

  const selectedServices = useMemo(
    () => selectedServiceIds.map((id) => services.find((s) => s.id === id)).filter(Boolean) as ServiceItem[],
    [selectedServiceIds, services]
  );

  const totalPkr = selectedServices.reduce((s, x) => s + x.pricePkr, 0);
  const totalMinutes = selectedServices.reduce((s, x) => s + x.durationMinutes, 0);

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 pb-28">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
          Service Menu
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#292929] mb-3">
          Services & Prices
        </h1>
        <p className="text-[15px] text-[#595552] leading-relaxed">
          Select one or multiple treatments to calculate your estimated PKR total and combined duration, then proceed straight to real-time slot selection.
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-4 mb-10 pb-8 border-b border-[#E8DFD5]">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#595552] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search facial, blowout, bridal, manicure..."
              aria-label="Search salon services"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white text-[#292929] placeholder:text-[#8E8680] focus:border-[#B76E79]"
            />
          </div>
          <select
            value={priceRange}
            onChange={(e) => setPriceRange(e.target.value as typeof priceRange)}
            aria-label="Filter by price range"
            className="px-4 py-2.5 text-sm rounded-lg border border-[#E8DFD5] bg-white text-[#292929] focus:border-[#B76E79]"
          >
            <option value="all">All Prices (PKR)</option>
            <option value="under3k">Under PKR 3,000</option>
            <option value="3kto7k">PKR 3,000 – 7,000</option>
            <option value="7kto15k">PKR 7,000 – 15,000</option>
            <option value="over15k">Above PKR 15,000</option>
          </select>
        </div>

        {/* Category Segmented Filter Buttons */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter services by category">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-smooth whitespace-nowrap cursor-pointer ${
              categoryId === 'all'
                ? 'bg-[#292929] text-white'
                : 'bg-white border border-[#E8DFD5] text-[#595552] hover:text-[#292929] hover:border-[#B76E79]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryId(cat.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-smooth whitespace-nowrap cursor-pointer ${
                categoryId === cat.id
                  ? 'bg-[#292929] text-white'
                  : 'bg-white border border-[#E8DFD5] text-[#595552] hover:text-[#292929] hover:border-[#B76E79]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-[#E8DFD5] bg-white">
          <p className="font-serif text-2xl text-[#292929] mb-2">No matching services found</p>
          <p className="text-sm text-[#595552] mb-5">Try adjusting your search query or filters.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryId('all');
              setPriceRange('all');
            }}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E8DFD5] hover:border-[#B76E79] text-[#292929]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((srv) => {
            const selected = selectedServiceIds.includes(srv.id);
            const cat = catMap.get(srv.categoryId);
            return (
              <article
                key={srv.id}
                className={`flex flex-col rounded-xl bg-white border overflow-hidden transition-smooth ${
                  selected
                    ? 'border-[#B76E79] shadow-soft-lg'
                    : 'border-[#E8DFD5] shadow-soft hover:border-[#D4AF78]'
                }`}
              >
                <SalonImage src={srv.image} alt={srv.name} label={srv.name} aspectClass="aspect-[4/3]" />
                <div className="p-6 flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#595552] mb-1.5">
                    <span>
                      {cat?.name || 'Service'} · <span className="tabular-nums">{formatDuration(srv.durationMinutes)}</span>
                    </span>
                    {srv.isFeatured && <span className="text-[#B76E79] font-medium">Popular</span>}
                  </div>
                  <h2 className="font-serif text-2xl font-medium text-[#292929] leading-snug mb-2">
                    {srv.name}
                  </h2>
                  <p className="text-sm text-[#595552] leading-relaxed mb-5 flex-1">
                    {srv.description}
                  </p>
                  <div className="pt-4 border-t border-[#E8DFD5] flex items-center justify-between gap-3">
                    <span className="text-base font-semibold text-[#292929] tabular-nums">
                      {formatPkr(srv.pricePkr)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleService(srv.id)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-smooth whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#B76E79] text-white hover:bg-[#9B5661]'
                          : 'border border-[#B76E79] text-[#B76E79] hover:bg-[#B76E79] hover:text-white'
                      }`}
                    >
                      {selected ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Selected
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Select
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Compact Sticky Selection Summary Bar */}
      {selectedServices.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-40 max-w-4xl mx-auto rounded-xl bg-[#292929] text-white shadow-soft-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">
                {selectedServices.length} {selectedServices.length === 1 ? 'service' : 'services'} selected
              </p>
              <p className="text-xs text-white/75 tabular-nums">
                {formatPkr(totalPkr)} · {formatDuration(totalMinutes)} total
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Clear selected services"
              className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-smooth cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onProceedToBook}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] transition-smooth whitespace-nowrap cursor-pointer"
            >
              Book Selected
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
