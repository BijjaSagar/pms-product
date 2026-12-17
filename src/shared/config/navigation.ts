export type ViewId =
  | 'dashboard'
  | 'reservations'
  | 'room-calendar'
  | 'new-reservation'
  | 'guests'
  | 'room-overview'
  | 'room-types'
  | 'status-board'
  | 'folios'
  | 'payments'
  | 'invoices'
  | 'night-audit'
  | 'petty-cash'
  | 'pos'
  | 'pos-tables'
  | 'pos-billing'
  | 'pos-kitchen'
  | 'pos-menu'
  | 'pos-setup'
  | 'pos-approvals'
  | 'pos-reports'
  | 'pos-team'
  | 'reports'
  | 'occupancy-report'
  | 'revenue-report'
  | 'arrivals-departures'
  | 'rate-management'
  | 'channel-manager'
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
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', hint: 'Occupancy & revenue' }],
  },
  {
    title: 'Front Office',
    items: [
      { id: 'reservations', label: 'Reservations', hint: 'Bookings & calendar' },
      { id: 'guests', label: 'Guest Directory', hint: 'Profiles & loyalty' },
    ],
  },
  {
    title: 'Rooms',
    items: [
      { id: 'room-overview', label: 'Room Overview', hint: 'Grid & timeline' },
    ],
  },
  {
    title: 'Rates & Distribution',
    items: [
      { id: 'rate-management', label: 'Rate Management', hint: 'Rates, restrictions & seasonal' },
      { id: 'channel-manager', label: 'Channel Manager', hint: 'OTAs & rate sync' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { id: 'folios', label: 'Folios & Billing', hint: 'Guest folios' },
      { id: 'payments', label: 'Payments', hint: 'Ledger & receipts' },
      { id: 'invoices', label: 'Invoices', hint: 'Bills & previews' },
      { id: 'night-audit', label: 'Night Audit', hint: 'Day close & rollover' },
      { id: 'petty-cash', label: 'Petty Cash', hint: 'Cash in, cash out & expenses' },
    ],
  },
  {
    title: 'Point of Sale',
    items: [
      { id: 'pos', label: 'POS Dashboard', hint: 'Sales, orders and tables' },
      { id: 'pos-tables', label: 'Tables', hint: 'Orders & bills' },
      { id: 'pos-billing', label: 'Billing & Shift', hint: 'Payments & cash drawer' },
      { id: 'pos-kitchen', label: 'Kitchen & Bar', hint: 'Station tickets' },
      { id: 'pos-menu', label: 'Menu', hint: 'Dishes, prices & tax' },
      { id: 'pos-setup', label: 'POS Setup', hint: 'Outlets, stations, printers, tables' },
      { id: 'pos-approvals', label: 'Approvals & Day Close', hint: 'Voids, discounts, refunds' },
      { id: 'pos-reports', label: 'POS Reports', hint: 'Sales, tax, payments' },
      { id: 'pos-team', label: 'POS Roles & Team', hint: 'Roles and people of the POS' },
    ],
  },
  {
    title: 'Analytics',
    items: [
      { id: 'reports', label: 'Analytics', hint: 'Performance & reports hub' },
    ],
  },
  {
    title: 'Administration',
    items: [{ id: 'settings', label: 'Settings', hint: 'Property & appearance' }],
  },
];

/** Flat lookup of every item, in sidebar order. */
export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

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
  reservations: 'reservation.read',
  'room-calendar': 'reservation.read',
  'new-reservation': 'reservation.create',
  'rate-management': 'rate.read',
  'channel-manager': 'rate.read',
  guests: 'guest.read',
  'room-overview': 'room.read',
  'room-types': 'room.read',
  'status-board': 'room.read',
  folios: 'folio.read',
  payments: 'payment.read',
  invoices: 'invoice.read',
  'night-audit': 'night-audit.read',
  'petty-cash': 'petty-cash.read',
  pos: 'pos.approve',
  'pos-tables': 'pos.read',
  'pos-billing': 'pos.settle',
  'pos-kitchen': 'kitchen.read',
  'pos-menu': 'pos.menu',
  'pos-setup': 'pos.setup',
  'pos-approvals': 'pos.approve',
  'pos-reports': 'report.read.financial',
  'pos-team': 'pos.admin',
  reports: 'report.read.operations',
  'occupancy-report': 'report.read.operations',
  'revenue-report': 'report.read.financial',
  'arrivals-departures': 'report.read.operations',
  settings: 'settings.read',
};

export function viewPermission(view: ViewId): string | undefined {
  return VIEW_PERMISSION[view];
}

/** Any of these means the hotel dashboard has something to show this person. */
const HOTEL_WORK = ['room.read', 'reservation.read', 'guest.read', 'folio.read', 'report.read.operations'];

/** Where a user lands in a property: the dashboard, or the first screen their department may open. */
export function homeView(can: (permission: string) => boolean): NavItem {
  return NAV_ITEMS.find((item) => canOpenView(item.id, can)) ?? NAV_ITEMS[0]!;
}

/** Whether the shell shows a view to this user. */
export function canOpenView(view: ViewId, can: (permission: string) => boolean): boolean {
  // Someone who works in the POS and runs no part of the hotel has the POS screens, not the hotel's dashboard.
  if (view === 'dashboard' && (can('pos.read') || can('kitchen.read')) && !HOTEL_WORK.some(can)) return false;
  // POS reports are for the accountant and for whoever approves in the POS.
  if (view === 'pos-reports' && can('pos.approve')) return true;
  const permission = viewPermission(view);
  return !permission || can(permission);
}
