import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { shiftDate, showRange } from '../../../../shared/utils/date';

export { BUSINESS_DATE, shiftDate };
import type { DistributionChannel, Occupancy, RatePlan, SalesChannel } from './types';

export const INITIAL_RANGE_START = shiftDate(BUSINESS_DATE, -3);
export const ROOM_TYPES = ['Standard', 'Deluxe', 'Superior', 'Executive', 'Family', 'Suite'];

export const INITIAL_RATES = [
  8500, 8500, 9000, 9500, 9500, 8500, 8500, 8500, 9000, 9500, 9500, 8500, 8500, 8500, 8500,
];
export const INITIAL_AVAILABILITY = [15, 15, 12, 8, 8, 15, 15, 15, 12, 8, 8, 15, 15, 15, 15];
export const INITIAL_DEMAND: Array<'Medium' | 'High'> = [
  'Medium', 'Medium', 'High', 'High', 'High', 'Medium', 'Medium', 'Medium', 'High', 'High', 'High', 'Medium', 'Medium', 'Medium', 'Medium',
];

export const INITIAL_RATE_PLANS: RatePlan[] = [
  {
    id: 'peak',
    color: '#dc2626',
    code: 'PEAK',
    name: 'Peak',
    roomTypes: ['All room types'],
    channels: [],
    isDefault: true,
    status: 'Active',
    description: 'Default Best Available Rate for peak season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: 0,
  },
  {
    id: 'off-season',
    color: '#eab308',
    code: 'OFF',
    name: 'Off Season',
    roomTypes: ['All room types'],
    channels: [],
    status: 'Active',
    description: 'Best Available Rate for off-season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: -15,
  },
  {
    id: 'mid-season',
    color: '#16a34a',
    code: 'MID',
    name: 'Mid Season',
    roomTypes: ['All room types'],
    channels: [],
    status: 'Active',
    description: 'Best Available Rate for mid-season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: -5,
  },
];

export const CHANNELS: DistributionChannel[] = [
  { id: 'booking', name: 'Booking.com', abbreviation: 'B.', color: '#003580', description: 'Global accommodation marketplace', lastSync: '2 min ago' },
  { id: 'expedia', name: 'Expedia', abbreviation: 'e', color: '#FFCC00', description: 'Expedia Group distribution', lastSync: '4 min ago' },
  { id: 'airbnb', name: 'Airbnb', abbreviation: 'A', color: '#FF5A5F', description: 'Short-stay and vacation rentals', lastSync: '6 min ago' },
  { id: 'agoda', name: 'Agoda', abbreviation: 'a', color: '#0B72E7', description: 'Asia-Pacific travel marketplace', lastSync: '8 min ago' },
  { id: 'makemytrip', name: 'MakeMyTrip', abbreviation: 'M', color: '#E53935', description: 'Indian travel marketplace', lastSync: '11 min ago' },
  { id: 'goibibo', name: 'Goibibo', abbreviation: 'g', color: '#F36B21', description: 'Indian hotel and travel bookings', lastSync: '13 min ago' },
];


export function buildDateRange(startDate: string, length = 15) {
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
  return showRange(startDate, endDate);
}

export const SALES_CHANNELS: SalesChannel[] = ['Direct', 'OTA', 'Agent', 'BookingEngine', 'Meta', 'OTA-B2B'];
export const OCCUPANCIES: Occupancy[] = ['Single', 'Double', 'Extra Person', 'Extra Child'];
export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DEFAULT_PACKAGE_COLOR = '#16a34a';
/** The ready colours for a rate plan or package; any other can be picked. */
export const PLAN_COLORS = [
  { name: 'Green', value: DEFAULT_PACKAGE_COLOR }, { name: 'Teal', value: '#0d9488' }, { name: 'Blue', value: '#2563eb' }, { name: 'Purple', value: '#7c3aed' },
  { name: 'Pink', value: '#db2777' }, { name: 'Red', value: '#dc2626' }, { name: 'Orange', value: '#ea580c' }, { name: 'Yellow', value: '#ca8a04' },
];

/** Meal plans from least to most food; each step up adds to the demo rate. */
const MEAL_PLAN_STEPS = ['EP', 'CP', 'MAP', 'AP', 'MAPAI', 'APAI'];
/** Demo room rate before meals, until rates are stored per category. */
const DEMO_BASE_RATE = 3500;

/** Demo starting rate for a grid cell, before anyone has edited it. */
export function defaultGridRate(mealPlan: string, occupancy: Occupancy, adjustmentPct: number): number {
  if (occupancy === 'Extra Person' || occupancy === 'Extra Child') return 1000;
  const rate = DEMO_BASE_RATE + Math.max(MEAL_PLAN_STEPS.indexOf(mealPlan), 0) * 300 + (occupancy === 'Double' ? 200 : 0);
  return Math.round(rate * (1 + adjustmentPct / 100));
}
