import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PageSkeleton } from '../shared/components/feedback/Skeleton';
import { Header } from './layout/Header';
import { Sidebar } from './layout/Sidebar';
import type { NavTarget } from '../shared/config/navigation';
import { viewPermission } from '../shared/config/navigation';
import { ThemeSwatcher } from '../shared/theme/ThemeSwatcher';
import { AppCrashFallback, ErrorBoundary, PanelCrashFallback } from '../shared/components/feedback/ErrorBoundary';
import { ForbiddenPage, NotFoundPage } from '../shared/components/feedback/ErrorPages';
import { useTheme } from '../shared/theme/useTheme';
import { THEME_PRESETS } from '../shared/theme/presets';
import { Toaster } from '../shared/components/feedback/Toaster';
import { Dashboard } from './features/dashboard/DashboardPage';
import { useAuth } from '../shared/features/auth/AuthContext';
import { isServerProperty } from '../shared/services/serverProperty';
import { InventoryProvider } from './features/inventory/InventoryProvider';

const Reservations = lazy(() => import('./features/reservations/ReservationsPage').then((m) => ({ default: m.Reservations })));
const FrontDesk = lazy(() => import('./features/front-desk/FrontDeskPage').then((m) => ({ default: m.FrontDeskPage })));
const NewBooking = lazy(() => import('./features/front-desk/NewBookingPage').then((m) => ({ default: m.NewBookingPage })));
const BookingDetails = lazy(() => import('./features/front-desk/BookingPage').then((m) => ({ default: m.BookingPage })));
const Holds = lazy(() => import('./features/front-desk/HoldsPage').then((m) => ({ default: m.HoldsPage })));
const ArrivalRooms = lazy(() => import('./features/front-desk/ArrivalRoomsPage').then((m) => ({ default: m.ArrivalRoomsPage })));
const NewReservation = lazy(() => import('./features/reservations/NewReservationPage').then((m) => ({ default: m.NewReservation })));
const RateManagement = lazy(() => import('./features/distribution/RateManagementPage').then((m) => ({ default: m.RateManagement })));
const ChannelManager = lazy(() => import('./features/distribution/ChannelManagerPage').then((m) => ({ default: m.ChannelManager })));
const CancelledBookings = lazy(() => import('./features/reservations/CancelledBookingsPage').then((m) => ({ default: m.CancelledBookings })));
const Guests = lazy(() => import('./features/guests/GuestsPage').then((m) => ({ default: m.Guests })));
const Rooms = lazy(() => import('./features/rooms/RoomsPage').then((m) => ({ default: m.Rooms })));
const LostFound = lazy(() => import('./features/housekeeping/LostFoundPage').then((m) => ({ default: m.LostFound })));
const Maintenance = lazy(() => import('./features/housekeeping/MaintenancePage').then((m) => ({ default: m.Maintenance })));
const HousekeepingTasks = lazy(() => import('./features/housekeeping/TasksPage').then((m) => ({ default: m.HousekeepingTasks })));
const ServerFolios = lazy(() => import('./features/finance/ServerFoliosPage').then((m) => ({ default: m.ServerFolios })));
const Billing = lazy(() => import('./features/finance/BillingPage').then((m) => ({ default: m.Billing })));
const Payments = lazy(() => import('./features/finance/PaymentsPage').then((m) => ({ default: m.Payments })));
const Invoices = lazy(() => import('./features/finance/InvoicesPage').then((m) => ({ default: m.Invoices })));
const NightAudit = lazy(() => import('./features/finance/NightAuditPage').then((m) => ({ default: m.NightAudit })));
const PettyCash = lazy(() => import('./features/petty-cash/PettyCashPage').then((m) => ({ default: m.PettyCash })));
const Reports = lazy(() => import('./features/analytics/ReportsPage').then((m) => ({ default: m.Reports })));
const TicketWorkspace = lazy(() => import('../shared/features/support/TicketWorkspace').then((m) => ({ default: m.TicketWorkspace })));
const ActivityLog = lazy(() => import('../shared/features/activity-log/ActivityLogPage').then((m) => ({ default: m.ActivityLogPage })));
const Settings = lazy(() => import('./features/settings/SettingsPage').then((m) => ({ default: m.Settings })));

/** Screens the server does not back yet: what is shown or typed there is not kept. */
const PREVIEW_VIEWS: ReadonlySet<string> = new Set([
  'channel-manager', 'folios', 'payments', 'invoices', 'night-audit',
  'reports', 'occupancy-report', 'revenue-report', 'arrivals-departures',
]);

function Shell({ posDashboard }: { posDashboard: ReactNode }) {
  const { me, canOpen, home } = useAuth();
  const [target, setTarget] = useState<NavTarget>({ view: home.id });
  const [navOpen, setNavOpen] = useState(false);
  const [swatcherOpen, setSwatcherOpen] = useState(false);
  const { preset } = useTheme();
  const scrollRef = useRef<HTMLDivElement>(null);
  const view = target.view;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [view, target.focusId]);

  const go = useCallback((t: NavTarget) => {
    setTarget(t);
    setNavOpen(false);
  }, []);

  const page = useMemo(() => {
    // Presentation-level guard. The data layer still enforces every permission; this
    // only stops a deep link or notification from rendering a screen whose
    // data calls would all come back 403.
    if (!canOpen(view)) {
      const activeMembership = me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId);
      return (
        <ForbiddenPage
          permission={viewPermission(view) ?? view}
          userRole={activeMembership?.role.name}
          propertyName={activeMembership?.property.name}
          home={home}
          onGo={go}
        />
      );
    }
    switch (view) {
      case 'dashboard':
        return <Dashboard go={go} />;
      case 'reservations':
        return <Reservations initialViewMode="calendar" initialQuery={target.query} focusId={target.focusId} go={go} />;
      case 'room-calendar':
        return <Reservations initialViewMode="calendar" initialQuery={target.query} focusId={target.focusId} go={go} />;
      case 'front-desk':
        return <FrontDesk go={go} />;
      case 'booking':
        return target.focusId ? <BookingDetails id={target.focusId} go={go} /> : <NotFoundPage onGo={go} />;
      case 'holds':
        return <Holds go={go} />;
      case 'arrival-rooms':
        return <ArrivalRooms go={go} />;
      case 'new-reservation':
        // A hotel on the server books in four steps; the one-page form stays for edits and for demonstration hotels.
        if (!target.focusId && me?.activePropertyId && isServerProperty(me.activePropertyId)) return <NewBooking go={go} from={target.draft} />;
        return <NewReservation go={go} initialDraft={target.draft} editId={target.focusId} viewOnly={target.mode === 'view'} />;
      case 'rate-management':
        return <RateManagement />;
      case 'channel-manager':
        return <ChannelManager />;
      case 'guests':
        return <Guests initialQuery={target.query} focusId={target.focusId} go={go} />;
      case 'cancelled-bookings':
        return <CancelledBookings />;
      case 'room-overview':
        return <Rooms focusId={target.focusId} />;
      case 'room-types':
        return <Settings initialTab="room-setup-2" />;
      case 'lost-found':
        return <LostFound />;
      case 'maintenance':
        return <Maintenance />;
      case 'hk-tasks':
        return <HousekeepingTasks />;
      case 'folios':
        // A server property's folios come from the database; a demo property keeps the sample screen.
        return me?.activePropertyId && isServerProperty(me.activePropertyId) ? <ServerFolios propertyId={me.activePropertyId} /> : <Billing />;
      case 'payments':
        return <Payments />;
      case 'invoices':
        return <Invoices />;
      case 'night-audit':
        return <NightAudit go={go} />;
      case 'petty-cash':
        return <PettyCash />;
      case 'reports':
        return <Reports initialTab="overview" go={go} />;
      case 'occupancy-report':
        return <Reports initialTab="occupancy" go={go} />;
      case 'revenue-report':
        return <Reports initialTab="revenue" go={go} />;
      case 'arrivals-departures':
        return <Reports initialTab="movements" go={go} />;
      case 'pos-dashboard':
        return posDashboard;
      case 'support':
        return <TicketWorkspace mode="raiser" />;
      case 'activity-log':
        return <ActivityLog propertyId={me?.activePropertyId ?? undefined} />;
      case 'settings':
        return <Settings />;
      default:
        return <NotFoundPage onGo={go} />;
    }
  }, [view, target.query, target.focusId, target.draft, target.mode, go, canOpen, home, me, posDashboard]);

  return (
    <div className="pms-app-shell flex h-dvh min-h-0 bg-page text-ink">
      <a href="#pms-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[70] focus:rounded-control focus:border focus:px-4 focus:py-2 focus:text-body focus:font-semibold bg-surface border-border text-ink">
        Skip to main content
      </a>
      <Sidebar
        active={view}
        onNavigate={(v) => go({ view: v })}
        mobileOpen={navOpen}
        onClose={() => setNavOpen(false)}
        onOpenThemes={() => setSwatcherOpen(true)}
      />
      <div className="pms-app-column flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <Header
          currentView={view}
          onMenu={() => setNavOpen(true)}
          onOpenThemes={() => setSwatcherOpen(true)}
          onGo={go}
        />
        <div
          ref={scrollRef}
          data-app-scroll
          className="pms-app-scroll flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto"
        >
          <main id="pms-main" tabIndex={-1} key={`${me?.activePropertyId ?? ''}-${view}-${target.focusId ?? ''}-${target.query ?? ''}-${target.draft?.roomNumber ?? ''}-${target.draft?.checkIn ?? ''}`} className={"pms-animate-fade-in mx-auto w-full flex-1 px-4 py-4 lg:px-6 lg:py-6 max-w-[1600px] 2xl:max-w-[1760px] bg-page"}>
            {PREVIEW_VIEWS.has(view) && canOpen(view) && !(view === 'folios' && me?.activePropertyId && isServerProperty(me.activePropertyId)) && (
              <p role="note" className="mb-3 rounded-control border border-warning-border bg-warning-bg px-3 py-2 text-label font-semibold text-warning-text">
                Preview screen: the figures here may be sample data, and nothing you change on it is saved.
              </p>
            )}
            <Suspense fallback={<PageSkeleton />}>{page}</Suspense>
          </main>
          <footer
            className="border-t px-4 py-3.5 lg:px-6 border-border bg-surface"
          >
            <p className="tnum mx-auto w-full max-w-[1600px] text-label font-normal 2xl:max-w-[1760px] text-ink-secondary">
              Hotel PMX · {THEME_PRESETS[preset]?.name ?? 'Default'} theme
            </p>
          </footer>
        </div>
      </div>
      <ErrorBoundary
        resetKeys={[swatcherOpen]}
        onReset={() => setSwatcherOpen(false)}
        fallback={(reset) => <PanelCrashFallback reset={reset} onClose={() => setSwatcherOpen(false)} />}
      >
        <ThemeSwatcher open={swatcherOpen} onClose={() => setSwatcherOpen(false)} />
      </ErrorBoundary>
      <Toaster />
    </div>
  );
}

/** One property's workspace: the sidebar, header and every hotel screen. Shared by the hotel app and by the platform console's "Open". */
export function HotelWorkspace({ propertyId, posDashboard }: { propertyId: string; posDashboard: ReactNode }) {
  const { home } = useAuth();
  return (
    <InventoryProvider propertyId={propertyId}>
      <ErrorBoundary fallback={(reset) => <AppCrashFallback reset={reset} />}>
        <Shell key={`${propertyId}:${home.id}`} posDashboard={posDashboard} />
      </ErrorBoundary>
    </InventoryProvider>
  );
}
