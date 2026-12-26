import React from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import type { SalonSettings } from '../../../shared/types';
import { DAY_NAMES, formatPhoneDisplay, formatTime12h, whatsappUrl } from '../../../shared/phone';
import { SalonImage } from '../ui/SalonImage';

interface AboutContactPageProps {
  mode: 'about' | 'contact';
  settings: SalonSettings | null;
  onNavigate: (route: string) => void;
}

export const AboutContactPage: React.FC<AboutContactPageProps> = ({
  mode,
  settings,
  onNavigate,
}) => {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79]">
            {mode === 'about' ? 'Our Story' : 'Visit Beautique'}
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#292929] leading-tight">
            {mode === 'about'
              ? `About ${settings?.salonName || 'Beautique'}`
              : 'Contact & Opening Hours'}
          </h1>
          <p className="text-[15px] text-[#595552] leading-relaxed">
            {settings?.description ||
              'An intimate beauty studio crafting effortless hair, luminous makeup, bridal artistry, skincare, and nail rituals.'}
          </p>

          {mode === 'about' ? (
            <div className="space-y-4 pt-3 text-sm text-[#595552] leading-relaxed">
              <p>
                Designed around calm hospitality and reliable scheduling, Beautique combines attentive artistry with transparent online booking. Guests never need to create an account or worry about overlapping times.
              </p>
              <p>
                Every service duration, specialist schedule, and pricing estimate is maintained centrally so what you see online always reflects the salon floor.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/book')}
                  className="px-6 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] transition-smooth cursor-pointer"
                >
                  Book Your Visit
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-3 text-sm text-[#292929]">
              <p className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#B76E79] mt-0.5 shrink-0" />
                <span>{settings?.address}, {settings?.city}, Pakistan</span>
              </p>
              {settings?.phone && (
                <p className="flex items-center gap-3 tabular-nums">
                  <Phone className="w-4 h-4 text-[#B76E79] shrink-0" />
                  <a href={`tel:${settings.phone}`} className="hover:text-[#B76E79]">
                    {formatPhoneDisplay(settings.phone)}
                  </a>
                </p>
              )}
              {settings?.email && (
                <p className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#B76E79] shrink-0" />
                  <a href={`mailto:${settings.email}`} className="hover:text-[#B76E79]">
                    {settings.email}
                  </a>
                </p>
              )}
              {settings?.whatsapp && (
                <div className="pt-2">
                  <a
                    href={whatsappUrl(settings.whatsapp, 'Hello Beautique, I would like to inquire about salon services.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#292929] text-white text-sm font-medium hover:bg-[#B76E79] transition-smooth"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Chat on WhatsApp
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden border border-[#E8DFD5] shadow-soft">
            <SalonImage
              src="/src/assets/images/hero_salon_interior_1798280880800.jpg"
              alt="Beautique studio interior"
              aspectClass="aspect-[4/3]"
            />
          </div>
        </div>
      </div>

      {/* Business Hours Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD5] p-8 max-w-2xl">
        <h2 className="font-serif text-3xl font-medium text-[#292929] mb-4 flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-[#B76E79]" />
          Opening Hours (Asia/Karachi)
        </h2>
        <ul className="divide-y divide-[#E8DFD5] text-sm tabular-nums">
          {settings?.businessHours.map((h) => (
            <li key={h.dayOfWeek} className="py-2.5 flex justify-between">
              <span className="font-medium text-[#292929]">{DAY_NAMES[h.dayOfWeek]}</span>
              <span className={h.isOpen ? 'text-[#595552]' : 'text-[#8A2E2E]'}>
                {h.isOpen ? `${formatTime12h(h.openTime)} – ${formatTime12h(h.closeTime)}` : 'Closed'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
