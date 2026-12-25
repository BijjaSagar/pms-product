export type RateSectionId = 'bar' | 'packages' | 'planner' | 'restrictions' | 'deals' | 'activity';

/** The screen a menu item opens. */
export type RateViewId = 'bar' | 'yearly' | 'packages' | 'restrictions' | 'deals' | 'history';

type RatePlanStatus = 'Active' | 'Inactive' | 'Scheduled';

export interface RatePlan {
  id: string;
  /** Hex value picked by the user to tell plans apart. */
  color: string;
  code: string;
  name: string;
  roomTypes: string[];
  channels: string[];
  isDefault?: boolean;
  status: RatePlanStatus;
  description: string;
  mealPlan: string;
  cancellationPolicy: string;
  /** Kept only on the server: undefined for a demonstration hotel. */
  advanceRule?: 'NONE' | 'FIRST_NIGHT' | 'PERCENT' | 'FULL' | null;
  advancePercent?: number | null;
  refundable?: boolean;
  deskOffer?: boolean;
  adjustmentPct: number;
}

export interface CalendarDate {
  iso: string;
  day: string;
  month: string;
  weekday: string;
  isWeekend: boolean;
}

export interface DistributionChannel {
  id: string;
  name: string;
  abbreviation: string;
  color: string;
  description: string;
  lastSync: string;
}

export interface RateHistoryEvent {
  id: string;
  title: string;
  detail: string;
  user: string;
  timestamp: string;
  tone: 'success' | 'info' | 'warning';
}

export type EditableRateRow = 'rate' | 'minStay' | 'maxStay' | 'cta' | 'ctd' | 'stopSell';

export type SalesChannel = 'Direct' | 'OTA' | 'Agent' | 'BookingEngine' | 'Meta' | 'OTA-B2B';
export type Occupancy = 'Single' | 'Double' | 'Extra Person' | 'Extra Child';

/** Rates changed from their defaults, keyed by channel, category, meal plan, occupancy and day. */
export type RateGrid = Record<string, number>;
