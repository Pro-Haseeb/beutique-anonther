import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarClock,
  FolderTree,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  Settings,
  Sparkles,
  UserCog,
  Users,
  X,
} from 'lucide-react';

export type AdminSection =
  | 'dashboard'
  | 'appointments'
  | 'calendar'
  | 'customers'
  | 'services'
  | 'categories'
  | 'staff'
  | 'schedules'
  | 'reports'
  | 'ai-insights'
  | 'settings';

const NAV_ITEMS: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: ListChecks },
  { id: 'calendar', label: 'Appointment Calendar', icon: Calendar },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'services', label: 'Services', icon: Scissors },
  { id: 'categories', label: 'Service Categories', icon: FolderTree },
  { id: 'staff', label: 'Staff Management', icon: UserCog },
  { id: 'schedules', label: 'Staff Schedules', icon: CalendarClock },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'ai-insights', label: 'AI Business Insights', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AdminLayoutProps {
  section: AdminSection;
  onSelectSection: (s: AdminSection) => void;
  adminName: string;
  adminEmail: string;
  onLogout: () => void;
  onViewStorefront: () => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  section,
  onSelectSection,
  adminName,
  adminEmail,
  onLogout,
  onViewStorefront,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentLabel = NAV_ITEMS.find((i) => i.id === section)?.label || 'Dashboard';

  const SidebarContent = (
    <div className="h-full flex flex-col bg-white border-r border-[#E8DFD5]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E8DFD5] shrink-0">
        {!collapsed && (
          <button
            type="button"
            onClick={onViewStorefront}
            className="font-serif text-2xl font-semibold text-[#292929] hover:text-[#B76E79] transition-smooth whitespace-nowrap cursor-pointer"
          >
            Beautique
          </button>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[#595552] hover:bg-[#FFFCF7] hover:text-[#292929] cursor-pointer"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-[#595552]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Admin navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={collapsed ? item.label : undefined}
              onClick={() => {
                onSelectSection(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-smooth cursor-pointer ${
                active
                  ? 'bg-[#F5E1E6]/80 text-[#292929] font-semibold'
                  : 'text-[#595552] hover:bg-[#FFFCF7] hover:text-[#292929] font-medium'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#B76E79]' : ''}`} />
              {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E8DFD5] space-y-2 shrink-0">
        {!collapsed && (
          <div className="px-3 py-1.5">
            <p className="text-xs font-semibold text-[#292929] truncate">{adminName}</p>
            <p className="text-[11px] text-[#595552] truncate">{adminEmail}</p>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[#8A2E2E] hover:bg-[#FCEEEE] transition-smooth cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF6F0]">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[68px]' : 'w-[248px]'}`}>
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-[260px] h-full shadow-soft-lg">{SidebarContent}</div>
          <div className="flex-1 bg-[#292929]/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E8DFD5] px-5 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#292929] hover:bg-[#FFFCF7]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#595552] hidden sm:inline whitespace-nowrap">Beautique Admin</span>
              <span className="text-[#D4CFC9] hidden sm:inline">/</span>
              <span className="font-semibold text-[#292929] truncate">{currentLabel}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewStorefront}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#E8DFD5] bg-white text-[#292929] hover:border-[#B76E79] transition-smooth whitespace-nowrap cursor-pointer"
          >
            View Customer Site
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
