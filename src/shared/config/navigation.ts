export type ViewId =
  | 'dashboard'
  | 'front-desk'
  | 'reservations'
  | 'booking'
  | 'holds'
  | 'arrival-rooms'
  | 'form-iii'
  | 'room-calendar'
  | 'new-reservation'
  | 'guests'
  | 'cancelled-bookings'
  | 'room-overview'
  | 'room-types'
  | 'hk-tasks'
  | 'maintenance'
  | 'lost-found'
  | 'folios'
  | 'payments'
  | 'invoices'
  | 'night-audit'
  | 'petty-cash'
  | 'reports'
  | 'occupancy-report'
  | 'revenue-report'
  | 'arrivals-departures'
  | 'rate-management'
  | 'channel-manager'
  | 'pos-dashboard'
  | 'support'
  | 'activity-log'
  | 'settings';

export interface NavItem {
  id: ViewId;
  label: string;
  hint: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/** Prefill payload for create forms (e.g. a room + dates picked on the calendar). */
export interface NavDraft {
  roomId?: string;
  roomNumber?: string;
  roomType?: string;
  checkIn?: string;
  checkOut?: string;
}

/** Cross-view navigation target. `query` pre-fills search, `focusId` opens a detail record. */
export interface NavTarget {
  view: ViewId;
  query?: string;
  focusId?: string;
  draft?: NavDraft;
  /** Open the booking form read-only. */
  mode?: 'view';
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', hint: 'Occupancy & revenue' }],
  },
  {
    title: 'Front office',
    items: [
      { id: 'front-desk', label: 'Front desk', hint: 'Arrivals, departures & next steps' },
      { id: 'reservations', label: 'Reservations', hint: 'Bookings & calendar' },
      { id: 'holds', label: 'Holds & waitlist', hint: 'Holds, waitlist & quotes' },
      { id: 'arrival-rooms', label: 'Rooms for arrivals', hint: 'Choose a room for each arrival' },
      { id: 'form-iii', label: 'Form III', hint: 'Report guests from abroad' },
      { id: 'guests', label: 'Guest directory', hint: 'Profiles & loyalty' },
      { id: 'cancelled-bookings', label: 'Cancelled bookings', hint: 'Cancelled, with reasons' },
    ],
  },
  {
    title: 'Rooms',
    items: [
      { id: 'room-overview', label: 'Room overview', hint: 'Grid & timeline' },
    ],
  },
  {
    title: 'Housekeeping',
    items: [
      { id: 'hk-tasks', label: 'Cleaning jobs', hint: 'Rooms to clean' },
      { id: 'maintenance', label: 'Maintenance', hint: 'Repairs & rooms out of service' },
      { id: 'lost-found', label: 'Lost & found', hint: 'Items guests left behind' },
    ],
  },
  {
    title: 'Rates & distribution',
    items: [
      { id: 'rate-management', label: 'Rate management', hint: 'Rates, restrictions & seasonal' },
      { id: 'channel-manager', label: 'Channel manager', hint: 'OTAs & rate sync' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { id: 'folios', label: 'Folios & billing', hint: 'Guest folios' },
      { id: 'payments', label: 'Payments', hint: 'Ledger & receipts' },
      { id: 'invoices', label: 'Invoices', hint: 'Bills & previews' },
      { id: 'night-audit', label: 'Night audit', hint: 'Day close & rollover' },
      { id: 'petty-cash', label: 'Petty cash', hint: 'Cash in, cash out & expenses' },
    ],
  },
  {
    title: 'Analytics',
    items: [
      { id: 'reports', label: 'Analytics', hint: 'Performance & reports hub' },
    ],
  },
  {
    title: 'Point of sale',
    items: [{ id: 'pos-dashboard', label: 'POS dashboard', hint: "Today's sales by outlet" }],
  },
  {
    title: 'Help',
    items: [{ id: 'support', label: 'Support', hint: 'Ask for help, follow your tickets' }],
  },
  {
    title: 'Administration',
    items: [
      { id: 'activity-log', label: 'Activity log', hint: 'Who did what, and when' },
      { id: 'settings', label: 'Settings', hint: 'Property & appearance' },
    ],
  },
];

/** Flat lookup of every item, in sidebar order. */
export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

/** A page's name, for the browser tab: its menu entry, or for a page that is not in the menu, its own. */
export function viewTitle(view: ViewId, focusId?: string): string {
  if (view === 'booking') return 'Booking';
  if (view === 'new-reservation') return focusId ? 'Edit booking' : 'New booking';
  return NAV_ITEMS.find((item) => item.id === view)?.label ?? 'Page';
}

export function sectionOf(view: ViewId): string {
  const found = NAV_SECTIONS.find((s) => s.items.some((i) => i.id === view));
  return found ? found.title : '';
}

/**
 * Permission that gates each view. The data layer is the real enforcement
 * boundary; this only decides what the shell shows. A view with no entry is
 * visible to every authenticated user.
 */
const VIEW_PERMISSION: Partial<Record<ViewId, string>> = {
  dashboard: 'dashboard.read',
  'front-desk': 'reservation.read',
  reservations: 'reservation.read',
  booking: 'reservation.read',
  holds: 'reservation.read',
  'arrival-rooms': 'reservation.read',
  'form-iii': 'stay.check-in',
  'room-calendar': 'reservation.read',
  'new-reservation': 'reservation.create',
  'rate-management': 'rate.read',
  'channel-manager': 'rate.read',
  guests: 'guest.read',
  'cancelled-bookings': 'reservation.read',
  'room-overview': 'room.read',
  'room-types': 'room.read',
  'hk-tasks': 'housekeeping.read',
  maintenance: 'maintenance.read',
  'lost-found': 'lostfound.read',
  'pos-dashboard': 'pos.read',
  folios: 'folio.read',
  payments: 'payment.read',
  invoices: 'invoice.read',
  'night-audit': 'night-audit.read',
  'petty-cash': 'petty-cash.read',
  reports: 'report.read.operations',
  'occupancy-report': 'report.read.operations',
  'revenue-report': 'report.read.financial',
  'arrivals-departures': 'report.read.operations',
  settings: 'settings.read',
};

/** Screens that work only on a hotel kept on the server; a demonstration hotel does not show them. */
export const SERVER_VIEWS: ReadonlySet<ViewId> = new Set<ViewId>(['front-desk', 'booking', 'holds', 'arrival-rooms', 'form-iii']);

export function viewPermission(view: ViewId): string | undefined {
  return VIEW_PERMISSION[view];
}

/** Where a user lands in a property: the dashboard, or the first screen their department may open. */
export function homeView(canOpen: (view: ViewId) => boolean): NavItem {
  return NAV_ITEMS.find((item) => canOpen(item.id)) ?? NAV_ITEMS[0]!;
}

/** Whether the shell shows a view to this user. */
export function canOpenView(view: ViewId, can: (permission: string) => boolean): boolean {
  const permission = viewPermission(view);
  return !permission || can(permission);
}
