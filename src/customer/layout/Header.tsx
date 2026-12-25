import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as Lucide from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NAV_ITEMS, NAV_SECTIONS } from '../../shared/config/navigation';
import type { NavTarget, ViewId } from '../../shared/config/navigation';
import { loadNotices } from '../../shared/services/notices';
import type { Notice } from '../../shared/types/index';
import { toast } from '../../shared/utils/toast';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { ChangePasswordDialog } from '../../shared/features/auth/ChangePasswordDialog';
import { displayError } from '../../shared/services/errors';
import { folioApi } from '../../shared/services/folioApi';
import { frontDeskApi } from '../../shared/services/frontDeskApi';
import { reportsApi } from '../../shared/services/reportsApi';
import { NAV_ICONS } from './navIcons';
import { Button, IconButton, ListItem, TextField } from '../../shared/components/ui/primitives';
import { FullscreenToggle } from '../../shared/components/layout/FullscreenToggle';
import { NotificationHub } from './NotificationHub';
import { ProfileMenu } from '../../shared/components/layout/ProfileMenu';
import { TodayGlance } from './TodayGlance';
import type { GlanceItem } from './TodayGlance';
import { useDismiss } from '../../shared/hooks/useDismiss';

/** These pages carry the same action at the head of the page, so the top bar does not repeat it. */
const BOOKS_ITSELF: ReadonlySet<ViewId> = new Set<ViewId>(['new-reservation', 'front-desk', 'reservations', 'room-calendar', 'holds']);

/** A named group of results. The shortcuts shown before typing stand in columns. */
function SearchGroup({ title, columns = false, children }: { title: string; columns?: boolean; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-2 py-1 text-label font-medium text-ink-secondary">{title}</h3>
      <div className={columns ? 'grid grid-cols-1 gap-x-2 sm:grid-cols-2' : 'flex flex-col'}>{children}</div>
    </section>
  );
}

/** One result: icon, name and, on the right, where it belongs. */
function SearchRow({ icon: Icon, label, hint, selected = false, onSelect }: { icon: LucideIcon; label: string; hint?: string; selected?: boolean; onSelect: () => void }) {
  return (
    <ListItem type="button" onClick={onSelect} className={selected ? 'bg-primary/10 text-primary' : 'text-ink hover:bg-subtle'}>
      <Icon size={16} className={`flex-none ${selected ? '' : 'text-ink-secondary'}`} aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
      {hint ? <span className="ml-auto min-w-0 flex-none truncate text-label font-normal text-ink-secondary max-sm:hidden">{hint}</span> : null}
    </ListItem>
  );
}

const SEARCH_KEYWORDS: Record<ViewId, string[]> = {
  dashboard: ['home', 'overview', 'summary', 'metrics', 'kpi', 'revenue', 'occupancy', 'analytics'],
  reservations: ['booking', 'bookings', 'calendar', 'room calendar', 'room rack', 'tape chart', 'calendar view', 'schedule', 'stays', 'guest reservation', 'list view', 'table view', 'timeline', 'grid', 'reallocate'],
  'room-calendar': ['room calendar', 'room rack', 'drag and drop', 'timeline', 'grid', 'reservations calendar', 'reallocate', 'tape chart'],
  'front-desk': ['arrivals today', 'departures today', 'in house', 'check in', 'check out'],
  booking: ['booking page'],
  holds: ['tentative', 'waitlist', 'quote', 'option'],
  'form-iii': ['form c', 'foreign guests', 'frro', 'passport', 'visa'],
  'arrival-rooms': ['assign room', 'allocate room', 'room assignment'],
  'new-reservation': ['create booking', 'add reservation', 'new booking', 'book room', 'reservation create', 'make reservation', 'folio reservation', 'quick reservation', 'booking console'],
  'rate-management': ['rate', 'rates', 'pricing', 'seasonal pricing', 'restrictions', 'minimum stay', 'stop sell', 'cta', 'ctd', 'rate plan', 'bar', 'rate calendar', 'rate management'],
  'channel-manager': ['channel', 'channels', 'ota', 'otas', 'booking.com', 'airbnb', 'expedia', 'agoda', 'makemytrip', 'goibibo', 'rate sync', 'inventory sync', 'distribution', 'channel manager'],
  support: ['support', 'help', 'ticket', 'tickets', 'contact', 'problem', 'issue with the system', 'raise a ticket'],
  'activity-log': ['activity', 'activity log', 'audit log', 'audit trail', 'history', 'who changed', 'changes', 'sign-ins'],
  'cancelled-bookings': ['cancelled', 'cancellation', 'cancel', 'refund', 'no refund', 'cancelled booking', 'cancellation charge'],
  guests: ['guest list', 'profiles', 'directory', 'customers', 'clients', 'loyalty', 'history', 'vip', 'guest history'],
  'room-overview': ['rooms', 'beds', 'room matrix', 'floor plan', 'available rooms', 'room status', 'grid', 'inventory', 'room list', 'room numbers'],
  'room-types': ['categories', 'suites', 'deluxe', 'rates', 'pricing', 'amenities', 'bedding', 'room category'],
  'lost-found': ['lost', 'found', 'left behind', 'umbrella', 'forgotten', 'property left'],
  maintenance: ['repair', 'fix', 'fault', 'out of order', 'out of service', 'issue'],
  'hk-tasks': ['housekeeping', 'cleaning', 'jobs', 'tasks', 'clean rooms'],
  folios: ['billing', 'charges', 'invoice', 'guest bill', 'account', 'tab', 'ledger', 'balance', 'guest folio'],
  payments: ['cash', 'card', 'credit', 'payment ledger', 'transactions', 'receipt', 'settlement', 'refund'],
  invoices: ['tax invoice', 'bills', 'printable bill', 'pdf invoice', 'corporate billing', 'receipts'],
  'night-audit': ['night audit', 'day close', 'end of day', 'eod', 'post room charges', 'rollover', 'audit summary', 'pre-audit checks', 'close day'],
  'petty-cash': ['petty cash', 'cash in', 'cash out', 'expense', 'expenses', 'cash book', 'handover', 'bank withdrawal', 'kitchen', 'laundry'],
  reports: ['analytics', 'metrics', 'audit', 'daily report', 'financials', 'manager report', 'summary report', 'occupancy', 'occupancy report', 'revenue', 'revenue report', 'adr', 'revpar', 'arrivals', 'departures', 'movements', 'guest manifest'],
  'occupancy-report': ['occupancy', 'percentage', 'fill rate', 'room nights', 'adr', 'capacity'],
  'revenue-report': ['income', 'earnings', 'revpar', 'adr', 'sales', 'financial performance', 'money made'],
  'arrivals-departures': ['movements', 'daily movement', 'transfers', 'today arrivals', 'today departures'],
  'pos-dashboard': ['pos', 'point of sale', 'restaurant', 'bar', 'outlet', 'sales', 'tables'],
  settings: ['configuration', 'preferences', 'theme', 'color theme', 'hotel details', 'taxes', 'policies', 'profile'],
};

export function Header({
  currentView,
  onMenu,
  onOpenThemes,
  onGo,
}: {
  currentView: ViewId;
  onMenu: () => void;
  onOpenThemes: () => void;
  onGo: (t: NavTarget) => void;
}) {
  const { me, canOpen, home, isConsoleUser, logout, switchProperty } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [panel, setPanel] = useState<'none' | 'notices' | 'profile'>('none');
  const [prevView, setPrevView] = useState(currentView);
  // Opens by itself on the dashboard only where the header has room for the strip.
  const [glanceOpen, setGlanceOpen] = useState(
    () => currentView === 'dashboard' && window.matchMedia('(min-width: 768px)').matches,
  );

  if (currentView !== prevView) {
    setPrevView(currentView);
    setGlanceOpen(currentView === 'dashboard' && window.matchMedia('(min-width: 768px)').matches);
  }

  const [readNotices, setReadNotices] = useState<string[]>([]);
  const [dismissedNotices, setDismissedNotices] = useState<string[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const canLoadNotices = canOpen('room-overview') || canOpen('reservations');

  useEffect(() => {
    if (!canLoadNotices) return;
    let mounted = true;
    loadNotices()
      .then((items) => {
        if (mounted) setNotices(items);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [me?.activePropertyId, canLoadNotices]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const closePanels = () => setPanel('none');
  const dismissRef = useDismiss(closePanels);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && glanceOpen) setGlanceOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [glanceOpen]);

  // Every figure comes from the store (see the effect below). Nothing is invented:
  // until the data arrives, and when it is genuinely zero, the value is 0.
  const [glance, setGlance] = useState({
    occupancyPct: 0,
    occupiedRooms: 0,
    totalRooms: 0,
    arrivalsCount: 0,
    departuresCount: 0,
    inHouseCount: 0,
    totalRevenue: 0,
    pendingPaymentsCount: 0,
  });

  const glanceTargets: ViewId[] = ['occupancy-report', 'reservations', 'folios', 'revenue-report', 'payments'];
  const showGlance = glanceTargets.some((view) => canOpen(view));

  useEffect(() => {
    if (!showGlance) return;
    let mounted = true;
    (async () => {
      try {
        const [daily, arrivals, departures, payments] = await Promise.all([
          reportsApi.dailyFlash().catch(() => null),
          frontDeskApi.arrivals().catch(() => ({ data: [] })),
          frontDeskApi.departures().catch(() => ({ data: [] })),
          folioApi.listPayments().catch(() => []),
        ]);
        if (!mounted) return;
        const rooms = daily?.rooms;
        const occupiedRooms = rooms?.occupied ?? 0;
        const totalRooms = rooms?.total ?? 0;
        const occupancyPct = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
        const arrivalsCount = arrivals?.data?.length ?? 0;
        const departuresCount = departures?.data?.length ?? 0;
        const inHouseCount = daily?.inHouseCount ?? 0;

        let totalRevenue = 0;
        if (daily?.businessDate) {
          const rev = await reportsApi.revenue(daily.businessDate, daily.businessDate).catch(() => null);
          if (rev?.grossRevenue) {
            totalRevenue = Number(rev.grossRevenue) || 0;
          }
        }

        const pendingPaymentsCount = payments?.filter((p: { status?: string }) => p.status === 'Pending').length ?? 0;

        if (mounted) {
          setGlance({
            occupancyPct,
            occupiedRooms,
            totalRooms,
            arrivalsCount,
            departuresCount,
            inHouseCount,
            totalRevenue,
            pendingPaymentsCount,
          });
        }
      } catch {
        // keep defaults
      }
    })();

    return () => {
      mounted = false;
    };
  }, [me?.activePropertyId, showGlance]);

  // Global Ctrl+F / Cmd+F / Ctrl+K / Cmd+K listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (isCtrlOrCmd && (key === 'f' || key === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [prevSearchOpen, setPrevSearchOpen] = useState(searchOpen);
  if (prevSearchOpen !== searchOpen) {
    setPrevSearchOpen(searchOpen);
    if (!searchOpen) {
      setSearchQuery('');
      setSelectedIndex(0);
    }
  }

  useEffect(() => {
    if (searchOpen) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setSelectedIndex(0);
      }, 50);
      return () => window.clearTimeout(timer);
    }
  }, [searchOpen]);

  // Notices filtering & permissions
  const visibleNotices = canLoadNotices
    ? notices.filter((notice) => {
      if (dismissedNotices.includes(notice.id)) return false;
      const target = NAV_ITEMS.find((i) => i.id === notice.target);
      return !target || canOpen(target.id);
    })
    : [];

  const activeMembership = me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId);
  const otherMemberships = me?.user.propertyMemberships.filter((m) => m.isActive && m.propertyId !== me.activePropertyId) ?? [];
  const fullName = me?.user.fullName ?? 'Hospitality Staff';
  const roleName = activeMembership?.role.name ?? 'Staff';

  const openNotice = (target: string, id: string) => {
    setReadNotices((prev) => (prev.includes(id) ? prev : [...prev, id]));
    const match = NAV_ITEMS.find((i) => i.id === target);
    onGo({ view: match && canOpen(match.id) ? match.id : home.id });
    closePanels();
  };

  const markAllAsRead = () => {
    setReadNotices(visibleNotices.map((n) => n.id));
    toast('All notifications marked as read', { tone: 'success' });
  };

  const clearAllRead = () => {
    const readIds = visibleNotices.filter((n) => readNotices.includes(n.id)).map((n) => n.id);
    setDismissedNotices((prev) => [...prev, ...readIds]);
    toast('Cleared read notifications', { tone: 'info' });
  };

  const toggleSingleRead = (id: string) => {
    setReadNotices((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const dismissSingleNotice = (id: string) => {
    setDismissedNotices((prev) => [...prev, id]);
    toast('Notification dismissed', { tone: 'info' });
  };

  // Comprehensive view searching for Ctrl+F
  const query = searchQuery.trim().toLowerCase();

  const matchedNavItems = query
    ? NAV_ITEMS.filter((item) => {
      if (!canOpen(item.id)) return false;

      const inLabel = item.label.toLowerCase().includes(query);
      const inHint = item.hint.toLowerCase().includes(query);
      const inId = item.id.toLowerCase().includes(query);
      const keywords = SEARCH_KEYWORDS[item.id] ?? [];
      const inKeywords = keywords.some((kw) => kw.includes(query) || query.includes(kw));

      return inLabel || inHint || inId || inKeywords;
    })
    : [];

  const deepActions = [
    {
      view: 'reservations' as const,
      label: 'Reservations',
      sub: 'Booking codes and guest names',
      icon: Lucide.CalendarDays,
    },
    {
      view: 'guests' as const,
      label: 'Guest directory',
      sub: 'Names, emails and phone numbers',
      icon: Lucide.BookUser,
    },
    {
      view: 'room-overview' as const,
      label: 'Room overview',
      sub: 'Room numbers, types and floors',
      icon: Lucide.BedDouble,
    },
  ].filter((act) => canOpen(act.view));

  const frontOfficeShortcuts = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: Lucide.LayoutDashboard },
    { id: 'front-desk' as const, label: 'Front desk', icon: Lucide.ConciergeBell },
    { id: 'reservations' as const, label: 'Reservations', icon: Lucide.CalendarDays },
    { id: 'new-reservation' as const, label: 'New booking', icon: Lucide.CalendarPlus },
    { id: 'guests' as const, label: 'Guest directory', icon: Lucide.BookUser },
  ].filter((item) => canOpen(item.id));

  const roomsBillingShortcuts = [
    { id: 'room-overview' as const, label: 'Room overview', icon: Lucide.BedDouble },
    { id: 'folios' as const, label: 'Folios & billing', icon: Lucide.ReceiptText },
    { id: 'invoices' as const, label: 'Invoices', icon: Lucide.FileText },
  ].filter((item) => canOpen(item.id));

  const posShortcuts = [
    { id: 'pos-dashboard' as const, label: 'POS dashboard', icon: Lucide.Store },
  ].filter((item) => canOpen(item.id));

  // Total selectable items in search dialog for keyboard navigation
  const totalSelectableCount = query
    ? matchedNavItems.length + deepActions.length
    : frontOfficeShortcuts.length + roomsBillingShortcuts.length + posShortcuts.length;

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, totalSelectableCount));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + totalSelectableCount) % Math.max(1, totalSelectableCount));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (query) {
        if (selectedIndex < matchedNavItems.length) {
          const item = matchedNavItems[selectedIndex];
          if (item) {
            setSearchOpen(false);
            onGo({ view: item.id });
          }
        } else {
          const action = deepActions[selectedIndex - matchedNavItems.length];
          if (action) {
            setSearchOpen(false);
            onGo({ view: action.view, query: searchQuery });
          }
        }
      }
    }
  };

  const allGlanceItems: GlanceItem[] = [
    { key: 'occupancy', label: 'Occupancy', value: `${glance.occupancyPct}%`, detail: `${glance.occupiedRooms} of ${glance.totalRooms} rooms`, icon: Lucide.BedDouble, target: { view: 'occupancy-report' } },
    { key: 'arrivals', label: 'Arrivals', value: String(glance.arrivalsCount), detail: 'Expected today', icon: Lucide.DoorOpen, target: { view: 'reservations' } },
    { key: 'departures', label: 'Departures', value: String(glance.departuresCount), detail: 'Due out today', icon: Lucide.DoorClosed, target: { view: 'folios' } },
    { key: 'in-house', label: 'In-house', value: String(glance.inHouseCount), detail: 'Guests staying', icon: Lucide.Users, target: { view: 'reservations' } },
    { key: 'revenue', label: 'Revenue', value: `₹${glance.totalRevenue.toLocaleString('en-IN')}`, detail: 'Gross today', icon: Lucide.CreditCard, target: { view: 'revenue-report' } },
    { key: 'pending', label: 'Pending', value: String(glance.pendingPaymentsCount), detail: 'Payments awaiting', icon: Lucide.Banknote, target: { view: 'payments' } },
  ];
  const glanceItems = allGlanceItems.filter((item) => canOpen(item.target.view));

  return (
    <>
      <header
        className="relative z-30 flex-none border-b border-hairline bg-surface"
      >
        <div className="flex h-(--bar-h) w-full items-center justify-between gap-2 px-3 sm:px-4">
          {/* ================= LEFT GROUP: Mobile menu toggle ================= */}
          <div className="flex items-center gap-2 lg:hidden">
            <IconButton variant="ghost"
              type="button"
              onClick={onMenu}
              aria-label="Open mobile menu"
              className="flex items-center justify-center border transition-colors cursor-pointer border-border bg-surface text-ink"
            >
              <Lucide.Menu size={20} />
            </IconButton>
          </div>

          <p className="min-w-0 truncate text-title font-semibold text-ink sm:max-w-[14rem] sm:flex-none">{activeMembership?.property.name}</p>

          {/* ================= HORIZONTAL SLIDING KPI DRAWER ================= */}
          {/* Phones and tablets have no room for it beside the actions; the front desk shows the same figures. */}
          {showGlance ? (
            <div className="flex min-w-0 items-center gap-2 max-xl:hidden">
              <Button
                aria-expanded={glanceOpen}
                onClick={() => {
                  setGlanceOpen((open) => !open);
                  setPanel('none');
                }}
                className="flex-none"
              >
                Today
                <Lucide.ChevronRight size={16} aria-hidden="true" className={`transition-transform ${glanceOpen ? 'rotate-180' : ''}`} />
              </Button>

              {/* Sliding KPI Strip Container */}
              <div
                className="min-w-0 overflow-hidden transition-opacity duration-200"
                style={{
                  maxWidth: glanceOpen ? '1400px' : '0px',
                  opacity: glanceOpen ? 1 : 0,
                  pointerEvents: glanceOpen ? 'auto' : 'none',
                }}
              >
                <TodayGlance
                  items={glanceItems}
                  layout="strip"
                  onGo={onGo}
                  className="flex-none"
                />
              </div>
            </div>
          ) : null}

          {/* ================= RIGHT GROUP: Actions, Alerts, Themes, Profile ================= */}
          <div className="flex items-center gap-2 ml-auto flex-none">
            <Button onClick={() => setSearchOpen(true)} aria-label="Search (Ctrl+F)" title="Search (Ctrl+F)" className="flex-none" icon={<Lucide.Search size={16} aria-hidden="true" />}>
              <span className="hidden md:inline">Search</span>
            </Button>
            {canOpen('new-reservation') && !BOOKS_ITSELF.has(currentView) ? (
              <Button onClick={() => onGo({ view: 'new-reservation' })} aria-label="New booking" className="flex-none" icon={<Lucide.Plus size={16} aria-hidden="true" />}>
                <span className="hidden md:inline">New booking</span>
              </Button>
            ) : null}

            <FullscreenToggle />

            <NotificationHub
              open={panel === 'notices'}
              onToggle={() => {
                setPanel(panel === 'notices' ? 'none' : 'notices');
                setGlanceOpen(false);
              }}
              containerRef={panel === 'notices' ? dismissRef : undefined}
              notices={visibleNotices}
              readIds={readNotices}
              onOpenNotice={openNotice}
              onToggleRead={toggleSingleRead}
              onDismiss={dismissSingleNotice}
              onMarkAllRead={markAllAsRead}
              onClearRead={clearAllRead}
              onPreferences={canOpen('settings') ? () => {
                onGo({ view: 'settings' });
                closePanels();
              } : undefined}
            />

            <ProfileMenu
              open={panel === 'profile'}
              onToggle={() => {
                setPanel(panel === 'profile' ? 'none' : 'profile');
                setGlanceOpen(false);
              }}
              containerRef={panel === 'profile' ? dismissRef : undefined}
              fullName={fullName}
              email={me?.user.email ?? null}
              roleName={roleName}
              propertyName={activeMembership?.property.name ?? null}
              otherProperties={isConsoleUser ? [] : otherMemberships}
              // Owners and the property's staff contact its Relationship Manager about the platform.
              manager={me?.user.role === 'OWNER' || me?.user.role === 'STAFF' ? (activeMembership?.property.relationshipManager ?? null) : undefined}
              onSettings={canOpen('settings') ? () => {
                onGo({ view: 'settings' });
                closePanels();
              } : undefined}
              onChangePassword={() => {
                closePanels();
                setPasswordOpen(true);
              }}
              leave={isConsoleUser ? {
                label: 'Back to console',
                onSelect: () => {
                  closePanels();
                  void switchProperty(null).catch((error: unknown) =>
                    toast('Could not leave the property', { detail: displayError(error) })
                  );
                },
              } : undefined}
              onThemes={() => {
                onOpenThemes();
                closePanels();
              }}
              onSwitchProperty={(propertyId) => {
                closePanels();
                void switchProperty(propertyId).catch((error: unknown) =>
                  toast('Property switch failed', { detail: displayError(error) })
                );
              }}
              onSignOut={() => {
                closePanels();
                void logout().catch((error: unknown) =>
                  toast('Sign out failed', { detail: displayError(error) })
                );
              }}
            />
          </div>
        </div>


      </header>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />

      {/* ================= GLOBAL SEARCH & NAVIGATION MODAL (Ctrl+F) ================= */}
      {searchOpen && typeof document !== 'undefined'
        ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-start justify-center pt-8 sm:pt-24 px-3 bg-ink/50 pms-animate-fade-in"
            onClick={() => setSearchOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Search"
              className="w-full max-w-xl overflow-hidden rounded-card border border-border bg-surface shadow-lg"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={handleSearchKeyDown}
            >
              <div className="flex items-center gap-2 border-b border-border p-3">
                <TextField
                  ref={searchInputRef}
                  type="text"
                  icon={<Lucide.Search size={16} aria-hidden="true" />}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedIndex(0);
                  }}
                  aria-label="Search"
                  placeholder="Search pages, guests, rooms and bills"
                  className="w-full"
                />
                {searchQuery ? (
                  <IconButton
                    variant="plain"
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedIndex(0);
                    }}
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <Lucide.X size={16} />
                  </IconButton>
                ) : null}
              </div>

              <div className="max-h-[60vh] overflow-y-auto p-2">
                {query ? (
                  <div className="flex flex-col gap-2">
                    {matchedNavItems.length > 0 ? (
                      <SearchGroup title="Pages">
                        {matchedNavItems.map((item, index) => {
                          const section = NAV_SECTIONS.find((s) => s.items.some((i) => i.id === item.id));
                          return (
                            <SearchRow
                              key={item.id}
                              icon={NAV_ICONS[item.id] ?? Lucide.Circle}
                              label={item.label}
                              hint={section?.title}
                              selected={selectedIndex === index}
                              onSelect={() => {
                                setSearchOpen(false);
                                onGo({ view: item.id });
                              }}
                            />
                          );
                        })}
                      </SearchGroup>
                    ) : null}

                    {deepActions.length > 0 ? (
                      <SearchGroup title={`Look for “${searchQuery.trim()}” in`}>
                        {deepActions.map((act, index) => (
                          <SearchRow
                            key={act.view}
                            icon={act.icon}
                            label={act.label}
                            hint={act.sub}
                            selected={selectedIndex === matchedNavItems.length + index}
                            onSelect={() => {
                              setSearchOpen(false);
                              onGo({ view: act.view, query: searchQuery });
                            }}
                          />
                        ))}
                      </SearchGroup>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {([
                      ['Front office', frontOfficeShortcuts],
                      ['Rooms and billing', roomsBillingShortcuts],
                      ['Point of sale', posShortcuts],
                    ] as const).map(([title, items]) => items.length > 0 ? (
                      <SearchGroup key={title} title={title} columns>
                        {items.map((item) => (
                          <SearchRow
                            key={item.id}
                            icon={item.icon}
                            label={item.label}
                            onSelect={() => {
                              setSearchOpen(false);
                              onGo({ view: item.id });
                            }}
                          />
                        ))}
                      </SearchGroup>
                    ) : null)}
                  </div>
                )}
              </div>

              <p className="hidden items-center justify-between gap-3 border-t border-border bg-subtle px-3 py-2 text-label text-ink-secondary sm:flex">
                <span>↑ ↓ to move, Enter to open, Esc to close</span>
                <span>Ctrl + K opens search</span>
              </p>
            </div>
          </div>,
          document.body
        ) : null}
    </>
  );
}
