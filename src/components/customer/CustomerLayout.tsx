import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { SalonSettings } from '../../../shared/types';
import { DAY_NAMES, formatPhoneDisplay, formatTime12h } from '../../../shared/phone';

export type CustomerRoute =
  | '/'
  | '/services'
  | '/book'
  | '/confirmation'
  | '/my-appointments'
  | '/ai-assistant'
  | '/about'
  | '/contact';

interface CustomerLayoutProps {
  route: CustomerRoute;
  onNavigate: (route: string) => void;
  settings: SalonSettings | null;
  selectedServiceCount: number;
  children: React.ReactNode;
}

const NAV_LINKS: { label: string; route: CustomerRoute }[] = [
  { label: 'Home', route: '/' },
  { label: 'Services & Prices', route: '/services' },
  { label: 'My Appointments', route: '/my-appointments' },
  { label: 'AI Assistant', route: '/ai-assistant' },
  { label: 'About', route: '/about' },
];

export const CustomerLayout: React.FC<CustomerLayoutProps> = ({
  route,
  onNavigate,
  settings,
  selectedServiceCount,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (r: string) => {
    setMobileOpen(false);
    onNavigate(r);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFCF7] text-[#292929]">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FFFCF7]/95 backdrop-blur-md border-b border-[#E8DFD5]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-18 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => handleLink('/')}
            className="font-serif text-[28px] font-semibold tracking-tight text-[#292929] hover:text-[#B76E79] transition-smooth whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings?.salonName || 'Beautique'}
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#595552]"
            aria-label="Primary navigation"
          >
            {NAV_LINKS.map((item) => {
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleLink(item.route)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-smooth cursor-pointer ${
                    active ? 'text-[#292929] font-semibold' : 'hover:text-[#292929]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="block h-[1.5px] bg-[#B76E79] mt-0.5 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleLink('/book')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium rounded-lg bg-[#B76E79] text-white hover:bg-[#9B5661] transition-smooth whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Now{selectedServiceCount > 0 ? ` (${selectedServiceCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden p-2 rounded-lg text-[#292929] hover:bg-[#F5E1E6]/50 transition-smooth"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#E8DFD5] bg-white px-5 py-4 space-y-1">
            {[
              { label: 'Home', route: '/' },
              { label: 'Services & Prices', route: '/services' },
              { label: 'Book Appointment', route: '/book' },
              { label: 'My Appointments', route: '/my-appointments' },
              { label: 'AI Beauty Assistant', route: '/ai-assistant' },
              { label: 'About Us', route: '/about' },
              { label: 'Contact Us', route: '/contact' },
            ].map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => handleLink(item.route)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-smooth ${
                  route === item.route
                    ? 'bg-[#F5E1E6]/70 text-[#292929]'
                    : 'text-[#595552] hover:bg-[#FFFCF7] hover:text-[#292929]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-[#E8DFD5] mt-2">
              <button
                type="button"
                onClick={() => handleLink('/admin/login')}
                className="block w-full text-left px-3 py-2 text-xs font-medium text-[#595552] hover:text-[#B76E79]"
              >
                Administrator Sign In
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Editorial Footer */}
      <footer className="bg-[#292929] text-[#FFFCF7] mt-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
            <div className="md:col-span-4 space-y-3">
              <div className="font-serif text-3xl font-medium tracking-tight text-white">
                {settings?.salonName || 'Beautique'}
              </div>
              <p className="text-sm text-[#D4AF78] font-medium">
                {settings?.tagline || 'Your Beauty, Your Way'}
              </p>
              <p className="text-sm text-white/75 leading-relaxed max-w-sm">
                {settings?.description ||
                  'An intimate beauty studio crafting effortless hair, luminous makeup, bridal artistry, skincare, and nail rituals.'}
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white/60">
                Explore
              </h3>
              <ul className="space-y-2 text-sm text-white/80">
                <li><button type="button" onClick={() => handleLink('/')} className="hover:text-white transition-smooth cursor-pointer">Home</button></li>
                <li><button type="button" onClick={() => handleLink('/services')} className="hover:text-white transition-smooth cursor-pointer">Services & Prices</button></li>
                <li><button type="button" onClick={() => handleLink('/book')} className="hover:text-white transition-smooth cursor-pointer">Book Appointment</button></li>
                <li><button type="button" onClick={() => handleLink('/my-appointments')} className="hover:text-white transition-smooth cursor-pointer">My Appointments</button></li>
                <li><button type="button" onClick={() => handleLink('/ai-assistant')} className="hover:text-white transition-smooth cursor-pointer">AI Beauty Assistant</button></li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white/60">
                Visit & Contact
              </h3>
              <div className="space-y-1.5 text-sm text-white/80 leading-relaxed">
                <p>{settings?.address}</p>
                <p>{settings?.city}, Pakistan</p>
                <p className="pt-1 tabular-nums">{settings?.phone ? formatPhoneDisplay(settings.phone) : ''}</p>
                <p>{settings?.email}</p>
                <div className="pt-2 flex items-center gap-4 text-xs text-[#D4AF78]">
                  <button type="button" onClick={() => handleLink('/about')} className="hover:text-white cursor-pointer">About Us</button>
                  <button type="button" onClick={() => handleLink('/contact')} className="hover:text-white cursor-pointer">Contact Us</button>
                </div>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white/60">
                Opening Hours
              </h3>
              <ul className="space-y-1 text-xs text-white/75 tabular-nums">
                {settings?.businessHours.map((h) => (
                  <li key={h.dayOfWeek} className="flex justify-between gap-4">
                    <span>{DAY_NAMES[h.dayOfWeek]}</span>
                    <span>
                      {h.isOpen ? `${formatTime12h(h.openTime)} – ${formatTime12h(h.closeTime)}` : 'Closed'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
            <p>
              © {new Date().getFullYear()} {settings?.salonName || 'Beautique'}. All rights reserved. Prices listed in PKR · Asia/Karachi timezone.
            </p>
            <button
              type="button"
              onClick={() => handleLink('/admin/login')}
              className="text-white/65 hover:text-[#D4AF78] transition-smooth cursor-pointer"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
