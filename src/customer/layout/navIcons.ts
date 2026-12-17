import * as Lucide from 'lucide-react';
import type { ViewId } from '../../shared/config/navigation';

export const NAV_ICONS: Record<ViewId, Lucide.LucideIcon> = {
  dashboard: Lucide.LayoutDashboard,
  reservations: Lucide.CalendarDays,
  'room-calendar': Lucide.CalendarRange,
  'new-reservation': Lucide.CalendarPlus,
  'rate-management': Lucide.SlidersHorizontal,
  'channel-manager': Lucide.Globe,
  guests: Lucide.BookUser,
  'room-overview': Lucide.BedDouble,
  'room-types': Lucide.Layers,
  'status-board': Lucide.LayoutGrid,
  folios: Lucide.ReceiptText,
  invoices: Lucide.FileText,
  payments: Lucide.CreditCard,
  'night-audit': Lucide.MoonStar,
  'petty-cash': Lucide.Wallet,
  pos: Lucide.Store,
  reports: Lucide.BarChart3,
  'occupancy-report': Lucide.Percent,
  'revenue-report': Lucide.TrendingUp,
  'arrivals-departures': Lucide.ArrowLeftRight,
  settings: Lucide.Settings,
};

export const SECTION_ICONS: Record<string, Lucide.LucideIcon> = {
  Overview: Lucide.LayoutDashboard,
  'Front Office': Lucide.CalendarDays,
  Rooms: Lucide.BedDouble,
  'Rates & Distribution': Lucide.SlidersHorizontal,
  Finance: Lucide.ReceiptText,
  POS: Lucide.Store,
  Analytics: Lucide.BarChart3,
  Administration: Lucide.ShieldCheck,
};

