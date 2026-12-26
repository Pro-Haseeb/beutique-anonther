import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { SalonHoliday, SalonSettings, ServiceCategory, ServiceItem } from '../shared/types';
import { apiRequest, setAdminToken } from './lib/api';
import { CustomerLayout, type CustomerRoute } from './components/customer/CustomerLayout';
import { HomePage } from './components/customer/HomePage';
import { ServicesPage } from './components/customer/ServicesPage';
import {
  BookingWizardPage,
  type BookingConfirmationData,
} from './components/customer/BookingWizardPage';
import { BookingConfirmationPage } from './components/customer/BookingConfirmationPage';
import { MyAppointmentsPage } from './components/customer/MyAppointmentsPage';
import { AIAssistantPage } from './components/customer/AIAssistantPage';
import { AboutContactPage } from './components/customer/AboutContactPage';
import { AdminLoginPage } from './components/admin/AdminLoginPage';
import { AdminLayout, type AdminSection } from './components/admin/AdminLayout';
import { AdminOverview } from './components/admin/AdminOverview';
import { AdminAppointments } from './components/admin/AdminAppointments';
import { AdminCalendar } from './components/admin/AdminCalendar';
import { AdminCustomers } from './components/admin/AdminCustomers';
import { AdminServices } from './components/admin/AdminServices';
import { AdminStaff } from './components/admin/AdminStaff';
import { AdminReports } from './components/admin/AdminReports';
import { AdminAIInsights } from './components/admin/AdminAIInsights';
import { AdminSettings } from './components/admin/AdminSettings';

interface AdminSession {
  id: string;
  email: string;
  name: string;
  role: 'admin';
}

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean;
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => normalizePath(window.location.pathname));
  const [settings, setSettings] = useState<SalonSettings | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [holidays, setHolidays] = useState<SalonHoliday[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Shared booking selection across Services, AI Assistant & Booking Wizard
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [servicesInitialCategory, setServicesInitialCategory] = useState<string>('all');
  const [confirmationData, setConfirmationData] = useState<BookingConfirmationData | null>(null);
  const [lookupPrefill, setLookupPrefill] = useState<{ ref: string; phone: string }>({ ref: '', phone: '' });

  // Admin state (in-memory only)
  const [adminUser, setAdminUser] = useState<AdminSession | null>(null);
  const [adminSection, setAdminSection] = useState<AdminSection>('dashboard');
  const [prefillBookingCustomer, setPrefillBookingCustomer] = useState<{
    id: string;
    fullName: string;
    phone: string;
  } | null>(null);

  const loadPublicSalon = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: SalonSettings;
        categories: ServiceCategory[];
        services: ServiceItem[];
        holidays: SalonHoliday[];
      }>('/api/public/salon');
      setSettings(data.settings);
      setCategories(data.categories);
      setServices(data.services);
      setHolidays(data.holidays);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to Beautique server.');
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    loadPublicSalon();
  }, [loadPublicSalon]);

  useEffect(() => {
    const onPopState = () => setPathname(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const clean = normalizePath(nextPath);
    if (clean !== pathname) {
      window.history.pushState({}, '', clean);
      setPathname(clean);
    }
  }, [pathname]);

  const toggleService = useCallback((serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  }, []);

  const handleBookSingleService = useCallback(
    (serviceId: string) => {
      setSelectedServiceIds((prev) => (prev.includes(serviceId) ? prev : [...prev, serviceId]));
      navigate('/book');
    },
    [navigate]
  );

  const handleFilterCategory = useCallback(
    (categoryId: string) => {
      setServicesInitialCategory(categoryId);
      navigate('/services');
    },
    [navigate]
  );

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAdminToken(null);
    setAdminUser(null);
    navigate('/admin/login');
  };

  // --- Admin Login Route ---
  if (pathname === '/admin/login') {
    return (
      <AdminLoginPage
        onAuthenticated={(admin) => {
          setAdminUser(admin);
          setAdminSection('dashboard');
          navigate('/admin');
        }}
        onBackHome={() => navigate('/')}
      />
    );
  }

  // --- Protected Admin Portal ---
  if (pathname.startsWith('/admin')) {
    if (!adminUser) {
      return (
        <AdminLoginPage
          onAuthenticated={(admin) => {
            setAdminUser(admin);
            setAdminSection('dashboard');
            navigate('/admin');
          }}
          onBackHome={() => navigate('/')}
        />
      );
    }

    return (
      <AdminLayout
        section={adminSection}
        onSelectSection={setAdminSection}
        adminName={adminUser.name}
        adminEmail={adminUser.email}
        onLogout={handleLogout}
        onViewStorefront={() => {
          loadPublicSalon();
          navigate('/');
        }}
      >
        {adminSection === 'dashboard' && (
          <AdminOverview onNavigateSection={setAdminSection} />
        )}
        {adminSection === 'appointments' && (
          <AdminAppointments
            prefillCustomer={prefillBookingCustomer}
            onClearPrefill={() => setPrefillBookingCustomer(null)}
          />
        )}
        {adminSection === 'calendar' && <AdminCalendar />}
        {adminSection === 'customers' && (
          <AdminCustomers
            onBookForCustomer={(cust) => {
              setPrefillBookingCustomer(cust);
              setAdminSection('appointments');
            }}
          />
        )}
        {(adminSection === 'services' || adminSection === 'categories') && (
          <AdminServices initialTab={adminSection} />
        )}
        {(adminSection === 'staff' || adminSection === 'schedules') && (
          <AdminStaff initialTab={adminSection} />
        )}
        {adminSection === 'reports' && <AdminReports />}
        {adminSection === 'ai-insights' && <AdminAIInsights />}
        {adminSection === 'settings' && <AdminSettings onSettingsSaved={loadPublicSalon} />}
      </AdminLayout>
    );
  }

  // --- Customer Website ---
  const customerRoute: CustomerRoute = (
    ['/services', '/book', '/confirmation', '/my-appointments', '/ai-assistant', '/about', '/contact'].includes(
      pathname
    )
      ? pathname
      : '/'
  ) as CustomerRoute;

  return (
    <CustomerLayout
      route={customerRoute}
      onNavigate={navigate}
      settings={settings}
      selectedServiceCount={selectedServiceIds.length}
    >
      {loadingPublic ? (
        <div className="py-32 flex flex-col items-center justify-center gap-3 text-sm text-[#595552]">
          <Loader2 className="w-6 h-6 animate-spin text-[#B76E79]" />
          <span>Loading Beautique...</span>
        </div>
      ) : loadError ? (
        <div className="max-w-lg mx-auto my-20 p-6 rounded-xl bg-[#FCEEEE] border border-[#EAC2C2] text-center space-y-3">
          <h1 className="font-serif text-2xl text-[#8A2E2E]">Connection Issue</h1>
          <p className="text-sm text-[#8A2E2E]">{loadError}</p>
          <button
            type="button"
            onClick={loadPublicSalon}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#292929] text-white"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {customerRoute === '/' && (
            <HomePage
              settings={settings}
              categories={categories}
              services={services}
              onNavigate={navigate}
              onBookService={handleBookSingleService}
              onFilterCategory={handleFilterCategory}
            />
          )}
          {customerRoute === '/services' && (
            <ServicesPage
              categories={categories}
              services={services}
              selectedServiceIds={selectedServiceIds}
              initialCategoryId={servicesInitialCategory}
              onToggleService={toggleService}
              onClearSelection={() => setSelectedServiceIds([])}
              onProceedToBook={() => navigate('/book')}
            />
          )}
          {customerRoute === '/book' && (
            <BookingWizardPage
              settings={settings}
              categories={categories}
              services={services}
              holidays={holidays}
              selectedServiceIds={selectedServiceIds}
              onToggleService={toggleService}
              onConfirmed={(data) => {
                setConfirmationData(data);
                setSelectedServiceIds([]);
                navigate('/confirmation');
              }}
            />
          )}
          {customerRoute === '/confirmation' &&
            (confirmationData ? (
              <BookingConfirmationPage
                data={confirmationData}
                onManage={(ref, phone) => {
                  setLookupPrefill({ ref, phone });
                  navigate('/my-appointments');
                }}
                onHome={() => navigate('/')}
              />
            ) : (
              <div className="max-w-lg mx-auto py-24 px-5 text-center space-y-4">
                <h1 className="font-serif text-3xl text-[#292929]">No Recent Confirmation</h1>
                <p className="text-sm text-[#595552]">
                  Look up an existing booking using your reference and phone number, or start a new appointment.
                </p>
                <div className="flex justify-center gap-3">
                  <button type="button" onClick={() => navigate('/my-appointments')} className="px-5 py-2.5 text-sm rounded-lg border border-[#E8DFD5]">My Appointments</button>
                  <button type="button" onClick={() => navigate('/book')} className="px-5 py-2.5 text-sm rounded-lg bg-[#B76E79] text-white">Book Now</button>
                </div>
              </div>
            ))}
          {customerRoute === '/my-appointments' && (
            <MyAppointmentsPage
              prefillRef={lookupPrefill.ref}
              prefillPhone={lookupPrefill.phone}
            />
          )}
          {customerRoute === '/ai-assistant' && (
            <AIAssistantPage
              onBookRecommended={(serviceIds) => {
                setSelectedServiceIds(serviceIds);
                navigate('/book');
              }}
              onExploreServices={() => navigate('/services')}
            />
          )}
          {customerRoute === '/about' && (
            <AboutContactPage mode="about" settings={settings} onNavigate={navigate} />
          )}
          {customerRoute === '/contact' && (
            <AboutContactPage mode="contact" settings={settings} onNavigate={navigate} />
          )}
        </>
      )}
    </CustomerLayout>
  );
}
