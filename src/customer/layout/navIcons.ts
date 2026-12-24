import * as Lucide from 'lucide-react';
import type { ViewId } from '../../shared/config/navigation';

export const NAV_ICONS: Record<ViewId, Lucide.LucideIcon> = {
  dashboard: Lucide.LayoutDashboard,
  'front-desk': Lucide.ConciergeBell,
  reservations: Lucide.CalendarDays,
  booking: Lucide.CalendarCheck,
  holds: Lucide.Hourglass,
  'arrival-rooms': Lucide.KeyRound,
  'room-calendar': Lucide.CalendarRange,
  'new-reservation': Lucide.CalendarPlus,
  'rate-management': Lucide.SlidersHorizontal,
  'channel-manager': Lucide.Globe,
  guests: Lucide.BookUser,
  'cancelled-bookings': Lucide.CalendarX2,
  'room-overview': Lucide.BedDouble,
  'room-types': Lucide.Layers,
  'hk-tasks': Lucide.ClipboardCheck,
  maintenance: Lucide.Wrench,
  'lost-found': Lucide.PackageSearch,
  folios: Lucide.ReceiptText,
  invoices: Lucide.FileText,
  payments: Lucide.CreditCard,
  'night-audit': Lucide.MoonStar,
  'petty-cash': Lucide.Wallet,
  reports: Lucide.BarChart3,
  'occupancy-report': Lucide.Percent,
  'revenue-report': Lucide.TrendingUp,
  'arrivals-departures': Lucide.ArrowLeftRight,
  'pos-dashboard': Lucide.Store,
  support: Lucide.LifeBuoy,
  'activity-log': Lucide.History,
  settings: Lucide.Settings,
};

export const SECTION_ICONS: Record<string, Lucide.LucideIcon> = {
  Overview: Lucide.LayoutDashboard,
  'Front Office': Lucide.CalendarDays,
  Rooms: Lucide.BedDouble,
  Housekeeping: Lucide.SprayCan,
  'Rates & Distribution': Lucide.SlidersHorizontal,
  Finance: Lucide.ReceiptText,
  Analytics: Lucide.BarChart3,
  'Point of Sale': Lucide.Store,
  Help: Lucide.LifeBuoy,
  Administration: Lucide.ShieldCheck,
};

