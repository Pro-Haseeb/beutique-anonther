import React, { useState } from 'react';
import { ArrowRight, ChevronDown, Clock, MapPin, Phone, Sparkles } from 'lucide-react';
import type { SalonSettings, ServiceCategory, ServiceItem } from '../../../shared/types';
import { DAY_NAMES, formatDuration, formatPhoneDisplay, formatPkr, formatTime12h, whatsappUrl } from '../../../shared/phone';
import { SalonImage } from '../ui/SalonImage';

const HERO_IMG = '/src/assets/images/hero_salon_interior_1798280880800.jpg';
const GALLERY_IMAGES = [
  { src: '/src/assets/images/service_bridal_makeup_1798280879632.jpg', alt: 'South Asian bridal artistry preparation vanity' },
  { src: '/src/assets/images/service_hair_styling_1798280878604.jpg', alt: 'Silk blowout and botanical hair care station' },
  { src: '/src/assets/images/service_facial_skincare_1798280881707.jpg', alt: 'Rose quartz facial skincare ritual tray' },
  { src: '/src/assets/images/service_nail_care_1798280880121.jpg', alt: 'Curated neutral nail lacquer manicure station' },
];

interface HomePageProps {
  settings: SalonSettings | null;
  categories: ServiceCategory[];
  services: ServiceItem[];
  onNavigate: (route: string) => void;
  onBookService: (serviceId: string) => void;
  onFilterCategory: (categoryId: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  settings,
  categories,
  services,
  onNavigate,
  onBookService,
  onFilterCategory,
}) => {
  const [openFaqId, setOpenFaqId] = useState<string | null>(settings?.faqs?.[0]?.id || null);

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const featured = services.filter((s) => s.isFeatured).slice(0, 6);
  const displayFeatured = featured.length > 0 ? featured : services.slice(0, 6);
  const publishedTestimonials = settings?.testimonials?.filter((t) => t.isPublished) || [];

  return (
    <div>
      {/* Hero Section — Balanced 2-Column Editorial Split */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-16 lg:pt-14 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#B76E79]">
              {settings?.city || 'Karachi'} · Beauty Studio
            </p>
            <h1 className="font-serif text-[clamp(2.6rem,4.4vw,4rem)] font-medium leading-[1.06] tracking-tight text-[#292929]">
              {settings?.tagline || 'Your Beauty, Your Way'}
            </h1>
            <p className="text-[16px] leading-[1.65] text-[#595552] max-w-[44ch]">
              {settings?.description ||
                'An intimate sanctuary offering tailored hair artistry, luminous makeup, bridal preparation, calm facials, and effortless online appointment scheduling.'}
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#B76E79] text-white text-sm font-medium hover:bg-[#9B5661] transition-smooth whitespace-nowrap cursor-pointer"
              >
                Book Appointment
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/services')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#E8DFD5] bg-white text-[#292929] text-sm font-medium hover:border-[#B76E79] hover:text-[#B76E79] transition-smooth whitespace-nowrap cursor-pointer"
              >
                Explore Services
              </button>
            </div>
            <div className="pt-4 border-t border-[#E8DFD5] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#595552]">
              <span>Guest booking — no account required</span>
              <span aria-hidden="true">·</span>
              <span>Real-time slot availability</span>
              <span aria-hidden="true">·</span>
              <span>Pay at the salon</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[340px] lg:min-h-[480px] rounded-2xl overflow-hidden bg-[#F5E1E6]/40 shadow-soft">
              <img
                src={HERO_IMG}
                alt="Beautique luxury beauty salon interior featuring arched champagne gold mirrors and dusty rose chairs"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Popular Services */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16 border-t border-[#E8DFD5]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
              Curated Menu
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
              Popular Services
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/services')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#292929] hover:text-[#B76E79] transition-smooth whitespace-nowrap cursor-pointer"
          >
            View all {services.length} services
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {displayFeatured.map((srv) => {
            const cat = catMap.get(srv.categoryId);
            return (
              <article
                key={srv.id}
                className="group flex flex-col bg-white rounded-xl border border-[#E8DFD5] overflow-hidden shadow-soft hover:-translate-y-0.5 transition-smooth"
              >
                <SalonImage
                  src={srv.image}
                  alt={srv.name}
                  label={srv.name}
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-6 flex flex-col flex-1">
                  <p className="text-xs text-[#595552] mb-1.5">
                    {cat?.name || 'Treatment'} <span aria-hidden="true">·</span>{' '}
                    <span className="tabular-nums">{formatDuration(srv.durationMinutes)}</span>
                  </p>
                  <h3 className="font-serif text-2xl font-medium text-[#292929] leading-snug mb-2">
                    {srv.name}
                  </h3>
                  <p className="text-sm text-[#595552] leading-relaxed mb-5 flex-1">
                    {srv.description}
                  </p>
                  <div className="pt-4 border-t border-[#E8DFD5] flex items-center justify-between gap-4">
                    <span className="text-base font-semibold text-[#292929] tabular-nums">
                      {formatPkr(srv.pricePkr)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onBookService(srv.id)}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-[#B76E79] text-[#B76E79] hover:bg-[#B76E79] hover:text-white transition-smooth whitespace-nowrap cursor-pointer"
                    >
                      Book Now
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Service Categories */}
      <section className="bg-[#F7F1E8]/55 border-y border-[#E8DFD5] py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="mb-10">
            <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
              Browse by Ritual
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
              Service Categories
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {categories.map((cat, idx) => {
              const count = services.filter((s) => s.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onFilterCategory(cat.id)}
                  className="text-left p-6 rounded-xl bg-white border border-[#E8DFD5] hover:border-[#B76E79] transition-smooth flex flex-col justify-between min-h-[148px] cursor-pointer group"
                >
                  <div>
                    <p className="text-xs text-[#D4AF78] font-mono tabular-nums mb-2">
                      {String(idx + 1).padStart(2, '0')}.
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[#292929] group-hover:text-[#B76E79] transition-smooth">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-[#595552] mt-1.5 leading-relaxed line-clamp-2">
                      {cat.description}
                    </p>
                  </div>
                  <p className="text-xs font-medium text-[#595552] mt-4 tabular-nums">
                    {count} {count === 1 ? 'service' : 'services'} →
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
        <div className="mb-10 max-w-xl">
          <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
            Seamless Scheduling
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
            How It Works
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            { num: '01', title: 'Choose your services', desc: 'Select one or multiple treatments with live PKR pricing and combined duration.' },
            { num: '02', title: 'Pick date & time', desc: 'View real-time openings automatically matched to our qualified specialists.' },
            { num: '03', title: 'Confirm your visit', desc: 'Enter your name and Pakistani phone number — no account registration needed.' },
            { num: '04', title: 'Visit the salon', desc: 'Arrive relaxed and settle directly at reception after your appointment.' },
          ].map((step) => (
            <div key={step.num} className="pt-5 border-t border-[#E8DFD5]">
              <p className="font-mono text-xs text-[#B76E79] tabular-nums mb-3">{step.num}</p>
              <h3 className="font-serif text-2xl font-medium text-[#292929] mb-2">{step.title}</h3>
              <p className="text-sm text-[#595552] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Beauty Assistant Highlight */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8">
        <div className="rounded-2xl bg-[#F5E1E6]/55 border border-[#E8DFD5] p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79]">
              <Sparkles className="w-3.5 h-3.5" />
              Beautique AI Beauty Assistant
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929] leading-tight">
              Not sure what suits your occasion or budget?
            </h2>
            <p className="text-[15px] text-[#595552] leading-relaxed max-w-[54ch]">
              Ask in English, Urdu, or Roman Urdu. Our assistant recommends real services straight from our current menu, calculates accurate PKR totals and timing on the server, and lets you move straight into booking.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/ai-assistant')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#292929] text-white text-sm font-medium hover:bg-[#B76E79] transition-smooth whitespace-nowrap cursor-pointer"
              >
                Try AI Assistant
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            {[
              '“Recommend services within PKR 5,000.”',
              '“I need makeup and hairstyling for a wedding.”',
              '“Mujhe 3000 rupay ke andar facial aur hair services chahiye.”',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onNavigate('/ai-assistant')}
                className="w-full text-left px-5 py-3.5 rounded-xl bg-white/90 border border-[#E8DFD5] text-sm text-[#292929] hover:border-[#B76E79] transition-smooth cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Beautique + Gallery */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-4 space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
                Our Promise
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
                Why Choose Beautique
              </h2>
            </div>
            <div className="space-y-5">
              {[
                { title: 'Zero Double-Bookings', desc: 'Every confirmation reserves a specialist atomically with buffer time between visits.' },
                { title: 'Transparent PKR Pricing', desc: 'Upfront prices and durations locked at booking time — no hidden fees or surprises.' },
                { title: 'Qualified Specialists', desc: 'Automatic matching pairs your selected treatments with the best available artist.' },
                { title: 'Calm Studio Experience', desc: 'Thoughtful scheduling respects your time from welcome tea to final finish.' },
              ].map((item) => (
                <div key={item.title} className="pb-4 border-b border-[#E8DFD5] last:border-b-0">
                  <h3 className="font-sans text-sm font-semibold text-[#292929] mb-1">{item.title}</h3>
                  <p className="text-sm text-[#595552] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {GALLERY_IMAGES.map((img) => (
                <div key={img.src} className="rounded-xl overflow-hidden border border-[#E8DFD5]">
                  <SalonImage src={img.src} alt={img.alt} aspectClass="aspect-[4/3]" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Genuine Testimonials (rendered ONLY when genuine verified testimonials exist) */}
      {publishedTestimonials.length > 0 && (
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14 border-t border-[#E8DFD5]">
          <div className="mb-8">
            <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
              Guest Notes
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#292929]">
              Verified Client Testimonials
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {publishedTestimonials.map((t) => (
              <blockquote key={t.id} className="p-6 rounded-xl bg-white border border-[#E8DFD5]">
                <p className="text-sm text-[#292929] leading-relaxed mb-4">“{t.quote}”</p>
                <footer className="text-xs text-[#595552]">
                  <strong className="text-[#292929] font-semibold">{t.authorName}</strong> · {t.serviceLabel} · {t.verifiedDate}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {/* Hours, Contact & FAQ */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16 border-t border-[#E8DFD5]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
                Plan Your Visit
              </p>
              <h2 className="font-serif text-3xl font-medium text-[#292929]">
                Hours & Location
              </h2>
            </div>

            <div className="space-y-3 text-sm text-[#595552]">
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#B76E79] mt-0.5 shrink-0" />
                <span>{settings?.address}, {settings?.city}, Pakistan</span>
              </p>
              {settings?.phone && (
                <p className="flex items-center gap-2.5 tabular-nums">
                  <Phone className="w-4 h-4 text-[#B76E79] shrink-0" />
                  <a href={`tel:${settings.phone}`} className="hover:text-[#292929]">
                    {formatPhoneDisplay(settings.phone)}
                  </a>
                </p>
              )}
              <p className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#B76E79] shrink-0" />
                <span>Asia/Karachi local hours</span>
              </p>
            </div>

            <ul className="pt-2 space-y-2 text-sm border-t border-[#E8DFD5] tabular-nums">
              {settings?.businessHours.map((h) => (
                <li key={h.dayOfWeek} className="flex justify-between gap-4 py-1">
                  <span className="text-[#292929] font-medium">{DAY_NAMES[h.dayOfWeek]}</span>
                  <span className={h.isOpen ? 'text-[#595552]' : 'text-[#8A2E2E]'}>
                    {h.isOpen ? `${formatTime12h(h.openTime)} – ${formatTime12h(h.closeTime)}` : 'Closed'}
                  </span>
                </li>
              ))}
            </ul>

            {settings?.whatsapp && (
              <a
                href={whatsappUrl(settings.whatsapp, 'Hello Beautique, I have a question about an appointment.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E8DFD5] bg-white text-sm font-medium text-[#292929] hover:border-[#B76E79] hover:text-[#B76E79] transition-smooth"
              >
                Message on WhatsApp
              </a>
            )}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#B76E79] mb-2">
                Answers
              </p>
              <h2 className="font-serif text-3xl font-medium text-[#292929]">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="divide-y divide-[#E8DFD5] border-y border-[#E8DFD5]">
              {settings?.faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                      aria-expanded={isOpen}
                    >
                      <span className="text-sm font-semibold text-[#292929]">{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#B76E79] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm text-[#595552] leading-relaxed pr-8">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
