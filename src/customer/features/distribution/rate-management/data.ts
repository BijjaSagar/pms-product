import { shiftDate } from '../../../../shared/utils/date';
import type { RatePlanKind } from '../../../../shared/services/rateApi';
import type { DistributionChannel } from './types';

/** Sample OTAs for Channel mapping, until the Channel Manager is on the server. */
export const CHANNELS: DistributionChannel[] = [
  { id: 'booking', name: 'Booking.com', abbreviation: 'B.', color: '#003580', description: 'Global accommodation marketplace', lastSync: '2 min ago' },
  { id: 'expedia', name: 'Expedia', abbreviation: 'e', color: '#FFCC00', description: 'Expedia Group distribution', lastSync: '4 min ago' },
  { id: 'airbnb', name: 'Airbnb', abbreviation: 'A', color: '#FF5A5F', description: 'Short-stay and vacation rentals', lastSync: '6 min ago' },
  { id: 'agoda', name: 'Agoda', abbreviation: 'a', color: '#0B72E7', description: 'Asia-Pacific travel marketplace', lastSync: '8 min ago' },
  { id: 'makemytrip', name: 'MakeMyTrip', abbreviation: 'M', color: '#E53935', description: 'Indian travel marketplace', lastSync: '11 min ago' },
  { id: 'goibibo', name: 'Goibibo', abbreviation: 'g', color: '#F36B21', description: 'Indian hotel and travel bookings', lastSync: '13 min ago' },
];

/** The rate calendar shows this many days at a time. */
export const CALENDAR_DAYS = 15;

export function buildDateRange(startDate: string, length = CALENDAR_DAYS) {
  return Array.from({ length }, (_, index) => {
    const iso = shiftDate(startDate, index);
    const date = new Date(`${iso}T12:00:00Z`);
    return {
      iso,
      day: String(date.getUTCDate()).padStart(2, '0'),
      month: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      weekday: date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      isWeekend: date.getUTCDay() === 0 || date.getUTCDay() === 6,
    };
  });
}

export function formatDateRange(startDate: string, endDate: string): string {
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  const format = (date: Date, includeYear: boolean) => date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
  return `${format(start, false)} – ${format(end, true)}`;
}

export function formatSeasonPeriod(startDate: string, endDate: string): string {
  const format = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  return `${format(startDate)} – ${format(endDate)}`;
}

export const DEFAULT_PLAN_COLOR = '#2563eb';
export const PLAN_KIND_LABEL: Record<RatePlanKind, string> = { BAR: 'Best available', PACKAGE: 'Package', DERIVED: 'Derived' };
/** ISO weekdays: 1 is Monday, 7 is Sunday, as the server counts them. */
export const WEEK_DAYS = [
  { iso: 1, label: 'Mon' },
  { iso: 2, label: 'Tue' },
  { iso: 3, label: 'Wed' },
  { iso: 4, label: 'Thu' },
  { iso: 5, label: 'Fri' },
  { iso: 6, label: 'Sat' },
  { iso: 7, label: 'Sun' },
] as const;

/** A whole number or two-decimal amount as the server takes it; null for blank or not a number. */
export function parseAmount(text: string): number | null {
  const value = Number(text);
  return text.trim() === '' || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
}

/** "4500.00" as "4,500" (or "4,500.50"), for the property's currency. */
export function formatAmount(amount: string | number | null): string {
  if (amount === null || amount === '') return '—';
  return Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

/** "+10%" or "-15%"; "0%" for none. */
export const formatPct = (pct: number): string => `${pct > 0 ? '+' : ''}${pct}%`;
